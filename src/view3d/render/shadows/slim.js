/* The vehicle in few triangles, for its shadows. A finished model has up to 2.5 million of them, and a shadow map is drawn many times: nobody sees in a shadow what is smaller than two or three centimetres.
   The work is done by meshoptimizer (it lays a grid over the shape and keeps one corner of each cell). */
import * as T from '../../../../three.js';

/* GRID: metres, how coarse it may get. FEW: parts with fewer triangles than that stay as they are */
const GRID = 0.022,
  FEW = 300,
  simple = T.MeshoptSimplifier;
/* one part (a geometry): the same shape with fewer triangles, or itself when there is nothing to gain. Give the worker time: await ready first */
export const ready = () => simple.ready;
export function slim(g) {
  const P = g.attributes.position,
    I = g.index?.array;
  if (!I || I.length < FEW * 3 || !simple.supported) return g;
  const size = g.boundingBox.getSize(new T.Vector3()),
    long = Math.max(size.x, size.y, size.z, 0.01);
  const [list] = simple.simplifySloppy(I, P.array, 3, null, 0, Math.min(1, GRID / long));
  if (!list.length || list.length > I.length * 0.8) return g;
  /* only the corners that are still in use */
  const [map, n] = simple.compactMesh(list),
    pos = new Float32Array(n * 3);
  for (let i = 0; i < map.length; i++) if (map[i] !== 0xffffffff) for (let k = 0; k < 3; k++) pos[map[i] * 3 + k] = P.array[i * 3 + k];
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.BufferAttribute(pos, 3));
  o.setIndex(new T.BufferAttribute(n > 65535 ? list : new Uint16Array(list), 1));
  return o;
}

/* All parts of a vehicle that throw a shadow, put together by what they move with (body, wheels, arms). Gives meshes, each with the thing it follows: userData.like */
export function gather(root, material) {
  const sets = new Map(),
    out = [];
  root.updateMatrixWorld(true);
  const add = (g, like) => {
    const m = new T.Mesh(g, material);
    m.userData.like = like;
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    m.frustumCulled = false;
    out.push(m);
  };
  root.traverse(m => {
    if (!m.isMesh || !m.castShadow) return;
    const g = m.geometry.userData.slim;
    if (!g) return add(m.geometry, m); // what bends, such as the rider, is taken as it is
    m.updateMatrix();
    if (!sets.has(m.parent)) sets.set(m.parent, []);
    sets.get(m.parent).push([g, m.matrix]);
  });
  for (const [like, list] of sets) {
    let nv = 0,
      ni = 0,
      v = 0,
      i = 0;
    for (const [g] of list) {
      nv += g.attributes.position.count;
      ni += g.index.count;
    }
    const P = new Float32Array(nv * 3),
      I = new Uint32Array(ni),
      p = new T.Vector3();
    for (const [g, matrix] of list) {
      const A = g.attributes.position,
        n = A.count;
      for (const k of g.index.array) I[i++] = k + v;
      for (let k = 0; k < n; k++)
        p.fromBufferAttribute(A, k)
          .applyMatrix4(matrix)
          .toArray(P, (v + k) * 3);
      v += n;
    }
    const o = new T.BufferGeometry();
    o.setAttribute('position', new T.BufferAttribute(P, 3));
    o.setIndex(new T.BufferAttribute(I, 1));
    o.userData.own = true;
    add(o, like);
  }
  return out;
}
