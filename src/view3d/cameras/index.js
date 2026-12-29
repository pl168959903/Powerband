/* All views, as a tree: the groups in the order in which the page offers them, and in each group its shots. A new shot is a file in the folder of its group and a line in the index.js there; a new group is a folder and a line here. What goes into the files is in src/README.md. */
import flyby from './flyby/index.js';
import chase from './chase/index.js';
import driver from './driver/index.js';
export const VIEWS = [flyby, chase, driver];
/* every shot by itself: with its group, and with all the settings that apply to it, those of the group first. key: the name under which the value of a setting is kept */
export const SHOTS = VIEWS.flatMap(group => group.shots.map(shot => ({ id: shot.id, shot, group, settings: [group, shot].flatMap(o => (o.settings || []).map(q => ({ ...q, key: `${o.id}.${q.id}` }))) })));
