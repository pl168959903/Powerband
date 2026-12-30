/* Where the vehicle is driven. A place is described in view3d/places/; it may have settings of its own (time of day, weather), like a view; they stand in the menu in which it is chosen (settled). */
import { setEnv } from '../../../audio/host.js';
import { touched } from '../../../edit.js';
import { S, airOf } from '../../../state.js';
import { PLACES } from '../../../view3d/places/index.js';
import { SHOTS } from './views/index.js';

const shot = (SHOTS.find(c => c.shot.rig === 'car' && !c.shot.inside && !c.shot.part) || SHOTS[0]).id;      // seen from outside and going along with the vehicle, a place shows best
for (const p of PLACES) for (const q of p.settings || []) q.key ||= `${p.id}.${q.id}`;      // the name under which its value is kept
export default { id: 'place', name: '場景', icon: 'pin', show: 'pictures', of: PLACES, now: () => S.env, go(id) { S.env = id; setEnv(); touched(); }, picture: p => ({ shot, place: p.id, air: airOf(p) }), settled: true };
