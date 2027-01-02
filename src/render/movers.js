/* What moves through the world by itself, as the scene tells of it, and who of them gets one of the slots that shaders know (inputs/movers.js). */
import * as T from '../../three.js';
import { MOST, setCount, setMover, setOthers } from './inputs/movers.js';
import { Q } from './quality.js';

const NONE = new T.Matrix4().multiplyScalar(0);

const NOWHERE = new T.Vector3(),
  /* what has no lamps and does not roll */
  plain = ({ min, max }) => ({
    half: [Math.max(-min.x, max.x), max.y, Math.max(-min.z, max.z)],
    head: NOWHERE,
    tail: NOWHERE,
    wheels: [0, 0].map(x => ({ x, r: 1 })),
    between: [0, 0],
    track: 0
  });

/* One of them. It is told once what it is:
     root      all that belongs to it. Where root is, it is; the scene moves and turns that
     box       the space that it takes up, in its own metres
     size      half: half its length, its height, half its width.  head, tail: where its lamps are, those on its right.  wheels: [front, rear], each { x, r }.  between: how far to the side they begin and end.  track: how far to the side they touch the road
     stands()  something that changes when its parts move against each other, as far as its shadow shows that
     glasses   its looking glasses (mirrors/rear.js), body: what these are fixed to
     middle    where the picture of its surroundings is taken from that it mirrors (mirrors/around.js), in its own metres
   All but root and box can be left out: then it has no lamps, no wheels and no glasses.
   and for each picture how it goes: speed, head and tail (how strong its lamps are), there, flash */
export class Mover {
  constructor({ root, box, size, stands = () => '', glasses = [], body = root, middle }) {
    Object.assign(this, { root, box, size: { ...plain(box), ...size }, stands, glasses, body, middle });
    this.speed = this.head = this.tail = 0;
    this.there = true;
    this.flash = { strong: 0, at: new T.Vector3(), colour: [1, 0.55, 0.22] };
    /* place: from the mover to the picture, into: back again, was: place, in the picture before, drift: how far each of its points has come since */
    this.place = new T.Matrix4();
    this.into = new T.Matrix4();
    this.was = null;
    this.drift = new T.Matrix4().copy(NONE);
  }
  /* where it is now.  first: there is no picture before */
  stand(first) {
    this.root.updateMatrixWorld();
    this.place.copy(this.root.matrixWorld);
    this.into.copy(this.place).invert();
    const { place, was } = this;
    this.drift.copy(NONE);
    if (was && !first) this.drift.elements.forEach((_, i, e) => (e[i] = was.elements[i] - place.elements[i]));
  }
  /* a picture has been taken: remembers where it was, and where all its parts were (screen/first.js) */
  moved() {
    (this.was ||= new T.Matrix4()).copy(this.place);
    this.root.traverse(o => {
      if (o.isMesh) (o.userData.was ||= new T.Matrix4()).copy(o.matrixWorld);
    });
  }
  /* gives back what the graphics chip holds for its shadows */
  free() {
    for (const m of this.throwers || []) if (m.geometry.userData.own) m.geometry.dispose();
    for (const t of this.print?.slices || []) t.dispose();
  }
}

/* LOYAL: one that has a slot keeps it until another one is so much nearer, or two at the same distance would take turns */
const LOYAL = 0.85;
export function slots() {
  const taken = Array(MOST).fill(null),
    at = new T.Vector3();
  const give = (i, m) => {
    if (taken[i] === m) return;
    taken[i]?.root.traverse(o => o.material && mark(o.material, -1));
    taken[i] = m;
    m?.root.traverse(o => o.material && mark(o.material, i));
  };
  const mark = (material, i) => {
    if (material.isMover) material.slot = i;
  };
  return {
    taken,
    /* Before a picture.  list: all movers, the one that the picture is about first, or nothing in its place.  cam: those next to it come first; there are as many as Q.movers says */
    pick(list, cam, first) {
      const [main = null, ...others] = list;
      setOthers(others.length > 0);
      for (const m of list) m?.stand(first);
      const near = m => at.setFromMatrixPosition(m.place).distanceTo(cam.position) * (taken.includes(m) ? LOYAL : 1),
        most = Math.min(MOST, Q.movers.value) - 1,
        chosen = new Set(
          others.length > most
            ? others
                .map(m => [near(m), m])
                .sort((a, b) => a[0] - b[0])
                .slice(0, most)
                .map(q => q[1])
            : others
        );
      give(0, main);
      for (let i = 1; i < MOST; i++) if (taken[i] && !chosen.delete(taken[i])) give(i, null);
      for (const m of chosen) give(taken.indexOf(null, 1), m);
      taken.forEach((m, i) => setMover(i, m));
      setCount(taken.findLastIndex(Boolean) + 1);
      return taken;
    }
  };
}
