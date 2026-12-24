// @ts-nocheck
// Generated music: nothing to download or license. One slow chord loop, two moods.
// Deep: muffled pads, a low root and bubbles. Orbit: open pads, an arpeggio and echoes.
const CH=[[38,57,60,64,65],[34,53,57,60,62],[41,55,57,60,64],[36,52,55,57,62]],SC=[62,64,65,69,72,74,76,77,81,84],hz=m=>440*2**((m-69)/12),LEN=13;
export function score(ctx: AudioContext | OfflineAudioContext) {
  const G=v=>{const g=ctx.createGain();g.gain.value=v;return g},F=(type,f,q=.5)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b};
  const out=G(0),room=F('lowpass',16000),comp=ctx.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=3;room.connect(comp).connect(out).connect(ctx.destination);
  const sr=ctx.sampleRate,noise=(s,f)=>{const b=ctx.createBuffer(2,sr*s,sr);for(let c=0;c<2;c++){const d=b.getChannelData(c);f(d)}return b};
  const verb=ctx.createConvolver();verb.buffer=noise(5,d=>{for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/sr*1.1)*Math.min(1,i/(sr*.03))});
  const wet=G(.5);wet.connect(verb).connect(room);
  const deep=G(1),orbit=G(0),dl=F('lowpass',430,.8),ol=F('lowpass',2100,.4),pad=G(1);
  pad.connect(dl).connect(deep);pad.connect(ol).connect(orbit);for(const b of[deep,orbit]){b.connect(room);b.connect(wet)}
  const dly=ctx.createDelay(2),fb=G(.46);dly.delayTime.value=.625;dly.connect(fb).connect(dly);dly.connect(orbit);
  const rush=ctx.createBufferSource();rush.buffer=noise(6,d=>{let v=0;for(let i=0;i<d.length;i++){v=v*.985+(Math.random()*2-1)*.06;d[i]=v}for(let i=0;i<4000;i++){const k=i/4000;d[i]=d[i]*k+d[d.length-4000+i]*(1-k)}});rush.loop=true;const rg=G(.16);rush.connect(F('lowpass',300)).connect(rg).connect(deep);rush.start();
  const osc=(type,f,t,end,det=0)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=f;o.detune.value=det;o.start(t);o.stop(end);return o};
  const bell=(m,t,v,to)=>{const e=G(0);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v,t+.02);e.gain.exponentialRampToValueAtTime(.0001,t+3.2);osc('sine',hz(m),t,t+3.3).connect(e);const h=G(.22);osc('sine',hz(m)*2.01,t,t+3.3).connect(h).connect(e);e.connect(to);e.connect(wet)};
  let nc=0,ci=0,na=0,ai=0,nb=3,nu=1.5,ready=false;
  return{ctx,out,
    on(v,g=.75){out.gain.cancelScheduledValues(ctx.currentTime);out.gain.setTargetAtTime(v?g:0,ctx.currentTime,v?1.2:.25)},
    mood(space,s=1.5){deep.gain.setTargetAtTime(space?0:1,ctx.currentTime,s);orbit.gain.setTargetAtTime(space?1:0,ctx.currentTime,s)},
    inside(v){room.frequency.setTargetAtTime(v?700:16000,ctx.currentTime,.5)},
    tap(i){if(ready)bell(SC[i%SC.length],ctx.currentTime+.01,.035,room)},
    whoosh(){if(!ready)return;const t=ctx.currentTime,s=ctx.createBufferSource(),f=F('bandpass',200,1.2),e=G(0);s.buffer=rush.buffer;f.frequency.setValueAtTime(160,t);f.frequency.exponentialRampToValueAtTime(1500,t+.7);f.frequency.exponentialRampToValueAtTime(240,t+1.5);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.8,t+.5);e.gain.linearRampToValueAtTime(0,t+1.5);s.connect(f).connect(e).connect(room);s.start(t,1,1.6)},
    // schedule everything that starts before `until`
    at(from,until){ready=true;if(nc<from-LEN){nc=from;na=from;nb=from+3;nu=from+1.5}
      while(nc<until){const c=CH[ci%CH.length],t=Math.max(nc,from);c.forEach((m,k)=>{const e=G(0),v=k?.05:.085,end=t+LEN+5;e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v,t+4.5);e.gain.setValueAtTime(v,t+LEN-1);e.gain.linearRampToValueAtTime(0,end);osc(k?'sawtooth':'triangle',hz(m),t,end,-6).connect(e);osc('triangle',hz(m),t,end,7).connect(e);e.connect(pad)});
        const s=G(0);s.gain.setValueAtTime(0,t);s.gain.linearRampToValueAtTime(.2,t+3);s.gain.linearRampToValueAtTime(0,t+LEN+2);osc('sine',hz(c[0]),t,t+LEN+2).connect(s).connect(room);nc+=LEN;ci++}
      while(na<until){const c=CH[(ci+CH.length-1)%CH.length],p=[1,3,2,4,3,1,4,2];if(na>=from&&ai%8!==5){const e=G(0),t=na,sw=.5+.5*Math.sin(t*.21);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.03+.035*sw,t+.012);e.gain.exponentialRampToValueAtTime(.0001,t+.6);osc('triangle',hz(c[p[ai%8]]+12),t,t+.65).connect(e);e.connect(orbit);e.connect(dly)}na+=.4167;ai++}
      while(nb<until){if(nb>=from)bell(SC[Math.random()*SC.length|0],nb,.05,room);nb+=2.5+Math.random()*5}
      while(nu<until){if(nu>=from)for(let k=0,n=1+Math.random()*4|0;k<n;k++){const t=nu+k*(.07+Math.random()*.09),f=260+Math.random()*420,o=osc('sine',f,t,t+.12),e=G(0);o.frequency.exponentialRampToValueAtTime(f*2.3,t+.09);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.045,t+.01);e.gain.linearRampToValueAtTime(0,t+.1);o.connect(e).connect(deep)}nu+=1.2+Math.random()*4}}}
}
