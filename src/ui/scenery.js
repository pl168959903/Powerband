/* Where the vehicle is driven: the button that names the place, and its menu with a small picture of each. A further choice (time of day, weather) is one more row in #p-scene. */
import { setEnv } from '../audio/host.js';
import { touched } from '../edit.js';
import { S, on } from '../state.js';
import { $ } from './dom.js';
import { strip } from './thumbs.js';

export default function () {
  const shot = (S.cams.find(c => c.shot.hear === 'out') || S.cams[0]).id;      // seen from outside and going along with the vehicle, a place shows best
  const row = strip('placeStrip', () => S.places.map(p => ({ v: p.id, name: p.name, shot, place: p.id })), () => S.env, v => { S.env = v; setEnv(); touched(); paint(); });
  function paint() { row(); const { name } = S.places.find(p => p.id === S.env) || S.places[0]; $('placeName').textContent = name; $('placeBtn').setAttribute('aria-label', `場景：${name}`); }
  for (const e of ['cfg', 'ear', 'boot']) on(e, paint);
}
