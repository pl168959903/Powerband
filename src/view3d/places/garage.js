/* Underground car park. */
import * as T from '../../../three.js';
import { abs, clamp, exp, float, floor, fract, length, max, min, mix, mod, normalize, select, smoothstep, step, vec2, vec3 } from '../../../three.js';
import { sign } from '../kit/patterns.js';
import { near } from '../kit/placing.js';
import { boxG, extrude, rod, rods } from '../kit/shapes.js';
import { LOOP, NEAR } from '../math.js';
import { Lamps } from '../render/inputs/lamps.js';
import { coat } from '../render/matter/coat.js';
import { mat } from '../render/matter/index.js';
import { spots } from '../render/matter/patterns.js';
import { many as all, solid } from '../render/matter/placing.js';
import { under } from '../render/shadows/ground.js';
import { band, chance, sq } from '../render/tools/nodes.js';
import { noise } from '../render/tools/noise.js';
import { cell } from '../textures.js';

export default {
  id: 'garage',
  name: '車庫',
  loop: LOOP,
  sound: {
    dry: 0.85,
    wet: 0.5,
    tail: 0.9,
    echo: [
      [7, 0.8],
      [13, 0.6],
      [23, 0.45],
      [31, 0.3]
    ]
  },
  lamps: { high: 2.62, long: 1.25, share: 0.62 },
  fog: 0.005,
  back: [0.13, 0.14, 0.145],
  exposure: 1.42,
  dark: true,
  beam: 1.15,
  mirror: true, // mirror: the floor reflects the vehicle, softly
  camera: { lane: [-3.2, 3.2], far: 3.05, height: () => 1.45, ground: () => 0, top: 2.1, side: [-7.8, 7.8], ceiling: 2.5 },
  build
};
/* Pillars stand every 8 m, the first at 4; between two of them are three bays. WALL: every so often a wall with a gate for the cars divides the building, as the fire brigade wants it. In the gates hang shutters: open for the vehicle and for whoever looks at it, down further away, so that nobody looks down an endless aisle.  LIFT: where the doors to the stairs are */
const WALL = [120, 32],
  LIFT = [120, 80],
  c3 = (...a) => vec3(...a),
  beside = (wx, [d, x]) => mod(wx.sub(x).add(d / 2), d).sub(d / 2);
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
function build() {
  const G = new T.Group(),
    X = 220,
    many = (g, m, l, o) => all(g, m, l, { loop: NEAR, ...o }),
    both = (g, m) => G.add(solid(g, m));
  /* cast concrete, painted: green and rubbed below, white above. Behind each bay the exhausts have left their mark. Water has run down at the joints. Both get darker into the corners */
  const wall = mat(({ W, wx }) => {
    const w = vec2(wx, W.y).toVar(),
      a = spots(w, 0.03, 0.11).toVar(),
      b = spots(w, 0.6, 0.6).toVar(),
      run = spots(w, 0.75, 0.035, 0.2).toVar(),
      low = W.y.lessThan(1.05),
      worn = smoothstep(0.6, 0.78, b.g.mul(0.6).add(a.b.mul(0.4))).toVar();
    const al = select(low, mix(c3(0.045, 0.16, 0.13), c3(0.2, 0.21, 0.2), worn.mul(0.55)), c3(0.6, 0.6, 0.57))
      .mul(a.g.mul(0.26).add(0.82))
      .mul(b.r.mul(0.1).add(0.92))
      .toVar();
    al.assign(mix(al, c3(0.62, 0.45, 0.05).mul(b.g.mul(0.4).add(0.75)), band(W.y, 1.08, 0.07)));
    const bay = mod(wx, 8).toVar(),
      pipe = min(min(abs(bay.sub(1.05)), abs(bay.sub(4.55))), min(abs(bay.sub(6.95)), abs(bay.sub(3.45))));
    al.mulAssign(
      exp(sq(length(vec2(pipe, W.y.sub(0.36).mul(0.8))).mul(4.2)).negate())
        .mul(a.b.mul(0.8).add(0.15))
        .mul(0.75)
        .oneMinus()
    );
    const rub = spots(w, 0.08, 2.3, 0.6);
    al.assign(
      mix(
        al,
        c3(0.02, 0.02, 0.02),
        smoothstep(0.63, 0.72, rub.g)
          .mul(band(W.y, 0.52, 0.5))
          .mul(0.5)
      )
    );
    al.mulAssign(
      band(mod(wx, 4), 2, 0.016)
        .mul(0.6)
        .add(
          smoothstep(0.62, 0.88, run.g)
            .mul(smoothstep(1.2, 2.9, W.y))
            .mul(0.38)
        )
        .oneMinus()
    );
    al.mulAssign(smoothstep(0.3, 0, W.y).mul(0.6).mul(a.b.mul(0.5).add(0.6)).oneMinus());
    const oc = smoothstep(0, 0.7, W.y)
      .mul(0.35)
      .add(0.65)
      .mul(smoothstep(2.95, 2.45, W.y).mul(0.3).add(0.7));
    return { color: al, gloss: select(low, float(0.4), float(0.12)), open: oc, seen: oc };
  });
  both(
    extrude(
      [
        [8.8, 0],
        [8.8, 2.95]
      ],
      -X,
      X
    ),
    wall
  );
  both(
    extrude(
      [
        [-8.8, 2.95],
        [-8.8, 0]
      ],
      -X,
      X
    ),
    wall
  );
  /* the ceiling still shows the boards it was cast on, their holes, and the rings of old water */
  both(
    extrude(
      [
        [8.8, 2.95],
        [-8.8, 2.95]
      ],
      -X,
      X
    ),
    mat(({ W, wx }) => {
      const w = vec2(wx, W.z).toVar(),
        a = spots(w, 0.07, 0.07).toVar(),
        f = spots(w, 1.3, 1.3),
        q = vec2(mod(wx, 2.4), mod(W.z.add(9.6), 1.2)).toVar(),
        i = vec2(floor(wx.div(2.4)), floor(W.z.add(9.6).div(1.2))),
        edge = min(min(q.x, float(2.4).sub(q.x)), min(q.y, float(1.2).sub(q.y))),
        grain = spots(w, 0.11, 9),
        hole = length(vec2(abs(q.x.sub(1.2)).sub(0.8), abs(q.y.sub(0.6)).sub(0.35)));
      const al = c3(0.34, 0.335, 0.32)
        .mul(chance(i).mul(0.2).add(0.7))
        .mul(a.g.mul(0.35).add(0.78))
        .mul(f.r.mul(0.18).add(0.84))
        .mul(grain.g.mul(0.14).add(0.92))
        .toVar();
      al.mulAssign(smoothstep(0.003, 0.014, edge).mul(0.55).add(0.45));
      al.mulAssign(smoothstep(0.022, 0.014, hole).mul(0.65).oneMinus());
      const ring = a.b;
      al.assign(
        mix(
          al,
          al.mul(c3(0.62, 0.52, 0.4)),
          band(ring, 0.74, 0.035)
            .mul(0.7)
            .add(smoothstep(0.74, 0.8, ring).mul(0.25))
        )
      );
      const bx = abs(abs(mod(wx, 8).sub(4))).toVar(),
        oc = smoothstep(0.15, 0.9, bx)
          .mul(0.45)
          .add(0.55)
          .mul(
            smoothstep(0.2, 0.9, abs(abs(W.z).sub(3.75)))
              .mul(0.35)
              .add(0.65)
          )
          .mul(smoothstep(8.8, 7.8, abs(W.z)).mul(0.4).add(0.6));
      return { color: al, gloss: 0.02, open: oc, seen: oc };
    })
  );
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
        const pale = c3(0.6, 0.6, 0.57).mul(b.r.mul(0.1).add(0.9)),
          foot = mix(c3(0.055, 0.058, 0.06), c3(0.16, 0.16, 0.155), smoothstep(0.62, 0.75, b.g)),
          guard = mix(c3(0.02, 0.02, 0.022), c3(0.62, 0.42, 0.02), strip),
          post = mix(mix(pale, foot, step(W.y, 0.62)), guard, cut.mul(low)).toVar();
        post.assign(mix(post, c3(0.62, 0.42, 0.02).mul(b.g.mul(0.4).add(0.75)), band(W.y, 0.66, 0.08).mul(cut.oneMinus())));
        post.mulAssign(
          smoothstep(0.62, 0.8, noise(vec2(along.mul(0.35), W.y.mul(3.1))).g)
            .mul(band(W.y, 0.45, 0.6))
            .mul(0.6)
            .oneMinus()
        );
        const beam = c3(0.38, 0.375, 0.36)
            .mul(b.r.mul(0.15).add(0.85))
            .mul(
              band(mod(W.z.add(20), 1.2), 0.6, 0.012)
                .mul(0.45)
                .oneMinus()
            ),
          stone = mix(c3(0.045, 0.16, 0.13), c3(0.58, 0.58, 0.55), step(1.05, W.y))
            .mul(band(W.y, 1.08, 0.07).oneMinus())
            .add(c3(0.62, 0.45, 0.05).mul(band(W.y, 1.08, 0.07)))
            .mul(smoothstep(0, 0.35, W.y).mul(0.5).add(0.5)),
          stop = mix(c3(0.02, 0.02, 0.02), c3(0.55, 0.42, 0.05), step(0.5, fract(W.z.mul(3)))),
          gate = mix(c3(0.02, 0.02, 0.022), c3(0.62, 0.42, 0.02), slant),
          slats = c3(0.4, 0.41, 0.41).mul(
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
              select(k.lessThan(2.5), stone, select(k.lessThan(3.5), c3(0.3, 0.31, 0.31), select(k.lessThan(4.5), stop, select(k.lessThan(5.5), gate, slats))))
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
  /* pipes, with a joint every 4 m, and what carries them; the duct is put together from pieces of 1.2 m, stiffened by a cross */
  const tube = (...c) =>
    mat(({ W, N, wx }) => {
      const j = band(mod(wx, 4).sub(2), 0, 0.16).toVar();
      return {
        color: c3(...c)
          .mul(spots(vec2(wx, W.y), 0.3, 2).g.mul(0.3).add(0.82))
          .mul(j.mul(0.35).oneMinus())
          .add(band(abs(mod(wx, 4).sub(2)), 0.08, 0.012).mul(0.06)),
        gloss: 0.5,
        open: smoothstep(0.3, -0.8, N.y).mul(0.15).add(0.85)
      };
    });
  both(rod(2.95, 2.42, 0.055, X, 12), tube(0.42, 0.03, 0.02));
  both(rod(2.72, 2.45, 0.035, X), tube(0.42, 0.42, 0.42));
  both(rod(-2.9, 2.44, 0.045, X, 10), tube(0.03, 0.12, 0.32));
  both(rod(-2.72, 2.47, 0.025, X), tube(0.36, 0.36, 0.35));
  both(rod(1.9, 2.7, 0.014, X, 6), tube(0.4, 0.4, 0.4));
  both(rod(-1.9, 2.7, 0.014, X, 6), tube(0.4, 0.4, 0.4));
  both(
    extrude(
      [
        [-5.6, 2.35],
        [-5.6, 2.8],
        [-4.8, 2.8],
        [-4.8, 2.35]
      ],
      -X,
      X,
      true
    ),
    mat(({ W, N, wx }) => {
      const q = mod(wx, 1.2).div(1.2),
        v = select(abs(N.y).greaterThan(0.5), W.z.add(5.6).div(0.8), W.y.sub(2.35).div(0.45)),
        x = abs(abs(q.sub(0.5)).sub(abs(v.sub(0.5)))),
        a = spots(vec2(wx, W.y.add(W.z)), 0.5, 1.1),
        al = c3(0.4, 0.41, 0.42)
          .mul(a.g.mul(0.35).add(0.72))
          .mul(
            chance(vec2(floor(wx.div(1.2)), 3))
              .mul(0.16)
              .add(0.88)
          );
      return {
        color: al.mul(smoothstep(0.0, 0.05, x).mul(0.12).add(0.88)),
        normal: normalize(
          N.add(
            vec3(
              chance(vec2(floor(wx.div(1.2)), 7))
                .sub(0.5)
                .mul(0.1),
              0,
              0
            )
          )
        ),
        gloss: 0.55
      };
    })
  );
  const cube1 = boxG(1, 1, 1),
    iron = mat(
      ({ W, k, wx }) => ({
        color: select(
          k.lessThan(0.5),
          c3(0.42, 0.43, 0.43),
          select(k.lessThan(1.5), c3(0.42, 0.03, 0.02), select(k.lessThan(2.5), c3(0.5, 0.5, 0.49), c3(0.03, 0.03, 0.032)))
        ).mul(
          noise(vec2(wx.add(W.z).mul(0.4), W.y))
            .g.mul(0.3)
            .add(0.8)
        ),
        gloss: 0.4
      }),
      { inst: 1 }
    );
  both(
    rods(4, i => [5.05 + i * 0.06, 2.6, 0.022], X),
    mat(() => ({ color: c3(0.022, 0.022, 0.024), gloss: 0.35 }))
  );
  both(
    extrude(
      [
        [4.95, 2.66],
        [4.95, 2.575],
        [5.33, 2.575],
        [5.33, 2.66]
      ].reverse(),
      -X,
      X
    ),
    mat(({ wx }) => ({ color: c3(0.42, 0.43, 0.43).mul(band(mod(wx, 0.3), 0.15, 0.1).mul(0.5).oneMinus()), gloss: 0.4 }), { side: T.DoubleSide })
  );
  /* kind 0 galvanised, 1 red, 2 the housings of the lamps, 3 black */
  G.add(
    many(cube1, iron, [
      ...near(1.2, (i, x) => [x, 2.575, -5.2, 0, 0.035, 0.5, 0.86, 0], 0.6),
      ...near(
        4,
        (i, x) => [
          [x, 2.7, 2.95, 0, 0.02, 0.5, 0.02, 0],
          [x, 2.36, 2.95, 0, 0.04, 0.02, 0.14, 0],
          [x, 2.7, -2.9, 0, 0.02, 0.5, 0.02, 0],
          [x, 2.76, 5.14, 0, 0.02, 0.36, 0.02, 0],
          [x, 2.45, 1.5, 0, 0.034, 0.034, 2.9, 1],
          [x, 2.4, 0.1, 0, 0.03, 0.1, 0.03, 0],
          [x, 2.352, 0.1, 0, 0.075, 0.008, 0.075, 0]
        ],
        1
      ),
      ...near(
        5,
        (i, x) =>
          [1.9, -1.9].flatMap(z => [
            [x, 2.655, z, 0, 1.3, 0.05, 0.11, 2],
            [x - 0.635, 2.61, z, 0, 0.03, 0.06, 0.09, 2],
            [x + 0.635, 2.61, z, 0, 0.03, 0.06, 0.09, 2]
          ]),
        2.5
      ),
      ...near(8, (i, x) => [[x + 2, 2.49, -5.2, 0, 0.5, 0.3, 0.4, 3]], 4)
    ])
  );
  /* lamps; doors to the stairs with light behind them (kind 1) */
  const glow = mat(
    ({ N, k, uv }) => ({
      glow: select(
        k.lessThan(0.5),
        Lamps.colour.mul(Lamps.most).mul(step(N.y, 0.5)),
        c3(1.15, 1.0, 0.74)
          .mul(uv.y.mul(0.5).add(0.6))
          .mul(band(uv.x, 0.5, 0.03).oneMinus())
      )
    }),
    { inst: 1, kind: 'light' }
  );
  {
    const glass = many(
      cube1,
      glow,
      near(
        5,
        (i, x) => [
          [x, 2.605, 1.9, 0, 1.2, 0.045, 0.045, 0],
          [x, 2.605, -1.9, 0, 1.2, 0.045, 0.045, 0]
        ],
        2.5
      )
    );
    glass.userData.lamp = true;
    G.add(glass);
  }
  G.add(
    many(
      cube1,
      glow,
      near(LIFT[0], (i, x) => [1, -1].map(s => [x, 1.08, 8.79 * s, 0, 1.7, 2.12, 0.04, 1]), LIFT[1])
    )
  );
  G.add(
    many(cube1, iron, [
      ...near(
        LIFT[0],
        (i, x) =>
          [1, -1].flatMap(s => [
            [x - 0.92, 1.1, 8.75 * s, 0, 0.14, 2.2, 0.14, 0],
            [x + 0.92, 1.1, 8.75 * s, 0, 0.14, 2.2, 0.14, 0],
            [x, 2.24, 8.75 * s, 0, 1.98, 0.12, 0.14, 0],
            [x, 1.08, 8.75 * s, 0, 0.06, 2.12, 0.06, 0]
          ]),
        LIFT[1]
      ),
      ...near(
        40,
        (i, x) =>
          [1, -1].flatMap(s => [
            [x, 0.95, 8.68 * s, 0, 0.7, 0.95, 0.24, 1],
            [x + 1.9, 1.5, 8.7 * s, 0, 0.8, 1.1, 0.2, 0]
          ]),
        12
      )
    ])
  );
  /* signs: painted ones on the pillars, and lit ones */
  const plate = (lamp, m = float(lamp)) =>
      mat(
        ({ k, uv }) => {
          const t = sign(k, uv).toVar();
          return { color: t, gloss: 0.3, glow: t.mul(m) };
        },
        { inst: 1 }
      ),
    flat = new T.PlaneGeometry(1, 1),
    A = Math.PI,
    z = i => cell('bay' + (Math.floor(i / 5) % 4));
  G.add(
    many(flat, plate(0.03), [
      ...near(
        8,
        (i, x) => [
          [x - 0.312, 1.72, 3.75, -A / 2, 0.42, 0.42, 1, z(i)],
          [x - 0.312, 1.72, -3.75, -A / 2, 0.42, 0.42, 1, z(i)],
          [x, 1.72, 3.438, A, 0.42, 0.42, 1, z(i)],
          [x, 1.72, -3.438, 0, 0.42, 0.42, 1, z(i)]
        ],
        4
      ),
      ...near(
        40,
        (i, x) => [
          [x, 1.55, 8.55, A, 0.4, 0.4, 1, cell('fire')],
          [x, 1.55, -8.55, 0, 0.4, 0.4, 1, cell('fire')],
          [x + 1.9, 1.75, 8.59, A, 0.24, 0.24, 1, cell('volt')],
          [x + 1.9, 1.75, -8.59, 0, 0.24, 0.24, 1, cell('volt')]
        ],
        12
      ),
      ...near(
        WALL[0],
        (i, x) => [
          [x - 0.565, 2.56, 1.5, -A / 2, 0.4, 0.4, 1, cell('tall')],
          [x - 0.565, 2.56, -1.5, -A / 2, 0.4, 0.4, 1, cell('speed')],
          [x - 0.13, 1.9, 5.0, -A / 2, 0.7, 0.7, 1, cell('level')],
          [x - 0.13, 1.9, -5.0, -A / 2, 0.7, 0.7, 1, cell('level')]
        ],
        WALL[1]
      )
    ])
  );
  G.add(
    many(flat, plate(1.2), [
      ...near(40, (i, x) => [x + 1, 2.42, -0.4, -A / 2, 1.16, 0.29, 1, cell('way')], 20),
      ...near(
        LIFT[0],
        (i, x) => [
          [x, 2.52, 8.7, A, 0.4, 0.4, 1, cell('lift')],
          [x, 2.52, -8.7, 0, 0.4, 0.4, 1, cell('lift')]
        ],
        LIFT[1]
      )
    ])
  );
  both(
    extrude(
      [
        [-8.8, 0],
        [8.8, 0]
      ],
      -X,
      X
    ),
    floor0()
  );
  return G;
}
const beamAlong = () =>
  mat(({ W, wx }) => ({
    color: c3(0.36, 0.355, 0.34)
      .mul(
        spots(vec2(wx, W.y.add(W.z)), 0.2, 0.5)
          .g.mul(0.3)
          .add(0.75)
      )
      .mul(band(mod(wx, 2.4), 1.2, 0.014).mul(0.5).oneMinus()),
    gloss: 0.1,
    open: smoothstep(2.95, 2.7, W.y).mul(0.3).add(0.7)
  }));
/* painted concrete, dulled by tyres and dust.  GLOSS: how strongly the paint mirrors at the most */
const GLOSS = 0.58;
const e0 = wx => spots(vec2(wx, 0.3), 0.11, 1).b.sub(0.5),
  floor0 = () =>
    mat(({ P, W, V, wx }) => {
      const w = vec2(wx, W.z).toVar(),
        a = spots(w, 0.06, 0.06),
        b = spots(w, 0.5, 0.43),
        d = noise(w.mul(1.6)),
        az = abs(W.z).toVar(),
        wh = vec3(0.55),
        k = mod(wx, 8).toVar();
      const al = mix(vec3(0.035, 0.135, 0.105), vec3(0.165, 0.17, 0.17), smoothstep(3.32, 3.28, az))
        .mul(a.g.mul(0.3).add(0.8))
        .mul(d.r.mul(0.14).add(0.93))
        .toVar();
      const ln = band(k, 0.4, 0.1)
        .add(band(k, 2.8, 0.1), band(k, 5.2, 0.1), band(k, 7.6, 0.1))
        .mul(step(3.3, az))
        .add(band(az, 3.3, 0.1));
      al.assign(
        mix(
          al,
          wh,
          clamp(ln, 0, 1)
            .mul(b.g.mul(0.2).add(0.75))
            .mul(
              smoothstep(0.8, 0.55, d.g.mul(0.5).add(b.b.mul(0.5)))
                .mul(0.55)
                .add(0.45)
            )
        )
      );
      const q0 = mod(wx, 20).sub(10).toVar(),
        ar = step(abs(q0), 0.9)
          .mul(step(az, 0.07))
          .add(
            step(0.5, q0)
              .mul(step(q0, 1.4))
              .mul(step(az, float(1.4).sub(q0).mul(0.42)))
          );
      al.assign(mix(al, wh, clamp(ar, 0, 1).mul(0.8)));
      const tr = exp(sq(az.sub(0.8).mul(3)).negate()).toVar();
      al.mulAssign(tr.mul(0.28).mul(a.b.mul(0.8).add(0.4)).oneMinus());
      al.mulAssign(smoothstep(0.62, 0.95, b.b).mul(0.15).oneMinus());
      /* where tyres have worn the paint through the concrete looks out; the arcs they leave on the way into a bay, black; oil where cars stand; the cuts that keep a floor from cracking, and a crack that came all the same; a gutter with a grating across the lane */
      const thin = smoothstep(0.58, 0.74, a.b.mul(0.55).add(b.g.mul(0.45)).add(tr.mul(0.1))).toVar(),
        inBay = step(3.4, az).toVar();
      al.assign(mix(al, vec3(0.215, 0.205, 0.185).mul(d.r.mul(0.35).add(0.75)), thin.mul(0.55)));
      const c1 = length(vec2(k.sub(6.3), az.sub(6.9))),
        c2 = length(vec2(k.sub(1.7), az.sub(7.3))),
        lay = a.g.mul(0.9).add(d.b.mul(0.5)).sub(0.25),
        arc = smoothstep(0.13, 0.05, abs(abs(c1.sub(4.6)).sub(0.74)))
          .mul(step(k, 6.3))
          .add(
            smoothstep(0.13, 0.05, abs(abs(c2.sub(5.0)).sub(0.72)))
              .mul(step(1.7, k))
              .mul(0.8)
          );
      al.mulAssign(
        clamp(
          arc
            .mul(smoothstep(8, 6, az))
            .mul(smoothstep(2.4, 4.4, az))
            .mul(lay),
          0,
          1
        )
          .mul(0.38)
          .oneMinus()
      );
      const m = mod(k.sub(0.4), 2.4).sub(1.2),
        drop = smoothstep(0.55, 0.1, length(vec2(m.sub(e0(wx).mul(0.5)), az.sub(7.0).mul(0.8)))).mul(smoothstep(0.4, 0.62, b.b));
      al.mulAssign(drop.mul(inBay).mul(0.62).oneMinus());
      const cut = max(band(mod(wx, 8), 7.98, 0.012), band(az, 3.62, 0.012)).toVar(),
        crack = band(W.z, spots(vec2(wx, 0), 0.06, 1, 0.37).g.sub(0.5).mul(5), 0.007).mul(smoothstep(0.5, 0.7, spots(w, 0.013, 0.02, 0.7).g));
      al.mulAssign(cut.mul(0.65).add(crack.mul(0.5)).oneMinus());
      const gx = beside(wx, [40, 9]).toVar(),
        gutter = step(abs(gx), 0.15).mul(step(az, 3.3)).toVar();
      al.assign(
        mix(
          al,
          mix(vec3(0.012), vec3(0.15, 0.15, 0.145), step(0.42, fract(W.z.mul(26)))).mul(
            step(abs(gx), 0.125)
              .mul(1)
              .add(step(0.125, abs(gx)).mul(0.6))
          ),
          gutter
        )
      );
      al.mulAssign(smoothstep(8.8, 8.2, az).mul(0.5).add(0.5));
      {
        const px = abs(k.sub(4)),
          pz = abs(az.sub(3.75));
        al.mulAssign(
          smoothstep(0.05, 0.4, length(max(vec2(px, pz).sub(0.31), 0)))
            .mul(0.45)
            .add(0.55)
        );
      }
      const worn = gutter
          .mul(0.9)
          .oneMinus()
          .mul(clamp(a.b.sub(0.5).mul(1.3).add(b.r.sub(0.5).mul(0.9)).add(0.62).sub(tr.mul(0.25)).sub(thin.mul(0.25)), 0.22, 1)),
        shade = under(P).toVar();
      return { color: al, open: shade.x, seen: shade.y, film: coat(V, GLOSS, worn) };
    });
