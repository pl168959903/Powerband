/* The lines of the start screen: the vehicle, from the sharp edges of its own model (io/lines.js), on a road. In the end the camera swings to where that of the page 觀賞 stands, so that they lie exactly on the picture that follows.
   Runs as a worker, away from the page, which stands still now and then while the 3D view is made ready; without workers index.js calls it.
   It is told: { cv, calm }; { size: [w, h, pixels per point] }; { M, eye }: the camera (16 numbers from metres to the middle of the screen, -1 to 1, and where it stands); { lines, car }; { road }: what lies along the road, from the place (outline); { p }: how far everything is, 0 to 1; { end: { M, eye, s, road } }: the true camera, metres past the listener; the lines turn dark, because all around them turns white.  Answers { locked } when the lines have come to rest there */
/* the colours by night, and on white: 0 cyan, 1 pink, 2 white, 3 amber, 4 lamps */
const NIGHT = [[25, 227, 255], [255, 46, 136], [234, 252, 255], [255, 214, 74], [255, 240, 214]], DAY = [[10, 112, 150], [120, 160, 184], [90, 130, 150], [120, 160, 184], [90, 130, 150]], colours = e => NIGHT.map((c, i) => c.map((x, j) => Math.round(x + (DAY[i][j] - x) * e)).join());
const ROAD = { solid: [1.93], dashed: [-1.825, -5.475], centre: [-9.05], rails: [[-10.6, .9], [5.6, .75]], lamps: { every: 50, first: 20, at: -10.9, high: 12.3, arm: 2.75 } };
const START = { M: [.488803, .181863, .949388, .94935, 0, .981678, -.169189, -.169182, 1.752532, -.050724, -.264796, -.264786, .04888, -.47027, 5.209517, 5.329306], eye: [-4.973, 1.47, 1.359] };

const LAST = 640;      // ms from full bars to the picture

export function neon(me) {
  let [CY, PK, WHITE, AMBER, LAMP] = colours(0), day = 0;
  let cv, g, W = 1, H = 1, k = 1, M = START.M, aim = M, eye = START.eye, road = ROAD, E = null, goal = 0, p = 0, car = 0, want = 0, calm = false, s = 0, end = 0, from = null, to = null, swing = null, s0 = 0, s1 = 0, y0 = 0, yaw = 0, last = 0, tear = 900, live = true, way = 1;
  const next = f => self.requestAnimationFrame ? requestAnimationFrame(f) : setTimeout(() => f(performance.now()), 16), P = [0, 0, 0, 0];
  me.onmessage = ({ data: d }) => {
    if (d.cv) { cv = d.cv; g = cv.getContext('2d'); calm = d.calm; next(draw); } if (d.size) { [W, H, k] = d.size; cv.width = W * k; cv.height = H * k; }
    if (d.M && !end) { aim = d.M; eye = d.eye; if (!last) M = aim; } if (d.road) road = d.road; if (d.lines) E = d.lines; if (d.car !== undefined) want = d.car ? 1 : 0; if (d.p !== undefined) goal = d.p;
    if (d.end && !end) { end = performance.now(); from = parts({ M, eye }); to = d.end; swing = between(from, parts(to)); const at = (to.s % 50 + 50) % 50; s0 = s; s1 = Math.ceil((s + 12 - at) / 50) * 50 + at; y0 = yaw; } if (d.stop) live = false;
  };
  const clip = (x, y, z) => { for (let i = 0; i < 4; i++) P[i] = M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i]; return P; }, X = (x, w) => (x / w * .5 + .5) * W, Y = (y, w) => (.5 - y / w * .5) * H, NEAR = .25;
  function seg(x, y, z, u, v, w) { let [a, b, , c] = clip(x, y, z), [d, e, , f] = clip(u, v, w); if (c < NEAR && f < NEAR) return; if (c < NEAR) { const t = (NEAR - c) / (f - c); a += (d - a) * t; b += (e - b) * t; c = NEAR; } else if (f < NEAR) { const t = (NEAR - f) / (c - f); d += (a - d) * t; e += (b - e) * t; f = NEAR; } g.moveTo(X(a, c), Y(b, c)); g.lineTo(X(d, f), Y(e, f)); }
  const ink = (c, a, w, f) => { g.beginPath(); f(); g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = w; g.stroke(); }, glow = (c, a, w, f) => { ink(c, a * .16, w * 6, f); ink(c, a, w, f); };
  function ground() {
    const at = (step, first) => ((first - s) % step + step) % step, B = -30, q = way;
    /* the land, fading into the distance */
    for (const [a, b, o] of [[-30, 24, .3], [24, 60, .16], [60, 130, .08]]) ink(CY, o * q, 1, () => { for (let x = at(5, 0) - 35; x < b; x += 5) if (x >= a) seg(x, 0, -9, x, 0, 5.6); }), ink(PK, o * .9 * q, 1, () => { for (let x = at(5, 0) - 35; x < b; x += 5) if (x >= a) { seg(x, 0, 5.6, x, 0, 40); seg(x, 0, -13, x, 0, -46); } for (const z of [9, 14, 20, 28, 40, -16, -22, -30, -46]) seg(a, 0, z, b, 0, z); });
    glow(WHITE, .85 * q, 1.6, () => { for (const z of road.solid) seg(B, 0, z, 260, 0, z); }); glow(CY, .8 * q, 1.5, () => { for (let x = at(10, 3) - 40; x < 160; x += 10) for (const z of road.dashed) seg(x, 0, z, x + 4, 0, z); }); glow(AMBER, .75 * q, 1.5, () => { for (const z of road.centre) seg(B, 0, z, 260, 0, z); });
    glow(PK, .8 * q, 1.4, () => { for (const [z, y] of road.rails) seg(B, y, z, 260, y, z); }); ink(PK, .35 * q, 1, () => { for (let x = at(4, 0) - 32; x < 90; x += 4) for (const [z, y] of road.rails) seg(x, 0, z, x, y, z); });
    const L = road.lamps; if (L) for (let x = at(L.every, L.first) - L.every + 7 * L.every; x > B; x -= L.every) { const o = q * Math.max(.12, 1 - Math.abs(x) / 330); glow(CY, o * .7, 1.3, () => { seg(x, .9, L.at, x, L.high, L.at); for (const i of [-1, 1]) seg(x, L.high, L.at, x, L.high + .2, L.at + i * L.arm); }); glow(LAMP, o, 2.6, () => { for (const i of [-1, 1]) seg(x, L.high + .2, L.at + i * (L.arm - .35), x, L.high + .2, L.at + i * (L.arm + .35)); }); }
  }
  let A = null, B = null;
  function body(t) {
    if (!E || car < .01) return; const n = E.length / 9, c = Math.cos(yaw), q = Math.sin(yaw), close = Math.hypot(...eye) + .8; if (!A || B.length !== n) { A = new Float32Array(n * 4); B = new Uint8Array(n); }
    /* up to the plane at x the vehicle is there, beyond it only a hint; a second, faster gleam runs along it */
    const at = -2.25 + p * 4.5, run = 2.6 - (t / 1000 % 2.4) / 1.5 * 5.2;
    for (let i = 0; i < n; i++) {
      const j = i * 9, x = E[j] / 1e4, z = E[j + 2] / 1e4, u = E[j + 3] / 1e4, w = E[j + 5] / 1e4, m = (x + u) / 2; let r = clip(c * x + q * z, E[j + 1] / 1e4, c * z - q * x); const d = r[3]; A[i * 4] = X(r[0], d); A[i * 4 + 1] = Y(r[1], d); r = clip(c * u + q * w, E[j + 4] / 1e4, c * w - q * u); A[i * 4 + 2] = X(r[0], r[3]); A[i * 4 + 3] = Y(r[1], r[3]);
      const e = E[j + 6], f = E[j + 8], away = (c * e + q * f) * (eye[0] - c * x - q * z) + E[j + 7] * (eye[1] - E[j + 1] / 1e4) + (c * f - q * e) * (eye[2] - c * z + q * x) < 0;
      B[i] = d < NEAR || r[3] < NEAR ? 9 : p < .995 && Math.abs(m - at) < .06 ? 4 : m > at ? 0 : away ? 1 : Math.abs(m - run) < .09 ? 5 : d < close ? 3 : 2;
    }
    const set = (v, col, a, w) => { g.beginPath(); for (let i = 0; i < n; i++) if (B[i] === v) { g.moveTo(A[i * 4], A[i * 4 + 1]); g.lineTo(A[i * 4 + 2], A[i * 4 + 3]); } g.strokeStyle = `rgba(${col},${a * car})`; g.lineWidth = w; g.stroke(); };
    set(0, CY, .09, 1); set(1, CY, .07, 1); set(2, CY, .55, 1); set(3, CY, .13, 4); set(3, CY, .85, 1.1); set(5, WHITE, .95, 1.4); set(4, PK, .3, 6); set(4, PK, 1, 1.6);
  }
  function draw(t) {
    if (!live) return; next(draw); const dt = Math.min(.05, (t - (last || t)) / 1000); last = t; if (!g) return; p += (goal - p) * Math.min(1, dt * 6); car += (want - car) * Math.min(1, dt * 5);
    if (end) { const u = calm ? 1 : Math.min(1, (performance.now() - end) / LAST), e = u * u * (3 - 2 * u); s = s0 + (s1 - s0) * e; yaw = y0 * (1 - e); p = goal; way = to.road ? 1 : 1 - e; ({ M, eye } = swing(e)); day = Math.min(1, u / .4); [CY, PK, WHITE, AMBER, LAMP] = colours(day); } else if (!calm) { s += dt * (16 + 34 * p); yaw = .62 * Math.sin(t / 1000 * .85); } if (!end && M !== aim) M = calm ? aim : M.map((x, i) => x + (aim[i] - x) * Math.min(1, dt * 7));
    g.setTransform(k, 0, 0, k, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.globalCompositeOperation = day > .3 ? 'source-over' : 'lighter'; g.lineCap = 'round'; ground(); body(t);
    /* now and then the picture tears: strips of it once more, out of place */
    if (!calm && (t > tear || end && day < .5)) { if (t > tear + 130) tear = t + 900 + Math.random() * 1900; g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 5; i++) { const y = Math.random() * H * k | 0, h = (3 + Math.random() * 26) * k | 0; g.drawImage(cv, 0, y, W * k, h, (Math.random() - .5) * 60 * k, y, W * k, h); } }
    if (end && performance.now() - end > (calm ? 0 : LAST + 20)) { me.postMessage({ locked: true }); live = false; }
  }
}
/* a camera taken apart: where it looks (f), its right and up, the scale of the lens (x, y) and how far the middle of the picture is off its axis; and the way from one to another, around the vehicle */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k) => a.map((x, i) => x + b[i] * k), len = a => Math.hypot(...a), unit = a => a.map(x => x / len(a)), turn = ([x, y, z], q) => [x * Math.cos(q) + z * Math.sin(q), y, z * Math.cos(q) - x * Math.sin(q)];
function parts({ M, eye }) { const row = i => [M[i], M[4 + i], M[8 + i]], w = len(row(3)), f = unit(row(3)), a = row(0).map(v => v / w), b = row(1).map(v => v / w), cx = dot(a, f), cy = dot(b, f), r = add(a, f, -cx), u = add(b, f, -cy); return { eye, f, r: unit(r), u: unit(u), n: [len(r), len(u), cx, cy] }; }
function between(A, B) {
  const way = p => Math.atan2(-p.eye[2], p.eye[0]); let q = way(B) - way(A); q -= Math.round(q / 2 / Math.PI) * 2 * Math.PI; const mix = (a, b, e) => a.map((x, i) => x + (b[i] - x) * e);
  return e => { const v = k => mix(turn(A[k], q * e), turn(B[k], q * (e - 1)), e), eye = v('eye'), f = unit(v('f')), u0 = v('u'), u = unit(add(u0, f, -dot(u0, f))), r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], n = mix(A.n, B.n, e), x = add(r.map(t => t * n[0]), f, n[2]), y = add(u.map(t => t * n[1]), f, n[3]), M = Array(16).fill(0); [x, y, f, f].forEach((l, i) => { for (let c = 0; c < 3; c++) M[c * 4 + i] = l[c]; M[12 + i] = -dot(l, eye); }); return { M, eye }; };
}
export { START };
if (typeof document === 'undefined') neon(self);
