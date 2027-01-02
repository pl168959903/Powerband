/* What lies around the mover that the picture is about, as its bodywork mirrors it and is lit by it. Taken from its middle, without itself, and always up to date: one side after the other while it drives, nothing while it stands. Other movers take the same pictures.
   The sides face where the world does, so it makes no difference that a mover turns.
   Three steps, all on small pictures:
     six sides    (six.js) with how far away everything is
     whole        all directions on one picture (fold.js), each side moved on by the way that was gone since it was taken. So things glide along the paint, though one side is several pictures old
     soft         the same less and less sharp, for paint that is not polished: GLOSS, and last of all the light that falls on a dull surface
   three.js has such pictures, too (PMREMGenerator). Those are made in one go, with 256 looks for every point: too much for a phone several times a second, and they cannot tell distances */
import * as T from '../../../three.js';
import {
  Fn,
  If,
  Loop,
  cos,
  cross,
  dot,
  float,
  floor,
  fwidth,
  length,
  max,
  min,
  mix,
  normalize,
  screenCoordinate,
  screenUV,
  select,
  sin,
  smoothstep,
  sqrt,
  uniformArray,
  vec2,
  vec3,
  vec4
} from '../../../three.js';
import { origin, since } from '../inputs/origin.js';
import { evenly, plainly } from '../lights/dome.js';
import { Q } from '../quality.js';
import { drawn, shared, sheet } from '../tools/nodes.js';
import { fromFold, toFold } from './fold.js';
import { fromSheet, sideOf } from './six.js';

/* CENTRE: where it is taken from, as the mover sees it, metres. A mover may say so itself (middle).  Not at x = 0: surfaces are cut there, and a corner exactly beside the camera spoils the picture on some chips.  SIZE: points of one side; WHOLE: of the unfolded picture; MID, SMALL: of the soft ones
   GLOSS: how rough the surfaces are that the soft pictures are meant for, as three.js counts it. RAYS: how many looks one point of them is made of
   HASTE: how soon a side is out of date: what it goes towards or away from, what is beside it, and above and below it. What is beside it goes by the fastest */
const CENTRE = new T.Vector3(0.31, 0.9, 0.013),
  SIZE = 256,
  WHOLE = 512,
  MID = 100,
  SMALL = 50,
  GLOSS = [0.34, 0.55, 0.8],
  RAYS = 64,
  HASTE = { along: 1, beside: 2, up: 1.6, down: 0.8 },
  FAR = 40;
const sides = drawn(),
  whole = drawn(),
  soft = drawn(),
  middle = drawn(),
  moved = uniformArray(
    Array.from({ length: 6 }, () => new T.Vector3()),
    'vec3'
  ),
  on = shared(1), // 0: none of these pictures are wanted, a plain sky and a plain ground stand in for them (Q.around)
  C = shared(CENTRE.clone()); // where that is in the picture

/* direction D, as seen from the middle now. What was t metres away when its side was taken has come nearer, or has gone by: the point is looked for where it was then. Two tries are enough */
const unfolded = sheet(() => {
  const D = fromFold(screenUV, WHOLE).toVar(),
    look = Q => {
      const s = sideOf(Q);
      return { on: fromSheet(sides, s, SIZE).toVar(), by: moved.element(s.side.toInt()).toVar() };
    };
  const first = look(D),
    W = D.mul(first.on.a).add(first.by).toVar(),
    then = look(W),
    t = max(dot(normalize(W).mul(then.on.a).sub(then.by), D), 0.3),
    last = look(D.mul(t).add(then.by));
  return vec4(last.on.rgb, length(D.mul(t)));
});
/* a smaller edition of it: each point the mean of those it covers */
const halved = sheet(() => {
  const o = vec4(0).toVar(),
    by = 1.4 / MID;
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1]) o.addAssign(whole.sample(toFold(fromFold(screenUV.add(vec2(x, y).mul(by / 2.8)), MID), WHOLE)).level(0));
  return o.div(9);
});
/* the sheet of soft pictures: on the left the smaller edition, next to it those for GLOSS and the one for dull surfaces. Each of their points takes RAYS looks, close together or far apart as such a surface would send the light (GGX); where they are far apart, at an even smaller edition, or there would be gaps between them */
const blurred = sheet(() => {
  const p = screenCoordinate.xy.toVar(),
    o = vec4(0).toVar();
  If(p.x.lessThan(MID), () => {
    o.assign(middle.sample(p.div(MID)).level(0));
  }).Else(() => {
    const q = p.sub(vec2(MID, 0)).toVar(),
      cell = floor(q.div(SMALL)).toVar(),
      n = cell.x.add(cell.y.mul(2)).toVar(),
      N = fromFold(q.sub(cell.mul(SMALL)).div(SMALL), SMALL).toVar(),
      A = normalize(cross(select(N.y.abs().lessThan(0.9), vec3(0, 1, 0), vec3(1, 0, 0)), N)).toVar(),
      B = cross(N, A).toVar(),
      dull = n.greaterThan(2.5),
      a2 = select(n.lessThan(0.5), float(GLOSS[0] ** 4), select(n.lessThan(1.5), float(GLOSS[1] ** 4), float(GLOSS[2] ** 4))).toVar(),
      all = float(0).toVar(),
      fine = select(n.lessThan(0.5), float(0), min(n, 2)).toVar();
    Loop(RAYS, ({ i }) => {
      const u = float(i).add(0.5).div(RAYS).toVar(),
        a = float(i).mul(2.39996).toVar(),
        up = select(
          dull,
          sqrt(u.oneMinus()),
          u
            .oneMinus()
            .div(u.mul(a2.sub(1)).add(1))
            .mul(2)
            .sub(1)
        ).toVar(),
        w = select(dull, float(1), max(up, 0)).toVar(),
        flat = sqrt(max(up.mul(up).oneMinus(), 0));
      const L = N.mul(up)
        .add(
          A.mul(cos(a))
            .add(B.mul(sin(a)))
            .mul(flat)
        )
        .toVar();
      o.addAssign(middle.sample(toFold(L, MID)).level(fine).mul(w));
      all.addAssign(w);
    });
    o.divAssign(all);
  });
  return o;
});

/* the soft picture number k in the direction d: 0 the smaller edition, 1 to 3 those for GLOSS, 4 the dull one */
const softly = (k, d) => {
  const [x, y, size] = k ? [MID + SMALL * ((k - 1) % 2), SMALL * ((k - 1) >> 1), SMALL] : [0, 0, MID];
  return soft
    .sample(
      toFold(d, size)
        .mul(size)
        .add(vec2(x, y))
        .div(vec2(MID + 2 * SMALL, MID))
    )
    .level(0);
};
/* how bright a white surface gets from all around that faces N */
export const lightFrom = Fn(
  ([N]) => {
    const o = evenly(N).toVar();
    If(on.greaterThan(0), () => {
      o.assign(softly(4, N).rgb);
    });
    return o;
  },
  { N: 'vec3', return: 'vec3' }
);
/* What a surface at P mirrors in the direction R. It is not in the middle of the vehicle, so what is near is seen from there in another direction: first it is asked how far away the thing is.  spread: by how much R turns from one point of the picture to the next: on a small round part all around is seen at once, which would glitter */
const mirrored = Fn(
  ([P, R, rough, spread]) => {
    const at = P.sub(C).toVar(),
      a = max(rough.mul(rough), spread.mul(0.5)).toVar(),
      t = softly(0, R).a.toVar(),
      o = vec3(0).toVar();
    const D = R.mul(t).add(at).toVar();
    t.mulAssign(softly(0, normalize(D)).a.div(length(D)).clamp(0.4, 2));
    D.assign(normalize(R.mul(t).add(at)));
    const [g1, g2, g3] = GLOSS.map(g => g * g),
      to = (k, d) => softly(k, d).rgb;
    If(a.lessThan(g1), () => {
      o.assign(to(0, D));
      If(a.lessThan(0.02), () => {
        o.assign(mix(whole.sample(toFold(D, WHOLE)).level(0).rgb, o, smoothstep(0.003, 0.02, a)));
      }).Else(() => {
        o.assign(mix(o, to(1, D), smoothstep(0.02, g1, a)));
      });
    })
      .ElseIf(a.lessThan(g2), () => {
        o.assign(mix(to(1, D), to(2, D), a.sub(g1).div(g2 - g1)));
      })
      .Else(() => {
        o.assign(mix(to(2, D), mix(to(3, D), to(4, D), smoothstep(g3, 1, a)), min(a.sub(g2).div(g3 - g2), 1)));
      });
    return o;
  },
  { P: 'vec3', R: 'vec3', rough: 'float', spread: 'float', return: 'vec3' }
);
const mirroredOrPlain = Fn(
  ([P, R, rough, spread]) => {
    const o = vec3(0).toVar();
    If(on.greaterThan(0), () => {
      o.assign(mirrored(P, R, rough, spread));
    }).Else(() => {
      o.assign(plainly(R, rough));
    });
    return o;
  },
  { P: 'vec3', R: 'vec3', rough: 'float', spread: 'float', return: 'vec3' }
);
export const mirroredAt = (P, R, rough) => mirroredOrPlain(P, R, rough, length(fwidth(R)));

/* One set of pictures. There are two: one for the picture in use, one for whatever is drawn beside it, such as the buttons of the menus; neither spoils the other */
export class Around {
  static SIZE = SIZE;
  constructor(camera) {
    const target = (x, y = x, o) => new T.RenderTarget(x, y, { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.camera = camera;
    this.sheet = camera.sheet();
    this.whole = target(WHOLE);
    this.mid = target(MID, MID, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true });
    this.soft = target(MID + 2 * SMALL, MID);
    /* at: where in the world each side was taken from, nothing: there is none; old: sides that show light that has changed since; due: how many sides may be drawn by now */
    this.at = SIDES_NONE();
    this.old = new Set();
    this.key = '';
    this.due = 0;
  }
  /* from now on this is the set that the shaders read */
  use() {
    sides.value = this.sheet.texture;
    whole.value = this.whole.texture;
    middle.value = this.mid.texture;
    soft.value = this.soft.texture;
  }
  forget() {
    this.key = '';
  }
  /* Before a picture.  draw(cam): draws all but the mover that the picture is about, main, if there is one.  key: another place or another light, lit, stirs: something that changes when the lamps of movers do, or when others move */
  update(R, draw, [key, lit, stirs], main) {
    on.value = Q.around.value ? 1 : 0;
    if (!on.value) return this.forget();
    C.value.copy(main?.middle || CENTRE);
    if (main) C.value.applyMatrix4(main.place);
    const gone = (i, to) => since(FROM.copy(this.at[i]).sub(C.value), to),
      way = this.at.map((a, i) => (a ? gone(i, WAYS[i]).length() : NaN));
    if (key !== this.key || way.some(w => !(w < FAR))) {
      this.key = key;
      this.at = SIDES_NONE();
      this.due = 6;
    } else {
      if (lit !== this.lit || stirs !== this.stirs) this.old = new Set(way.keys());
      if (way.every(w => !w) && !this.old.size) return;
      this.due = Math.min(this.due + Q.around.value, 6);
    }
    this.lit = lit;
    this.stirs = stirs;
    const ago = i => (this.at[i] ? (gone(i, WAYS[i]).length() + (this.old.has(i) ? 1 : 0)) * haste(i, WAYS[i]) : 1e9);
    while (this.due >= 1) {
      this.due--;
      const i = [0, 1, 2, 3, 4, 5].reduce((a, b) => (ago(b) > ago(a) ? b : a));
      if (!ago(i)) break;
      this.camera.take(this.sheet, i, C.value, draw);
      this.at[i] = origin().add(C.value);
      this.old.delete(i);
    }
    this.at.forEach((_, i) => gone(i, moved.array[i]));
    for (const [step, to] of [
      [unfolded, this.whole],
      [halved, this.mid],
      [blurred, this.soft]
    ]) {
      R.setRenderTarget(to);
      step.render(R);
    }
    R.setRenderTarget(null);
  }
}
const SIDES_NONE = () => Array(6).fill(null);
/* how far it has come since each side was taken, worked out again and again.  haste: the sides are +x, -x, +y, -y, +z, -z; how soon the i-th one is out of date on the way `by` */
const WAYS = Array.from({ length: 6 }, () => new T.Vector3()),
  FROM = new T.Vector3();
const haste = (i, by) =>
  i === 2 ? HASTE.up : i === 3 ? HASTE.down : HASTE.beside + ((HASTE.along - HASTE.beside) * Math.abs(i < 2 ? by.x : by.z)) / (Math.hypot(by.x, by.z) || 1);
