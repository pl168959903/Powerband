/* All views. A view is a folder, or one file when it has a single shot: index.js says what it is called and what can be set and done in it, and beside it stand its shots (the camera moves) and whatever else belongs to it alone. A new shot is a file there and a name in `shots`; a new view is a folder and a name in this list. What goes into the files is in src/README.md. */
import { look } from '../../../../edit.js';
import { S, airOf, cam } from '../../../../state.js';
import moves from './moves/index.js';
import chase from './chase.js';
import driver from './driver.js';

export const VIEWS = [moves, chase, driver];
for (const v of VIEWS) {
  v.below = [{ id: 'shot', name: '運鏡', icon: 'clap', show: 'pictures', of: v.shots, now: () => S.cam, go: look, picture: c => ({ shot: c.id, place: S.env, air: airOf() }) }];
  for (const n of [v, ...v.shots]) for (const q of n.settings || []) q.key ||= `${n.id}.${q.id}`;      // the name under which its value is kept; where it says so itself, that name is meant
}
/* every shot by itself: with its view, and with all the settings that apply to it, those of the view first */
export const SHOTS = VIEWS.flatMap(group => group.shots.map(shot => ({ id: shot.id, shot, group, settings: [...group.settings || [], ...shot.settings || []] })));
/* a view comes back with the shot that was used in it last */
const last = {}, first = v => last[v.id] || v.shots[0].id;
export default { id: 'view', name: '視角', icon: 'cam', show: 'pictures', of: VIEWS, now: () => cam().group.id, go(id) { const now = cam().group.id; if (now === id) return; last[now] = S.cam; look(first(VIEWS.find(v => v.id === id))); }, picture: v => ({ shot: v.shots[0].id, place: S.env, air: airOf() }) };
