/* From where the vehicle is watched: one button for every shot, all in a row that can be swept sideways. What the shot in use can be set to and what it can do (衝線) are buttons of their own above that row, so that the row never changes.
   All of it is drawn from the data in view3d/cameras/. No group, shot or setting is named here. */
import { DOES, car } from '../drive.js';
import { adjust, look } from '../edit.js';
import { S, cam, on, valueOf } from '../state.js';
import { $, fillRange } from './dom.js';
import { show } from './menus.js';

/* the kinds of settings: each returns its element and what brings it up to date */
const KINDS = {
  slide(q) {
    const e = document.createElement('label'), at = x => typeof x === 'function' ? x(car) : x; e.innerHTML = `<span>${q.name}</span><input type="range" id="set-${q.id}"><output></output>`; e.htmlFor = 'set-' + q.id; const [, r, out] = e.children;
    const paint = () => { r.min = at(q.min); r.max = at(q.max); r.step = q.step; r.value = valueOf(q, car); out.innerHTML = `${r.value} <small>${q.unit}</small>`; fillRange(r); };
    r.oninput = () => { adjust(q, +r.value); paint(); }; return [e, paint];
  },
  button(q) { const e = document.createElement('button'), { press, on } = DOES[q.does]; e.type = 'button'; e.id = 'do-' + q.id; e.className = 'primary'; e.onclick = press; return [e, () => e.textContent = on() ? q.stop : q.name]; }
};
const slides = c => c.settings.filter(q => q.kind === 'slide');

export default function () {
  let drawn = '', paints = [];
  /* a group with a single shot gives it its name */
  $('shots').replaceChildren(...S.cams.map(c => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.v = c.id; b.textContent = c.group.shots.length > 1 ? c.shot.name : c.group.name; b.onclick = () => { show(); if (S.cam !== c.id) look(c.id); }; return b;
  }));
  const tell = () => { $('setNow').textContent = slides(cam()).map(q => `${valueOf(q, car)} ${q.unit}`).join('・'); };
  /* another view: its settings. They stay as they are while it is in use, so that a drag is not cut short */
  function build() {
    const c = cam(), make = l => l.map(q => KINDS[q.kind](q)), made = make(slides(c)), press = make(c.settings.filter(q => q.kind !== 'slide')); drawn = S.cam; $('p-set').replaceChildren(...made.map(m => m[0])); $('p-set').setAttribute('aria-label', c.shot.name + '的設定'); $('acts').replaceChildren(...press.map(m => m[0])); paints = [...made, ...press].map(m => m[1]); $('setBtn').hidden = !made.length; $('setBtn').setAttribute('aria-label', c.shot.name + '的設定');
    for (const b of $('shots').children) { const on = b.dataset.v === S.cam; b.setAttribute('aria-pressed', on); if (on) $('shots').scrollLeft = b.offsetLeft - ($('shots').clientWidth - b.offsetWidth) / 2; }
  }
  function paint() { if (drawn !== S.cam) build(); for (const f of paints) f(); tell(); }
  for (const e of ['cfg', 'curve', 'ear', 'view', 'boot']) on(e, paint);
}
