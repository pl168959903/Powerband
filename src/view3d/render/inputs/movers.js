/* What moves through the world by itself: vehicles, people, whatever has a place and a direction of its own. Each throws a shadow and may carry lamps.
   A shader cannot know any number of them. There are MOST slots, and movers.js one folder up says who has one; slot 0 belongs to the one that the picture is about.
   A mover has metres of its own: x forward, y up, z to its right, from the point between its wheels or feet on the ground. Where its lamps are is said in those, so nothing has to change when it turns. Hence three ways to say where something is, with those of origin.js:
     P            in the picture
     world(P)     in the world
     m.to(P)      on the mover m
   The figures of a slot, four by four:
     0-2   the three rows of the matrix from the picture to the mover
     3     half its length, its height, half its width; 1: it is there, 0: it is not, and throws no shade
     4, 5  its headlamps, its tail lamps: where the one on the right is (there is another one on the left), and how strong
     6, 7  a flame: where, and how strong; its colour, and then metres a second, how fast the mover goes
     8     its wheels: where the front one is along x, its radius, and the same for the rear one
     9     its wheels: how far to the side they begin and end, and where they touch the road
     10-12 how far each of its points has come in the picture since the one before: the three rows of a matrix, from a point on the mover to metres */
import * as T from '../../../../three.js';
import { If, Loop, dot, int, renderGroup, uniformArray, vec3 } from '../../../../three.js';
import { shared } from '../tools/nodes.js';

export const MOST = 8;
const ROWS = 13,
  rows = Array.from({ length: MOST * ROWS }, () => new T.Vector4()),
  figures = uniformArray(rows, 'vec4').setGroup(renderGroup);

/* count: slots from this one on are empty */
export const Movers = { count: shared(0) };

/* the mover in slot i, for a shader. i: a number, or a figure of the shader */
export function mover(i) {
  const row = typeof i === 'number' ? k => figures.element(i * ROWS + k) : k => figures.element(i.toInt().mul(ROWS).add(k)),
    [a, b, c] = [row(0), row(1), row(2)];
  return {
    /* from the picture to the mover, a place and a direction; and back again */
    to: P => vec3(dot(a.xyz, P).add(a.w), dot(b.xyz, P).add(b.w), dot(c.xyz, P).add(c.w)),
    turned: D => vec3(dot(a.xyz, D), dot(b.xyz, D), dot(c.xyz, D)),
    from: p =>
      a.xyz
        .mul(p.x.sub(a.w))
        .add(b.xyz.mul(p.y.sub(b.w)))
        .add(c.xyz.mul(p.z.sub(c.w))),
    back: d => a.xyz.mul(d.x).add(b.xyz.mul(d.y)).add(c.xyz.mul(d.z)),
    /* whole rows, of which the shader takes what it needs: a part of a part, as in .xyz.x, of a list of figures is more than Chrome 153 can compile with WebGPU */
    half: row(3),
    there: row(3).w,
    headAt: row(4),
    head: row(4).w,
    tailAt: row(5),
    tail: row(5).w,
    flashAt: row(6),
    flash: row(6).w,
    flashColour: row(7),
    speed: row(7).w,
    wheels: row(8),
    between: row(9),
    track: row(9).z,
    /* p: a point on it. In metres along x, y and z of the picture */
    moved: p => vec3(...[10, 11, 12].map(k => dot(row(k).xyz, p).add(row(k).w)))
  };
}
/* in a shader: f(m, i) for each of them that is there */
export const each = f =>
  Loop(Movers.count.toInt(), ({ i }) => {
    const k = i.toVar(), // a loop inside of this one would take its name
      m = mover(k);
    If(m.there.greaterThan(0), () => {
      f(m, k);
    });
  });

/* The same for the shader of a surface. A loop makes a shader slow to make, and there are hundreds of those: with loops the start took twice as long. So as long as there is nobody but the one in slot 0, they know only that one; when others come they are all made anew.
     alone         nobody else is there: whatever moves belongs to the one in slot 0
     eachOnThis    each(), for a surface
     twofold       a function for shaders that has eachOnThis() in it: it is written once for either case
     surface       a material whose shader has: three.js makes it anew when its version is another, and keeps those with another name apart */
let others = false,
  turns = 0;
export function setOthers(on) {
  if (on !== others) turns++;
  others = on;
}
export const alone = () => !others;
export const eachOnThis = f => {
  if (others) return each(f);
  const m = mover(0);
  If(m.there.greaterThan(0), () => {
    f(m, int(0));
  });
};
export const twofold = make => {
  const made = {};
  return (...a) => (made[others] ||= make())(...a);
};
export function surface(material) {
  let own = 0;
  const name = material.customProgramCacheKey;
  Object.defineProperties(material, {
    version: { get: () => own + turns, set: v => (own = v - turns) },
    customProgramCacheKey: {
      value() {
        return name.call(this) + (others ? ' others' : '');
      }
    }
  });
}

const put = (i, k, ...q) => rows[i * ROWS + k].set(...q);
const matrix = (i, k, m, by = 1) => {
  const e = m.elements;
  for (let j = 0; j < 3; j++) put(i, k + j, e[j] * by, e[j + 4] * by, e[j + 8] * by, e[j + 12] * by);
};
/* m: a Mover (movers.js), nothing: the slot is empty */
export function setMover(i, m) {
  if (!m) return void (rows[i * ROWS + 3].w = 0);
  const { half, head, tail, wheels, between, track } = m.size,
    { flash } = m;
  matrix(i, 0, m.into);
  put(i, 3, ...half, m.there ? 1 : 0);
  put(i, 4, head.x, head.y, head.z, m.head);
  put(i, 5, tail.x, tail.y, tail.z, m.tail);
  put(i, 6, flash.at.x, flash.at.y, flash.at.z, flash.strong);
  put(i, 7, ...flash.colour, m.speed);
  put(i, 8, wheels[0].x, wheels[0].r, wheels[1].x, wheels[1].r);
  put(i, 9, ...between, track, 0);
  matrix(i, 10, m.drift);
}
export function setCount(n) {
  Movers.count.value = n;
}
/* something that changes when one of them moves or its lamps do; only when lamps do, flames aside; only when another than the first one moves */
const told = (from, ks, f) => {
  const o = [];
  for (let i = from; i < Movers.count.value; i++) for (const k of ks) o.push(f(rows[i * ROWS + k]));
  return o.join();
};
export const state = () => told(0, [0, 1, 2, 3, 4, 5, 6], r => r.toArray().join()),
  lit = () => told(0, [4, 5], r => r.w),
  stirs = () => told(1, [0, 1, 2, 3], r => r.toArray().join());

/* does f with some of their lights off.  k: where how strong they are stands */
const off = ks => f => {
  const all = [...Array(MOST).keys()].flatMap(i => ks.map(k => rows[i * ROWS + k])),
    was = all.map(r => r.w);
  for (const r of all) r.w = 0;
  try {
    return f();
  } finally {
    all.forEach((r, i) => {
      r.w = was[i];
    });
  }
};
export const withoutLamps = off([4, 5]),
  withoutFlash = off([6]);
