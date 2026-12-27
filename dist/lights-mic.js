// The browser provides a mono waveform at its own sample rate. Reduce it to
// the three renderer inputs locally. No audio output or storage is connected.
function meter(context,source){
  const analyser=context.createAnalyser();
  analyser.fftSize=2048;
  source.connect(analyser);
  const samples=new Float32Array(analyser.fftSize);
  const smooth=1-Math.exp(-2*Math.PI*180/context.sampleRate);
  let last=0, hit=-Infinity, pulse=0, floor=0, wide=0, period=0, over=false;
  const gaps=[];
  return (now,render)=>{
    analyser.getFloatTimeDomainData(samples);
    let dc=0;
    for(const s of samples)dc+=s;
    dc/=samples.length;
    let band=0, energy=0, total=0;
    for(const s of samples){
      const value=s-dc;
      band+=smooth*(value-band);
      energy+=band*band;
      total+=value*value;
    }
    const bass=Math.sqrt(energy/samples.length);
    const level=Math.sqrt(total/samples.length);
    const attack=bass/Math.max(.0015,1.94*floor);
    const onset=Math.max(attack,level/Math.max(.003,2.45*wide));
    const dt=now-last;
    pulse=Math.max(pulse*Math.exp(-dt/188),Math.min(1,(onset-1)*.65));
    floor+=(bass-floor)*(1-Math.exp(-Math.min(dt,50)/220));
    wide+=(level-wide)*(1-Math.exp(-Math.min(dt,50)/93));
    if(!over&&attack>1&&now-hit>=270){
      const gap=now-hit;
      if(gap>1000)gaps.length=0;
      else {
        gaps.push(gap);
        if(gaps.length>5)gaps.shift();
      }
      const median=[...gaps].sort((a,b)=>a-b)[gaps.length>>1];
      const close=gaps.filter(d=>Math.abs(d-median)<.12*median);
      period=close.length>=2?Math.round(close.reduce((a,b)=>a+b)/close.length):0;
      hit=now;
    }
    if(attack>1)over=true;
    else if(attack<.76)over=false;
    if(now-hit>2*period+150)period=0;
    render(pulse,period,period?Math.round(now-hit):0);
    last=now;
  };
}

export function microphone(button,notice,render,resume,help,activeHelp){
  let session=null;
  function stop(){
    if(!session)return;
    const {context,stream}=session;
    session=null;
    stream?.getTracks().forEach(track=>track.stop());
    context?.close().catch(()=>{});
    button.textContent='Mic off';
    button.setAttribute('aria-pressed','false');
    notice.textContent=help;
    render(0,0,0);
  }
  button.onclick=async()=>{
    if(session){stop();return;}
    if(button.hidden || document.hidden)return;
    const request=session={};
    button.textContent='Cancel';
    notice.textContent='Microphone for motion only. Nothing is saved or sent.';
    try{
      const context=request.context=new AudioContext();
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(session!==request){
        stream.getTracks().forEach(track=>track.stop());
        return;
      }
      request.stream=stream;
      stream.getTracks().forEach(track=>track.addEventListener('ended',()=>{
        if(session===request)stop();
      }));
      request.sample=meter(context,context.createMediaStreamSource(stream));
      await context.resume();
      if(session!==request)return;
      resume();
      button.textContent='Mic on';
      button.setAttribute('aria-pressed','true');
      notice.textContent=activeHelp || 'Navi follows the beat. Double-tap to roll or drag to guide her.';
    }catch{
      if(session!==request)return;
      stop();
      notice.textContent='Mic unavailable. You can still tap, hold or drag to play.';
    }
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
  return {stop,sample:ms=>session?.sample?.(ms,render)};
}
