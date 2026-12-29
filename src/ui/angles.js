/* From where the vehicle is watched: the button that names the view, and its menu with a small picture of each. What the view in use can be set to and what it can do (衝線) have buttons of their own beside it.
   All of it is drawn from the data in view3d/cameras/. No group, shot or setting is named here. */
import { DOES, car } from '../drive.js';
import { adjust, look } from '../edit.js';
import { S, cam, on, valueOf } from '../state.js';
import { $, make, slider } from './dom.js';
import { strip } from './thumbs.js';

/* the kinds of settings: each returns its element and what brings it up to date */
const KINDS = {
  slide(q) { const at = x => () => typeof x === 'function' ? x(car) : x; return slider({ ...q, id: 'set-' + q.id, min: at(q.min), max: at(q.max) }, () => valueOf(q, car), v => adjust(q, v)); },
  button(q) { const e = make('button', 'primary'), { press, on } = DOES[q.does]; e.id = 'do-' + q.id; e.onclick = press; return [e, () => e.textContent = on() ? q.stop : q.name]; }
};
const slides = c => c.settings.filter(q => q.kind === 'slide');

export default function () {
  let drawn = '', paints = [];
  /* a group with a single shot gives it its name */
  const name = c => c.group.shots.length > 1 ? c.shot.name : c.group.name, row = strip('shots', () => S.cams.map(c => ({ v: c.id, name: name(c), shot: c.id, place: S.env })), () => S.cam, id => { if (S.cam !== id) look(id); });
  const tell = () => { $('camName').textContent = name(cam()); $('camBtn').setAttribute('aria-label', '鏡頭：' + name(cam())); $('setNow').textContent = slides(cam()).map(q => `${valueOf(q, car)} ${q.unit}`).join('・'); };
  /* another view: its settings. They stay as they are while it is in use, so that a drag is not cut short */
  function build() {
    const c = cam(), kinds = l => l.map(q => KINDS[q.kind](q)), made = kinds(slides(c)), press = kinds(c.settings.filter(q => q.kind !== 'slide')); drawn = S.cam; $('p-set').replaceChildren(...made.map(m => m[0])); $('p-set').setAttribute('aria-label', c.shot.name + '的設定'); $('acts').replaceChildren(...press.map(m => m[0])); paints = [...made, ...press].map(m => m[1]); $('setBtn').hidden = !made.length; $('setBtn').setAttribute('aria-label', c.shot.name + '的設定');
  }
  function paint() { row(); if (drawn !== S.cam) build(); for (const f of paints) f(); tell(); }
  for (const e of ['cfg', 'curve', 'ear', 'view', 'boot']) on(e, paint);
}
