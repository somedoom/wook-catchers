const BAND_EDGES = [45, 72, 110, 165, 240, 350, 510, 740, 1080, 1560, 2270, 3300, 4800, 7000, 10100, 14500, 19000];
// Compensate for the natural downward slope of music spectra. Keep the dB window fixed
// so a quiet passage stays quiet even after several seconds.
const BAND_GAIN = [0, 0, 1, 2, 4, 5, 7, 9, 11, 14, 17, 20, 22, 23, 23, 23];
const HISTORY_COLUMNS = 96;
const HISTORY_INTERVAL = 1 / 12;
const clamp = value => Math.min(1, Math.max(0, value));

// Static geometry for the visualizer picker. These display values are never played.
function previewFeatures() {
  const bands = Float32Array.from(BAND_GAIN, (_, i) => .58 + .21*Math.cos(i*.89) + .13*Math.sin(i*2.1));
  const wave = Float32Array.from({length:144}, (_, i) => .5*Math.sin(i*.32) + .24*Math.cos(i*.73));
  const values = new Uint8Array(HISTORY_COLUMNS * bands.length);
  for (let col=0; col<HISTORY_COLUMNS; col++) {
    for (let row=0; row<bands.length; row++) {
      values[col*bands.length+row] = 112 + 70*Math.cos(col*.4+row*.8) + 35*Math.sin(col*1.7-row);
    }
  }
  return {
    bands, wave, peaks: bands.slice(), bass: .91, mid: .70, high: .42, rms: .24, hit: false,
    history: {values, columns: HISTORY_COLUMNS, cursor: 0, revision: 0},
  };
}

export function createAudioFeatures(track) {
  let context, analyser, spectrum, waveform, ranges;
  let previousAttack = 0, attackBaseline = 0, lastHit = -Infinity;
  let readLive = false, historyTime = 0;
  const features = previewFeatures();
  const {bands, peaks, wave, history} = features;
  const holdUntil = new Float64Array(bands.length);
  const raw = new Float32Array(bands.length);

  function reset() {
    for (const key of ['bass', 'mid', 'high', 'rms']) features[key] = 0;
    features.hit = false;
    for (const target of [bands, peaks, wave, history.values]) target.fill(0);
    raw.fill(0);
    holdUntil.fill(0);
    history.cursor = 0;
    history.resetRevision=++history.revision;
    previousAttack = attackBaseline = historyTime = 0;
    lastHit = -Infinity;
    readLive = false;
  }

  async function play() {
    if (!context) {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if (!Audio) throw new Error('Web Audio is unavailable');
      context = new Audio();
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      const source = context.createMediaElementSource(track);
      source.connect(analyser);
      analyser.connect(context.destination);
      spectrum = new Float32Array(analyser.frequencyBinCount);
      waveform = new Float32Array(analyser.fftSize);
      const binHz = context.sampleRate / analyser.fftSize;
      ranges = BAND_EDGES.slice(0, -1).map((edge, index) => {
        const start = Math.min(spectrum.length - 1, Math.max(1, Math.round(edge / binHz)));
        return [start, Math.min(spectrum.length, Math.max(start + 1, Math.round(BAND_EDGES[index + 1] / binHz)))];
      });
    }
    await Promise.all([context.resume(), track.play()]);
  }

  function read(now, dt) {
    features.hit = false;
    if (!analyser || track.paused || track.seeking || track.readyState < 2 || context.state !== 'running') return features;
    analyser.getFloatFrequencyData(spectrum);
    analyser.getFloatTimeDomainData(waveform);
    if (!readLive) {
      // A still preview must never be mistaken for the first seconds of live data.
      history.values.fill(0);
      history.resetRevision=++history.revision;
      bands.fill(0);
      peaks.fill(0);
      readLive = true;
    }
    let mid = 0, high = 0;
    for (let i = 0; i < bands.length; i++) {
      const [start, end] = ranges[i];
      let loudest = -Infinity;
      for (let bin = start; bin < end; bin++) loudest = Math.max(loudest, spectrum[bin]);
      raw[i] = clamp((loudest + 82 + BAND_GAIN[i]) / 57);
      const seconds = raw[i] > bands[i] ? .022 : .115;
      bands[i] += (raw[i] - bands[i]) * (1 - Math.exp(-dt / seconds));
      if (bands[i] >= peaks[i]) {
        peaks[i] = bands[i];
        holdUntil[i] = now + 140;
      } else if (now > holdUntil[i]) {
        peaks[i] = Math.max(bands[i], peaks[i] - dt * 1.7);
      }
      if (i >= 3 && i < 10) mid += bands[i];
      if (i >= 10) high += bands[i];
    }
    let sum = 0;
    for (const sample of waveform) sum += sample * sample;
    features.rms = Math.sqrt(sum / waveform.length);
    // The short, broadband attack of a kick arrives before its sustained sub tail.
    const attack = (.35 * raw[1] + .40 * raw[2] + .25 * raw[3]) * Math.sqrt(features.rms);
    features.hit = attack > .315 && attack - attackBaseline > .08 && attack - previousAttack > .022 && now - lastHit > 190;
    if (features.hit) lastHit = now;
    attackBaseline += (attack - attackBaseline) * (1 - Math.exp(-dt / .11));
    previousAttack = attack;
    features.bass = (bands[0] + bands[1] + bands[2]) / 3;
    features.mid = mid / 7;
    features.high = high / 6;

    // Trigger at an upward zero crossing to keep the orbital trace legible.
    let offset = 0;
    while (offset < 384 && !(waveform[offset] <= 0 && waveform[offset + 1] > 0)) offset++;
    for (let i = 0; i < wave.length; i++) wave[i] = waveform[offset + i * 10];

    historyTime += dt;
    while (historyTime >= HISTORY_INTERVAL) {
      const start = history.cursor * bands.length;
      for (let i = 0; i < bands.length; i++) history.values[start + i] = Math.round(raw[i] * 255);
      history.cursor = (history.cursor + 1) % history.columns;
      history.revision++;
      historyTime -= HISTORY_INTERVAL;
    }
    return features;
  }
  return {play, read, reset};
}
