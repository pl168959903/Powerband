/* The programs of the other threads, as text. The engine is one self-contained function, so its own source is all they need. */
import EngineCore from '../sim/core.js';

export function workletSource() {
  return `const C=(${EngineCore.toString()})(),car={s:0,v:0,big:true,road:{on:false,d:5,hold:false}},none=new Float32Array(4096);registerProcessor('engine',class extends AudioWorkletProcessor{
constructor(o){super();const p=o.processorOptions;this.s=new C.Sim(sampleRate);this.s.adopt(p.carry);this.s.configure(p.cfg);Object.assign(this.s.ctl,p.ctl);this.n=0;
this.port.onmessage=e=>{const d=e.data,s=this.s;if(d.ctl)Object.assign(s.ctl,d.ctl);if(d.cfg)s.configure(d.cfg);if(d.crank)s.crank();if(d.park)s.v=s.s=0;if(d.run)s.launch(...d.run);if(d.road)Object.assign(car.road,d.road)}}
process(i,o){this.s.render(o[0][0],o[1][0],o[0][0].length,o[2][0],o[3][0],o[4][0]);car.s=this.s.s;car.v=this.s.v;car.big=this.s.cfg.mass>=400;if(++this.n%6===0)this.port.postMessage(this.s.snap(this.n%54===0));return true}});
registerProcessor('pass',class extends AudioWorkletProcessor{constructor(){super();this.p=new C.Pass(sampleRate)}
process(i,o){const[L,R]=o[0];Object.assign(this.p,car.road);this.p.run(i[0][0]||none,i[1][0]||none,L,R,L.length,car.s,car.v,car.big);return true}})`;
}
export const curveSource = () => `const C=(${EngineCore.toString()})();onmessage=e=>{const{cfg,list}=e.data;for(const[i,r]of list)postMessage([i,C.point(cfg,r)])}`;
