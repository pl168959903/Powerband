// revving: same engine, held at a speed, with sources switched off one at a time
const {C,P,fs,render,wav}=require('./chain.js');const [,,id,...W]=process.argv;const p=P.find(z=>z.id===id);
const V={all:{},noAir:{vAir:0},noVary:{vary:0},noAirVary:{vAir:0,vary:0},noIn:{vIn:0}};
for(const [f,thr] of [[.35,.12],[.6,.25],[.6,1],[.85,1]])for(const k of W){let sd=3;Math.random=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};const r=render(JSON.parse(JSON.stringify(p.cfg)),{sec:1.5,f,thr,seat:'out',warm:200,ctl:{pops:.4,vol:.7,...V[k]}});wav(`rv_${id}_${f}_${thr}_${k}.wav`,[r.Y[0]]);console.log(id,f,thr,k,r.rpm.toFixed(0))}
