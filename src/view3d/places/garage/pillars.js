/* Pillars, beams, the walls between the bays, wheel stops */
import * as T from '../../../../three.js';
import { abs, float, fract, mix, mod, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { near } from '../../kit/placing.js';
import { boxG, extrude } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { solid } from '../../render/matter/placing.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { WALL, beamAlong } from './plan.js';

/* a pillar of 1 by 1 by 1 with its corners cut off */
const pillar = c => {
  const l = [
      [0.5, c - 0.5],
      [0.5, 0.5 - c],
      [0.5 - c, 0.5],
      [c - 0.5, 0.5],
      [-0.5, 0.5 - c],
      [-0.5, c - 0.5],
      [c - 0.5, -0.5],
      [0.5 - c, -0.5]
    ],
    P = [],
    N = [],
    Q = [],
    I = [];
  l.forEach(([x0, z0], i) => {
    const [x1, z1] = l[(i + 1) % 8],
      n = Math.hypot(x1 - x0, z1 - z0),
      k = 4 * i;
    P.push(x0, 0, z0, x0, 1, z0, x1, 0, z1, x1, 1, z1);
    for (let j = 0; j < 4; j++) N.push((z1 - z0) / n, 0, (x0 - x1) / n);
    Q.push(0, 0, 0, 1, 1, 0, 1, 1);
    I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  g.setIndex(I);
  return g;
};

export function pillars({ G, X, many }) {
  /* kind 0 pillars, 1 beams, 2 the dividing walls, 3 what is over the gates, 4 wheel stops, 5 the edges of the gates, 6 the shutters */
  const part = mat(
      ({ W, N, wx, k }) => {
        const a = noise(vec2(wx.mul(0.4).add(W.z), W.y.mul(0.3))).toVar(),
          b = noise(vec2(wx.add(W.z).mul(1.1), W.y.mul(1.4))).toVar(),
          along = select(abs(N.x).greaterThan(0.5), W.z, wx).toVar(),
          dirt = a.g.mul(0.3).add(0.8).toVar(),
          cut = step(0.35, abs(N.x))
            .mul(step(0.35, abs(N.z)))
            .toVar(),
          low = step(W.y, 1.05).toVar();
        const strip = step(0.5, fract(W.y.mul(2.2))),
          slant = step(0.5, fract(W.y.add(along).mul(2.2)));
        /* pillars: painted white, a dark foot, rubber on the corners, and here and there somebody was too close */
        const pale = vec3(0.6, 0.6, 0.57).mul(b.r.mul(0.1).add(0.9)),
          foot = mix(vec3(0.055, 0.058, 0.06), vec3(0.16, 0.16, 0.155), smoothstep(0.62, 0.75, b.g)),
          guard = mix(vec3(0.02, 0.02, 0.022), vec3(0.62, 0.42, 0.02), strip),
          post = mix(mix(pale, foot, step(W.y, 0.62)), guard, cut.mul(low)).toVar();
        post.assign(mix(post, vec3(0.62, 0.42, 0.02).mul(b.g.mul(0.4).add(0.75)), band(W.y, 0.66, 0.08).mul(cut.oneMinus())));
        post.mulAssign(
          smoothstep(0.62, 0.8, noise(vec2(along.mul(0.35), W.y.mul(3.1))).g)
            .mul(band(W.y, 0.45, 0.6))
            .mul(0.6)
            .oneMinus()
        );
        const beam = vec3(0.38, 0.375, 0.36)
            .mul(b.r.mul(0.15).add(0.85))
            .mul(
              band(mod(W.z.add(20), 1.2), 0.6, 0.012)
                .mul(0.45)
                .oneMinus()
            ),
          stone = mix(vec3(0.045, 0.16, 0.13), vec3(0.58, 0.58, 0.55), step(1.05, W.y))
            .mul(band(W.y, 1.08, 0.07).oneMinus())
            .add(vec3(0.62, 0.45, 0.05).mul(band(W.y, 1.08, 0.07)))
            .mul(smoothstep(0, 0.35, W.y).mul(0.5).add(0.5)),
          stop = mix(vec3(0.02, 0.02, 0.02), vec3(0.55, 0.42, 0.05), step(0.5, fract(W.z.mul(3)))),
          gate = mix(vec3(0.02, 0.02, 0.022), vec3(0.62, 0.42, 0.02), slant),
          slats = vec3(0.4, 0.41, 0.41).mul(
            abs(fract(W.y.mul(9)).sub(0.5))
              .mul(1.1)
              .add(0.5)
          );
        const al = select(
            k.lessThan(0.5),
            post,
            select(
              k.lessThan(1.5),
              beam,
              select(
                k.lessThan(2.5),
                stone,
                select(k.lessThan(3.5), vec3(0.3, 0.31, 0.31), select(k.lessThan(4.5), stop, select(k.lessThan(5.5), gate, slats)))
              )
            )
          ).mul(dirt),
          oc = select(
            k.lessThan(0.5),
            smoothstep(0, 0.45, W.y)
              .mul(0.4)
              .add(0.6)
              .mul(smoothstep(2.66, 2.3, W.y).mul(0.25).add(0.75)),
            select(k.lessThan(1.5), smoothstep(2.95, 2.62, W.y).mul(0.35).add(0.65), smoothstep(0, 0.4, W.y).mul(0.3).add(0.7))
          );
        return { color: al, gloss: select(cut.mul(low).greaterThan(0.5), float(0.35), float(0.15)), open: oc, seen: oc };
      },
      { inst: 1 }
    ),
    cube = boxG(1, 1, 1, 0, 0.5, 0);
  G.add(
    many(
      pillar(0.09),
      part,
      near(
        8,
        (i, x) => [
          [x, 0, 3.75, 0, 0.62, 2.95, 0.62, 0],
          [x, 0, -3.75, 0, 0.62, 2.95, 0.62, 0]
        ],
        4
      )
    )
  );
  G.add(
    many(cube, part, [
      ...near(8, (i, x) => [x, 2.62, 0, 0, 0.42, 0.34, 17.6, 1], 4),
      ...near(2.5, (i, x) => [
        [x + 0.6, 0, 8.0, 0, 1.6, 0.11, 0.16, 4],
        [x + 0.6, 0, -8.0, 0, 1.6, 0.11, 0.16, 4]
      ]),
      ...near(
        WALL[0],
        (i, x) => [
          [x, 0, 6.12, 0, 0.24, 2.95, 5.4, 2],
          [x, 0, -6.12, 0, 0.24, 2.95, 5.4, 2],
          [x, 2.3, 0, 0, 0.24, 0.65, 6.9, 2],
          [x - 0.3, 2.4, 0, 0, 0.4, 0.46, 7.0, 3],
          [x, 2.22, 0, 0, 0.4, 0.16, 6.8, 5],
          [x, 0, 3.46, 0, 0.4, 2.3, 0.22, 5],
          [x, 0, -3.46, 0, 0.4, 2.3, 0.22, 5]
        ],
        WALL[1]
      )
    ]),
    solid(
      extrude(
        [
          [3.55, 2.95],
          [3.55, 2.7],
          [3.95, 2.7],
          [3.95, 2.95]
        ].reverse(),
        -X,
        X
      ),
      beamAlong()
    ),
    solid(
      extrude(
        [
          [-3.95, 2.95],
          [-3.95, 2.7],
          [-3.55, 2.7],
          [-3.55, 2.95]
        ].reverse(),
        -X,
        X
      ),
      beamAlong()
    )
  );
  G.add(
    many(
      boxG(1, 1, 1, 0, -0.5, 0),
      part,
      near(WALL[0], (i, x) => [x - 0.16, 2.3, 0, 0, 0.05, 2.3, 6.8, 6], WALL[1]),
      { shut: 1 }
    )
  );
}
