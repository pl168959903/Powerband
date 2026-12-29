/* Where the vehicle is driven: the button that names the place, and its menu. A further choice (time of day, weather) is one more row in #p-scene. */
import { setEnv } from '../audio/host.js';
import { touched } from '../edit.js';
import { S, on } from '../state.js';
import { $, seg } from './dom.js';

export default function () {
  const row = seg('placeSeg', S.places.map(p => [p.id, p.name]), () => S.env, v => { S.env = v; setEnv(); touched(); paint(); });
  function paint() { row(); const { name } = S.places.find(p => p.id === S.env) || S.places[0]; $('placeName').textContent = name; $('placeBtn').setAttribute('aria-label', `場景：${name}`); }
  for (const e of ['cfg', 'ear', 'boot']) on(e, paint);
}
