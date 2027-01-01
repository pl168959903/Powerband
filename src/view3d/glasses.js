/* The looking glasses of a vehicle: those at its doors or handlebars, and the one inside a car. In the models they stand about right; here each is turned as its driver would have set it, so that the road behind is seen from the seat. */
import * as T from '../../three.js';

/* APART: glasses further apart than this are two, metres.  ASIDE: nearer to the middle than this is the one inside. ROUND: those outside are a little curved, to show more: the radius, metres; INSIDE is flat
   OUT, DOWN: how far those outside are turned outwards, and all downwards, as a share of what they show: their inner edge shows the flank of the vehicle, and there is more road than sky
   SPARE: so much more is drawn than is seen from the seat, for when the head moves */
const APART = 0.12,
  ASIDE = 0.15,
  ROUND = 1.4,
  INSIDE = 1e6,
  OUT = 0.48,
  DOWN = 0.22,
  SPARE = 1.25;

/* parts: [{ g: geometry, twin: there is the same on the other side }], eye: where the driver looks from (nothing: straight ahead from above the middle).
   Gives { geometry, list }: all glasses as one, and for each: at: its middle, way: where it looks, up, right, and how much it shows around that, as tangents: x and y from one edge to the other */
export function glasses(parts, eye) {
  const points = [],
    faces = [];
  for (const { g, twin } of parts)
    for (const s of twin ? [1, -1] : [1]) {
      const first = points.length,
        { position, ao } = g.attributes,
        ix = g.index.array;
      for (let i = 0; i < position.count; i++)
        points.push({ p: new T.Vector3().fromBufferAttribute(position, i).multiply(new T.Vector3(1, 1, s)), ao: ao.getX(i) });
      for (let i = 0; i < ix.length; i += 3) faces.push(ix[i] + first, ix[i + (s > 0 ? 1 : 2)] + first, ix[i + (s > 0 ? 2 : 1)] + first);
    }
  if (!points.length) return { geometry: null, list: [] };
  const groups = [];
  let last = -Infinity;
  for (const q of [...points].sort((a, b) => a.p.z - b.p.z)) {
    if (q.p.z - last > APART) groups.push([]);
    groups.at(-1).push(q);
    last = q.p.z;
  }
  const from = eye ? new T.Vector3(...eye) : new T.Vector3(-0.3, 1.2, 0),
    list = groups.map(group => aim(group, from));
  const geometry = new T.BufferGeometry(),
    put = (name, array, n, unit) => geometry.setAttribute(name, new T.BufferAttribute(array, n, unit));
  put('position', new Float32Array(points.flatMap(q => q.p.toArray())), 3);
  put('normal', new Int16Array(points.flatMap(q => [...q.n.toArray().map(x => Math.round(x * 32767)), 0])), 4, true);
  put('ao', new Float32Array(points.map(q => q.ao)), 1);
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(faces), 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { geometry, list };
}

/* turns one glass (its points get n, which way they face) and says what it shows */
function aim(points, eye) {
  const box = new T.Box3().setFromPoints(points.map(q => q.p)),
    at = box.getCenter(new T.Vector3()),
    side = Math.abs(at.z) < ASIDE ? 0 : Math.sign(at.z),
    radius = side ? ROUND : INSIDE,
    sight = at.clone().sub(eye).normalize(),
    way = new T.Vector3(-1, 0, 0),
    right = new T.Vector3(),
    up = new T.Vector3(),
    d = new T.Vector3();
  let x, y;
  const show = () => {
    const n = way.clone().sub(sight).normalize();
    right.crossVectors(way, new T.Vector3(0, 1, 0)).normalize();
    up.crossVectors(right, way);
    x = [Infinity, -Infinity];
    y = [Infinity, -Infinity];
    for (const q of points) {
      d.copy(q.p).sub(at);
      q.n = n
        .clone()
        .addScaledVector(d.addScaledVector(n, -d.dot(n)), 1 / radius)
        .normalize();
      d.copy(q.p).sub(eye).normalize().reflect(q.n);
      const f = d.dot(way);
      for (const [on, a] of [
        [x, d.dot(right) / f],
        [y, d.dot(up) / f]
      ]) {
        on[0] = Math.min(on[0], a);
        on[1] = Math.max(on[1], a);
      }
    }
  };
  show();
  const out = (side * OUT * (x[1] - x[0])) / 2,
    down = (-DOWN * (y[1] - y[0])) / 2;
  way.set(-1, down, out).normalize();
  show();
  const wider = ([a, b]) => [a - ((b - a) * (SPARE - 1)) / 2, b + ((b - a) * (SPARE - 1)) / 2];
  return { at, way, right, up, x: wider(x), y: wider(y) };
}
