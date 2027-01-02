/* The same shape with fewer triangles (meshoptimizer does the work). It leaves corners out and moves none, so what it gives is only a new list of triangles for the corners there are */
import { MeshoptSimplifier as simple } from '../../../../three.js';

/* pos: three figures a corner, nor: four, as 16 bits; ix: the triangles; off: how far the surface may come to lie from where it was, metres.  bend: how much a wrong direction of the surface counts beside a wrong place. Much: a highlight on paint shows a dent that nobody could measure.
   The edge of a part stays where it is, so no gap opens to its neighbour. loose: it may move as well, and crumbs are left out */
export async function coarse({ pos, nor, ix, off, bend, loose }) {
  await simple.ready;
  const n = pos.length / 3,
    way = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) way[i * 3 + k] = nor[i * 4 + k] / 32767;
  const few = edge => simple.simplifyWithAttributes(new Uint32Array(ix), pos, 3, way, 3, [bend, bend, bend], null, 0, off, ['ErrorAbsolute', edge])[0];
  let list = few(loose ? 'Prune' : 'LockBorder');
  if (!list.length) list = few('LockBorder'); // all of it was crumbs: nothing at all cannot be drawn
  return n > 65535 ? list : new Uint16Array(list);
}
