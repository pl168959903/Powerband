/* From where the vehicle is watched: ‹ › below the picture go through all shots; the panel 鏡頭 has the groups, a picture of every shot, and the settings of the shot in use.
   All of it is drawn from the data in view3d/cameras/. No group, shot or setting is named here. */
import { DOES, car } from '../drive.js';
import { adjust, look } from '../edit.js';
import { S, cam, on, valueOf } from '../state.js';
import { $, fillRange, seg } from './dom.js';
import { strip } from './thumbs.js';

/* the kinds of settings: each returns its element and what brings it up to date */
const KINDS = {
  slide(q) {
    const e = document.createElement('label'), at = x => typeof x === 'function' ? x(car) : x; e.innerHTML = `<span>${q.name}</span><input type="range" id="set-${q.id}"><output></output>`; e.htmlFor = 'set-' + q.id; const [, r, out] = e.children;
    const paint = () => { r.min = at(q.min); r.max = at(q.max); r.step = q.step; r.value = valueOf(q, car); out.innerHTML = `${r.value} <small>${q.unit}</small>`; fillRange(r); };
    r.oninput = () => { adjust(q, +r.value); paint(); }; return [e, paint];
  },
  button(q, id = 'set-') { const e = document.createElement('button'), { press, on } = DOES[q.does]; e.type = 'button'; e.id = id + q.id; e.className = 'primary'; e.onclick = press; return [e, () => e.textContent = on() ? q.stop : q.name]; }
};
const slides = c => c.settings.filter(q => q.kind === 'slide');

export default function () {
  const groups = [...new Set(S.cams.map(c => c.group))], last = {}, box = $('viewSet'); let drawn = '', paints = [];
  const paintGroup = seg('viewSeg', groups.map(g => [g.id, g.name]), () => cam().group.id, id => look(last[id] || groups.find(g => g.id === id).shots[0].id));
  const paintShots = strip('shotStrip', () => S.cams.map(c => ({ v: c.id, name: c.shot.name, shot: c.id, place: S.env })), () => S.cam, look);
  const go = by => () => { const n = S.cams.length; look(S.cams[(S.cams.indexOf(cam()) + by + n) % n].id); }; $('shotPrev').onclick = go(-1); $('shotNext').onclick = go(1);
  box.style.setProperty('--rows', Math.max(...S.cams.map(c => slides(c).length)));      // the panel keeps its height, so that the pictures stay under the finger
  /* another view: its settings. The controls stay as they are while it is in use, so that a drag is not cut short. Its buttons are also below the picture */
  function build() {
    const c = cam(), rows = document.createElement('div'), made = slides(c).map(q => KINDS[q.kind](q)), press = c.settings.filter(q => q.kind !== 'slide'), side = press.map(q => KINDS[q.kind](q)), below = press.map(q => KINDS[q.kind](q, 'do-')); drawn = last[c.group.id] = S.cam;
    rows.append(...made.map(m => m[0])); box.replaceChildren(rows, ...side.map(m => m[0])); $('acts').replaceChildren(...below.map(m => m[0])); paints = [...made, ...side, ...below].map(m => m[1]); box.setAttribute('aria-label', c.shot.name + '的設定');
    $('camGroup').textContent = c.group.name; $('camName').textContent = c.shot.name;
  }
  function paint() { if (drawn !== S.cam) build(); paintGroup(); paintShots(); for (const f of paints) f(); }
  for (const e of ['cfg', 'curve', 'ear', 'view', 'boot']) on(e, paint);
}
