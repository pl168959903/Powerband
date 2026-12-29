/* node dev/ears.mjs   checks the way from the vehicle to the two ears (Ears in src/sim/core.js) by calculation, without a browser, in a few seconds:
   - at the roadside the sound goes from left to right with the vehicle, and its pitch follows Doppler's rule   - around the vehicle the tailpipes are loudest behind it, and what stands on the left is heard on the left
   - when the camera is flung about, the pitch does not bend and nothing clicks: 5 cents are just about audible   - a new distance from the road does not click either
   How loud and how clean each vehicle is on the way around it is measured by ./snd in powerband-cars/tools */
import { Core as C } from '../src/sim/core.js';
const F = 48000, Z = 128, bad = [], cfg = (mass, ahead) => ({ mass, ahead, layout: 'I', cyl: [{ b: 0 }, { b: 0 }] }), CAR = cfg(1400), BIKE = cfg(200), MID = cfg(1400, -.7), dB = x => 10 * Math.log10(x + 1e-20), f32 = () => new Float32Array(Z);
/* the ear a radians around the vehicle and b up, looking at it */
const spot = (a, r = 5.2, b = .17) => ({ x: -Math.cos(a) * Math.cos(b) * r, y: .55 + Math.sin(b) * r, z: Math.sin(a) * Math.cos(b) * r, rx: Math.sin(a), rz: Math.cos(a) });
/* sec seconds: the source k (0 tailpipe, 2 intake, 3 block) gives out sig(time). at(ears, time) moves things about, and may return where the vehicle is and how fast. The answer: left and right */
function play(by, c, k, sec, sig, at) { const E = new C.Ears(F), n = Math.round(sec * F / Z), out = [new Float32Array(n * Z), new Float32Array(n * Z)]; Object.assign(E, { by, key: 1 }); for (let i = 0; i < n; i++) { const t = i * Z / F, I = [0, 1, 2, 3, 4].map(f32), L = f32(), R = f32(), [s, v] = at(E, t) || [0, 0]; for (let j = 0; j < Z; j++) I[k][j] = sig(t + j / F); E.run(I, L, R, f32(), Z, s, v, c); out[0].set(L, i * Z); out[1].set(R, i * Z); } return out; }
let seed = 3; const noise = () => { seed = seed * 16807 % 2147483647; return seed / 1073741823.5 - 1; }, power = (x, a, b) => { let e = 0; for (let i = Math.round(a * F); i < b * F; i++) e += x[i] ** 2; return dB(e / (b - a) / F); };
/* how far the pitch of a tone of f0 strays, in cents, and its loudness, every 10 ms */
const track = (x, f0) => { const o = []; let was = null; for (let i = 0; i + 960 <= x.length; i += 480) { let re = 0, im = 0; for (let j = 0; j < 960; j++) { const w = .5 - .5 * Math.cos(2 * Math.PI * j / 960), p = 2 * Math.PI * f0 * (i + j) / F; re += w * x[i + j] * Math.cos(p); im -= w * x[i + j] * Math.sin(p); } const ph = Math.atan2(im, re); if (was !== null) { let d = ph - was; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); o.push([(i + 240) / F, 1200 * Math.log2(1 + d / 2 / Math.PI / .01 / f0)]); } was = ph; } return o; };
/* a click: a jump that a tone of this pitch cannot make, as a share of the loudest moment */
const clicks = (x, f0, a) => { let m = 0; for (let i = Math.round(a * F); i < x.length - 1; i++) m = Math.max(m, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return m / p - (2 * Math.PI * f0 / F) ** 2; };

for (const [name, c] of [['汽車', CAR], ['重機', BIKE]]) for (const d of [2, 5, 30]) {
  const v = 30, ear = { x: 0, y: 1.6, z: d, rx: 1, rz: 0 }, go = (E, t) => { E.ear = ear; return [(t - 2) * v, v]; }, who = `路邊 ${d} 公尺，${name}`, [L, R] = play('road', c, 0, 4, noise, go), l = power(L, 0, 1.8) - power(R, 0, 1.8), r = power(R, 2.4, 4) - power(L, 2.4, 4); if (l < 1 || r < 1) bad.push(`${who}：聲音沒有從左到右，過線前左耳大聲 ${l.toFixed(1)} dB、過線後右耳大聲 ${r.toFixed(1)} dB`);
  const [T] = play('road', c, 0, 4, t => Math.sin(880 * Math.PI * t), go), P = track(T, 440); for (const [from, to] of [[.6, 1], [3.2, 3.8]]) { const l = P.filter(q => q[0] > from && q[0] < to), off = Math.max(...l.map(([t, x]) => Math.abs(x - 1200 * Math.log2(C.pitch((t - 2) * v + (c.mass > 400 ? -2.2 : -.7), v, Math.hypot(d, 1.3)))))); if (off > 6) bad.push(`${who}：音高和都卜勒的公式差 ${off.toFixed(1)} 音分`); }
}
const D = Math.PI / 180, ears = (c, k, a) => { const [L, R] = play('out', c, k, .5, noise, E => { E.ear = spot(a * D, c.mass > 400 ? 5.2 : 3.8); }); return [power(L, .3, .5), power(R, .3, .5)]; }, sum = p => dB((10 ** (p[0] / 10) + 10 ** (p[1] / 10)) / 2);
for (const [name, c] of [['汽車', CAR], ['重機', BIKE], ['中置引擎', MID]]) {
  const back = [0, 90, 180, 270].map(a => sum(ears(c, 0, a))), front = [0, 180].map(a => sum(ears(c, 3, a))); if (!(back[0] > back[1] + 2 && back[1] > back[2] + 1 && back[3] > back[2] + 1)) bad.push(`繞車，${name}：排氣沒有在車尾最大聲 ${back.map(x => x.toFixed(1)).join(' ')}`); if (front[1] - front[0] < back[1] - back[0] + 3) bad.push(`繞車，${name}：繞到車頭時引擎沒有比排氣明顯`);
  for (const [k, what, side] of [[0, '排氣', 1], [3, '引擎', c.ahead < 0 ? 1 : -1]]) for (const [a, s] of [[90, 1], [270, -1]]) { const [l, r] = ears(c, k, a); if ((l - r) * s * side < .1) bad.push(`繞車，${name}：在 ${a} 度聽，${what}的左右相反（左 ${l.toFixed(1)}、右 ${r.toFixed(1)}）`); }
}
let worst = 0; for (const [how, T] of [['半秒轉半圈', .5], ['0.2 秒轉半圈', .2], ['直接跳過去', 0]]) for (const [k, what] of [[0, '排氣'], [2, '進氣']]) for (const f0 of [110, 440]) {
  const X = play('out', CAR, k, 3.2, t => Math.sin(2 * Math.PI * f0 * t), (E, t) => { if (Math.round(t * F / Z) % 6 === 0) E.ear = spot(.3 + Math.PI * (t < 1 ? 0 : T ? Math.min(1, (t - 1) / T) : 1)); });
  for (const x of X) { const m = Math.max(...track(x, f0).filter(q => q[0] > .7 && q[0] < 1.15 + T).map(q => Math.abs(q[1]))), c = clicks(x, f0, .7); worst = Math.max(worst, T ? m : 0); if (m > (T ? 5 : 12)) bad.push(`${how}：${what} ${f0} Hz 的音高偏了 ${m.toFixed(1)} 音分`); if (c > .002) bad.push(`${how}：${what} ${f0} Hz 有爆音（${c.toFixed(4)}）`); }
}
/* at rest again, the travel time is brought up to date: the loudness of a sound of many notes stays the same meanwhile */
{ const P = play('out', CAR, 0, 3.2, noise, (E, t) => { E.ear = spot(t < 1 ? .3 : 3.4); }); for (const x of P) { const l = []; for (let t = 1.3; t < 3.1; t += .1) l.push(power(x, t, t + .1)); const m = Math.max(...l) - Math.min(...l); if (m > 1.5) bad.push(`鏡頭停下來後，聲音忽大忽小 ${m.toFixed(1)} dB`); } }
{ const [x] = play('road', CAR, 0, 2, t => Math.sin(400 * Math.PI * t), (E, t) => { E.ear = { x: 0, y: 1.6, z: t < 1 ? 5 : Math.min(30, 6 + Math.floor((t - 1) * 30)), rx: 1, rz: 0 }; }), c = clicks(x, 200, .7); if (c > .002) bad.push(`拉動離路邊的距離時有爆音（${c.toFixed(4)}）`); }
console.log(bad.length ? `耳朵有 ${bad.length} 個問題\n` + bad.slice(0, 30).join('\n') : `耳朵檢查通過：路邊由左到右、繞車的方向和大小都對，快速轉動時音高最多偏 ${worst.toFixed(1)} 音分（${(performance.now() / 1e3).toFixed(0)} 秒）`); process.exit(bad.length ? 1 : 0);
