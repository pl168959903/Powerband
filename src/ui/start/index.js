/* The start screen: the logo as a rev counter, the vehicle as lines of light on its way along a road (neon.js) with its name, a line to smile at, two bars (the whole, and the present step) and what is really being done. Its markup stands in index.html, so that it is there at once; its looks are in start.css.
   When all is ready the bars go and it asks for a tap; then all turns white, out of the vehicle, the lines swing to where the true camera stands, and the picture comes together there (view3d/arrive.js). Whichever vehicle is shown at that moment is the one that comes.
   It knows nothing of what is being done: start.js tells it. Everything that moves by itself does so in a worker or by transform and opacity only, because the page stands still now and then */
import { glide } from './glide.js';
import { neon } from './neon.js';
import { closeNotes, openNotes, points } from '../notes.js';
import { $, make } from '../frame/dom.js';
import { calm } from '../../util.js';

/* road: what lay along the road at the last visit. share: how far the whole was before the page was loaded again. quiet(): called when the lines are about to change from one vehicle to the next; the change begins when what it gives has come. stands(id): called when the lines of a vehicle have come together. open(id): called at the tap, with the vehicle shown; gives { lens, road, go } of the picture to go to, or nothing of that; go() resolves when the vehicle stands there. shut(v): what the version v has brought has been closed */
export function begin({ version, road, share = 0, quiet, stands, open, shut }) {
  const box = $('start'), app = $('app'), q = s => box.querySelector(s), out = { all: q('.whole'), now: q('.now'), fun: q('.fun'), pct: q('.pct'), what: q('.what'), count: q('.count'), say: q('.say'), news: q('.news'), tap: q('.tap'), tag: q('.tag'), stage: q('.stage') }, wait = ms => new Promise(ok => setTimeout(ok, ms));
  let plan = [], whole = 0, over = false, done = false, land = null, settled = null, gone, lit = -1, shown = null, coming = null; const entered = new Promise(ok => { gone = ok; });
  const set = (e, s) => { if (e.textContent !== s) e.textContent = s; }; q('.ver').textContent = version;

  /* ---------- the lines behind ---------- */
  const size = () => { const r = out.stage.getBoundingClientRect(); return { size: [innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1)], zone: { x: r.left, y: r.top, w: r.width, h: Math.max(90, r.height) } }; };
  let cv = q('canvas'), pass = () => { }; const last = { calm }, send = m => { if (!m.end && !m.free) Object.assign(last, m); pass(m); };
  function heard({ data: d }) {
    if (d.asks) quiet().then(() => send({ free: true })); if (d.out) box.classList.add('nocar'); if (d.in) { shown = coming; set(q('.tag b'), shown.name); set(q('.tag small'), shown.eng); box.classList.remove('nocar'); }
    if (d.whole && !over) stands(shown.id); if (d.stays) settled?.(); if (d.locked) land?.();
  }
  const own = () => { const me = { postMessage: data => heard({ data }) }, c = cv.cloneNode(); cv.replaceWith(c); cv = c; neon(me); pass = data => me.onmessage({ data }); pass({ ...last, cv }); };
  if (road) last.road = road; Object.assign(last, size());
  try { const w = new Worker(new URL('./neon.js', import.meta.url), { type: 'module' }); w.onmessage = heard; w.onerror = e => { e.preventDefault?.(); w.terminate(); if (!over) own(); }; pass = (d, l) => w.postMessage(d, l || []); const c = cv.transferControlToOffscreen(); pass({ ...last, cv: c }, [c]); entered.then(() => w.terminate()); } catch (e) { own(); }
  const lay = () => send(size()), eye = new ResizeObserver(lay); eye.observe(out.stage); addEventListener('resize', lay);
  { const c = make('canvas'), g = c.getContext('2d'), I = g.createImageData(c.width = 128, c.height = 128); for (let i = 0; i < I.data.length; i += 4) { const v = Math.random() * 255; I.data.set([v * .7, v, v, Math.random() < .5 ? 255 : 0], i); } g.putImageData(I, 0, 0); q('.crt i').style.backgroundImage = `url(${c.toDataURL()})`; }

  /* ---------- the bars ---------- */
  const cells = [...box.querySelectorAll('.dial path')], foot = make('footer', '', '<div class="going"><div class="line"><span></span><output></output></div><div class="rail"><i></i></div></div><button class="primary" type="button" hidden>進入</button>'), rails = [out.all, foot.querySelector('.rail')], slide = x => `translateX(${(x * 100 - 100).toFixed(2)}%)`, say = (e, x) => e.setAttribute('aria-valuenow', Math.round(x * 100));
  /* the figure, the cells and the red follow what is seen, not what is known */
  const main = glide([...rails.map(e => [e.firstElementChild, slide]), [q('.needle'), x => `rotate(${(-215.7 + x * 236).toFixed(2)}deg)`]], x => {
    const n = Math.round(x * 9 + .3), pct = Math.round(x * 100) + '%'; set(out.pct, pct); set(foot.querySelector('output'), pct); for (const e of rails) e.classList.toggle('hot', x > .86); if (n !== lit) { lit = n; cells.forEach((c, i) => c.classList.toggle('lit', i < n)); }
  }, share);
  function total(x, end, swift) { whole = Math.max(whole, Math.min(1, x)); say(out.all, whole); main.to(whole, Math.min(1, end ?? whole), swift); send({ p: whole }); }
  /* the lower bar: every step has a light of its own. That of the step before runs to the end and goes out */
  let piece = null, of = '';
  function present(id, part) {
    const key = id + (part === undefined ? '?' : ''); if (key !== of) { of = key; const old = out.now.lastElementChild, i = make('i'); if (piece) piece.to(1, 1, true); const was = piece; piece = null; old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).onfinish = () => { was?.stop(); old.remove(); }; if (part === undefined) i.className = 'wait'; out.now.append(i); if (part !== undefined) piece = glide([[i, slide]]); }
    if (piece) { piece.to(part, 1); say(out.now, part); } else out.now.removeAttribute('aria-valuenow');
  }
  total(share); foot.lastElementChild.onclick = () => { closeNotes(); enter(); }; q('.notes').onclick = q('.news .open').onclick = () => openNotes(foot); q('.news .shut').onclick = () => { out.news.hidden = true; shut(out.news.dataset.v); };

  /* ---------- the way in ---------- */
  const key = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.tagName !== 'BUTTON' && !$('notes')?.open) enter(); };
  function ready() { if (over || done) return; done = true; total(1, 1, true); box.classList.add('done'); foot.firstElementChild.hidden = true; foot.lastElementChild.hidden = false; box.addEventListener('click', e => { if (!e.target.closest('button:not(.tap), .news')) enter(); }); addEventListener('keydown', key); }
  async function enter() {
    if (over) return; over = true; closeNotes(); eye.disconnect(); removeEventListener('resize', lay); removeEventListener('keydown', key); box.classList.add('hit');
    /* a vehicle that is just coming together is let finish */
    if (coming) await Promise.race([new Promise(ok => { settled = ok; send({ stay: true }); }), wait(2500)]);
    const t = performance.now(), { zone: z } = size(), x = z.x + z.w / 2, y = z.y + z.h / 2, i = q('.void i'); app.classList.add('arriving');
    i.style.left = x + 'px'; i.style.top = y + 'px'; i.style.setProperty('--far', Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / 50)); box.classList.add('go'); if (calm) box.classList.add('calm');
    const to = await open(shown?.id).catch(e => { console.error(e); return {}; }); let down = false;
    land = async () => { if (down) return; down = true; const stand = to.go?.(); box.classList.add('in'); if (!calm) await Promise.race([stand || wait(80), wait(4000)]); app.classList.replace('arriving', 'arrived'); gone(); await wait(700); main.stop(); piece?.stop(); box.remove(); app.classList.remove('arrived'); };
    if (to.lens && shown && !calm) { send({ end: { ...across(to.lens), s: to.lens.s, road: to.road } }); setTimeout(() => land(), 2000); } else { box.classList.add('bare'); await wait(calm ? 0 : Math.max(0, 520 - (performance.now() - t))); land(); }
  }
  return {
    entered, /* the page is about to be loaded again: how far the whole is; it goes no further here */ leave: () => main.hold(), get id() { return (shown || coming)?.id; },
    /* what there is to do from here on: [name, weight] */
    plan(l) { const sum = l.reduce((a, x) => a + x[1], 0); let a = 0; const w0 = whole; plan = l.map(([id, w]) => { const r = [id, w0 + (1 - w0) * a / sum, (1 - w0) * w / sum]; a += w; return r; }); },
    /* the present step. fun: a line to smile at; name, say: what is really done, and to what; part: how far (0 to 1; nothing: it cannot be counted), count: the same as a figure */
    step(id, { fun, name, say = '', part, count = '' }) {
      if (over) return; const p = plan.find(x => x[0] === id); if (p) total(p[1] + p[2] * (part || 0), p[1] + p[2]); set(out.fun, fun); set(foot.querySelector('span'), name); set(out.what, say ? `${name}・${say}` : name); set(out.count, count);
      present(id, part);
    },
    /* something has gone wrong: this stays */
    tell(s, good) { out.say.hidden = false; out.say.classList.toggle('good', !!good); set(out.say, s); },
    news(v, text) { if (!text || !out.news.hidden) return; out.news.dataset.v = v; set(out.news.querySelector('span'), `v${v} 更新內容`); out.news.querySelector('ul').replaceChildren(...points(text).slice(0, 3).map(t => { const e = make('li'); e.textContent = t; return e; })); out.news.hidden = false; },
    /* the vehicle that comes next: { id, name, eng } and its lines. It takes over when the present one has been seen for long enough, at once if there is none */
    car(l, lines) { if (over) return; coming = l; send({ car: lines }); },
    /* what lies along the road, as lines, or nothing where it is unknown */
    road(r) { if (r) send({ road: r }); },
    /* all is done: only now there is a way in */
    ready
  };
}
/* a camera of the scene, whose canvas is a part of the screen, as one matrix for the whole screen */
function across({ view, proj, box, W, H, eye }) { const M = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let k = 0; k < 4; k++) v += proj[k * 4 + r] * view[c * 4 + k]; M.push(v); } return { M: place(M, box, W, H), eye }; }
function place(M, { x, y, w, h }, W, H) { const o = M.slice(), sx = w / W, sy = h / H, tx = (x + w / 2) / W * 2 - 1, ty = 1 - (y + h / 2) / H * 2; for (let c = 0; c < 4; c++) { o[c * 4] = M[c * 4] * sx + M[c * 4 + 3] * tx; o[c * 4 + 1] = M[c * 4 + 1] * sy + M[c * 4 + 3] * ty; } return o; }
