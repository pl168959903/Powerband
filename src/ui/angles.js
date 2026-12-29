/* From where the vehicle is watched: a row for the groups of views, a second one for the shots of the group when it has more than one, and the settings of the view in use.
   All of it is drawn from the data in view3d/cameras/. No group, shot or setting is named here. */
import { DOES, car } from '../drive.js';
import { adjust, look } from '../edit.js';
import { S, cam, on, valueOf } from '../state.js';
import { $, fillRange, seg } from './dom.js';

/* the kinds of settings: each returns its element and what brings it up to date */
const KINDS = {
  slide(q) {
    const e = document.createElement('label'), at = x => typeof x === 'function' ? x(car) : x; e.innerHTML = `<span>${q.name}</span><input type="range" id="set-${q.id}"><output></output>`; e.htmlFor = 'set-' + q.id; const [, r, out] = e.children;
    const paint = () => { r.min = at(q.min); r.max = at(q.max); r.step = q.step; r.value = valueOf(q, car); out.innerHTML = `${r.value} <small>${q.unit}</small>`; fillRange(r); };
    r.oninput = () => { adjust(q, +r.value); paint(); }; return [e, paint];
  },
  button(q) { const e = document.createElement('button'), { press, on } = DOES[q.does]; e.type = 'button'; e.id = 'set-' + q.id; e.className = 'primary'; e.onclick = press; return [e, () => e.textContent = on() ? q.stop : q.name]; }
};

export default function () {
  const groups = [...new Set(S.cams.map(c => c.group))], last = {}, box = $('viewSet'); let drawn = '', paints = [], paintShot = () => { };
  const paintGroup = seg('viewSeg', groups.map(g => [g.id, g.name]), () => cam().group.id, id => look(last[id] || groups.find(g => g.id === id).shots[0].id));
  /* another view: its shots and settings. The controls stay as they are while it is in use, so that a drag is not cut short */
  function build() {
    const { group, settings } = cam(), n = settings.filter(q => q.kind === 'slide').length; drawn = last[group.id] = S.cam;
    $('shots').hidden = group.shots.length < 2; paintShot = seg('shotSeg', group.shots.map(c => [c.id, c.name]), () => S.cam, look);
    const made = settings.map(q => KINDS[q.kind](q)); box.replaceChildren(...made.map(m => m[0])); paints = made.map(m => m[1]); box.hidden = !settings.length; box.setAttribute('aria-label', group.name + '的設定');
    box.classList.toggle('act', n < settings.length); box.style.setProperty('--n', Math.min(2, n) || 1); box.style.setProperty('--rows', Math.ceil(n / 2) || 1);      // two sliders side by side, further ones below, the button on the right
  }
  function paint() { if (drawn !== S.cam) build(); paintGroup(); paintShot(); for (const f of paints) f(); }
  for (const e of ['cfg', 'curve', 'ear', 'view', 'boot']) on(e, paint);
}
