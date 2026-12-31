/* The lines of the start screen: a vehicle, from the sharp edges of its own model (dev/lines.mjs), driving along a road, seen by one camera after another (shots.js): first calmly, then on the move, then a punch. After that its lines fly apart and those of another vehicle come together. In the end the camera swings to where that of the page 觀賞 stands, so that they lie exactly on the picture that follows.
   Runs as a worker, away from the page, which stands still now and then while the 3D view is made ready; without workers index.js calls it.
   It is told: { cv, calm }; { size: [w, h, pixels per point] }; { zone: { x, y, w, h } }: the part of the screen where the vehicle belongs; { car }: the lines of the vehicle that comes next (as soon as this one has been shown for long enough; at once if there is none); { free }: the change may begin (asks); { stay }: no other one from now on; { road }: what lies along the road, from the place (outline); { p }: how far everything is, 0 to 1; { end: { M, eye, s, road } }: the true camera, metres past the listener; the lines turn dark, because all around them turns white.
   Answers { asks } when it is time for the next vehicle: the page then lets all else rest, so that the picture does not stand still just when there is no vehicle in it; { out } when the vehicle begins to come apart, { in } when the lines of the next one set out, { whole } when it stands, { stays } once the one that is to stay stands, { locked } when all has come to rest at the true camera */
import { SHOTS, between, camera, matrix, parts } from './shots.js';
/* the colours by night, and on white: 0 cyan, 1 pink, 2 white, 3 amber, 4 lamps */
const NIGHT = [[25, 227, 255], [255, 46, 136], [234, 252, 255], [255, 214, 74], [255, 240, 214]], DAY = [[10, 112, 150], [120, 160, 184], [90, 130, 150], [120, 160, 184], [90, 130, 150]], colours = e => NIGHT.map((c, i) => c.map((x, j) => Math.round(x + (DAY[i][j] - x) * e)).join());
const ROAD = { solid: [1.93], dashed: [-1.825, -5.475], centre: [-9.05], rails: [[-10.6, .9], [5.6, .75]], lamps: { every: 50, first: 20, at: -10.9, high: 12.3, arm: 2.75 } };
const BARE = { solid: [], dashed: [], centre: [], rails: [] };      // a road need not have all of these; and what the device has kept from an older version may lack some
const DOTS = 2.1e6;      // so many at most are painted, as many as a screen of 1920 by 1080 has: on a large window with fine dots every picture would take three times as long, and a line looks the same
const LAST = 640, OUT = 620, IN = 980, FLASH = 200, WHIP = 140, OFF = 300;      // ms: from the tap to the picture, coming apart, coming together, the light when it stands, half of a whip pan, how long a camera that has waited needs to get going
const SLOW = 90, ACTS = ['calm', 'move', 'punch'], TURN = 30;      // SLOW: ms between two pictures from which on they are few. The kinds of shots that each vehicle is seen in, one after the other; a cut that turns less than so many degrees around it looks like a mistake
const NONE = { L: 4.4, T: 1.3, axle: 1.25, R: .33, box: { lo: [-2.2, 0, -.9], hi: [2.2, 1.3, .9] } };
const hold = x => x < 0 ? 0 : x > 1 ? 1 : x;

/* A vehicle as it comes from the file: whole numbers, nine for each line (two points in tenths of a millimetre, the direction in which that spot faces, ten thousand long). The first nine say: how many lines the body, the front and the rear wheel have; x of the axle and radius of both wheels.
   For the flight every line gets a way of its own (way), a direction to tumble in (tum) and its turn (when) */
function vehicle(D) {
  const n = D[0] + D[1] + D[2], E = D.subarray(9, 9 + n * 9), A = new Float32Array(n * 4), B = new Uint8Array(n), way = new Float32Array(n * 3), tum = new Float32Array(n * 3), when = new Float32Array(n), lo = [9, 0, 9], hi = [-9, 0, -9];
  for (let i = 0; i < n; i++) {
    const j = i * 9, a = Math.random() * 6.283, h = Math.random() * 2 - 1, q = Math.sqrt(1 - h * h), v = [E[j + 3] - E[j], E[j + 4] - E[j + 1], E[j + 5] - E[j + 2]].map(x => x / 2e4), l = Math.hypot(...v), t = [Math.cos(a) * q, h, Math.sin(a) * q], m = [0, 1, 2].map(k => (E[j + k] + E[j + 3 + k]) / 2e4), far = Math.hypot(m[0], m[1] - .6, m[2]) || 1;
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], E[j + k] / 1e4); hi[k] = Math.max(hi[k], E[j + k] / 1e4); way[j / 3 + k] = (m[k] - (k === 1 ? .6 : 0)) / far * 1.5 + t[k]; tum[j / 3 + k] = t[(k + 1) % 3] * l; } way[j / 3 + 1] = Math.abs(way[j / 3 + 1]) * .8; when[i] = (i >= D[0] ? 0 : l > .12 ? .16 : .42) + Math.random() * .26;
  }
  return { E, n, A, B, way, tum, when, wheels: [[D[0], D[0] + D[1], D[3] / 1e4, D[4] / 1e4], [D[0] + D[1], n, D[5] / 1e4, D[6] / 1e4]], L: hi[0] - lo[0], T: hi[1], box: { lo, hi } };
}

export function neon(me) {
  let [CY, PK, WHITE, AMBER, LAMP] = colours(0), day = 0, cv, g, W = 1, H = 1, k = 1, zone = null, room = null, road = ROAD, calm = false, live = true, p = 0, goal = 0, s = 0, last = 0, tear = 900, way = 1, halo = null;
  let car = null, next = null, stay = false, leave = 0, lag = 16, drawn = 0, state = 'none', since = 0, shot = null, side = 1, count = 0, glow1 = 0, fx = {}, fling = 0;      // leave: 1 asked whether the change may begin, 2 it may. lag: ms from one picture to the next, of late; drawn: how many there were. state of the vehicle: none, out, in, whole. side: from which it is seen. count: its shots so far. fx: what the present shot asks for (shots.js). fling: how far a whip pan has thrown the picture
  let to = null, end = 0, swing = null, s0 = 0, s1 = 0, C = null, M = Array(16).fill(0), eye = [0, 0, 0];
  const say = m => me.postMessage(m), tick = f => self.requestAnimationFrame ? requestAnimationFrame(f) : setTimeout(() => f(performance.now()), 16), P = [0, 0, 0, 0], rail = () => road.rails?.find(([z]) => z > 4 && z < 9)?.[0], scene = (name, rear) => { const q = car ? { ...car, axle: car.wheels[rear ? 1 : 0][2], R: car.wheels[0][3] } : NONE; return { ...q, B: q.box.hi[2], s: SHOTS[name].side || side, wide: zone.w > zone.h, rail: rail() }; };
  me.onmessage = ({ data: d }) => {
    if (d.cv) { cv = d.cv; g = cv.getContext('2d'); calm = d.calm; tick(draw); } if (d.size) { [W, H, k] = d.size; k = Math.min(k, Math.sqrt(DOTS / (W * H))); cv.width = W * k; cv.height = H * k; halo = null; } if (d.zone) { room = d.zone; zone ||= { ...room }; }
    if (d.road) road = { ...BARE, ...d.road }; if (d.p !== undefined) goal = d.p; if (d.car && !stay) next = vehicle(d.car); if (d.free && leave) leave = 2; if (d.stay && !stay) { stay = true; if (state === 'whole') next = null; if (state === 'whole' || state === 'none' && !next) say({ stays: true }); } if (d.end) to ||= d.end; if (d.stop) live = false;
  };
  /* the next shot. Those of a kind come in turn, shuffled like cards, and none that would look nearly the same way as the one before. After a move the camera is flung over to it */
  const cards = {}, bearing = eye => Math.hypot(eye[0], eye[2]) < eye[1] * .2 ? null : Math.atan2(eye[2], eye[0]) * 180 / Math.PI, apart = (a, b) => a === null || b === null || Math.abs(((a - b) % 360 + 540) % 360 - 180) >= TURN;
  function deal(kind) {
    const all = Object.keys(SHOTS).filter(n => SHOTS[n].kind === kind), was = C && shot && bearing(C.eye), rear = Math.random() < .5; cards[kind] ||= { left: [], last: '' }; const q = cards[kind];
    for (const again of [false, true]) {
      if (again || !q.left.length) q.left = all.map(n => [Math.random() + (n === q.last ? 1 : 0), n]).sort((a, b) => a[0] - b[0]).map(l => l[1]);
      for (const n of q.left) for (const r of [rear, !rear]) { const c = scene(n, r), it = SHOTS[n]; if (it.side && it.side !== side || it.need && !it.need(c) || C && shot && !apart(was, bearing(it.go(0, c).eye))) continue; q.left = q.left.filter(x => x !== n); q.last = n; return [n, r]; }
    }
    return [all[0], rear];
  }
  function cut(t) { const flung = !!fling, [name, rear] = calm ? ['nose', false] : car ? deal(ACTS[count % ACTS.length]) : ['chase', false]; shot = { name, rear, at: t, flung }; count++; if (car && count > 1 && !flung) tear = t; }
  /* the next vehicle sets out: it comes together in its first shot, which waits for it */
  function arrive(t) { car = next; next = null; leave = 0; side = Math.random() < .5 ? 1 : -1; count = 0; fling = 0; cut(t); shot.waits = !calm; }
  /* the vehicle: whole, coming apart, coming together */
  function turnOf(t) {
    const been = t - since, go = (n, m) => { state = n; since = t; if (m) say({ [m]: true }); }, fast = stay ? 2 : 1, over = shot && t - shot.at > SHOTS[shot.name].ms, swap = () => { arrive(t); say({ out: true }); go('in', 'in'); glow1 = t; go('whole', 'whole'); if (stay) say({ stays: true }); };      // swap: from one to the other without a flight, where pictures are few: what is seen in between would stay for too long
    if (state === 'none') { if (next && drawn > 2) { if (lag > SLOW && !calm) swap(); else { arrive(t); go('in', 'in'); } } }
    else if (state === 'in') { shot.at = t; if (been * fast > IN) { glow1 = t; go('whole', 'whole'); if (stay) say({ stays: true }); } }
    else if (state === 'out') { if (been * fast > OUT) { if (lag > SLOW) swap(); else { arrive(t); go('in', 'in'); } } }
    else if (over && leaves()) { if (!leave) { leave = 1; say({ asks: true }); } else if (leave === 2) { if (calm) { arrive(t); say({ out: true }); go('in', 'in'); } else if (lag > SLOW) swap(); else go('out', 'out'); } }
    if (!shot || over && !stay && state === 'whole' && !leaves()) cut(t);
  }
  const leaves = () => next && !stay && count >= ACTS.length && !fling;
  /* where the present shot is. One that has waited sets off gently, one that is held after its end hardly moves any more.  A whip pan: at the end of a move the picture is thrown out to one side, and that of the next shot comes in from the other */
  function look(t, dt) {
    const it = SHOTS[shot.name], c = scene(shot.name, shot.rear), at = t - shot.at, u = (shot.waits ? at < OFF ? at * at / 2 / OFF : at - OFF / 2 : at) / it.ms; fx = it.go(calm ? .9 : u > 1 ? 1.35 - .35 * Math.exp((1 - u) / .35) : u, c); if (calm || stay) fx = { ...fx, trail: 0, tails: calm ? 0 : fx.tails };
    const out = hold((at - it.ms) / WHIP + 1), into = shot.flung ? hold(1 - at / WHIP) : 0; if (stay) fling *= Math.exp(-dt * 25); else fling = calm || state !== 'whole' ? 0 : into ? c.s * into * into : it.kind === 'move' && out && !leaves() ? -c.s * out * out : 0;
    if (fling && !stay) fx = { ...fx, trail: Math.max(.75, fx.trail || 0) }; const C = camera(fx, c.box, zone, W, H); C.n[2] += 2.2 * fling; return C;
  }

  const clip = (x, y, z) => { for (let i = 0; i < 4; i++) P[i] = M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i]; return P; }, X = (x, w) => (x / w * .5 + .5) * W, Y = (y, w) => (.5 - y / w * .5) * H, NEAR = .25;
  function seg(x, y, z, u, v, w) { let [a, b, , c] = clip(x, y, z), [d, e, , f] = clip(u, v, w); if (c < NEAR && f < NEAR) return; if (c < NEAR) { const t = (NEAR - c) / (f - c); a += (d - a) * t; b += (e - b) * t; c = NEAR; } else if (f < NEAR) { const t = (NEAR - f) / (c - f); d += (a - d) * t; e += (b - e) * t; f = NEAR; } g.moveTo(X(a, c), Y(b, c)); g.lineTo(X(d, f), Y(e, f)); }
  const ink = (c, a, w, f) => { g.beginPath(); f(); g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = w; g.stroke(); }, glow = (c, a, w, f) => { ink(c, a * .16, w * 6, f); ink(c, a, w, f); };
  /* the light over the horizon: painted once, then laid where the horizon is */
  function dawn() {
    if (day > 0) return; if (!halo) { halo = self.OffscreenCanvas ? new OffscreenCanvas(256, 128) : document.createElement('canvas'); halo.width = 256; halo.height = 128; const c = halo.getContext('2d'); for (const [w, h, col, a] of [[128, 60, '31,92,255', .34], [92, 30, '255,46,136', .5]]) { c.save(); c.translate(128, 64); c.scale(w, h); const r = c.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, `rgba(${col},${a})`); r.addColorStop(1, `rgba(${col},0)`); c.fillStyle = r; c.fillRect(-1, -1, 2, 2); c.restore(); } }
    const f = C.f, l = Math.hypot(f[0], f[2]); if (l < .3) return; const d = [f[0] / l, 0, f[2] / l], w = d[0] * f[0] + d[2] * f[2], y = (.5 - (C.n[1] * (d[0] * C.u[0] + d[2] * C.u[2]) / w + C.n[3]) * .5) * H; if (y > -H * .3 && y < H * 1.3) g.drawImage(halo, -W * .35, y - H * .26, W * 1.7, H * .52);
  }
  function ground() {
    const at = (step, first) => ((first - s) % step + step) % step, B = -30, q = way;
    /* the land, fading into the distance */
    for (const [a, b, o] of [[-30, 24, .3], [24, 60, .16], [60, 130, .08]]) ink(CY, o * q, 1, () => { for (let x = at(5, 0) - 35; x < b; x += 5) if (x >= a) seg(x, 0, -9, x, 0, 5.6); }), ink(PK, o * .9 * q, 1, () => { for (let x = at(5, 0) - 35; x < b; x += 5) if (x >= a) { seg(x, 0, 5.6, x, 0, 40); seg(x, 0, -13, x, 0, -46); } for (const z of [9, 14, 20, 28, 40, -16, -22, -30, -46]) seg(a, 0, z, b, 0, z); });
    glow(WHITE, .85 * q, 1.6, () => { for (const z of road.solid) seg(B, 0, z, 260, 0, z); }); glow(CY, .8 * q, 1.5, () => { for (let x = at(10, 3) - 40; x < 160; x += 10) for (const z of road.dashed) seg(x, 0, z, x + 4, 0, z); }); glow(AMBER, .75 * q, 1.5, () => { for (const z of road.centre) seg(B, 0, z, 260, 0, z); });
    glow(PK, .8 * q, 1.4, () => { for (const [z, y] of road.rails) seg(B, y, z, 260, y, z); }); ink(PK, .35 * q, 1, () => { for (let x = at(4, 0) - 32; x < 90; x += 4) for (const [z, y] of road.rails) seg(x, 0, z, x, y, z); });
    /* glints lying on the road, left behind as it goes */
    for (const [a, b, o] of [[-5, 9, .42], [-16, -5, .2], [9, 30, .2]]) ink(CY, o * q, 1.2, () => { for (let i = Math.ceil((s + a) / .7); i * .7 < s + b; i++) { const h = Math.sin(i * 12.9898) * 43758.5453, r = h - Math.floor(h), x = i * .7 - s; seg(x, 0, r * 13.6 - 8.4, x + .7 + r * 1.6, 0, r * 13.6 - 8.4); } });
    const L = road.lamps; if (L) for (let x = at(L.every, L.first) - L.every + 7 * L.every; x > B; x -= L.every) { const o = q * Math.max(.12, 1 - Math.abs(x) / 330); glow(CY, o * .7, 1.3, () => { seg(x, .9, L.at, x, L.high, L.at); for (const i of [-1, 1]) seg(x, L.high, L.at, x, L.high + .2, L.at + i * L.arm); }); glow(LAMP, o, 2.6, () => { for (const i of [-1, 1]) seg(x, L.high + .2, L.at + i * (L.arm - .35), x, L.high + .2, L.at + i * (L.arm + .35)); }); }
  }
  /* the light of the tail lamps, drawn out behind the vehicle as on a long exposure */
  function lights(t) {
    const a = (fx.tails || 0) * hold((t - since) / 500); if (a < .02 || state !== 'whole') return; const { lo, hi } = car.box, y = .56 * car.T, z = hi[2] > .5 ? [-.74 * hi[2], .74 * hi[2]] : [0];
    for (const [m, n, o] of [[0, 1.2, .8], [1.2, 3, .42], [3, 7, .18]]) glow(PK, o * a, 2.2, () => { for (const q of z) for (const h of [0, .09]) seg(lo[0] - m * car.L, y + h, q, lo[0] - n * car.L, y + h, q); });
  }
  /* the vehicle. Classes: 1 looks away, 2 far, 3 near, 5 under the gleam that runs along it, 10 to 14 on the wing, ever fainter */
  function body(t) {
    if (!car) return; const { E, n, A, B, way: go, tum, when, wheels } = car, close = Math.hypot(...eye) + .3, run = car.L * (.62 - (t / 1000 % 2.6) / 1.5 * 1.3), out = state === 'out' ? (t - since) * (stay ? 2 : 1) / OUT : 0, come = state === 'in' && !calm ? (t - since) * (stay ? 2 : 1) / IN : 1, fly = out > 0 || come < 1;
    for (let w = 0, i = 0; w < 3; w++) {
      const [, stop, ax, R] = w ? wheels[w - 1] : [0, wheels[0][0]], a = w ? s / R * .16 : 0, c = Math.cos(a), q = Math.sin(a);
      for (; i < stop; i++) {
        const j = i * 9; let x = E[j] / 1e4, y = E[j + 1] / 1e4, z = E[j + 2] / 1e4, u = E[j + 3] / 1e4, v = E[j + 4] / 1e4, o = E[j + 5] / 1e4;
        if (w) { let m = x - ax, h = y - R; x = ax + m * c + h * q; y = R - m * q + h * c; m = u - ax; h = v - R; u = ax + m * c + h * q; v = R - m * q + h * c; } let k = 0;
        if (fly) {
          const e = out > 0 ? hold((out - when[i] * .5) / .62) : 1 - hold((come - when[i]) / .32); if (e >= 1) { B[i] = 0; continue; }
          if (e > 0) { const f = out > 0 ? e * e * 4.2 : e * e * 3.2, b = i * 3, r = e * 5, cr = Math.cos(r), sr = Math.sin(r), mx = (x + u) / 2 + go[b] * f, my = (y + v) / 2 + go[b + 1] * f, mz = (z + o) / 2 + go[b + 2] * f, dx = (u - x) / 2 * cr + tum[b] * sr, dy = (v - y) / 2 * cr + tum[b + 1] * sr, dz = (o - z) / 2 * cr + tum[b + 2] * sr; x = mx - dx; y = my - dy; z = mz - dz; u = mx + dx; v = my + dy; o = mz + dz; k = 10 + Math.min(4, e * 5 | 0); }
        }
        let r = clip(x, y, z); const d = r[3]; if (d < NEAR) { B[i] = 0; continue; } A[i * 4] = X(r[0], d); A[i * 4 + 1] = Y(r[1], d); r = clip(u, v, o); if (r[3] < NEAR) { B[i] = 0; continue; } A[i * 4 + 2] = X(r[0], r[3]); A[i * 4 + 3] = Y(r[1], r[3]);
        B[i] = k || (E[j + 6] * (eye[0] - x) + E[j + 7] * (eye[1] - y) + E[j + 8] * (eye[2] - z) < 0 && !w || w && z * eye[2] < 0 && Math.abs(z) > .3 ? 1 : Math.abs((x + u) / 2 - run) < .1 ? 5 : d < close ? 3 : 2);
      }
    }
    const set = (v, col, a, w) => { g.beginPath(); let any = 0; for (let i = 0; i < n; i++) if (B[i] === v) { g.moveTo(A[i * 4], A[i * 4 + 1]); g.lineTo(A[i * 4 + 2], A[i * 4 + 3]); any = 1; } if (!any) return; g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = w; g.stroke(); }, f = hold(1 - (t - glow1) / FLASH) * (day ? 0 : 1), one = calm && state === 'in' ? hold(.3 + (t - since) / 500) : 1;
    set(1, CY, .07 * one, 1); set(2, CY, .5 * one, 1); set(3, CY, .13 * one, 4); set(3, f ? WHITE : CY, .85 * one, 1.1 + f); if (f) { set(3, WHITE, .3 * f, 7); set(2, WHITE, .5 * f, 2); } set(5, WHITE, .95 * one, 1.4); for (let i = 0; i < 5; i++) set(10 + i, i < 2 ? WHITE : CY, .8 - i * .15, i < 1 ? 1.5 : 1.1);
  }
  function draw(t) {
    if (!live) return; tick(draw); if (t - last < 12) return; const dt = Math.min(.05, (t - (last || t)) / 1000); if (last) lag += (t - last - lag) * (t - last > SLOW ? .5 : .1); last = t; drawn++; if (!g || !zone) return; p += (goal - p) * Math.min(1, dt * 6); turnOf(t);
    if (to && !end && (state === 'whole' || state === 'none' || calm)) { end = t; swing = between(C, parts(to)); const at = (to.s % 50 + 50) % 50; s0 = s; s1 = Math.ceil((s + 12 - at) / 50) * 50 + at; }
    if (end) { const u = calm ? 1 : hold((t - end) / LAST), e = u * u * (3 - 2 * u); s = s0 + (s1 - s0) * e; way = to.road ? 1 : 1 - e; C = swing(e); day = hold(u / .4); [CY, PK, WHITE, AMBER, LAMP] = colours(day); }
    else { if (!calm) s += dt * (19 + 14 * p); for (const q in zone) zone[q] += (room[q] - zone[q]) * (calm ? 1 : Math.min(1, dt * 5)); C = look(t, dt); }
    /* kept: how much of the picture before stays. What lies on top of itself then must be weaker, or all turns white */
    M = matrix(C); eye = C.eye; g.setTransform(k, 0, 0, k, 0, 0); let kept = end ? 0 : Math.pow(fx.trail || 0, dt * 60); if (kept > .02) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${1 - kept})`; g.fillRect(0, 0, W, H); } else { kept = 0; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); }
    g.globalCompositeOperation = day > .3 ? 'source-over' : 'lighter'; g.lineCap = 'round'; g.globalAlpha = 1 - kept; dawn(); g.globalAlpha = 1 - .55 * kept; ground(); if (!end) lights(t); body(t); g.globalAlpha = 1;
    /* where one shot follows another, and now and then, the picture tears: strips of it once more, out of place */
    if (!calm && !kept && (t > tear || end && day < .5)) { if (t > tear + 130) tear = t + 2200 + Math.random() * 3000; g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 5; i++) { const y = Math.random() * H * k | 0, h = (3 + Math.random() * 26) * k | 0; g.drawImage(cv, 0, y, W * k, h, (Math.random() - .5) * 60 * k, y, W * k, h); } }
    if (end && t - end > (calm ? 0 : LAST + 20)) { say({ locked: true }); live = false; }
  }
}
if (typeof document === 'undefined') neon(self);
