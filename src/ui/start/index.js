/* The start screen: the logo as a rev counter, two bars (the whole, and the present step), a line of small print, and behind them the vehicle as lines of light (neon.js). Its markup stands in index.html, so that it is there at once; its looks are in start.css.
   It knows nothing of what is being done: start.js tells it. Everything that moves by itself does so in a worker or by transform and opacity only, because the page stands still now and then */
import { neon, START } from './neon.js';
import { closeNotes, openNotes, points } from '../notes.js';
import { $, make } from '../frame/dom.js';
import { calm } from '../../util.js';

/* look: the vehicle of the last visit { name, eng, road }, lines: as lines (io/store.js). share: how far the whole was before the page was loaded again */
export function begin({ version, look, lines, share = 0 }) {
  const box = $('start'), q = s => box.querySelector(s), out = { all: q('.whole'), now: q('.now'), say: q('.say'), news: q('.news'), skip: q('.skip') }, W0 = innerWidth, H0 = innerHeight;
  let plan = [], at = '', whole = share, told = '', over = false, done = null, gone, shown = -1; const entered = new Promise(ok => { gone = ok; });
  const set = (e, s) => { if (e.textContent !== s) e.textContent = s; }; q('.ver').textContent = 'v' + version;

  /* ---------- the lines behind ---------- */
  const size = () => [innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1)];
  let cv = q('canvas'), send = () => { };
  const heard = ({ data }) => { if (data.locked) enter(); }, self_ = () => { const me = { postMessage: data => heard({ data }) }, c = cv.cloneNode(); cv.replaceWith(c); cv = c; neon(me); send = data => me.onmessage({ data }); all({ cv }); }, all = (more, list) => { const m = { ...more, calm, size: size(), ...camera(), p: whole, ...lines && { lines, car: true }, ...look?.road && { road: look.road } }; send(m, list); };
  /* from behind at an angle. k: the size, more for a motorcycle; the vehicle stands at that part of the width and height; on a phone held sideways on the left, beside the bars (start.css) */
  function camera() {
    const W = innerWidth, H = innerHeight, [k, x, y] = W <= H ? [Math.max(W / 824, H / 1500), .56, .525] : H < 461 ? [H / 860, .25, .62] : [H / 1330, .5, .52], near = size3(lines).long < 2.7 ? 1.4 : 1, w = 824 * k * near, h = 1500 * k * near; return { M: place(START.M, { x: x * W - .548 * w, y: y * H - .525 * h, w, h }, W, H), eye: START.eye };
  }
  try { const w = new Worker(new URL('./neon.js', import.meta.url), { type: 'module' }); w.onmessage = heard; w.onerror = e => { e.preventDefault?.(); w.terminate(); if (!over) self_(); }; send = (d, l) => w.postMessage(d, l || []); const c = cv.transferControlToOffscreen(); all({ cv: c }, [c]); entered.then(() => w.terminate()); } catch (e) { self_(); }
  function lay() {
    const { M, eye } = camera(), at = (x, y, z) => { const c = [0, 1, 3].map(i => M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i]); return [(c[0] / c[2] * .5 + .5) * innerWidth, (.5 - c[1] / c[2] * .5) * innerHeight]; }, l = Math.hypot(eye[0], eye[2]) || 1, hz = at(-eye[0] / l * 5e3, eye[1], -eye[2] / l * 5e3)[1], [tx, ty] = at(0, size3(lines).top, 0), tag = q('.tag');
    box.style.setProperty('--hz', Math.max(.2, Math.min(.75, hz / innerHeight)) * 100 + '%'); tag.style.left = Math.max(12, Math.min(tx + 26, innerWidth - tag.offsetWidth - 12)) + 'px'; tag.style.top = Math.max(q('.logo').getBoundingClientRect().bottom + 8, Math.min(ty - 46, innerHeight * .62)) + 'px'; send({ size: size(), M, eye });
  }
  const name = l => { set(q('.tag b'), l ? l.name : ''); set(q('.tag small'), l ? l.eng : ''); box.classList.toggle('nocar', !l); }; name(lines && look); lay(); addEventListener('resize', lay);
  { const c = make('canvas'), g = c.getContext('2d'), I = g.createImageData(c.width = 128, c.height = 128); for (let i = 0; i < I.data.length; i += 4) { const v = Math.random() * 255; I.data.set([v * .7, v, v, Math.random() < .5 ? 255 : 0], i); } g.putImageData(I, 0, 0); q('.crt i').style.backgroundImage = `url(${c.toDataURL()})`; }

  /* ---------- the bars ---------- */
  const cells = [...box.querySelectorAll('.dial path')], foot = make('footer', '', '<div class="going"><div class="line"><span></span><output></output></div><div class="bar"><i></i></div></div><button class="primary" type="button" hidden>進入</button>'), bars = [out.all, out.now, foot].map(e => e.querySelector('.bar'));
  function total(x) {
    whole = Math.max(whole, Math.min(1, x)); const n = Math.round(whole * 9 + .3), pct = Math.round(whole * 100); set(out.all.querySelector('output'), pct + '%'); set(foot.querySelector('output'), pct + '%'); bars[0].firstElementChild.style.transform = `translateX(${whole * 100}%)`; bars[0].setAttribute('aria-valuenow', pct); bars[2].firstElementChild.style.transform = `scaleX(${whole})`; q('.needle').style.transform = `rotate(${(-215.7 + whole * 236).toFixed(1)}deg)`;
    if (n !== shown) { shown = n; cells.forEach((c, i) => c.classList.toggle('lit', i < n)); } send({ p: whole });
  }
  total(share); foot.lastElementChild.onclick = () => { closeNotes(); }; q('.notes').onclick = out.news.onclick = () => openNotes(foot, () => { if (done) finish(done); });
  function enter() {
    if (over) return; over = true; closeNotes(); box.classList.add('in'); removeEventListener('resize', lay); gone(); setTimeout(() => box.remove(), 700);
  }
  function finish(to) {
    done = to; total(1); if (document.getElementById('notes')?.open) { foot.firstElementChild.hidden = true; foot.lastElementChild.hidden = false; return; }
    if (to.lens && lines && innerWidth === W0 && innerHeight === H0) { send({ end: { ...across(to.lens), s: to.lens.s, road: !!to.road } }); setTimeout(enter, 2000); } else { box.classList.add('fast'); enter(); }
  }
  return {
    entered, get whole() { return whole; },
    /* what there is to do from here on: [name, weight] */
    plan(l) { const sum = l.reduce((a, x) => a + x[1], 0); let a = 0; const w0 = whole; plan = l.map(([id, w]) => { const r = [id, w0 + (1 - w0) * a / sum, (1 - w0) * w / sum]; a += w; return r; }); },
    title(s) { set(out.all.querySelector('span'), s); },
    /* the present step: its name, how far (0 to 1; nothing: it cannot be counted), the figure beside it, the small print */
    step(id, { name, part, count = '', say = '' }) {
      if (over) return; at = id; const p = plan.find(x => x[0] === id); if (p) total(p[1] + p[2] * (part || 0)); set(out.now.querySelector('span'), name); set(foot.querySelector('span'), name); set(out.now.querySelector('output'), count); out.now.classList.toggle('wait', part === undefined);
      bars[1].firstElementChild.style.transform = part === undefined ? '' : `scaleX(${part})`; if (part !== undefined) bars[1].setAttribute('aria-valuenow', Math.round(part * 100)); set(out.say, told || say);
    },
    /* small print that stays, because something has gone wrong */
    tell(s) { told = s; out.say.classList.add('told'); set(out.say, s); },
    news(v, text) { if (!text || !out.news.hidden) return; set(out.news.querySelector('span'), `v${v} 更新內容`); out.news.querySelector('ul').replaceChildren(...points(text).slice(0, 3).map(t => { const e = make('li'); e.textContent = t; return e; })); out.news.hidden = false; },
    car(l, k) { look = { ...look, ...l }; if (k) { lines = k; send({ lines: k, car: true }); } name(k || lines ? look : null); lay(); },
    nocar() { lines = null; send({ car: false }); name(null); },
    /* offers to go in before all is done */
    skip() { if (!out.skip.hidden) return; out.skip.hidden = false; out.skip.onclick = () => { box.classList.add('fast'); closeNotes(); enter(); }; },
    /* to: { lens: the true camera, road: whether the lines of the road belong there too }, or nothing to rest on */
    finish
  };
}
/* height and length of the vehicle, in metres */
function size3(l) { if (!l) return { top: 1.35, long: 4 }; let y = 0, a = 0, b = 0; for (let i = 0; i < l.length; i += 9) { y = Math.max(y, l[i + 1], l[i + 4]); a = Math.min(a, l[i], l[i + 3]); b = Math.max(b, l[i], l[i + 3]); } return { top: y / 1e4, long: (b - a) / 1e4 }; }
/* a camera of the scene, whose canvas is a part of the screen, as one matrix for the whole screen */
function across({ view, proj, box, W, H, eye }) { const M = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let k = 0; k < 4; k++) v += proj[k * 4 + r] * view[c * 4 + k]; M.push(v); } return { M: place(M, box, W, H), eye }; }
function place(M, { x, y, w, h }, W, H) { const o = M.slice(), sx = w / W, sy = h / H, tx = (x + w / 2) / W * 2 - 1, ty = 1 - (y + h / 2) / H * 2; for (let c = 0; c < 4; c++) { o[c * 4] = M[c * 4] * sx + M[c * 4 + 3] * tx; o[c * 4 + 1] = M[c * 4 + 1] * sy + M[c * 4 + 3] * ty; } return o; }
