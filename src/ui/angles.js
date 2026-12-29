/* From where the vehicle is watched: one button for every shot, all in a row that can be swept sideways. What the shot in use can be set to and what it can do (衝線) are buttons of their own above that row, so that the row never changes.
   All of it is drawn from the data in view3d/cameras/. No group, shot or setting is named here. */
import { DOES, car } from '../drive.js';
import { adjust, look } from '../edit.js';
import { S, cam, on, valueOf } from '../state.js';
import { $, make, seg, slider } from './dom.js';
import { show } from './menus.js';

/* the kinds of settings: each returns its element and what brings it up to date */
const KINDS = {
  slide(q) { const at = x => () => typeof x === 'function' ? x(car) : x; return slider({ ...q, id: 'set-' + q.id, min: at(q.min), max: at(q.max) }, () => valueOf(q, car), v => adjust(q, v)); },
  button(q) { const e = make('button', 'primary'), { press, on } = DOES[q.does]; e.id = 'do-' + q.id; e.onclick = press; return [e, () => e.textContent = on() ? q.stop : q.name]; }
};
const slides = c => c.settings.filter(q => q.kind === 'slide');

export default function () {
  let drawn = '', paints = [];
  /* a group with a single shot gives it its name */
  const row = seg('shots', S.cams.map(c => [c.id, c.group.shots.length > 1 ? c.shot.name : c.group.name]), () => S.cam, id => { show(); if (S.cam !== id) look(id); });
  const tell = () => { $('setNow').textContent = slides(cam()).map(q => `${valueOf(q, car)} ${q.unit}`).join('・'); };
  /* another view: its settings. They stay as they are while it is in use, so that a drag is not cut short */
  function build() {
    const c = cam(), kinds = l => l.map(q => KINDS[q.kind](q)), made = kinds(slides(c)), press = kinds(c.settings.filter(q => q.kind !== 'slide')); drawn = S.cam; $('p-set').replaceChildren(...made.map(m => m[0])); $('p-set').setAttribute('aria-label', c.shot.name + '的設定'); $('acts').replaceChildren(...press.map(m => m[0])); paints = [...made, ...press].map(m => m[1]); $('setBtn').hidden = !made.length; $('setBtn').setAttribute('aria-label', c.shot.name + '的設定');
  }
  function paint() { row(); if (drawn !== S.cam) build(); for (const f of paints) f(); tell(); }
  for (const e of ['cfg', 'curve', 'ear', 'view', 'boot']) on(e, paint);
}
