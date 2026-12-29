/* The button 場景 and the box it opens: where the vehicle is driven. A further choice (time of day, weather) is one more row in #placeBox. */
import { setEnv } from '../audio/host.js';
import { touched } from '../edit.js';
import { S, on } from '../state.js';
import { $, seg } from './dom.js';

export default function () {
  const btn = $('placeBtn'), box = $('placeBox'), open = to => { box.hidden = !to; btn.setAttribute('aria-expanded', to); };
  const seat = seg('placeSeg', S.places.map(p => [p.id, p.name]), () => S.env, v => { S.env = v; setEnv(); paint(); touched(); });
  function paint() { seat(); btn.setAttribute('aria-label', `場景，現在是${(S.places.find(p => p.id === S.env) || S.places[0]).name}`); }
  btn.onclick = () => open(box.hidden);
  /* a touch anywhere else closes it, and still does what it was meant to do */
  addEventListener('pointerdown', e => { if (!box.hidden && !$('place').contains(e.target)) open(false); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); open(false); btn.focus(); } }, true);
  for (const e of ['cfg', 'ear', 'boot']) on(e, paint); on('view', () => { open(false); paint(); });
}
