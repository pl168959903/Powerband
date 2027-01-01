/* Buildings: houses close to the road (fronts) with their balconies, roofs and signs, towers further away, a mast of steel, and the city on the horizon, which is part of the sky. By day glass and stone, in the evening lit windows, at night also the red lamps on the roofs. */
import * as T from '../../three.js';
import {
  abs,
  attribute,
  cross,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  length,
  max,
  min,
  mix,
  mod,
  normalize,
  pow,
  select,
  sin,
  smoothstep,
  step,
  varying,
  vec2,
  vec3
} from '../../three.js';
import { Mood } from './kit/mood.js';
import { boxG, extrude, join } from './kit/shapes.js';
import { Clock } from './render/inputs/clock.js';
import { Sky } from './render/inputs/sky.js';
import { skyAt } from './render/lights/dome.js';
import { mat } from './render/matter/index.js';
import { many } from './render/matter/placing.js';
import { band, chance, sq } from './render/tools/nodes.js';
import { noise } from './render/tools/noise.js';

/* k0: a whole number that comes with a grain of error from between the corners; chance() would make a speck of it */
/* how many of the windows are lit: from the lamps along the road and the lights of the town */
const evening = () => max(Mood.town, smoothstep(0, 90, Mood.street).mul(0.55));
/* what is seen behind the windows: warm or cold light, or nothing.  i: which window, much: how many are lit, 0 .. 1 */
export const inside = (i, much) => {
  const r = chance(i).toVar(),
    s = chance(i.add(0.37)).toVar();
  return mix(vec3(1, 0.66, 0.34), vec3(0.74, 0.88, 1), step(0.72, s))
    .mul(step(r, much))
    .mul(s.mul(0.9).add(0.35));
};
/* list: [x, y, z, 0, deep, high, wide, kind]. kind: any number, it says how the front is made: bands of glass, single windows, or balconies.  street: how high the street lies on which they stand */
export function towers(list, { street = 0, ...o } = {}) {
  return many(
    boxG(1, 1, 1, 0, 0.5, 0),
    mat(
      ({ W, N, V, uv, k: k0 }) => {
        const k = floor(k0.add(0.5)).toVar(),
          high = W.y.sub(street),
          top = step(0.5, N.y).toVar(),
          r = fract(k.mul(0.381)).toVar(),
          kind = mod(k, 3).toVar(),
          across = select(abs(N.x).greaterThan(0.5), W.z, uv.x.mul(size.x).add(k.mul(3.7))).toVar(),
          bay = r.mul(1.6).add(2.4).toVar(),
          floorH = r.mul(0.5).add(3.1).toVar(),
          q = vec2(across.div(bay), high.div(floorH)).toVar(),
          i = floor(q)
            .add(vec2(k.mul(7), k))
            .toVar(),
          f = fract(q).toVar(),
          blur = max(fwidth(q.x), fwidth(q.y)).toVar();
        /* a window is what lies inside the frame; far away, where one takes less than a pixel, its share */
        const m = select(kind.lessThan(1), vec2(0.02, 0.3), select(kind.lessThan(2), vec2(0.2, 0.24), vec2(0.08, 0.16))).toVar(),
          soft = blur.mul(0.7).add(0.01).toVar(),
          e = min(f, f.oneMinus()).toVar(),
          pane = smoothstep(m.x.sub(soft), m.x.add(soft), e.x)
            .mul(smoothstep(m.y.sub(soft), m.y.add(soft), e.y))
            .toVar();
        pane.assign(mix(pane, m.x.mul(-2).add(1).mul(m.y.mul(-2).add(1)), smoothstep(0.35, 0.9, blur)));
        const a = noise(vec2(across.mul(0.013), high.mul(0.021))),
          wall = mix(mix(vec3(0.34, 0.33, 0.31), vec3(0.2, 0.21, 0.23), step(0.4, r)), vec3(0.42, 0.36, 0.3), step(0.8, r))
            .mul(a.g.mul(0.35).add(0.75))
            .toVar();
        wall.mulAssign(
          smoothstep(0.04, 0.0, e.y)
            .mul(0.35)
            .mul(smoothstep(0.5, 0.1, blur))
            .oneMinus()
        );
        wall.assign(mix(wall, vec3(0.12, 0.12, 0.12), top));
        const low = smoothstep(0, 14, high).mul(0.45).add(0.55),
          glass = pane.mul(top.oneMinus()).toVar(),
          R = normalize(vec3(V.x.negate(), abs(V.y).add(0.08), V.z.negate()).add(N.mul(1.2))),
          c = skyAt(R).mul(0.34).add(0.004).mul(glass).toVar();
        const some = evening().toVar(),
          much = r
            .mul(0.25)
            .add(0.22)
            .mul(smoothstep(0, 0.6, some)),
          on = inside(i, much);
        c.addAssign(
          mix(on, vec3(0.86, 0.76, 0.62).mul(much.mul(0.75)), smoothstep(0.35, 0.9, blur))
            .mul(glass)
            .mul(some)
            .mul(0.85)
        );
        /* shops at the foot, and the lamps on the roof: slowly on and off */
        c.addAssign(
          mix(vec3(0.9, 0.55, 0.3), vec3(0.4, 0.6, 0.9), step(0.5, fract(r.mul(9))))
            .mul(smoothstep(5, 3.5, high))
            .mul(some)
            .mul(0.32)
            .mul(
              chance(vec2(floor(across.div(6)), k))
                .mul(0.8)
                .add(0.2)
            )
            .mul(top.oneMinus())
        );
        return { color: wall.mul(glass.oneMinus()), gloss: 0.05, open: low, glow: c };
      },
      { inst: 1 }
    ),
    list,
    o
  );
}
/* the red lamps on the roofs of the high ones */
export const beacons = (list, o) =>
  many(
    boxG(1, 1, 1),
    mat(
      ({ k }) => ({
        glow: vec3(2.6, 0.1, 0.05)
          .mul(smoothstep(0.2, 0.9, abs(fract(Clock.now.mul(0.33).add(k.mul(0.17))).sub(0.5)).mul(2)))
          .mul(evening().mul(2.2))
          .add(vec3(0.05, 0.01, 0.01))
      }),
      { inst: 1, kind: 'light' }
    ),
    list
      .filter(q => q[5] > 48)
      .flatMap(([x, y, z, , a, h, b, k]) => [
        [x - a * 0.42, y + h + 0.8, z - b * 0.42, 0, 0.7, 0.7, 0.7, k],
        [x + a * 0.42, y + h + 0.8, z + b * 0.42, 0, 0.7, 0.7, 0.7, k]
      ]),
    o
  );
/* What the city throws up at night on everything that stands in it: strongest down in the streets. al: colour, street: how high they lie */
export const aglow = (al, W, street) =>
  al
    .mul(vec3(0.15, 0.108, 0.078))
    .mul(evening())
    .mul(exp(max(0, W.y.sub(street)).mul(-0.045)).add(0.1));

/* Houses close to the road.  kind (k, any whole number) modulo 4: 0 offices with bands of glass, 1 offices with single windows, 2 flats with balconies, 3 small houses. FLOOR: metres from floor to floor, BAY: from window to window, both by kind; PANE: what is left of that beside, below and above the glass.  storeys: how many floors make about so many metres, and how high that is; the others here count on it that a house is as high as storeys says */
const FLOOR = [3.7, 3.5, 2.95, 3.2],
  BAY = [1.6, 3.0, 3.3, 2.5],
  PANE = [
    [0.04, 0.78, 0.72],
    [0.55, 0.92, 0.85],
    [0.28, 0.06, 0.86],
    [0.6, 1.0, 0.85]
  ],
  size = varying(attribute('iS', 'vec4')),
  by = (kind, l) => l.slice(0, -1).reduceRight((r, q, i) => select(kind.lessThan(i + 0.5), q, r), l[l.length - 1]);
const STONE = [
  [0.5, 0.48, 0.44],
  [0.38, 0.31, 0.235],
  [0.185, 0.105, 0.072],
  [0.27, 0.27, 0.265],
  [0.085, 0.092, 0.105],
  [0.42, 0.4, 0.33]
];
export const storeys = (high, k) => {
  const n = Math.max(1, Math.round(high / FLOOR[k % 4]));
  return [n, n * FLOOR[k % 4]];
};
const none = () => vec3(0);
/* list as for towers(): [x, y, z, 0, along the road, high, deep, kind].  There are rooms behind the glass: where the eye goes in through a window, it meets a ceiling with its lamps, a wall or the floor, without there being any.  more(al, N, W): light that falls on the walls besides */
export function fronts(list, { street = 0, more = none, ...o } = {}) {
  return many(
    boxG(1, 1, 1, 0, 0.5, 0),
    mat(
      ({ W, N, V, k: k0, uv }) => {
        const k = floor(k0.add(0.5)).toVar(),
          kind = mod(k, 4).toVar(),
          r = fract(k.mul(0.381)).toVar(),
          top = step(0.5, N.y).toVar(),
          end = step(0.5, abs(N.x)).toVar(),
          wide = mix(size.x, size.z, end).toVar(),
          high = by(
            kind,
            FLOOR.map(q => float(q))
          ).toVar(),
          n = max(
            1,
            floor(
              wide.sub(1).div(
                by(
                  kind,
                  BAY.map(q => float(q))
                )
              )
            )
          ).toVar(),
          bay = wide.sub(1).div(n).toVar(),
          a = uv.x.mul(wide).toVar(),
          h = uv.y.mul(size.y).toVar();
        const q = vec2(a.sub(0.5).div(bay), h.div(high)).toVar(),
          i = floor(q).toVar(),
          px = q.x.sub(i.x).mul(bay).toVar(),
          py = q.y.sub(i.y).mul(high).toVar(),
          m = by(
            kind,
            PANE.map(q => vec3(...q))
          ).toVar(),
          head = high.mul(m.z).toVar(),
          soft = max(fwidth(a), fwidth(h)).toVar(),
          blur = soft.div(1.9).toVar(),
          rim = min(min(px, bay.sub(px)).sub(m.x), min(py.sub(m.y), head.sub(py))).toVar();
        /* where there is glass. The ends of a house have a window here and there only. Far away, where one takes less than a pixel, its share */
        const some = step(0, i.x)
            .mul(step(i.x, n.sub(0.5)))
            .mul(top.oneMinus())
            .mul(mix(1, step(0.7, chance(vec2(i.x, k.mul(1.3).add(9)))), end))
            .toVar(),
          pane = mix(
            smoothstep(soft.mul(-0.6), soft.mul(0.6).add(0.004), rim),
            bay.sub(m.x.mul(2)).div(bay).mul(head.sub(m.y)).div(high),
            smoothstep(0.35, 0.9, blur)
          )
            .mul(some)
            .toVar();
        /* the wall: tiles, a joint at every floor, dirt that ran down from the sills and the edge of the roof */
        const c = floor(r.mul(5.99)),
          stone = by(
            c,
            STONE.map(q => vec3(...q))
          ),
          g = noise(vec2(a.mul(0.045).add(k.mul(0.37)), h.mul(0.06))).toVar(),
          run = noise(vec2(a.mul(0.83).add(k.mul(0.21)), h.mul(0.045))).toVar(),
          wall = stone.mul(g.g.mul(0.4).add(0.72)).mul(run.g.mul(0.3).add(0.8)).toVar(),
          tiled = step(0.5, fract(r.mul(7.3)));
        wall.mulAssign(
          max(band(mod(a, 0.3), 0.15, 0.014), band(mod(h, 0.1), 0.05, 0.012))
            .mul(tiled)
            .mul(0.34)
            .oneMinus()
        );
        wall.mulAssign(band(py, 0, 0.06).mul(0.4).oneMinus());
        wall.mulAssign(
          smoothstep(0.55, 0.9, run.b)
            .mul(smoothstep(m.y.sub(1.2), m.y, py))
            .mul(step(py, m.y))
            .mul(step(m.x, px))
            .mul(0.3)
            .oneMinus()
        );
        wall.mulAssign(smoothstep(size.y.sub(2.2), size.y, h).mul(run.b).mul(0.45).oneMinus());
        wall.assign(mix(wall, vec3(0.15, 0.15, 0.145).mul(g.b.mul(0.6).add(0.6)), top));
        const low = smoothstep(street, street + 26, W.y)
            .mul(0.5)
            .add(0.5)
            .toVar(),
          deep = step(1.5, kind).mul(step(kind, 2.5)).mul(end.oneMinus()).toVar();
        /* into the room. al, up, into: the way the eye goes, along the wall, upwards, and through it */
        const R = V.negate(),
          al = dot(R, cross(vec3(0, 1, 0), N)).toVar(),
          up = R.y.toVar(),
          into = max(0.02, dot(R, N).negate()).toVar(),
          office = step(kind, 1.5).toVar(),
          broad = mix(bay, bay.mul(6), office).toVar(),
          rx = mix(px, mod(q.x, 6).mul(bay), office),
          ceil = high.sub(0.35),
          at = float(1).div(max(abs(al), 0.001));
        const tb = mix(3.4, 6.5, office).div(into).toVar(),
          ts = select(al.greaterThan(0), broad.sub(rx), rx).mul(at).toVar(),
          tu = select(up.greaterThan(0), ceil.sub(py), py)
            .div(max(abs(up), 0.001))
            .toVar(),
          t = min(tb, min(ts, tu)).toVar(),
          flat = step(tu, t.add(0.001)),
          above = flat.mul(step(0, up)).toVar(),
          hx = rx.add(al.mul(t)).toVar(),
          hy = py.add(up.mul(t)).toVar(),
          hz = into.mul(t).toVar();
        const id = vec2(mix(i.x, floor(q.x.div(6)), office), i.y)
            .add(vec2(k.mul(7.1), k.mul(0.31)))
            .toVar(),
          luck = chance(id).toVar(),
          other = chance(id.add(0.37)).toVar(),
          lamp = mix(
            smoothstep(1.1, 0.2, length(vec2(hx.sub(broad.mul(0.5)), hz.sub(1.7)))).mul(2.4),
            smoothstep(0.3, 0.34, fract(hz.div(1.8)))
              .mul(smoothstep(0.62, 0.58, fract(hz.div(1.8))))
              .mul(step(fract(hx.div(1.7)), 0.8))
              .mul(2.6),
            office
          );
        const things = step(
            hy,
            chance(vec2(floor(hx.div(0.8)), id.y))
              .mul(1.1)
              .add(0.5)
          )
            .mul(0.62)
            .oneMinus(),
          room = mix(mix(hy.div(ceil).mul(0.35).add(0.3).mul(things), 0.16, flat), lamp.add(0.55), above)
            .mul(exp(hz.mul(-0.07)))
            .toVar();
        /* blinds, let down by so much; in flats mostly curtains that are drawn */
        const w2 = chance(i.add(vec2(k, 3.3))).toVar(),
          wy = py.sub(m.y).div(head.sub(m.y)),
          shut = mix(step(w2, 0.62), step(w2.mul(w2).mul(0.9).oneMinus(), wy), office),
          fold = mix(
            sin(px.mul(38))
              .mul(smoothstep(0.05, 0.015, soft))
              .mul(0.12)
              .add(sin(px.mul(5).add(w2.mul(9))).mul(0.05))
              .add(0.4),
            step(0.3, fract(py.mul(11)))
              .sub(0.7)
              .mul(smoothstep(0.03, 0.01, soft))
              .mul(0.18)
              .add(0.36),
            office
          )
            .mul(wy.mul(0.35).add(0.62))
            .mul(w2.mul(7.3).fract().mul(0.45).add(0.7))
            .add(smoothstep(0.55, 0.0, length(vec2(px.sub(bay.mul(0.5)).div(bay), wy.sub(0.8)))).mul(0.16));
        room.assign(mix(room, fold, shut));
        room.assign(mix(room, 0.4, smoothstep(0.25, 0.7, blur)));
        const much = mix(0.46, 0.55, office).add(r.sub(0.5).mul(0.2)),
          on = mix(step(luck, much), much, smoothstep(0.6, 1.3, blur)),
          tint = mix(mix(vec3(1, 0.66, 0.34), vec3(1, 0.86, 0.66), step(0.6, other)), mix(vec3(0.78, 0.9, 1), vec3(1, 0.9, 0.74), step(0.55, other)), office),
          lights = tint.mul(room).mul(on).mul(evening()).mul(1.25);
        const fr = pow(max(0, dot(N, V)).oneMinus(), 4),
          sky = skyAt(normalize(vec3(V.x.negate(), abs(V.y).add(0.08), V.z.negate()).add(N.mul(1.2))))
            .mul(fr.mul(0.55).add(0.16))
            .mul(low),
          day = room.mul(Sky.above).mul(0.05),
          frame = max(smoothstep(0.07, 0.05, rim), step(0.5, kind).mul(band(px, bay.mul(0.5), 0.05))).mul(smoothstep(0.1, 0.03, soft)),
          under = smoothstep(0, 0.22, head.sub(py)).mul(0.55).add(0.45),
          solid = mix(1, frame.mul(under).mul(0.7), pane).toVar(); // solid: how much of it is wall, or the frame of a window
        return {
          color: wall.mul(solid),
          gloss: 0.06,
          open: low.mul(mix(1, 0.55, deep)),
          glow: more(wall, N, W)
            .mul(solid)
            .add(sky.add(lights.mul(fr.oneMinus())).add(day).add(0.003).mul(frame.oneMinus()).mul(under).mul(pane))
        };
      },
      { inst: 1, casts: 1 }
    ),
    list,
    o
  );
}
/* the balconies of the flats among them, on the side of the road, between the heights from and to: a slab, and in front of it a wall of the same stone, of ribbed metal or of frosted glass */
const SHELF = extrude(
    [
      [0, 0],
      [1.05, 0],
      [1.05, 1.08],
      [1.16, 1.08],
      [1.16, -0.17],
      [0, -0.17]
    ],
    0,
    1
  ).translate(-0.5, 0, 0),
  SIDE = [-1, 1].map(s => new T.PlaneGeometry(1.16, 1.25).rotateY((s * Math.PI) / 2).translate(s * 0.5, 0.455, 0.58));
export const balconies = (list, { from, to, more = none }) =>
  many(
    join([SHELF, ...SIDE]),
    mat(
      ({ W, N, k: k0, uv }) => {
        const k = floor(k0.add(0.5)).toVar(),
          r = fract(k.mul(0.381)).toVar(),
          front = step(0.5, abs(N.z)).toVar(),
          x = uv.x.mul(size.x).toVar(),
          g = noise(vec2(x.mul(0.31).add(k.mul(0.7)), W.y.mul(0.21))).toVar(),
          what = fract(k.mul(0.729)).toVar(),
          stone = by(
            floor(r.mul(5.99)),
            STONE.map(q => vec3(...q))
          ),
          al = mix(mix(stone.mul(0.8).add(0.05), vec3(0.34, 0.33, 0.3), step(0.35, what)), vec3(0.3, 0.37, 0.36), step(0.7, what))
            .mul(g.g.mul(0.35).add(0.76))
            .toVar();
        const bar = step(0.35, what).mul(step(what, 0.7)).mul(front),
          post = abs(mod(x, 1.1).sub(0.55)).toVar();
        al.mulAssign(
          step(0.45, fract(x.mul(9)))
            .mul(smoothstep(0.1, 0.03, fwidth(x)))
            .mul(0.45)
            .mul(bar)
            .oneMinus()
        );
        al.mulAssign(smoothstep(0.03, 0.02, post).mul(front).mul(0.45).oneMinus());
        al.mulAssign(smoothstep(0.55, 0.9, g.b).mul(0.35).oneMinus());
        return { color: al, gloss: step(0.7, what).mul(front).mul(0.5).add(0.05), open: mix(0.6, 0.9, front), glow: more(al, N, W) };
      },
      { inst: 1, casts: 1 }
    ),
    list
      .filter(q => q[7] % 4 === 2)
      .flatMap(([x, y, z, , a, h, b, k]) =>
        Array.from({ length: storeys(h, k)[0] - 1 }, (_, i) => y + (i + 1) * FLOOR[2])
          .filter(v => v > from && v < to)
          .map(v => [x, v, z - (Math.sign(z) * b) / 2, z > 0 ? Math.PI : 0, a - 0.5, 1, 1, k])
      )
  );

/* Signs of light: no words, only colours and simple shapes, one below the other or side by side.  list: [x, y, z, turn, sx, sy, sz, number]; the wide sides are the ones that show them */
const HUES = [
  [0.95, 0.1, 0.07],
  [0.05, 0.32, 0.95],
  [0.98, 0.62, 0.06],
  [0.05, 0.72, 0.38],
  [0.92, 0.9, 0.84],
  [0.85, 0.08, 0.42],
  [0.04, 0.62, 0.78],
  [0.98, 0.36, 0.05]
];
export const neons = list =>
  many(
    boxG(1, 1, 1, 0, 0.5, 0),
    mat(
      ({ N, k: k0, uv }) => {
        const k = floor(k0.add(0.5)).toVar(),
          a = mix(size.z, size.x, step(0.5, abs(N.z))).toVar(),
          long = max(a, size.y).toVar(),
          short = min(a, size.y).toVar(),
          n = max(1, floor(long.div(short).add(0.5))).toVar(),
          tall = step(a, size.y).toVar(),
          q = mix(uv.x, uv.y, tall).mul(n).toVar(),
          i = floor(q).toVar(),
          f = vec2(q.sub(i), mix(uv.y, uv.x, tall))
            .sub(0.5)
            .toVar(),
          r = chance(vec2(i, k)).toVar(),
          s = chance(vec2(k, i.add(4.4))).toVar(),
          one = fract(k.mul(0.618)).toVar();
        const hue = v =>
            by(
              floor(v.mul(7.99)),
              HUES.map(q => vec3(...q))
            ),
          base = mix(hue(one), hue(r), step(0.62, s)).toVar(),
          ink = mix(vec3(0.95, 0.93, 0.86), hue(fract(r.add(0.41))), step(0.75, r)).toVar(),
          l = length(f).toVar(),
          e = max(fwidth(q), 0.004).mul(1.5).toVar(),
          on = d => smoothstep(e, e.negate(), d),
          box = max(abs(f.x), abs(f.y));
        const shape = by(floor(s.mul(6.99)), [
          on(l.sub(0.27)),
          on(abs(l.sub(0.25)).sub(0.06)),
          on(abs(fract(f.x.add(f.y).mul(3)).sub(0.5)).sub(0.22)).mul(on(box.sub(0.33))),
          on(max(abs(f.x).mul(1.6).add(f.y.mul(0.9)), f.y.negate()).sub(0.24)),
          on(abs(f.y.sub(sin(f.x.mul(13)).mul(0.1))).sub(0.07)).mul(on(box.sub(0.34))),
          on(box.sub(0.24)).mul(on(float(0.1).sub(l))),
          on(abs(abs(f.x).sub(0.15)).sub(0.07)).mul(on(abs(f.y).sub(0.28)))
        ]);
        const rim = step(0.465, box),
          al = mix(mix(base, ink, shape), vec3(0.05, 0.05, 0.055), rim).toVar(),
          side = step(short.mul(0.7), a)
            .mul(step(abs(N.y), 0.5))
            .toVar();
        al.assign(mix(vec3(0.1, 0.1, 0.105), al, side));
        return {
          color: al.mul(0.42),
          gloss: 0.25,
          open: 0.9,
          glow: al
            .mul(al)
            .mul(1.9)
            .add(al.mul(0.25))
            .mul(evening())
            .mul(side)
            .mul(mix(0.55, 1, fract(k.mul(0.273))))
        };
      },
      { inst: 1, casts: 1 }
    ),
    list
  );

/* A mast of steel lattice, high metres from the street: four legs that lean together, braced crosswise, round platforms, a rod on top. It is nowhere to be found: white, with red only where aeroplanes have to see it. By night it is lit from below, and the platforms shine. at: [x, street, z] */
export function mast([x, y, z], high) {
  const wide = 17,
    bent = 1.35,
    thin = 1.6,
    half = v => wide * (1 - v) ** bent + thin,
    S = 28,
    P = [],
    N = [],
    Q = [],
    I = [];
  for (let f = 0; f < 4; f++) {
    const c = Math.round(Math.cos((f * Math.PI) / 2)),
      s = Math.round(Math.sin((f * Math.PI) / 2)),
      b = P.length / 3;
    for (let j = 0; j <= S; j++) {
      const v = (j / S) ** 0.8,
        w = half(v),
        lean = (wide * bent * (1 - v) ** (bent - 1)) / high;
      for (const u of [-1, 1]) {
        P.push(c * u * w + s * w, v * high, c * w - s * u * w);
        N.push(s, lean, c);
        Q.push(u * 0.5 + 0.5, v);
      }
      if (j) {
        const t = b + 2 * j;
        I.push(t - 2, t - 1, t, t, t - 1, t + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  g.setIndex(I);
  /* the distance from a bar, less its thickness: a bar is never thinner than a pixel, or the mast would vanish far away */
  const bars = uv => {
    const v = uv.y,
      w = pow(v.oneMinus(), bent)
        .mul(wide * 2)
        .add(thin * 2)
        .toVar(),
      a = uv.x.sub(0.5).mul(w).toVar(),
      h = v.mul(high),
      c = v.mul(9).add(v.mul(v).mul(11)).toVar(),
      f = fract(c).toVar(),
      tall = float(high).div(v.mul(22).add(9)).toVar(),
      fine = max(fwidth(h), fwidth(a)).mul(0.55).toVar(),
      leg = w.mul(0.5).sub(abs(a)),
      slope = float(1).div(length(vec2(w.div(tall), 1))),
      x = a.div(w).add(0.5),
      d = min(abs(x.sub(f)), abs(x.add(f).sub(1)))
        .mul(w)
        .mul(slope),
      f2 = fract(c.mul(3)),
      x2 = fract(x.mul(3)),
      d2 = min(abs(x2.sub(f2)), abs(x2.add(f2).sub(1)))
        .mul(w)
        .mul(slope)
        .div(3);
    return min(
      min(leg.sub(max(0.9, fine)), min(f, f.oneMinus()).mul(tall).sub(max(0.4, fine))),
      min(d.sub(max(0.36, fine)), d2.sub(max(0.1, fine.mul(0.8))).add(smoothstep(0.5, 1.1, fine).mul(9)))
    );
  };
  const steel = mat(
    ({ N, uv, front }) => {
      const v = uv.y,
        al = mix(vec3(0.52, 0.54, 0.55), vec3(0.58, 0.1, 0.05), step(0.8, v).mul(step(0.5, fract(v.mul(15))))),
        n = select(front, N, N.negate()),
        up = exp(fract(v.mul(3.2)).mul(-1.6));
      return {
        color: al,
        normal: n,
        gloss: 0.3,
        open: 0.9,
        glow: al
          .mul(vec3(1, 0.84, 0.62))
          .mul(up.mul(1.1).add(0.22))
          .mul(select(front, float(1), float(0.55)))
          .mul(evening())
      };
    },
    { inst: 1, side: T.DoubleSide, cut: ({ uv }) => bars(uv).greaterThan(0) }
  );
  const deck = mat(
    ({ N, uv, k }) => {
      const pane = smoothstep(0.2, 0.25, uv.y)
        .mul(smoothstep(0.75, 0.7, uv.y))
        .mul(step(abs(N.y), 0.5))
        .mul(k);
      return {
        color: vec3(0.5, 0.5, 0.48).mul(pane.oneMinus()),
        gloss: 0.3,
        open: 0.9,
        glow: mix(
          vec3(0.1, 0.13, 0.2).mul(evening()),
          skyAt(N)
            .mul(0.3)
            .add(vec3(0.45, 0.72, 1).mul(evening()).mul(1.5)),
          pane
        )
      };
    },
    { inst: 1 }
  );
  return [
    many(g, steel, [[x, y, z, 0.5, 1, 1, 1, 0]]),
    many(new T.CylinderGeometry(0.5, 0.42, 1, 20).translate(0, 0.5, 0), deck, [
      [x, y + high * 0.3, z, 0, 27, 5, 27, 1],
      [x, y + high * 0.62, z, 0, 21, 9, 21, 1],
      [x, y + high * 0.62 + 9, z, 0, 12, 4, 12, 0],
      [x, y + high * 0.83, z, 0, 9, 4, 9, 1],
      [x, y + high - 2, z, 0, 1.2, high * 0.16, 1.2, 0],
      [x, y, z, 0, 40, 8, 40, 0]
    ]),
    beacons([
      [x, y + high * 0.3, z, 0, 0.1, high * 0.86, 0.1, 1],
      [x, y, z, 0, 21, high * 0.62 + 13, 21, 2]
    ])
  ];
}
/* the city on the horizon, in two rows. c: the colour of the sky at d (a direction), az: its angle along the horizon, hz: the colour of the air down there.  round: it stands on all sides, and closer */
export function skyline(c, d, az, hz, clear, round) {
  for (const [n, high, seed, tint] of [[88, 0.058, 3.1, 0.74], [54, 0.04, 8.7, 0.52], ...(round ? [[151, 0.021, 5.4, 0.58]] : [])]) {
    const q = az.mul(n).toVar(),
      i = floor(q).toVar(),
      r = chance(vec2(i, seed)).toVar(),
      s = chance(vec2(i, seed + 2.2)).toVar(),
      town = (
        round
          ? noise(vec2(az.mul(0.31831), seed * 0.1))
              .g.mul(1.5)
              .add(0.75)
          : exp(sq(az.sub(0.12)).mul(-2.2)).add(exp(sq(az.add(2.5)).mul(-7)).mul(0.5))
      ).toVar(),
      h = r.mul(r).mul(0.8).add(0.2).mul(high).mul(town).toVar(),
      x = abs(fract(q).sub(0.5)),
      e = max(fwidth(d.y), 2e-4),
      body = step(x, s.mul(0.16).add(0.34))
        .mul(smoothstep(h.add(e), h.sub(e), d.y))
        .mul(step(0.1, town))
        .mul(step(round ? -0.03 : -0.004, d.y))
        .toVar();
    const w = vec2(q.mul(7), d.y.mul(900)).toVar(),
      on = inside(floor(w), 0.3)
        .mul(step(0.25, fract(w.x)))
        .mul(step(0.3, fract(w.y)));
    c.assign(
      mix(
        c,
        hz
          .mul(vec3(0.8, 0.9, 1.04))
          .mul(tint)
          .add(on.mul(evening()).mul(0.55)),
        body.mul(clear)
      )
    );
  }
}
