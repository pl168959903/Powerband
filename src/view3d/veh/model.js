/* Reads a model: its figures become geometries of three.js, with a coarse one for its shadows. The last few are kept */
import * as T from '../../../three.js';
import { model } from '../../io/models.js';
import { rider } from '../../io/rider.js';
import { unpack } from '../packed.js';
import { slim, ready as slimmer } from '../render/shadows/slim.js';

const cache = new Map();
/* the figures of a part as three.js takes them */
export function shape({ pos, nor, ao, uv, ix, box, ball }) {
  const g = new T.BufferGeometry(),
    put = (k, a, n, unit) => g.setAttribute(k, new T.BufferAttribute(a, n, unit));
  put('position', pos, 3);
  put('normal', nor, 4, true);
  put('ao', ao, 1);
  if (uv) put('uv', uv, 2);
  g.setIndex(new T.BufferAttribute(ix, 1));
  g.boundingBox = new T.Box3(new T.Vector3(...box[0]), new T.Vector3(...box[1]));
  g.boundingSphere = new T.Sphere(new T.Vector3(ball[0], ball[1], ball[2]), ball[3]);
  return g;
}
const ready = async raw => {
  await slimmer();
  for (const p of raw.parts) {
    p.g = shape(p);
    p.g.userData.slim = slim(p.g);
    p.g.userData.rigid = true;
    for (const k of ['pos', 'nor', 'ao', 'uv', 'ix']) delete p[k];
  }
  return raw.glb ? unpack(raw) : raw;
};
/* one that says where to sit gets the rider that all share, in place of the one that is part of its own model */
const seated = async h => {
  if (h.meta.sit) {
    h.figure = await rider();
    h.parts = h.parts.filter(p => !p.rider);
  }
  return h;
};
/* tell: how much of the file is here, see io/models.js. The last few are kept */
export const load = (url, tell) => {
  if (!cache.has(url)) {
    cache.set(url, model(url, tell).then(ready).then(seated));
    cache.get(url).catch(() => cache.delete(url));
    if (cache.size > 6) cache.delete(cache.keys().next().value);
  }
  return cache.get(url);
};
