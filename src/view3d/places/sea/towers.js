/* The towers, the slats against the wind beside them, the blocks that hold the cables */
import * as T from '../../../../three.js';
import { abs, exp, float, fract, fwidth, length, max, mix, mod, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { boxG, join } from '../../kit/shapes.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { plates, screens } from '../../signs.js';
import { own } from '../sea.js';
import { BLOCKS, MELTS, MID, PLANE, R, TOP, TOWERS, facets, mid0, other } from './plan.js';
import { signs } from './signs.js';

export function towers({ G, post, cube }) {
  /* the towers: two legs of steel plates, notched at the corners, that lean towards each other, with boxes between them whose undersides are arched. Light falls on them from below, at the deck and on every box */
  const LEAN = 3.1,
    WIDE = [3.5, 2.3],
    SLIM = [2.8, 1.9],
    BASE = -8,
    HEAD = TOP + 3.2,
    mid = PLANE - MID,
    legAt = y => mid + LEAN * (1 - y / TOP),
    BOXES = [
      [27, 4.6],
      [60, 4.2],
      [TOP - 1.4, 4.6]
    ],
    lift = own(),
    tower = mat(
      ({ W, N, wx }) => {
        const x = mid0(wx, 150).toVar(),
          y = W.y,
          flat = step(0.5, abs(N.y)).toVar(),
          across = select(abs(N.x).greaterThan(0.5), W.z, x).toVar(),
          a = noise(vec2(across.mul(0.06), y.mul(0.013))).toVar(),
          run = noise(vec2(across.mul(0.31).add(x.mul(0.05)), y.mul(0.012))).toVar(),
          al = vec3(0.4, 0.425, 0.41).mul(a.g.mul(0.26).add(0.8)).toVar();
        /* plates bolted together every 11 m: a wide strip with rows of bolts; seams of the ribs behind */
        const s = abs(mid0(y, 11, 4)).toVar(),
          fine = smoothstep(0.12, 0.03, max(fwidth(y), fwidth(across))).toVar();
        al.mulAssign(band(s, 0.62, 0.05).mul(0.45).oneMinus());
        al.mulAssign(band(s, 0, 0.05).mul(0.5).oneMinus());
        al.mulAssign(smoothstep(0.62, 0.6, s).mul(0.07).oneMinus());
        al.mulAssign(
          smoothstep(0.62, 0.6, s)
            .mul(smoothstep(0.34, 0.22, length(vec2(fract(across.mul(5)), fract(y.mul(5))).sub(0.5))))
            .mul(fine)
            .mul(0.3)
            .oneMinus()
        );
        al.mulAssign(band(mod(across, 0.62), 0.31, 0.02).mul(0.13).mul(fine).oneMinus());
        al.mulAssign(smoothstep(0.5, 0.88, run.g).mul(0.3).oneMinus());
        al.assign(
          mix(
            al,
            vec3(0.2, 0.115, 0.06),
            smoothstep(0.72, 0.95, run.b)
              .mul(smoothstep(1.6, 0, s))
              .mul(0.45)
          )
        );
        /* the lamps that light it stand on brackets 1.5 m away: their light grows weaker on the way up */
        const beam = [0, ...BOXES.map(q => q[0])]
            .slice(0, 3)
            .map(b => {
              const h = max(0, y.sub(b));
              return step(b + 0.02, y)
                .mul(exp(h.mul(-0.05)))
                .mul(smoothstep(0, 5, h).mul(0.75).add(0.25));
            })
            .reduce((p, q) => p.add(q)),
          soft = noise(vec2(across.mul(0.09).add(0.3), 0.2))
            .g.mul(0.5)
            .add(0.75);
        return {
          color: al,
          gloss: 0.22,
          open: flat.mul(-0.2).add(0.95),
          glow: al
            .mul(vec3(0.8, 0.9, 1))
            .mul(beam)
            .mul(soft)
            .mul(select(abs(N.x).greaterThan(0.5), float(1), float(0.62)))
            .mul(flat.oneMinus())
            .mul(lift)
            .mul(0.62)
            .add(
              al
                .mul(Lamps.colour)
                .mul(Mood.street)
                .mul(exp(abs(y.sub(3)).mul(-0.12)))
                .mul(0.001)
            )
        };
      },
      { inst: 1, casts: 1, ...MELTS }
    );
  {
    const ring = ([a, b], n = 0.62) => [
        [a, b - n],
        [a - n, b - n],
        [a - n, b],
        [n - a, b],
        [n - a, b - n],
        [-a, b - n],
        [-a, n - b],
        [n - a, n - b],
        [n - a, -b],
        [a - n, -b],
        [a - n, n - b],
        [a, n - b]
      ],
      r0 = ring(WIDE),
      r1 = ring(SLIM),
      at = (r, i, y) => {
        const [x, z] = r[(i + 12) % 12];
        return [x, y, z + legAt(y)];
      },
      walls = r0.map((_, i) => {
        const [xa, za] = r0[i],
          [xb, zb] = r0[(i + 1) % 12];
        return [
          at(r0, i, BASE),
          at(r0, i + 1, BASE),
          at(r1, i + 1, HEAD),
          at(r1, i, HEAD),
          [Math.abs(xa - xb) < 0.01 ? Math.sign(xa) : 0, 0, Math.abs(xa - xb) < 0.01 ? 0 : Math.sign(za)]
        ];
      });
    const z = legAt(HEAD),
      cap = (a, b, y0, y1, z) => boxG(2 * a, y1 - y0, 2 * b, 0, (y0 + y1) / 2, z);
    /* on top: the saddle over which the cable goes, under a hood; a rail around it, a rod against lightning */
    G.add(
      many(
        join([
          facets(walls),
          cap(3.3, 2.35, HEAD - 0.5, HEAD, z),
          cap(2.6, 0.85, HEAD, HEAD + 1.3, mid),
          cap(1.7, 0.7, HEAD + 1.3, HEAD + 1.9, mid),
          ...[-1, 1].flatMap(s =>
            [cap(3.25, 0.03, HEAD + 1.0, HEAD + 1.07, z + s * 2.3), cap(0.03, 2.3, HEAD + 1.0, HEAD + 1.07, z)].concat(
              [-3.2, -1.6, 0, 1.6, 3.2].map(x => boxG(0.06, 1.05, 0.06, x, HEAD + 0.52, z + s * 2.3))
            )
          ),
          boxG(0.09, 5, 0.09, 2.4, HEAD + 2.5, z + 1.6),
          /* a walkway round the leg above the road, on brackets */
          ...[-1, 1].flatMap(s => [
            cap(4.3, 0.45, 26.7, 26.85, legAt(27) + s * 2.7),
            cap(4.3, 0.03, 27.8, 27.86, legAt(27) + s * 3.1),
            cap(4.3, 0.03, 27.3, 27.34, legAt(27) + s * 3.1)
          ])
        ]),
        tower,
        TOWERS.flatMap(x => [
          [x, 0, MID, 0],
          [x, 0, MID, Math.PI]
        ])
      )
    );
    const n = 18,
      across = BOXES.flatMap(([y, deep]) => {
        const w = legAt(y) - 1.6,
          d = 1.75,
          low = z => {
            const e = Math.max(0, (Math.abs(z) - (w - 6.2)) / 6.2);
            return y - deep - 4.4 * (1 - Math.sqrt(1 - Math.min(0.995, e) ** 2));
          };
        return Array.from({ length: n }, (_, i) => {
          const f = q => Math.sign(q) * Math.abs(q) ** 0.62,
            [z0, z1] = [i, i + 1].map(q => f((q / n) * 2 - 1) * w);
          return [
            [
              [d, low(z0), z0],
              [d, low(z1), z1],
              [d, y, z1],
              [d, y, z0],
              [1, 0, 0]
            ],
            [
              [-d, low(z0), z0],
              [-d, low(z1), z1],
              [-d, y, z1],
              [-d, y, z0],
              [-1, 0, 0]
            ],
            [
              [-d, low(z0), z0],
              [-d, low(z1), z1],
              [d, low(z1), z1],
              [d, low(z0), z0],
              [0, -1, 0]
            ],
            [
              [-d, y, z0],
              [-d, y, z1],
              [d, y, z1],
              [d, y, z0],
              [0, 1, 0]
            ]
          ];
        }).flat();
      });
    G.add(
      many(
        join([
          facets(across),
          ...BOXES.flatMap(([y]) =>
            [-1.7, 1.7].flatMap(x => [
              boxG(0.09, 0.09, 2 * legAt(y) - 4, x, y + 1.05, 0),
              ...[-9, -6, -3, 0, 3, 6, 9].map(z => boxG(0.07, 1.05, 0.07, x, y + 0.52, z))
            ])
          )
        ]),
        tower,
        TOWERS.map(x => [x, 0, MID, 0])
      )
    );
  }
  /* beside the towers, where a gust would hit a vehicle that comes out of their lee: slats on tall posts */
  const slats = TOWERS.flatMap(t =>
    Array.from({ length: 21 }, (_, i) => t - 30 + 3 * i).flatMap((x, i) =>
      [R + 0.52, other(R + 0.52)].flatMap(z => [
        [x, 0.02, z, 0, 0.1, 3.3, 0.12, 0],
        ...(i % 4 ? [] : i < 20 ? [1.42, 1.82, 2.22, 2.62, 3.02].map(y => [x + 6, y, z, 0, 11.98, 0.22, 0.035, 5]) : [])
      ])
    )
  );

  /* the block between the two bridges: concrete, as wide as a house, with a sloping hood over each end where the cables go in; a hut and a mast stand on it */
  const works = BLOCKS.flatMap(x =>
    [1, -1].flatMap(s => {
      const z = q => MID + s * q,
        m = mid;
      return [
        [x, -9, z(m + 13), 0, 96, 8.9, 22, 1],
        [x, -0.1, z(m + 23.8), 0, 96, 1.1, 0.3, 1],
        [x, 0, z(m + 0.2), 0, 47, 2.2, 3.4, 1],
        [x - 9, 0, z(m + 12), 0, 13, 4.2, 8, 1],
        [x - 9, 4.2, z(m + 12), 0, 13.6, 0.3, 8.6, 1],
        [x - 2.4, 0.6, z(m + 12), 0, 0.1, 2.2, 1.2, 0],
        [x - 11, 4.5, z(m + 12), 0, 2.2, 1.3, 1.6, 8],
        [x + 12, 0, z(m + 10), 0, 3.0, 1.9, 2.0, 8],
        [x + 17, 0, z(m + 10), 0, 3.0, 1.9, 2.0, 8]
      ];
    })
  );
  G.add(many(cube, post, [...slats, ...works, ...signs().steel]));
  {
    const f = facets([
      [
        [0, 0, -1.7],
        [15, 0, -1.7],
        [15, 2.2, -1.7],
        [0, 5.4, -1.7],
        [0, 0, -1]
      ],
      [
        [0, 0, 1.7],
        [15, 0, 1.7],
        [15, 2.2, 1.7],
        [0, 5.4, 1.7],
        [0, 0, 1]
      ],
      [
        [0, 5.4, -1.7],
        [0, 5.4, 1.7],
        [15, 2.2, 1.7],
        [15, 2.2, -1.7],
        [0, 1, 0]
      ],
      [
        [0, 0, -1.7],
        [0, 0, 1.7],
        [0, 5.4, 1.7],
        [0, 5.4, -1.7],
        [-1, 0, 0]
      ]
    ]);
    G.add(
      many(
        f,
        post,
        BLOCKS.flatMap(x =>
          [PLANE + 0.2, other(PLANE + 0.2)].flatMap(z => [
            [x - 38, 0, z, 0, 1, 1, 1, 1],
            [x + 38, 0, z, Math.PI, 1, 1, 1, 1]
          ])
        )
      )
    );
  }
  G.add(many(new T.PlaneGeometry(1, 1), plates(), signs().plates), many(new T.PlaneGeometry(1, 1), screens(), signs().lamps));
}
