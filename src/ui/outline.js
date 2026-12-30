/* A vehicle as a small neon drawing, out of the same lines as on the start screen (io/lines.js): for the list of vehicles, and for the buttons of the shots of which no picture was taken. */
import { PerspectiveCamera } from '../../three.js';
import { lines } from '../io/lines.js';
import { S, byId } from '../state.js';
import { camera as real } from '../view3d/camera.js';
import { camera, matrix } from './start/shots.js';

const CY = '25,227,255', PK = '255,46,136', WHITE = '234,252,255', M4 = (M, i, x, y, z) => M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i];
const boxOf = D => { const n = D[0] + D[1] + D[2], lo = [9, 0, 9], hi = [-9, 0, -9]; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const v = D[9 + i * 9 + c] / 1e4; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } return { lo, hi }; };
/* the vehicle D on a picture of W by H, through the matrix M, from the place eye. bold: how thick the lines are */
function ink(g, D, M, [ex, ey, ez], W, H, bold = 1) {
  const far = new Path2D(), near = new Path2D(), n = D[0] + D[1] + D[2];
  for (let i = 0; i < n; i++) {
    const j = 9 + i * 9, x = D[j] / 1e4, y = D[j + 1] / 1e4, z = D[j + 2] / 1e4, u = D[j + 3] / 1e4, v = D[j + 4] / 1e4, o = D[j + 5] / 1e4, a = M4(M, 3, x, y, z), b = M4(M, 3, u, v, o), p = D[j + 6] * (ex - x) + D[j + 7] * (ey - y) + D[j + 8] * (ez - z) < 0 ? far : near; if (a < .1 || b < .1) continue;
    p.moveTo((M4(M, 0, x, y, z) / a * .5 + .5) * W, (.5 - M4(M, 1, x, y, z) / a * .5) * H); p.lineTo((M4(M, 0, u, v, o) / b * .5 + .5) * W, (.5 - M4(M, 1, u, v, o) / b * .5) * H);
  }
  g.globalCompositeOperation = 'lighter'; for (const [p, c, a, w] of [[far, CY, .09, 1], [near, CY, .10, 3], [near, CY, .62, .8]]) { g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = w * bold; g.stroke(p); }
}
/* seen from ahead and a little above. In a size of its own, about that of a card in the list, which stretches it to fit: so it can be drawn before the list is there */
const W = 188, H = 106, kept = new Map();
function paint(cv, D) {
  const k = Math.min(2, devicePixelRatio || 1), g = cv.getContext('2d', { willReadFrequently: true }); cv.width = W * k; cv.height = H * k; g.scale(k, k);
  const { lo, hi } = boxOf(D), L = hi[0] - lo[0], T = hi[1], C = camera({ eye: [1.15 * L, 1.15 * T, 1.15 * L], at: [0, .45 * T, 0], close: .96 }, { lo, hi }, { x: 0, y: 4, w: W, h: H - 6 }, W, H); ink(g, D, matrix(C), C.eye, W, H);
}
/* the drawing of a vehicle, made once and kept */
async function drawing(id) { if (!kept.has(id)) { const D = await lines(id), cv = document.createElement('canvas'); cv.dataset.id = id; cv.setAttribute('aria-hidden', 'true'); paint(cv, D); kept.set(id, cv); } return kept.get(id); }
/* makes them all beforehand, while the start screen is up: a list that is swept shows them at once. A pause after every few milliseconds of work, so that the start screen goes on moving */
export async function drawAll(ids, tell) { let n = 0, t = performance.now(); for (const id of ids) { try { await drawing(id); } catch (e) { } n++; if (performance.now() - t > 8) { tell(n); await new Promise(ok => setTimeout(ok, 8)); t = performance.now(); } } }
/* puts the drawings in the place of the canvases (data-id: the vehicle) inside box. One that is missing, because its file was not to be had, is drawn when it comes into view */
export function outlines(box) {
  const wait = new Set(); let on = false;
  const step = async () => { for (const cv of wait) { wait.delete(cv); if (!cv.isConnected) continue; try { const d = await drawing(cv.dataset.id); if (cv.isConnected) cv.replaceWith(d); } catch (e) { } await new Promise(requestAnimationFrame); } on = false; };
  const eye = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { eye.unobserve(e.target); wait.add(e.target); } if (wait.size && !on) { on = true; step(); } }, { root: box, rootMargin: '240px 0px' });
  return () => { eye.disconnect(); wait.clear(); for (const cv of box.querySelectorAll('canvas')) { const d = kept.get(cv.dataset.id); if (d) cv.replaceWith(d); else eye.observe(cv); } };
}

/* ---------- the button of a shot ----------
   What the shot itself sees of the parked vehicle, with its default settings (view3d/camera.js), and the lines of the road (outline of the place, as on the start screen). A shot that cuts between others (cast) shows four of them. Gives a canvas; id: the vehicle, q: { shot, place } */
export async function sketch(id, { shot, place }) {
  const D = await lines(id), cv = document.createElement('canvas'), g = cv.getContext('2d'), W = cv.width = 240, H = cv.height = 152, { lo, hi } = boxOf(D), here = S.places.find(p => p.id === place), c = S.cams.find(c => c.id === shot).shot, l = c.cast ? c.cast.slice(0, 4) : [c], n = l.length > 1 ? 2 : 1, w = W / n, h = H / n, at = ([x, y, z]) => ({ x, y, z });
  const V = { meta: { L: hi[0] - lo[0], bike: byId(id).kind !== 'car', ax: [D[3] / 1e4, D[5] / 1e4], R: [D[4] / 1e4, D[6] / 1e4] }, box: { min: at(lo), max: at(hi) }, half: hi[2], top: hi[1] };
  l.forEach((c, i) => {
    const cam = new PerspectiveCamera(40, 1, .06, 3000), eye = real(cam, S.cams); eye.pick(c.id); eye.aim({ s: 0, v: 0, on: 0, thr: 0, brk: 0, calm: true, set: {} }, 1 / 60, { x: w * .02, y: h * .04, w: w * .96, h: h * .92 }, { V, here, time: 0, fresh: 1, W: w, H: h });
    const M = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements, bold = n > 1 ? .8 : 1.6, road = (c, a, f) => { g.beginPath(); f(); g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = bold; g.stroke(); };
    const seg = (x, y, z, u, v, o) => { let a = M4(M, 3, x, y, z), b = M4(M, 3, u, v, o); if (a < .3 && b < .3) return; const cut = () => { const e = (.3 - a) / (b - a); return [x + (u - x) * e, y + (v - y) * e, z + (o - z) * e]; }, p = a < .3 ? cut() : [x, y, z], q = b < .3 ? cut() : [u, v, o]; a = Math.max(a, .3); b = Math.max(b, .3); g.moveTo((M4(M, 0, ...p) / a * .5 + .5) * w, (.5 - M4(M, 1, ...p) / a * .5) * h); g.lineTo((M4(M, 0, ...q) / b * .5 + .5) * w, (.5 - M4(M, 1, ...q) / b * .5) * h); };
    g.save(); g.translate(i % n * w, (i / n | 0) * h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); const { solid = [], dashed = [], rails = [] } = here.outline || {};
    road(CY, .16, () => { for (let x = -40; x <= 90; x += 5) seg(x, 0, -9, x, 0, 5.6); for (let z = -9; z < 6; z += 3.65) seg(-40, 0, z, 120, 0, z); }); road(WHITE, .7, () => { for (const z of solid) seg(-40, 0, z, 200, 0, z); }); road(CY, .55, () => { for (const z of dashed) for (let x = -37; x < 120; x += 10) seg(x, 0, z, x + 4, 0, z); }); road(PK, .6, () => { for (const [z, y] of rails) { seg(-40, y, z, 200, y, z); for (let x = -40; x < 90; x += 4) seg(x, 0, z, x, y, z); } });
    ink(g, D, M, [cam.position.x, cam.position.y, cam.position.z], w, h, bold); g.restore();
  });
  if (n > 1) { g.fillStyle = `rgba(${CY},.5)`; g.fillRect(w - .5, 0, 1, H); g.fillRect(0, h - .5, W, 1); } return cv;
}
