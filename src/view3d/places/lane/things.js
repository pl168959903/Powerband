/* What stands beside the farm road: poles with wires and lamps, mirrors at the turnings, blocks at the edge, sheds, trees, grass and rice */
import * as T from '../../../../three.js';
import { cross, float, floor, fract, mix, mod, normalGeometry, normalize, positionGeometry, select, sin, step, vec2, vec3 } from '../../../../three.js';
import { leaves } from '../../kit/patterns.js';
import { every } from '../../kit/placing.js';
import { boxG } from '../../kit/shapes.js';
import { LOOP, hash } from '../../math.js';
import { Lamps, band, many, mat, noise, slender, sq } from '../../../render/parts.js';
import { back } from '../../signs.js';
import { LAMP, POLES, up } from './plan.js';

/* 0 concrete, 1 galvanised steel, 2 orange, 3 mirrors, 4 yellow and black, 5 a lamp, 6 to 8 sheet metal: green, blue, rusty; 9 dark */
const COLOURS = [
  [0.27, 0.262, 0.24],
  [0.3, 0.305, 0.3],
  [0.62, 0.17, 0.02],
  [0.5, 0.53, 0.55],
  [0.5, 0.33, 0.02],
  [0.5, 0.5, 0.47],
  [0.07, 0.15, 0.11],
  [0.09, 0.15, 0.23],
  [0.2, 0.1, 0.055],
  [0.02, 0.02, 0.022]
];
function stuff() {
  return mat(
    ({ P, W, N, wx, k }) => {
      const a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.7), W.y.mul(0.7))).toVar(),
        run = noise(vec2(wx.add(W.z).mul(0.31), W.y.mul(0.035))).toVar(),
        is = i => step(i - 0.5, k).mul(step(k, i + 0.5)),
        al = COLOURS.map(([r, g, b], i) => vec3(r, g, b).mul(is(i)))
          .reduce((x, y) => x.add(y))
          .mul(a.g.mul(0.42).add(0.72))
          .toVar();
      al.mulAssign(run.g.smoothstep(0.5, 0.85).mul(0.4).oneMinus());
      al.mulAssign(step(0.5, fract(W.y.sub(wx).mul(2.6))).mul(is(4)).mul(0.93).oneMinus());
      /* ribs in the sheet metal */
      const sheet = step(5.5, k).mul(step(k, 8.5));
      al.mulAssign(band(mod(wx.add(W.z), 0.32), 0.16, 0.05).mul(sheet).mul(0.4).oneMinus());
      return {
        color: al,
        gloss: select(k.lessThan(0.5), float(0.08), float(0.35)).add(is(3).mul(0.5)),
        metal: is(1).mul(0.5).add(is(3).mul(0.9)),
        open: W.y.smoothstep(-0.3, 0.4).mul(0.35).add(0.65),
        glow: Lamps.colour.mul(Lamps.shine).mul(is(5)).mul(step(N.y, -0.5)).add(al.mul(back(P)).mul(is(4)))
      };
    },
    { inst: 1, casts: 1 }
  );
}
/* a shed: walls and a flat gable, 1 x 1 x 1 */
function gable() {
  const s = new T.Shape();
  [[-0.5, 0], [0.5, 0], [0.5, 0.78], [0, 1], [-0.5, 0.78]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
}
export function things({ G }) {
  const all = stuff(),
    cube = boxG(1, 1, 1, 0, 0.5, 0),
    pole = new T.CylinderGeometry(0.095, 0.16, 1, 10, 1, true).translate(0, 0.5, 0),
    disc = new T.CylinderGeometry(0.5, 0.5, 1, 20).rotateX(Math.PI / 2),
    at = POLES.at,
    add = (g, l) => G.add(many(g, all, l));
  /* poles of concrete, two arms, a box on some */
  add(pole, [
    ...every(POLES.every, (i, x) => [x, -0.1, at, 0, 1, POLES.high + 0.1, 1, 0], POLES.first),
    ...MIRRORS.map(x => [x, -0.1, -2.95, 0, 0.32, 2.7, 0.32, 2])
  ]);
  add(
    disc,
    MIRRORS.flatMap(x => [
      [x + 0.05, 2.75, -2.95, 1.1, 0.86, 0.86, 0.1, 2],
      [x + 0.09, 2.75, -2.93, 1.1, 0.76, 0.76, 0.12, 3]
    ])
  );
  add(cube, [
    ...every(POLES.every, (i, x) => [
      [x, 8.15, at, 0, 0.09, 0.09, 1.7, 1],
      [x, 7.35, at, 0, 0.09, 0.09, 1.1, 1],
      ...WIRES.slice(0, 3).map(([z, y]) => [x, y - 0.14, z, 0, 0.07, 0.14, 0.07, 0]),
      ...(i % 7 === 3 ? [[x, 5.9, at + 0.34, 0, 0.45, 0.85, 0.4, 1]] : [])
    ], POLES.first),
    ...every(LAMP.every, (i, x) => [
      [x, LAMP.high + 0.06, (at + LAMP.at) / 2, 0, 0.05, 0.05, LAMP.at - at, 1],
      [x, LAMP.high, LAMP.at, 0, 0.2, 0.09, 0.5, 5]
    ], LAMP.first),
    /* blocks at the edge, where the field lies close on the left */
    ...BLOCKS.flatMap(([a, b]) => Array.from({ length: Math.floor((b - a) / 2.5) }, (_, i) => [a + i * 2.5, -0.05, -2.72, 0, 0.9, 0.5, 0.16, 4]))
  ]);
  add(
    gable(),
    SHEDS.map(([x, z, l, h, d, k]) => [x, up(z) - 0.2, z, 0, l, h, d, k])
  );
  add(
    cube,
    SHEDS.map(([x, z, l, h, d], i) => [x + l * 0.2 * (i % 2 ? 1 : -1), up(z) - 0.1, z - Math.sign(z) * d * 0.5, 0, Math.min(3, l * 0.4), h * 0.55, 0.08, 9])
  );
  wires({ G });
  green({ G });
}
const MIRRORS = [205, 690, 1310, 1880, 2455, 2840],
  BLOCKS = [
    [90, 140],
    [430, 500],
    [1230, 1290],
    [1700, 1790],
    [2290, 2360]
  ],
  /* x, z, long, high, deep, colour */
  SHEDS = [
    [165, -17, 14, 4.6, 8, 6],
    [330, 46, 18, 5.2, 10, 7],
    [545, -21, 10, 3.8, 7, 8],
    [790, 52, 24, 5.6, 11, 6],
    [985, -16, 12, 4.2, 8, 7],
    [1390, -19, 16, 4.8, 9, 8],
    [1530, 48, 13, 4.4, 8, 6],
    [1965, -18, 20, 5, 9, 6],
    [2130, 55, 16, 4.8, 9, 8],
    [2560, -17, 11, 4, 7, 7],
    [2730, 47, 20, 5.3, 10, 6]
  ],
  /* across, high, half as thick, how far it hangs through */
  WIRES = [
    [POLES.at - 0.75, 8.38, 0.008, 0.55],
    [POLES.at + 0.28, 8.38, 0.008, 0.6],
    [POLES.at + 0.75, 8.38, 0.008, 0.5],
    [POLES.at - 0.45, 7.42, 0.013, 0.75],
    [POLES.at + 0.45, 7.42, 0.013, 0.7]
  ];
function wires({ G }) {
  const E = POLES.every;
  for (const [z, y, r, sag] of WIRES) {
    const way = base => slender(r, base.add(vec3(positionGeometry.x, 0, 0)));
    const m = mat(() => ({ color: vec3(0.03, 0.03, 0.032), gloss: 0.2 }), {
      inst: 1,
      clear: ({ P }) => slender(r, P).share.oneMinus(),
      bend: ({ x, base }) => {
        const wide = way(base).wide.sub(r);
        return vec3(0, sq(mod(x.sub(POLES.first), E).div(E / 2).sub(1)).oneMinus().mul(-sag).add(normalGeometry.y.mul(wide)), normalGeometry.z.mul(wide));
      }
    });
    /* not quite as long as from pole to pole, or its end would belong to the next one */
    const g = new T.CylinderGeometry(r, r, E - 0.02, 4, 12, true).rotateZ(Math.PI / 2);
    G.add(
      many(
        g,
        m,
        every(E, (i, x) => [x + E / 2, y, z, 0], POLES.first)
      )
    );
  }
}
/* trees on the hill and far behind the fields, tufts of grass along the road */
function green({ G }) {
  const L = [],
    free = (x, z) => SHEDS.every(q => Math.abs(q[0] - x) > q[2] * 0.5 + 3 || Math.abs(q[1] - z) > q[4] * 0.5 + 4);
  for (let i = 0; i < LOOP * 0.8; i++) {
    const l = i % 6 > 0,
      x = hash(i + 0.17) * LOOP,
      z = l ? -33 - 72 * hash(i + 0.3) ** 1.3 : 60 + 60 * hash(i + 0.3),
      h = 5 + 6.5 * hash(i + 0.6),
      k = Math.floor(hash(i + 0.1) * 4.6);
    if (free(x, z)) L.push([x, up(z) - 0.9, z, 0, h * (0.95 + 0.35 * hash(i + 0.8)), h * (k > 3 ? 1.25 : 1), 1, k]);
  }
  /* a few alone between the fields on the left */
  for (let i = 0; i < 70; i++) {
    const x = hash(i + 5.3) * LOOP,
      z = -8.5 - 15 * hash(i + 5.7),
      h = 3 + 3.5 * hash(i + 5.9);
    if (free(x, z)) L.push([x, up(z) - 0.4, z, 0, h * 1.15, h, 1, Math.floor(hash(i + 5.1) * 4)]);
  }
  const m = mat(
      ({ W, N, uv, k }) => {
        const t = leaves(uv, k),
          al = t.rgb.mul(t.rgb).mul(1.6).toVar(),
          r = fract(sin(k.add(floor(W.z)).mul(12.9898)).mul(43758.5453)),
          right = normalize(cross(vec3(0, 1, 0), vec3(N.x, 0, N.z))),
          q = uv.sub(vec2(0.5, 0.42)).mul(2),
          n = normalize(N.mul(0.75).add(right.mul(q.x)).add(vec3(0, q.y.mul(0.9), 0))).toVar();
        al.mulAssign(mix(vec3(1), vec3(1.25, 1.05, 0.7), r.mul(0.6)));
        const low = step(4.5, k).toVar();
        al.assign(mix(al, mix(vec3(0.05, 0.078, 0.018), vec3(0.09, 0.084, 0.036), r.mul(0.7)).mul(t.g.mul(4.6).add(0.12)), low));
        n.assign(normalize(mix(n, vec3(0, 1, 0), low.mul(0.85))));
        return { color: al, normal: n, open: uv.y.mul(0.65).add(0.4), through: al };
      },
      { kind: 'leaf', inst: 1, tall: 1, side: T.DoubleSide, casts: 1, apart: 2.5, cut: q => leaves(q.uv, q.k).a.lessThan(select(q.k.greaterThan(4.5), float(0.62), float(0.45))) }
    ),
    board = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  G.add(many(board, m, L));
  G.add(
    many(
      board,
      m,
      Array.from({ length: 2600 }, (_, i) => {
        const r = k => hash(i * 1.1 + k),
          left = r(0.9) < 0.7,
          h = 0.1 + 0.28 * r(0.2) ** 1.8,
          /* none where a camera beside the vehicle goes (camera.lane) */
          d = (left ? 2.44 + (i % 4 ? 0 : 1.5) : 5.05) + h * 0.75 + r(0.7) ** 1.6 * (left ? 2.4 : 1.2),
          z = left ? -d : d;
        return [r(0.4) * 200, up(z) - 0.05, z, 0, h * 1.5, h, 1, 5];
      }),
      { loop: 200 }
    )
  );
}
