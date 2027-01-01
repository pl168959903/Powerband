/* A city expressway on stilts, two narrow lanes between the houses, with another deck beside and above it. The light comes from skies.js, the houses from city.js. */
import * as T from '../../../three.js';
import {
  If,
  abs,
  attribute,
  cameraPosition,
  clamp,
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
  smoothstep,
  step,
  varying,
  vec2,
  vec3
} from '../../../three.js';
import { aglow, balconies, beacons, fronts, mast, neons, storeys, towers } from '../city.js';
import { dome } from '../dome.js';
import { Mood } from '../kit/mood.js';
import { every, near as nearby } from '../kit/placing.js';
import { boxG, extrude, join, rod } from '../kit/shapes.js';
import { LOOP, NEAR, hash, round } from '../math.js';
import { Air } from '../render/inputs/air.js';
import { Lamps } from '../render/inputs/lamps.js';
import { paved } from '../render/matter/asphalt.js';
import { mat } from '../render/matter/index.js';
import { paintLine, spots, water } from '../render/matter/patterns.js';
import { many, solid } from '../render/matter/placing.js';
import { pool } from '../render/matter/wet.js';
import { wideWater } from '../render/moving/water.js';
import { shadeAt } from '../render/shadows/bridge.js';
import { under } from '../render/shadows/ground.js';
import { band, chance } from '../render/tools/nodes.js';
import { noise } from '../render/tools/noise.js';
import { back, board, plates, screens } from '../signs.js';
import { airs, outdoors } from '../skies.js';
import { cell } from '../textures.js';

/* metres.  R, L: the foot of the barriers.  A lay-by lies around every place where the listener may stand (0, 600, 1200 ..): BAY wide there, straight for so far to both sides, and back to R after so far; for 230 m nothing stands on the barrier on that side, so that the vehicle is seen all the way (RAILS: from where to where a pipe does).
   ABOVE: from where to where the other deck runs beside the road (across 0); there it swings away between the houses.  CROSS: decks across the road, and how much higher than that one they lie.  RIVER: where the road crosses it. STREET: how high the streets lie. FRAMES, ARMS, BOARD: signs, WALLS: against the noise, on the left */
const R = 3.05,
  L = -6.1,
  BAY = [5.9, 110, 140],
  ABOVE = [2240, 760],
  BESIDE = -9.1,
  CROSS = [
    [915, 0],
    [2085, 0],
    [315, 7.4]
  ],
  RIVER = [1095, 1305],
  STREET = -13,
  LAMP = { every: 30, first: 0, high: 8.3, at: -4.2 },
  FRAMES = [[1485, 'down', 'air']],
  ARMS = [
    [270, 'mid', 1],
    [2715, 'far', 1],
    [1062, 'loop', -1],
    [1965, 'bridge', -1]
  ],
  BOARD = 2505,
  WALLS = [
    [960, 1060],
    [1400, 1720],
    [1980, 2060]
  ],
  RAILS = [230, 370],
  MAST = [1335, -610];
/* A city is never quite dark: at night there is more light from all around than on the open road, and the windows are lit from dusk on. The lamps hang low here: in the rain they glare on the road, so they are weaker then */
const GLOW = { sky: [0.052, 0.049, 0.056], horizon: [0.125, 0.098, 0.082], ground: [0.04, 0.033, 0.027] },
  MORE = {
    dusk: { clear: { town: 0.75 }, cloudy: { town: 0.75 }, rain: { town: 0.75, lamps: 70 } },
    night: { clear: { sun: GLOW }, cloudy: { sun: GLOW, town: 1 }, rain: { sun: GLOW, town: 0.8, lamps: 160 } }
  };

export default {
  id: 'high',
  name: '高架',
  loop: LOOP,
  outline: {
    solid: [1.75, -5],
    dashed: [-1.625],
    centre: [],
    rails: [
      [L, 0.9],
      [R, 0.9]
    ],
    lamps: { every: LAMP.every, first: LAMP.first, at: -6.3, high: LAMP.high, arm: 2.1 }
  },
  sound: {
    dry: 1,
    wet: 1.6,
    tail: 0.8,
    echo: [],
    sides: [
      [-12.5, 0.85, 0.35],
      [11, 0.5, 0.35]
    ]
  }, // the high houses on the left, the low ones on the right
  settings: airs({ time: 'night' }),
  light: outdoors({
    first: { time: 'night' },
    sun: { bridge: CROSS.map(q => q[0]) },
    lamps: { every: LAMP.every, first: LAMP.first, color: [1, 0.8, 0.54], high: LAMP.high, side: 0, middle: LAMP.at, long: 0.5, strong: 0.7, spill: 0.12 },
    water: { high: STREET, strong: 3, reach: 6.5, wide: 2.5, along: RIVER },
    more: MORE,
    misty: 0.3
  }),
  camera: { lane: [-5.75, 2.75], far: 4.9, height: () => 1.55, ground: () => 0, top: 6.2 },
  build
};
const c3 = (...a) => vec3(...a),
  covered = x => x > ABOVE[0] || x < ABOVE[1],
  iS = varying(attribute('iS', 'vec4')),
  iP = varying(attribute('iP', 'vec4'));
/* where the barrier on the right stands, x metres from the middle of the lay-by; and the same for a shader */
const edge = x => R + (BAY[0] - R) * Math.min(1, Math.max(0, (BAY[2] - Math.abs(x)) / (BAY[2] - BAY[1]))),
  edgeAt = wx =>
    clamp(
      float(BAY[2])
        .sub(abs(mod(wx.add(300), 600).sub(300)))
        .div(BAY[2] - BAY[1]),
      0,
      1
    )
      .mul(BAY[0] - R)
      .add(R);
/* wx, but always between 0 and LOOP */
const once = wx => mod(wx, LOOP);
/* a cross-section (z, y) led along a path of [x, z, angle], angle 0 = along the road and growing to the left */
function sweep(prof, path) {
  const P = [],
    N = [],
    Q = [],
    I = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const [z0, y0] = prof[i],
      [z1, y1] = prof[i + 1],
      l = Math.hypot(z1 - z0, y1 - y0),
      nz = -(y1 - y0) / l,
      ny = (z1 - z0) / l,
      b = P.length / 3;
    let s = 0;
    path.forEach(([x, z, a], j) => {
      const c = Math.cos(a),
        n = Math.sin(a),
        put = (d, y) => P.push(x + d * n, y, z + d * c);
      if (j) s += Math.hypot(x - path[j - 1][0], z - path[j - 1][1]);
      put(z0, y0);
      put(z1, y1);
      N.push(nz * n, ny, nz * c, nz * n, ny, nz * c);
      Q.push(s, 0, s, 1);
      const k = b + 2 * j;
      if (j) I.push(k - 2, k - 1, k, k, k - 1, k + 1);
    });
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  o.setIndex(I);
  return o;
}

function build() {
  const G = new T.Group(),
    X = 1500;
  /* the road: narrow lanes, steel joints from pier to pier, gutters full of dust, black lanes */
  /* what is let into it. j: metres from the middle of the joint, side: from the barrier. The combs of a joint, and the gratings of the gutter */
  const gapAt = (j, z) => step(abs(j), 0.085).mul(step(0.5, fract(z.mul(4.2).add(smoothstep(-0.09, 0.09, j).mul(0.28))))),
    grateAt = (wx, side) => step(abs(mod(wx, 10).sub(5)), 0.28).mul(step(abs(side.sub(0.18)), 0.13)),
    slots = wx => step(fract(wx.mul(16)), 0.45);
  const road = ({ P, W, V, wx: wx0 }) => {
    const z0 = W.z,
      e = edgeAt(wx0).toVar(),
      side0 = min(e.sub(z0), z0.sub(L)).toVar(),
      toRight = step(z0, e.add(L).mul(0.5)).mul(2).sub(1).toVar(),
      j0 = mod(wx0, 40).sub(20).toVar(),
      steel0 = step(abs(j0), 0.205).toVar(); // side0 grows to the right on the left half of the road
    const t = paved(vec2(wx0, z0), P, V, {
      lane: mod(z0.add(1.625), 3.25).sub(1.625),
      row: floor(z0.add(1.625).div(3.25)),
      much: smoothstep(0.34, 0.36, side0).mul(steel0.oneMinus()),
      holes: {
        deep: o =>
          max(
            gapAt(j0.add(o.x), z0.add(o.y)).mul(0.05),
            grateAt(wx0.add(o.x), side0.add(o.y.mul(toRight)))
              .mul(slots(wx0.add(o.x)))
              .mul(0.035)
          ),
        most: 0.05
      }
    });
    const { w, lane: lz, al, g, down } = t,
      wx = w.x,
      z = w.y,
      wh = c3(0.6, 0.6, 0.59),
      ye = c3(0.6, 0.34, 0.035),
      bx = mod(wx.add(300), 600).sub(300).toVar();
    /* no changing lanes where the decks swing away: a yellow line there */
    const yellow = smoothstep(-0.5, 0.5, float(130).sub(min(abs(once(wx).sub(780)), abs(once(wx).sub(2220))))).toVar(),
      dash = clamp(
        float(3)
          .sub(abs(mod(wx, 15).sub(7.5)))
          .div(max(fwidth(wx), 0.01))
          .add(0.5),
        0,
        1
      );
    paintLine(t, band(z, 1.75, 0.15).add(band(z, -5.0, 0.15)), wh, w);
    paintLine(t, band(z, -1.625, 0.14).mul(mix(dash, 1, yellow)), mix(wh, ye, yellow), w);
    /* stripes across where the lay-by begins and ends */
    const hatch = smoothstep(BAY[1] - 26, BAY[1] - 25.8, abs(bx))
        .mul(step(abs(bx), BAY[2] - 8))
        .mul(smoothstep(0.02, -0.02, z.sub(e.sub(0.55))))
        .mul(step(1.98, z)),
      slant = fract(wx.sub(z.mul(select(bx.greaterThan(0), float(1), float(-1)))).div(2.4));
    paintLine(t, hatch.mul(smoothstep(0.0, 0.03, slant)).mul(smoothstep(0.29, 0.26, slant)), wh, w);
    const side = min(e.sub(z), z.sub(L)).toVar(),
      gut = smoothstep(0.36, 0.345, side).toVar(),
      a = spots(w, 0.3, 0.7).toVar(),
      grit = noise(w.mul(0.71)).r,
      stone = c3(0.215, 0.21, 0.195)
        .mul(a.g.mul(0.5).add(0.6))
        .mul(noise(w.mul(0.9)).r.mul(0.3).add(0.75))
        .toVar(),
      grate = grateAt(wx, side);
    stone.assign(mix(stone, mix(c3(0.09, 0.088, 0.084), c3(0.01, 0.01, 0.01), slots(wx)), grate));
    al.assign(mix(al, stone, gut));
    g.assign(mix(g, 0.06, gut));
    al.mulAssign(band(side, 0.355, 0.02).mul(0.6).oneMinus());
    al.assign(mix(al, c3(0.115, 0.105, 0.088).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), smoothstep(1.1, 0.2, side).mul(grit.mul(0.55).add(0.2))));
    al.mulAssign(smoothstep(0.1, 0.0, side).mul(0.45).oneMinus());
    /* a joint: two combs of steel that reach into each other, between two strips of rubber */
    const j = mod(wx, 40).sub(20).toVar(),
      steel = smoothstep(0.21, 0.2, abs(j)).toVar(),
      metal = c3(0.17, 0.165, 0.155).mul(a.g.mul(0.5).add(0.7)),
      gap = gapAt(j, z).toVar();
    al.assign(mix(al, mix(metal, c3(0.006, 0.006, 0.006), gap), steel));
    g.assign(mix(g, 0.55, steel.mul(gap.oneMinus())));
    al.mulAssign(band(abs(j), 0.27, 0.1).mul(0.55).oneMinus());
    al.mulAssign(exp(down.mul(-45)));
    const { normal, open } = t.look(),
      oc = under(P).toVar(),
      deep = float(0).toVar(),
      wet = float(0).toVar();
    If(Air.wet.greaterThan(0), () => {
      const dry = shadeAt(wx).mul(0.7).add(0.3);
      deep.assign(water(w, lz).mul(dry));
      al.mulAssign(mix(1, mix(0.62, 0.42, deep), dry));
      g.mulAssign(0.5);
      wet.assign(dry);
    });
    return {
      color: al,
      normal,
      gloss: g,
      metal: steel.mul(gap.oneMinus()).mul(0.6),
      open: oc.x.mul(open).mul(smoothstep(0, 0.55, side).mul(0.35).add(0.65)),
      seen: oc.y,
      film: pool(P, V, deep, wet)
    };
  };
  G.add(
    solid(
      extrude(
        [L, -4.2, -1.7, 1.7, R].map(z => [z, 0]),
        -X,
        X
      ),
      mat(road)
    )
  );
  {
    const xs = [-140, -125, -110, -85, -60, -40, -25, -12, 0, 12, 25, 40, 60, 85, 110, 125, 140],
      P = [],
      N = [],
      Q = [],
      I = [];
    xs.forEach((x, i) => {
      P.push(x, 0, R, x, 0, edge(x));
      N.push(0, 1, 0, 0, 1, 0);
      Q.push(0, 0, 0, 1);
      if (i) I.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
    });
    const g = new T.BufferGeometry();
    [
      ['position', P, 3],
      ['normal', N, 3],
      ['uv', Q, 2]
    ].forEach(([k, a, n]) => g.setAttribute(k, new T.Float32BufferAttribute(a, n)));
    g.setIndex(I);
    G.add(
      many(
        g,
        mat(road, { inst: 1 }),
        every(600, (i, x) => [x, 0, 0, 0, 1, 1, 1, 0])
      )
    );
  }

  /* the barriers: cast in pieces of 10 m, streaked by rain, black where tyres have rubbed along */
  const wall = extrude(
      [
        [0, 0],
        [0.03, 0.9],
        [0.27, 0.9],
        [0.27, -1.4]
      ],
      0,
      1
    ),
    concrete = mat(
      ({ W, N, wx }) => {
        const w = vec2(wx, W.y).toVar(),
          a = spots(w, 0.05, 0.4),
          b = spots(w, 0.9, 0.22),
          run = spots(w, 1.3, 0.05, 0.4),
          rub = spots(w, 0.045, 1.7, 0.6),
          top = step(0.5, N.y),
          al = c3(0.3, 0.295, 0.275)
            .mul(a.g.mul(0.45).add(0.66))
            .mul(b.b.mul(0.25).add(0.82))
            .mul(noise(w.mul(1.3)).r.mul(0.22).add(0.85))
            .toVar(),
          x = abs(mod(wx, 10).sub(5)).toVar();
        al.mulAssign(mix(0.45, 1, smoothstep(0, 0.4, W.y.add(a.b.mul(0.25)))));
        al.mulAssign(
          smoothstep(0.45, 0.8, run.g)
            .mul(smoothstep(0.1, 0.9, W.y))
            .mul(0.5)
            .oneMinus()
        );
        al.mulAssign(
          smoothstep(0.55, 0.72, rub.g)
            .mul(smoothstep(0.62, 0.3, W.y))
            .mul(0.62)
            .oneMinus()
        );
        al.mulAssign(band(x, 0, 0.025).mul(0.7).oneMinus());
        al.mulAssign(
          smoothstep(0.03, 0.022, length(vec2(mod(x, 2.5).sub(1.25), abs(W.y.sub(0.45)).sub(0.22))))
            .mul(0.55)
            .oneMinus()
        );
        al.mulAssign(top.mul(0.25).oneMinus());
        return { color: al, gloss: 0.05, open: smoothstep(0, 0.3, W.y).mul(0.3).add(0.7), glow: aglow(al, W, STREET).mul(0.5) };
      },
      { inst: 1, casts: 1 }
    ),
    tilt = Math.atan((BAY[0] - R) / (BAY[2] - BAY[1])),
    slope = Math.hypot(BAY[0] - R, BAY[2] - BAY[1]);
  G.add(
    many(wall, concrete, [
      ...every(600, (i, x) => [
        ...[-110, -70, -30, 10, 50].map((d, j) => [x + d, 0, BAY[0], 0, j < 4 ? 40 : 60, 1, 1, 0]),
        [x + BAY[1], 0, BAY[0], tilt, slope, 1, 1, 0],
        [x - BAY[2], 0, R, -tilt, slope, 1, 1, 0],
        ...Array.from({ length: 8 }, (_, j) => [x + BAY[2] + 40 * j, 0, R, 0, 40, 1, 1, 0])
      ]),
      ...every(50, (i, x) => [x + 50, 0, L, Math.PI, 50, 1, 1, 0])
    ])
  );

  /* 0 galvanised steel, 1 concrete, 2 the paint of the decks, 3 lamp posts, 4 reflectors, 5 noise barriers, 6 black, 7 cream plastic, 8 grey sheet metal of machines, 9 dark green */
  const post = mat(
      ({ P, W, N, wx, k }) => {
        const a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.7), W.y.mul(0.7))).toVar(),
          b = noise(vec2(wx.add(W.z).mul(0.31), W.y.mul(0.035))).toVar(),
          on = i => k.lessThan(i + 0.5),
          dirt = a.g.mul(0.4).add(0.72).toVar(),
          al = select(
            on(0),
            c3(0.3, 0.305, 0.3),
            select(
              on(1),
              c3(0.25, 0.245, 0.23),
              select(
                on(2),
                c3(0.3, 0.34, 0.31),
                select(
                  on(3),
                  c3(0.36, 0.365, 0.35),
                  select(
                    on(4),
                    c3(0.95, 0.42, 0.03),
                    select(
                      on(5),
                      c3(0.4, 0.41, 0.38),
                      select(on(6), c3(0.02, 0.02, 0.022), select(on(7), c3(0.52, 0.5, 0.42), select(on(8), c3(0.34, 0.345, 0.33), c3(0.03, 0.11, 0.07))))
                    )
                  )
                )
              )
            )
          )
            .mul(dirt)
            .toVar();
        al.mulAssign(
          smoothstep(0.5, 0.85, b.g)
            .mul(step(k, 3.5).add(step(4.5, k)).min(1))
            .mul(0.4)
            .oneMinus()
        );
        /* louvres in the noise barriers and the machines; seams in the paint */
        const lo = step(4.5, k).mul(step(k, 5.5)),
          fan = step(7.5, k).mul(step(k, 8.5));
        al.mulAssign(
          step(0.62, fract(W.y.mul(11)))
            .mul(0.45)
            .mul(smoothstep(60, 20, length(P.sub(cameraPosition))))
            .mul(lo)
            .oneMinus()
        );
        al.mulAssign(
          step(0.5, fract(W.y.mul(16)))
            .mul(0.5)
            .mul(smoothstep(50, 15, length(P.sub(cameraPosition))))
            .mul(fan)
            .mul(step(abs(N.y), 0.5))
            .oneMinus()
        );
        al.mulAssign(band(mod(W.y, 3), 1.5, 0.03).mul(0.4).mul(step(1.5, k)).mul(step(k, 2.5)).oneMinus());
        return {
          color: al,
          gloss: select(k.lessThan(0.5), float(0.4), float(0.15)),
          metal: step(k, 0.5).mul(0.5),
          glow: al
            .mul(back(P))
            .mul(step(3.5, k))
            .mul(step(k, 4.5))
            .mul(1.4)
            .add(aglow(al, W, STREET))
        };
      },
      { inst: 1, casts: 1 }
    ),
    cube = boxG(1, 1, 1, 0, 0.5, 0);
  /* on the barrier on the left two steel pipes on posts; on the right only far away from the lay-bys */
  const pipe = mat(
    ({ W, wx }) => {
      const al = c3(0.33, 0.335, 0.33)
        .mul(spots(vec2(wx, W.y), 0.13, 1.9).g.mul(0.4).add(0.72))
        .mul(band(mod(wx, 8), 4, 0.03).mul(0.5).oneMinus());
      return { color: al, gloss: 0.5, glow: aglow(al, W, STREET) };
    },
    { kind: 'steel', casts: 1 }
  );
  G.add(solid(join([rod(L - 0.14, 1.12, 0.05, X, 7), rod(L - 0.14, 1.36, 0.05, X, 7)]), pipe));
  const spread = (list, d, f) => list.flatMap(([a, b]) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => f(a + d * i, a + d * i < b)).flat());
  const rails = Array.from({ length: LOOP / 600 }, (_, i) => RAILS.map(x => 600 * i + x)); // no wall against the noise on this side: it would have to throw a shade on road and vehicle
  const fence = (x, more) => [[x, 0.9, L - 0.14, 0, 0.14, 2.15, 0.16, 0], ...(more ? [[x + 2, 0.92, L - 0.16, 0, 3.88, 2.06, 0.1, 5]] : [])];
  /* signs: a frame right across the road, arms from one side, and one of lamps that hangs from the deck above */
  const frame = x => [
    ...[3.62, -6.55].map(z => [x, -1.2, z, 0, 0.32, 8.9, 0.32, 0]),
    ...[5.5, 7.4].flatMap(y => [-0.3, 0.3].map(d => [x + d, y, -1.46, 0, 0.1, 0.1, 10.2, 0])),
    ...Array.from({ length: 9 }, (_, i) => [x, 5.5, -6.2 + i * 1.19, 0, 0.06, 2, 0.06, 0]),
    [x - 0.42, 5.3, -1.5, 0, 0.5, 0.05, 7.4, 6]
  ];
  const arm = ([x, , s]) => {
    const z = s > 0 ? 3.62 : -6.55,
      to = s > 0 ? -2.3 : -2.4;
    return [[x, -1.2, z, 0, 0.3, 8.7, 0.3, 0], ...[5.75, 7.15].map(y => [x, y, (z + to) / 2, 0, 0.16, 0.16, Math.abs(z - to), 0])];
  };
  const lampAt = every(LAMP.every, (i, x) => [x, 0, 0], LAMP.first),
    hung = lampAt.filter(q => covered(q[0])),
    stand = lampAt.filter(q => !covered(q[0]));
  /* piers of the deck beside the road, one under each of its joints: round columns with a beam on top; and those of the decks across */
  const piers = [];
  for (let x = ABOVE[0] + 20; x < ABOVE[1] + LOOP; x += 40) piers.push(x % LOOP);
  const beams = [
    ...piers.flatMap(x => [
      [x, 5.0, BESIDE, 0, 2.0, 1.55, 6.4, 2],
      [x, 6.5, BESIDE - 1.7, 0, 0.8, 0.42, 0.8, 6],
      [x, 6.5, BESIDE + 1.7, 0, 0.8, 0.42, 0.8, 6],
      [x, -13, BESIDE, 0, 2.9, 1.4, 2.9, 1]
    ]),
    ...CROSS.flatMap(([x, y]) =>
      [12.6, -20.5].flatMap(z => [
        [x, 5.0 + y, z, 0, 6.4, 1.55, 2.0, 2],
        [x, STREET, z, 0, 2.9, 1.4, 2.9, 1]
      ])
    )
  ];
  G.add(
    many(cube, post, [
      ...spread(WALLS, 4, fence),
      ...FRAMES.flatMap(q => frame(q[0])),
      ...ARMS.flatMap(arm),
      ...beams,
      ...hung.flatMap(([x]) => [[x, 8.32, LAMP.at, 0, 0.74, 0.12, 0.42, 3], ...[-0.25, 0.25].map(d => [x + d, 8.4, LAMP.at, 0, 0.04, 0.75, 0.04, 0])]),
      [BOARD, 7.98, -1.9, 0, 0.16, 0.16, 4.4, 0],
      [BOARD, 6.55, -1.6, 0, 0.4, 1.4, 4.7, 6]
    ])
  );
  G.add(
    many(
      cube,
      post,
      [
        ...nearby(2.5, (i, x) => [x, 0.9, L - 0.14, 0, 0.07, 0.5, 0.05, 0]),
        ...nearby(10, (i, x) => [
          [x, 0.9, L - 0.05, 0, 0.02, 0.16, 0.1, 4],
          ...(Math.abs(round(600)(x)) > 232 ? [] : [[x, 0.9, edge(round(600)(x)) + 0.14, 0, 0.02, 0.16, 0.1, 4]])
        ]),
        ...nearby(100, (i, x) => [[x, 0.08, L + 0.04, 0, 0.55, 0.45, 0.08, 8]], 45),
        [38, 0, 5.72, 0, 0.62, 1.55, 0.32, 9]
      ],
      { loop: NEAR }
    )
  );
  /* the pipe on the right, and columns, tanks: whatever is round */
  const tube = new T.CylinderGeometry(0.5, 0.5, 1, 11).translate(0, 0.5, 0),
    pole = new T.CylinderGeometry(0.045, 0.045, 1, 6, 1, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0);
  G.add(
    many(
      pole,
      post,
      spread(rails, 20, (x, more) => (more ? [1.12, 1.36].map(y => [x, y, R + 0.14, 0, 20, 1, 1, 0]) : []))
    )
  );
  /* lamp posts on the barrier, bent over the road in an arc */
  {
    const l = [
        [0, 0],
        [0, 5.3],
        [0.1, 6.1],
        [0.4, 6.85],
        [0.95, 7.35],
        [1.95, 7.52]
      ],
      g = l.slice(1).map(([z1, y1], i) => {
        const [z0, y0] = l[i],
          n = Math.hypot(z1 - z0, y1 - y0),
          r = q => 0.085 - q * 0.011;
        return new T.CylinderGeometry(r(i + 1), r(i), n + 0.02, 7, 1, true).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2);
      });
    G.add(
      many(
        join([...g, boxG(0.3, 0.1, 0.86, 0, 7.5, 2.05), boxG(0.32, 0.04, 0.32, 0, 0.02, 0), boxG(0.14, 0.5, 0.05, 0, 0.9, 0.09)]),
        post,
        stand.map(([x]) => [x, 0.9, L - 0.14, 0, 1, 1, 1, 3])
      )
    );
  }
  {
    const glass = many(
      boxG(0.6, 0.03, 0.3),
      mat(
        ({ N }) => ({
          color: c3(0.4, 0.4, 0.38),
          gloss: 0.4,
          glow: Lamps.colour
            .mul(smoothstep(0, 30, Mood.street))
            .mul(step(N.y, 0.5))
            .mul(26)
        }),
        { inst: 1 }
      ),
      lampAt.map(([x]) => [x, LAMP.high, LAMP.at, 0])
    );
    glass.userData.lamp = true;
    G.add(glass);
  }

  /* the decks: a box of painted steel under a slab with brackets, a barrier on top. at: metres along the deck, y: above its road's own zero */
  const under1 = [
      [5.6, 10.45],
      [5.6, 9.32],
      [5.45, 9.22],
      [2.9, 8.75],
      [2.35, 6.92],
      [-2.35, 6.92],
      [-2.9, 8.75],
      [-5.45, 9.22],
      [-5.6, 9.32],
      [-5.6, 10.45]
    ],
    girder = mat(
      ({ W, uv }) => {
        const at = uv.x.mul(iS.x).toVar(),
          y = W.y.sub(iP.y).toVar(),
          a = noise(vec2(at.mul(0.31), y.mul(0.35).add(W.z.mul(0.21)))).toVar(),
          run = noise(vec2(at.mul(0.73), y.mul(0.05))).toVar(),
          slab = step(9.2, y).toVar(),
          arm = step(8.76, y).mul(slab.oneMinus()).toVar(),
          web = step(6.95, y).mul(step(y, 8.74)).toVar();
        const al = mix(c3(0.31, 0.345, 0.315), c3(0.245, 0.24, 0.225), slab.max(arm.mul(0.7)))
          .mul(a.g.mul(0.35).add(0.76))
          .toVar();
        al.mulAssign(smoothstep(0.5, 0.85, run.g).mul(0.45).oneMinus());
        al.assign(
          mix(
            al,
            c3(0.16, 0.085, 0.045),
            smoothstep(0.66, 0.86, run.b.mul(0.6).add(a.b.mul(0.4)))
              .mul(slab.oneMinus())
              .mul(0.55)
          )
        );
        /* plates bolted together every 10 m, ribs on the sides, brackets under the slab, a joint every 40 m */
        const x = abs(mod(at, 10).sub(5)).toVar(),
          rib = band(mod(at, 1.25), 0.625, 0.03).mul(web),
          bolts = smoothstep(0.34, 0.32, x).mul(slab.oneMinus()).mul(arm.oneMinus());
        al.mulAssign(rib.mul(0.4).oneMinus());
        al.mulAssign(
          bolts
            .mul(
              smoothstep(0.24, 0.3, length(vec2(fract(x.mul(9)).sub(0.5), fract(y.mul(9).add(W.z.mul(9))).sub(0.5))))
                .mul(0.35)
                .sub(0.18)
            )
            .add(1)
        );
        al.mulAssign(band(x, 0, 0.02).mul(0.7).oneMinus());
        const br = abs(mod(at, 2.5).sub(1.25)).toVar();
        al.mulAssign(
          mix(
            1,
            smoothstep(0.06, 0.12, br)
              .mul(0.45)
              .add(smoothstep(0.75, 0.1, br).mul(0.12))
              .add(0.55),
            arm
          )
        );
        al.mulAssign(
          smoothstep(0.1, 0.06, abs(mod(at, 40).sub(20)))
            .mul(0.85)
            .oneMinus()
        );
        /* the round lamps of the maintenance way, and rain that has run over the edge */
        al.mulAssign(smoothstep(0.62, 0.75, run.r).mul(slab).mul(0.35).oneMinus());
        return { color: al, gloss: 0.18, open: mix(0.85, 0.95, slab), glow: aglow(al, W, STREET).mul(1.2) };
      },
      { inst: 1, casts: 1 }
    ),
    piece = extrude(under1, 0, 1),
    pieces = [];
  for (let x = ABOVE[0]; x < ABOVE[1] + LOOP; x += 40) pieces.push([x % LOOP, 0, BESIDE, 0, 40, 1, 1, 0]);
  G.add(many(piece, girder, [...pieces, ...CROSS.map(([x, y]) => [x, y, 230, Math.PI / 2, 460, 1, 1, 0])]));
  /* the bends at both ends */
  const BEND = 55,
    arc = Array.from({ length: 13 }, (_, i) => {
      const a = ((i / 12) * Math.PI) / 2;
      return [Math.sin(a) * BEND, BESIDE - BEND + Math.cos(a) * BEND, a];
    }),
    out = [...arc, [BEND, BESIDE - BEND - 260, Math.PI / 2]],
    home = out.map(([x, z, a]) => [-x, z, -a]).reverse();
  G.add(many(sweep(under1, out), girder, [[ABOVE[1], 0, 0, 0, 1, 1, 1, 0]]), many(sweep(under1, home), girder, [[ABOVE[0], 0, 0, 0, 1, 1, 1, 0]]));

  /* what the signs say is in textures.js */
  const plate = plates(),
    flat = new T.PlaneGeometry(1, 1),
    [bx, b1, b2] = FRAMES[0];
  G.add(
    many(flat, plate, [
      board(bx - 0.5, 6.5, 0.05, 3.3, b1),
      board(bx - 0.5, 6.5, -3.4, 3.3, b2),
      ...ARMS.map(([x, n, s]) => board(x - 0.14, 6.45, s > 0 ? -0.45 : -4.2, 3.4, n)),
      ...[
        ['off', CROSS[0][0]],
        ['down', CROSS[1][0]]
      ].map(([n, x]) => board(x - 5.8, 8.2, -0.9, 4.4, n)),
      ...every(600, (i, x) => [
        ...[113, 119, 125, 131, 137].map(d => [x + d, 0.47, edge(x + d - x) - 0.03, Math.PI + tilt, 0.72, 0.72, 1, cell('turn')]),
        [x + 38, 1.16, 5.55, Math.PI, 0.5, 0.5, 1, cell('sos')]
      ])
    ])
  );
  G.add(many(flat, screens(), [[BOARD - 0.22, 7.24, -1.6, -Math.PI / 2, 4.5, 1.12, 1, cell('slow')]]));

  /* Houses. Nothing stands in the river, under the decks across, or where the deck beside the road swings away.  Those on the right are low, one looks over their roofs and the evening sun shines across them; the high ones on the left stand in its light */
  const H = [],
    W = [],
    S = [],
    A = [],
    C = [],
    D = [],
    hits = (a, b, z0, z1) =>
      (b > RIVER[0] - 3 && a < RIVER[1] + 3) ||
      CROSS.some(([x]) => b > x - 8 && a < x + 8 && Math.min(Math.abs(z0), Math.abs(z1)) < 232) ||
      (z1 < 0 &&
        [
          [ABOVE[1], ABOVE[1] + BEND],
          [ABOVE[0] - BEND, ABOVE[0]]
        ].some(([p, q], i) => b > (z1 > -72 ? p - 6 : i ? p - 8 : q - 8) && a < (z1 > -72 ? q + 8 : i ? p + 8 : q + 8) && z1 > -330));
  for (const s of [1, -1])
    for (let x = 4, n = s > 0 ? 500 : 0, i = 0; x < LOOP - 12; i++, n++) {
      const h = d => hash(n + d),
        w = 10 + 13 * h(0.1),
        b = 12 + 7 * h(0.2),
        gap = i % 7 === 6 ? 11 : 0.5 + 1.1 * h(0.3),
        cx = x + w / 2,
        front = s > 0 ? 10 + 2.2 * h(0.4) : (covered(cx) || cx > ABOVE[0] - 70 || cx < ABOVE[1] + 70 ? -16.6 : -10.4) - 1.8 * h(0.4),
        z = front + (s * b) / 2;
      x += w + gap;
      if (hits(cx - w / 2, cx + w / 2, Math.min(front, front + s * b), Math.max(front, front + s * b))) continue;
      const big = s > 0 ? h(0.5) > 0.88 : h(0.5) > 0.3,
        k = Math.floor(h(0.6) * 40),
        tall = big ? 24 + 26 * h(0.7) : 9.5 + 9 * h(0.7),
        [, high] = storeys(tall, k),
        top = STREET + high;
      H.push([cx, STREET, z, 0, w, high, b, k]);
      /* on the roof: a parapet, the head of the stairs, a tank for the water, machines */
      const near = top < (s > 0 ? 9 : 2),
        px = cx + (h(0.11) - 0.5) * w * 0.5,
        pz = z + s * b * 0.2;
      W.push([cx, top, front + s * 0.12, 0, w, 0.55 + 0.5 * h(0.12), 0.24, 1]);
      if (near) W.push([cx - w / 2 + 0.12, top, z, 0, 0.24, 0.8, b, 1], [cx + w / 2 - 0.12, top, z, 0, 0.24, 0.8, b, 1]);
      W.push([px, top, pz, 0, 3.0, 2.7, 3.4, 1]);
      if (h(0.13) > 0.35) {
        const tx = cx - (px - cx) * 0.9,
          tz = z - s * b * 0.12,
          r = 1.5 + 0.8 * h(0.14);
        if (h(0.15) > 0.5) C.push([tx, top + 1.1, tz, 0, r, r * 1.05, r, 7]);
        else W.push([tx, top + 1.1, tz, 0, r * 1.2, r, r, 7]);
        W.push([tx, top, tz, 0, r * 0.8, 1.1, r * 0.8, 0]);
      }
      if (near)
        for (let j = 0; j < 1 + h(0.16) * 3; j++) W.push([cx - w * 0.38 + j * 1.35, top + 0.15, front + s * (1.6 + 1.2 * h(0.17)), 0, 1.05, 1.15, 0.85, 8]);
      /* signs that stick out from the corner, and some on the roof */
      const lo = Math.max(1.2, STREET + 5),
        hi = Math.min(top - 1, 9);
      if (h(0.18) > 0.55 && hi - lo > 4.5) {
        const a = lo + (hi - lo) * 0.2 * h(0.19),
          l = Math.min(hi - a, 4 + 4 * h(0.21));
        S.push([cx + (h(0.22) > 0.5 ? 1 : -1) * (w / 2 - 0.5), a, front - s * 0.75, 0, 0.24, l, 1.15, n]);
      }
      if (h(0.23) > (s > 0 ? 0.72 : 0.86) && top > -6 && top < 14) {
        const l = w * 0.72,
          t = 2.2 + 1.4 * h(0.24);
        S.push([cx, top + 1.5, front + s * 0.7, 0, l, t, 0.3, n + 40]);
        W.push(...[-0.35, 0.35].map(d => [cx + d * l, top, front + s * 1.0, 0, 0.14, 1.5 + t, 0.14, 0]));
      }
    }
  const lift = { street: STREET },
    more = (al, N, W) => aglow(al, W, STREET);
  G.add(fronts(H, { ...lift, more }), balconies(H, { from: -5, to: 17, more }));
  G.add(many(cube, post, W), neons(S));
  /* the columns: under the deck beside the road, and under those across */
  G.add(
    many(tube, post, [
      ...C,
      ...piers.map(x => [x, STREET, BESIDE, 0, 1.9, 5.1 - STREET, 1.9, 2]),
      ...CROSS.flatMap(([x, y]) => [12.6, -20.5].map(z => [x, STREET, z, 0, 1.9, 5.1 + y - STREET, 1.9, 2]))
    ])
  );
  /* further away: towers in three rows, the highest in the middle one; not where the mast stands */
  for (const s of [1, -1])
    for (const [d, z0, dz, h0, h1] of [
      [24, 40, 26, 24, 34],
      [37, 92, 190, 34, 92],
      [60, 300, 300, 26, 46]
    ])
      for (let i = 0; i < LOOP / d; i++) {
        const h = q => hash(i * 1.7 + d + s * 91 + q),
          a = Math.min(d, 40) * (0.55 + 0.35 * h(0.1)),
          b = 14 + 14 * h(0.2),
          x = (i + 0.5 + 0.2 * (h(0.3) - 0.5)) * d,
          z = s * (z0 + dz * h(0.4)),
          high = (h0 + h1 * h(0.5) ** 1.7) * (s > 0 && z0 < 50 ? 0.8 : 1);
        if (!hits(x - a / 2, x + a / 2, z - b / 2, z + b / 2) && Math.hypot(x - MAST[0], z - MAST[1]) > 48)
          A.push([x, STREET, z, 0, a, high, b, i + (s > 0 ? 200 : 0)]);
      }
  G.add(towers(A, lift), beacons(A));
  G.add(...mast([MAST[0], STREET, MAST[1]], 238));

  /* the streets, with the light of their lamps; and the river */
  G.add(
    solid(
      extrude(
        [-900, -420, -160, -60, -24, -6, 5, 24, 60, 160, 420, 900].map(z => [z, STREET]),
        -X,
        X
      ),
      mat(({ P, W, V, wx: along }) => {
        const wx = once(along).toVar(),
          z = W.z,
          w = vec2(wx, z).toVar(),
          a = spots(w, 0.021, 0.05),
          river = smoothstep(RIVER[0], RIVER[0] + 1, wx)
            .mul(smoothstep(RIVER[1], RIVER[1] - 1, wx))
            .toVar(),
          glow = exp(length(vec2(mod(wx, 28).sub(14), mod(z, 34).sub(17))).mul(-0.16)),
          q = w.div(vec2(24, 34)),
          id = floor(q).toVar(),
          f = abs(fract(q).sub(0.5)).mul(vec2(24, 34)),
          block = step(max(f.x.sub(8.5), f.y.sub(13.5)), 0).mul(step(60, abs(z))),
          al = mix(
            c3(0.075, 0.074, 0.072),
            mix(c3(0.2, 0.195, 0.185), c3(0.1, 0.115, 0.12), chance(id)).mul(
              chance(floor(q.mul(2)).add(0.7))
                .mul(0.6)
                .add(0.5)
            ),
            block
          )
            .mul(a.g.mul(0.6).add(0.6))
            .toVar(),
          c = aglow(al, W, STREET).mul(glow.mul(3.2).mul(block.oneMinus()).add(0.6)).toVar();
        If(river.greaterThan(0), () => {
          const { light, slope } = wideWater(
              { P, W, V, far: length(P.sub(cameraPosition)).toVar() },
              { depth: c3(0.012, 0.018, 0.017), wind: 0.55, short: 2, shaded: true }
            ),
            r0 = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar(),
            fr = pow(max(0, dot(r0, V)).oneMinus(), 5)
              .mul(0.94)
              .add(0.05),
            r = normalize(r0.mul(dot(r0, V).mul(2)).sub(V)).toVar();
          /* the lights of the far banks, drawn out towards whoever looks */
          const shine = pow(noise(vec2(r.x.div(abs(r.z).add(0.08)).mul(0.45), 0.37)).b, 3)
            .mul(smoothstep(0.45, 0.02, abs(r.y)))
            .mul(1.1);
          c.assign(mix(c, light.add(c3(1, 0.7, 0.4).mul(Mood.town).mul(shine).mul(fr).mul(1.5)), river));
        });
        return { color: al.mul(river.oneMinus()), gloss: 0.1, open: 0.45, glow: c };
      })
    )
  );
  /* its walls, and a low bridge further up on either side */
  const BANK = RIVER.flatMap((x, i) => [-300, 300].map(z => [x + (i ? 0.6 : -0.6), STREET - 1, z, 0, 1.2, 5.2, 590, 1])),
    SPAN = RIVER[1] - RIVER[0],
    mid = (RIVER[0] + RIVER[1]) / 2;
  G.add(
    many(cube, post, [
      ...BANK,
      ...[-190, 230].flatMap(z => [
        [mid, -8.6, z, 0, SPAN + 6, 1.5, 12, 2],
        ...[-0.25, 0.25].map(d => [mid + d * SPAN, STREET - 1, z, 0, 4, 5.6, 11, 1]),
        ...[-1, 1].map(d => [mid, -7.1, z + d * 5.9, 0, SPAN + 6, 1.0, 0.1, 0])
      ])
    ])
  );
  G.add(dome({ hills: false }));
  return G;
}
