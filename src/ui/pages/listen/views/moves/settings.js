/* The settings that several moves have in common. Every move gets its own copy, so that each keeps its own value; only the speed is one for all (key). */
import { clamp } from '../../../../../util.js';

const slide = (id, name, unit, min, max, step, value, more) => ({ id, name, kind: 'slide', unit, min, max, step, value, ...more });
/* how fast the vehicle comes in when it is sent past the line (run.js) */
export const speed = slide('v0', '進場車速', 'km/h', 20, car => Math.round(clamp(car.top * .85, 60, 300) / 5) * 5, 5, car => car.brisk, { key: 'flyby.v0', perCar: true, brief: true });
/* metres above the road; how far away, as a share of what the move would choose by itself; to the left (below 0) or right of the vehicle's middle */
export const high = (min, max, value) => slide('h', '鏡頭高度', 'm', min, max, .1, value);
export const far = () => slide('far', '鏡頭距離', '%', 50, 250, 5, 100);
export const across = value => slide('z', '左右位置', 'm', -4, 4, .1, value);
export const side = { id: 'side', name: '哪一側', kind: 'pick', options: [[0, '自動'], [-1, '左側'], [1, '右側']], value: 0 };
/* the lens: above 1 closer than the move would have it, below 1 wider */
export const zoom = () => slide('zoom', '縮放', '倍', .5, 3, .1, 1);
/* how much the camera travels by itself: at 0 it stays where it is set, and only goes along */
export const play = () => slide('play', '運鏡幅度', '%', 0, 100, 10, 100);
/* under a ceiling the camera stays this much below it */
export const under = most => (car, at) => Math.min(most, (at.place.camera.ceiling || 99) - .4);
