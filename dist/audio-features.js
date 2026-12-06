const BAND_EDGES = [45, 72, 110, 165, 240, 350, 510, 740, 1080, 1560, 2270, 3300, 4800, 7000, 10100, 14500, 19000];
// Compensate for the natural downward slope of music spectra. Keep the dB window fixed
// so a quiet passage stays quiet even after several seconds.
const BAND_GAIN = [0, 0, 1, 2, 4, 5, 7, 9, 11, 14, 17, 20, 22, 23, 23, 23];
const HISTORY_COLUMNS = 96;
const HISTORY_INTERVAL = 1 / 12;
const clamp = value => Math.min(1, Math.max(0, value));

// A still from the bundled Afterlight loop at 9.055 s; its archive is the last eight
// seconds of the loop, ready for the playhead to wrap back to the beginning.
// Each archive byte packs two four-bit log-frequency measurements.
const POSTER_BANDS = [195, 255, 246, 162, 136, 232, 103, 212, 201, 200, 120, 111, 98, 101, 114, 100];
const POSTER_WAVE = 'foqWn6uvr7GvsKqknJePiH91bGNkZmFdWVNQTlBRUl97h4ySlpuenp+dobK3sKyon5eNh393goqCe3NqY11YUk1VZWRhYV9gYWJkZnKKk5OZmJmZmJuYm6mwrKmknpuTj4iDkJiRi4Z+enFsaGNpdXFuamRgXFpYVFpqb2xta21ubW9udYmSkZOVlJSSk5KS';
const POSTER_HISTORY = '3v683Lx3iIjdhirLmwAAAIlkCKl5AAAAZkSdjLuKmqsAAAwLqgAAAAAACgmIAAAAnv7cuqq83e3Mc8m6k0Vmd5lAl4hwAAAA' +
  'zrl0fn3dqqurhiANDMwAAIlkAAsKqgAAjv69fLt3iIfMcAwLqgAAAJlACgmIAAAASOrKu5iJqqoGx7iqcAAAAAOVlohQAAAA' +
  'nv64nq3d3d7McxAdLMxmZplAAAsKqgAAPevcvKiJq6sbubm6kAAAAAmWp4hwAAAAvf6o2NzIiIjLqHDQy7AAAImGUKCZkAAA' +
  'ZUJdvLuKqqoAAAxbqgAAAAAACjmIAAAAjv69jMu83t3McgwbqlVndplACgmIAAAArcqYWPjuuquLmHAA0N0AAGl2UACwuwAA' +
  'jv69rLuIiIjMcAxbqgAAAJlACimIAAAAVe7su6iJqqoAy8q6kAAAAACZqIhwAAAAnv64ieruzd3McwAS1N1mZplAAACwuwAA' +
  'S+q9fLuJqqoJyJwLqgAAAAeWegmIAAAA3/69fLtnh4jdhgwLqgAAAKpkCgmIAAAAZUfcy6eKqqoAAMm6kAAAAAAAl4hwAAAA' +
  'nv7KuprM3d3Mdciqc0ZWZplDpohQAAAA7biEnr3Zmqq7hgANfMAAAJlkAAtaoAAAjv7Mu6iHiIjMcMm6kAAAAJlAl4hwAAAA' +
  'XezLqmeJqqoLy5qZAAAAAAiZeHcAAAAAnv65nr3c3e3McgEdfMVmdplAAAtaoAAArcray6mKqrqLmMiqcAAAAGl2pohQAAAA' +
  '3/69rLtniIi6pwxbqgAAAKp0CimIAAAAVSXNy6iJqqsAAKyqkAAAAAAAiohwAAAAnv7Lu7u83d3McsSqk0ZmZplAoohwAAAA' +
  '3rmEbn3dqqu7lgANDMwAAJlkAAsKqQAAjv7Nu6iIeIjMcKyqkAAAAJlAiohwAAAATO3rqmiKqqoJy8qZAAAAAAeZqHcAAAAA' +
  'jv6ojp3Mzd7McxAdPMxmZplAAAsKqQAAjtvavKiJqqtrucSqkAAAADmGoohwAAAA';

function previewFeatures() {
  const bands = Float32Array.from(POSTER_BANDS, byte => byte / 255);
  const wave = Float32Array.from(atob(POSTER_WAVE), byte => (byte.charCodeAt(0) - 128) / 120);
  const archive = atob(POSTER_HISTORY);
  const values = new Uint8Array(HISTORY_COLUMNS * bands.length);
  for (let i = 0; i < archive.length; i++) {
    const pair = archive.charCodeAt(i);
    values[i * 2] = (pair >> 4) * 17;
    values[i * 2 + 1] = (pair & 15) * 17;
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

  function reset(useSamplePoster) {
    const poster = useSamplePoster ? previewFeatures() : null;
    for (const key of ['bass', 'mid', 'high', 'rms']) features[key] = poster?.[key] ?? 0;
    features.hit = false;
    for (const [target, source] of [[bands, poster?.bands], [peaks, poster?.peaks],
      [wave, poster?.wave], [history.values, poster?.history.values]]) {
      if (source) target.set(source);
      else target.fill(0);
    }
    raw.fill(0);
    holdUntil.fill(0);
    history.cursor = 0;
    history.revision++;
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
      if (!spectrum.some(Number.isFinite)) return features;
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
