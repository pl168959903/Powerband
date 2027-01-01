/* What floats: ships with their lamps, buoys */
import { abs, attribute, floor, fract, fwidth, max, mix, mod, select, smoothstep, step, varying, vec2, vec3 } from '../../../../three.js';
import { inside } from '../../city.js';
import { Mood } from '../../kit/mood.js';
import { boxG } from '../../kit/shapes.js';
import { hash } from '../../math.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { chance } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { gone } from '../sea.js';
import { SEA, facets, iS } from './plan.js';

/* What floats down there. A ship is one hull and some boxes on it.  kind: 0 white with windows, 1 containers, 2 dark blue, 3 rust red, 4 grey, 5 a red buoy, 6 a green one, 7 black, 8 pale blue; 100 more: it lies at anchor. SPEED: metres per second of the others: they go along x for ever, so nothing may lie at their z.  [x, z, turn, what, long] */
export const SPEED = 6.5,
  SHIPS = [
    [520, 1060, 0.06, 'box', 210],
    [1720, -500, Math.PI + 0.05, 'bulk', 160],
    [2500, 350, Math.PI - 0.04, 'ferry', 88],
    [1050, -430, 0.03, 'ferry', 70],
    [2050, 1180, 0.05, 'bulk', 180],
    [260, -640, 0.9, 'bulk', 150, 1],
    [900, -1120, 0.85, 'box', 230, 1],
    [1290, 540, 0.8, 'boat', 24, 1],
    [1560, 930, 0.95, 'bulk', 140, 1],
    [2280, -560, 0.82, 'boat', 30, 1],
    [2780, -840, 0.9, 'box', 190, 1],
    [100, 420, 0.75, 'boat', 26, 1],
    [2930, 900, 0.88, 'bulk', 150, 1]
  ],
  WAKES = { list: SHIPS.filter(q => !q[5]).map(([x, z, turn, , long]) => [x, z, turn, long]), speed: SPEED };
export const BUOYS = [450, 750, 1950, 2250].flatMap((x, i) => [-560, -260, 300, 620].map(z => [x, z, i % 2 ? 6 : 5]));
export function afloat() {
  const hulls = [],
    boxes = [];
  for (const [n, [x, z, turn, what, l, anchor]] of SHIPS.entries()) {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      at = anchor ? 100 : 0,
      put = (a, y, sx, sy, sz, k, side = 0) => boxes.push([x + a * l * c + side * s, SEA + y, z - a * l * s + side * c, turn, sx * l, sy, sz, k + at]),
      h = q => hash(n * 7.3 + q);
    if (what === 'boat') {
      hulls.push([x, SEA, z, turn, l, 2.4, l * 0.26, 8 + at]);
      put(-0.08, 2, 0.24, 3.2, l * 0.17, 0);
      put(-0.06, 5, 0.1, 1.6, l * 0.12, 0);
      put(-0.05, 6, 0.012, 4, 0.3, 4);
      continue;
    }
    if (what === 'ferry') {
      hulls.push([x, SEA, z, turn, l, 5.4, l * 0.19, 2 + at]);
      put(-0.03, 5, 0.84, 3.6, l * 0.18, 0);
      put(-0.05, 8.5, 0.74, 3.2, l * 0.165, 0);
      put(-0.02, 11.6, 0.56, 2.8, l * 0.14, 0);
      put(0.2, 14.2, 0.08, 2.6, l * 0.15, 0);
      put(-0.22, 14, 0.06, 4.5, l * 0.045, 2);
      put(0.17, 16.6, 0.006, 6, 0.5, 4);
    } else {
      const w = l * 0.152,
        top = what === 'box' ? 11 : 7.5;
      hulls.push([x, SEA, z, turn, l, top, w, (what === 'box' ? 2 : 3) + at]);
      put(-0.37, top - 0.5, 0.065, what === 'box' ? 22 : 15, w * 0.86, 0);
      put(-0.37, top + (what === 'box' ? 19 : 12), 0.05, 2.6, w * 1.02, 0);
      put(-0.425, top, 0.035, what === 'box' ? 20 : 14, w * 0.3, what === 'box' ? 3 : 2);
      put(-0.36, top + (what === 'box' ? 22 : 15), 0.006, 9, 0.7, 4);
      put(0.44, top, 0.005, 10, 0.6, 4);
      if (what === 'box')
        for (let i = 0; i < 9; i++) {
          const a = -0.3 + i * 0.077;
          put(a, top, 0.07, 2.6 * (2 + Math.floor(4 * h(i))) * (i > 7 ? 0.5 : 1), w * 0.96, 1);
        }
      else
        for (let i = 0; i < 5; i++) {
          const a = -0.27 + i * 0.135;
          put(a, top - 0.2, 0.095, 1.6, w * 0.62, 4);
          if (i < 4) {
            put(a + 0.067, top, 0.01, 10, 1.6, 8);
            put(a + 0.067, top + 9.4, 0.012, 0.9, w * 0.55, 8, w * 0.2);
          }
        }
    }
  }
  for (const [x, z, k] of BUOYS)
    for (const [y, a, b] of [
      [-0.4, 3.0, 1.7],
      [1.2, 1.3, 3.4],
      [4.6, 1.7, 1.0]
    ])
      boxes.push([x, SEA + y, z, 0.6, a, b, a, k + 100]);
  /* the hull, one long, high and wide: narrow at the bow, which leans forward and rises */
  const st = [
      [-0.5, 0.4, 0.4, 1],
      [-0.42, 0.5, 0.46, 1],
      [0.22, 0.5, 0.5, 1],
      [0.36, 0.4, 0.36, 1.04],
      [0.44, 0.22, 0.14, 1.12],
      [0.5, 0.02, 0.01, 1.22]
    ],
    q = [],
    low = i => (st[i][0] > 0.4 ? st[i][0] - (st[i][0] - 0.4) * 0.45 : st[i][0]);
  for (let i = 1; i < st.length; i++)
    for (const s of [1, -1]) {
      const [x0, a0, b0, h0] = st[i - 1],
        [x1, a1, b1, h1] = st[i];
      q.push([
        [low(i - 1), -0.2, s * b0],
        [low(i), -0.2, s * b1],
        [x1, h1, s * a1],
        [x0, h0, s * a0],
        [0, 0, s]
      ]);
      if (s > 0)
        q.push([
          [x0, h0 - 0.06, -a0],
          [x1, h1 - 0.06, -a1],
          [x1, h1 - 0.06, a1],
          [x0, h0 - 0.06, a0],
          [0, 1, 0]
        ]);
    }
  q.push([
    [-0.5, -0.2, -0.4],
    [-0.5, -0.2, 0.4],
    [-0.5, 1, 0.4],
    [-0.5, 1, -0.4],
    [-1, 0, 0]
  ]);
  const skin = mat(
    ({ W, N, k: k0, uv }) => {
      const k = mod(floor(k0.add(0.5)), 100).toVar(),
        on = i => k.lessThan(i + 0.5),
        y = W.y.sub(SEA),
        ship = varying(attribute('iP', 'vec4')).x.toVar(),
        along = uv.x.mul(select(abs(N.x).greaterThan(abs(N.z)), iS.z, iS.x)).toVar(),
        a = noise(vec2(along.mul(0.021).add(ship.mul(0.37)), y.mul(0.05))).toVar(),
        al = select(
          on(0),
          vec3(0.58, 0.58, 0.55),
          select(
            on(1),
            vec3(0.3, 0.3, 0.3),
            select(
              on(2),
              vec3(0.035, 0.055, 0.1),
              select(
                on(3),
                vec3(0.24, 0.055, 0.03),
                select(
                  on(4),
                  vec3(0.2, 0.21, 0.21),
                  select(on(5), vec3(0.5, 0.04, 0.02), select(on(6), vec3(0.02, 0.24, 0.09), select(on(7), vec3(0.02, 0.02, 0.02), vec3(0.42, 0.47, 0.5))))
                )
              )
            )
          )
        )
          .mul(a.g.mul(0.3).add(0.82))
          .toVar(),
        box = step(0.5, k).mul(step(k, 1.5)),
        white = step(k, 0.5).toVar();
      /* containers, 12 m by 2.6: each of another colour. Below the line the hull is red */
      const i = vec2(floor(along.div(6.2)), floor(y.div(2.6)))
          .add(floor(ship))
          .toVar(),
        r = chance(i.add(3.1)).toVar(),
        s = chance(i.add(7.7));
      al.assign(
        mix(
          al,
          mix(
            mix(vec3(0.3, 0.06, 0.035), vec3(0.045, 0.1, 0.2), step(0.36, r)),
            mix(vec3(0.42, 0.4, 0.36), vec3(0.3, 0.15, 0.04), step(0.86, r)),
            step(0.66, r)
          )
            .mul(s.mul(0.5).add(0.7))
            .mul(
              smoothstep(0.98, 0.86, abs(fract(y.div(2.6)).sub(0.5)).mul(2))
                .mul(0.5)
                .add(0.5)
            ),
          box
        )
      );
      al.assign(
        mix(
          al,
          vec3(0.2, 0.035, 0.025),
          step(1.5, k)
            .mul(step(k, 4.5))
            .mul(smoothstep(1.7, 1.5, y))
        )
      );
      /* windows, lit from dusk on */
      const q = vec2(uv.x.mul(iS.x.max(iS.z)).div(2.6), y.div(2.7)).toVar(),
        f = abs(fract(q).sub(0.5)),
        blur = max(fwidth(q.x), fwidth(q.y)),
        pane = mix(smoothstep(0.36, 0.3, f.x).mul(smoothstep(0.26, 0.2, f.y)), 0.32, smoothstep(0.3, 0.9, blur))
          .mul(white)
          .mul(step(abs(N.y), 0.5))
          .toVar();
      al.assign(mix(al, vec3(0.03, 0.035, 0.04), pane.mul(0.85)));
      return {
        color: al,
        gloss: 0.25,
        open: 0.95,
        glow: mix(inside(floor(q), 0.7), vec3(0.62, 0.5, 0.36), smoothstep(0.3, 0.9, blur))
          .mul(pane)
          .mul(Mood.town)
          .mul(1.5)
          .add(
            al
              .mul(vec3(0.9, 0.75, 0.5))
              .mul(Mood.town)
              .mul(0.1)
          )
      };
    },
    { inst: 1, sail: step(attribute('iS', 'vec4').w, 50).mul(SPEED), cut: gone }
  );
  return [many(facets(q), skin, hulls), many(boxG(1, 1, 1, 0, 0.5, 0), skin, boxes)];
}
