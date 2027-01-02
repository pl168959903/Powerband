/* The programs of the other threads, as text. The engine is one self-contained function, so its own source is all they need. */
import EngineCore from '../sim/core.js';
import { Tape } from './tape.js';

export function workletSource() {
  return `const C=(${EngineCore.toString()})(),car={s:0,v:0,cfg:null,road:{}},none=new Float32Array(4096);registerProcessor('engine',class extends AudioWorkletProcessor{
constructor(o){super();const p=o.processorOptions;this.s=new C.Sim(sampleRate);this.s.adopt(p.carry);this.s.configure(p.cfg);Object.assign(this.s.ctl,p.ctl);this.n=0;
this.port.onmessage=e=>{const d=e.data,s=this.s;if(d.ctl)Object.assign(s.ctl,d.ctl);if(d.cfg)s.configure(d.cfg);if(d.crank)s.crank();if(d.park)s.v=s.s=0;if(d.stop)s.halt();if(d.calm)s.calm=1;if(d.run)s.launch(...d.run);if(d.road)Object.assign(car.road,d.road);if(d.rest)this.off=1;else if(this.off)this.port.postMessage(s.snap(false))}}
process(i,o){this.off=0;{const b=o.map(c=>c[0]);this.s.render(b[0],b[1],b[0].length,...b.slice(2))}car.s=this.s.s;car.v=this.s.v;car.cfg=this.s.cfg;if(++this.n%6===0)this.port.postMessage(this.s.snap(this.n%54===0));return true}});
registerProcessor('ears',class extends AudioWorkletProcessor{constructor(){super();this.p=new C.Ears(sampleRate);this.i=[]}
process(i,o){const[L,R]=o[0];for(let k=0;k<C.SOUNDS;k++)this.i[k]=i[k][0]||none;Object.assign(this.p,car.road);if(car.cfg)this.p.run(this.i,L,R,o[1][0],L.length,car.s,car.v,car.cfg,o[2][0]);return true}})`;
}
export const curveSource = () => `const C=(${EngineCore.toString()})();onmessage=e=>{const{cfg,list}=e.data;for(const[i,r]of list)postMessage([i,C.point(cfg,r)])}`;
/* keeps the last seconds of the sound: input 0 is what is heard, the others are the sounds of the vehicle. It is only there while somebody has asked for it (host.js, record) */
export const tapeSource = () => `const Tape=${Tape.toString()};registerProcessor('tape',class extends AudioWorkletProcessor{constructor(o){super();const{seconds,sounds}=o.processorOptions;this.t=new Tape(sampleRate,seconds,sounds);this.on=true;
this.port.onmessage=e=>{if(e.data==='stop')this.on=false;else{const c=this.t.cut();this.port.postMessage(c,c.sides.map(x=>x.buffer))}}}
process(i){this.t.run(i[0],i.slice(1).map(x=>x[0]),128);return this.on}})`;
