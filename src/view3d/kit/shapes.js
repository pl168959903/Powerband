/* Simple shapes out of which the places are built. */
import * as T from '../../../three.js';

export const boxG = (x, y, z, cx = 0, cy = 0, cz = 0) => new T.BoxGeometry(x, y, z).translate(cx, cy, cz);
export function join(gs) {
  // several simple shapes into one; colour index in uv is not needed
  let nv = 0,
    ni = 0;
  for (const g of gs) {
    nv += g.attributes.position.count;
    ni += g.index.count;
  }
  const P = new Float32Array(nv * 3),
    N = new Float32Array(nv * 3),
    Q = new Float32Array(nv * 2),
    I = new Uint16Array(ni);
  let v = 0,
    i = 0;
  for (const g of gs) {
    P.set(g.attributes.position.array, v * 3);
    N.set(g.attributes.normal.array, v * 3);
    Q.set(g.attributes.uv.array, v * 2);
    for (const k of g.index.array) I[i++] = k + v;
    v += g.attributes.position.count;
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.BufferAttribute(P, 3));
  o.setAttribute('normal', new T.BufferAttribute(N, 3));
  o.setAttribute('uv', new T.BufferAttribute(Q, 2));
  o.setIndex(new T.BufferAttribute(I, 1));
  return o;
}
/* a cross-section (z, y) drawn out along the road */
/* cut across every so often: one triangle a few centimetres high and hundreds of metres long gets a depth so rough that it shines through the vehicle */
export function extrude(prof, x0, x1, closed) {
  const xs = [x0, ...[-900, -400, -150, -70, -34, -16, -7, 0, 7, 16, 34, 70, 150, 400, 900].filter(x => x > x0 && x < x1), x1],
    P = [],
    N = [],
    Q = [],
    I = [],
    n = prof.length - (closed ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const [z0, y0] = prof[i],
      [z1, y1] = prof[(i + 1) % prof.length],
      l = Math.hypot(z1 - z0, y1 - y0) || 1,
      nz = -(y1 - y0) / l,
      ny = (z1 - z0) / l,
      b = P.length / 3;
    xs.forEach((x, j) => {
      P.push(x, y0, z0, x, y1, z1);
      N.push(0, ny, nz, 0, ny, nz);
      Q.push(x, 0, x, 1);
      const k = b + 2 * j;
      if (j) I.push(k - 2, k - 1, k, k, k - 1, k + 1);
    });
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  o.setIndex(I);
  return o;
}
/* pipes along the road: at z and y, r thick. And several at once, at(i) = [z, y, r] */
const ring = (z, y, r, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (-i / n) * 6.2832;
    return [z + r * Math.cos(a), y + r * Math.sin(a)];
  });
export const rod = (z, y, r, X, n = 8) => extrude(ring(z, y, r, n), -X, X),
  rods = (n, at, X) => join(Array.from({ length: n }, (_, i) => rod(...at(i), X, 6)));
