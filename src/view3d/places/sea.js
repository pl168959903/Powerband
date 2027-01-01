/* Two suspension bridges in a row, high over a strait, with a block of concrete between them that holds their cables. An expressway with a hard shoulder lies on them.  The light comes from skies.js, the water from render/moving/water.js: near by on a disc and further out as part of the sky (dome.js, shore). */
import * as T from '../../../three.js';
import {
  If,
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  clamp,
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
  normalGeometry,
  normalize,
  positionGeometry,
  positionWorld,
  pow,
  reflect,
  screenCoordinate,
  select,
  sin,
  smoothstep,
  step,
  varying,
  vec2,
  vec3
} from '../../../three.js';
import { aglow, inside, skyline } from '../city.js';
import { dome } from '../dome.js';
import { Mood } from '../kit/mood.js';
import { every, near as nearby } from '../kit/placing.js';
import { boxG, extrude, join, rod } from '../kit/shapes.js';
import { LOOP, NEAR, hash } from '../math.js';
import { Air } from '../render/inputs/air.js';
import { Clock } from '../render/inputs/clock.js';
import { Lamps } from '../render/inputs/lamps.js';
import { Sky } from '../render/inputs/sky.js';
import { world } from '../render/inputs/origin.js';
import { skyAt } from '../render/lights/dome.js';
import { paved } from '../render/matter/asphalt.js';
import { mat } from '../render/matter/index.js';
import { paintLine, spots, water } from '../render/matter/patterns.js';
import { many, slender, solid } from '../render/matter/placing.js';
import { pool } from '../render/matter/wet.js';
import { wideWater } from '../render/moving/water.js';
import { under } from '../render/shadows/ground.js';
import { band, chance, dither, sq } from '../render/tools/nodes.js';
import { noise } from '../render/tools/noise.js';
import { back, board, plates, screens } from '../signs.js';
import { airs, outdoors } from '../skies.js';
import { cell } from '../textures.js';

/* metres.  R, L: the edges of our half of the road; MID: the middle of the bridge, the other half is ours turned round it.  PLANE: where the cables hang, RIM: the edge of the deck.  SEA: how high the water lies.
   Along the road all comes again after 1500 m: a tower at FIRST and one SPAN further on, from both a shorter span down to the block at HOLD.  So every tower stands 150 m from the places where the listener may be (0, 600, 1200 ..). LOWEST, TOP: the cable above the road in the middle of the span and on the towers, END: so far from a tower, and so high, it goes into the block. STEP: from hanger to hanger */
const R = 5.35,
  L = -6.05,
  MID = -7.4,
  PLANE = 8.2,
  RIM = 8.9,
  SEA = -62,
  TWICE = 1500,
  FIRST = 150,
  SPAN = 900,
  HOLD = 1350,
  LOWEST = 3,
  TOP = 93,
  END = [270, 3],
  DIP = 8.1,
  STEP = 15,
  LAMP = { every: 40, first: 20, high: 11.4, side: 2.75 };
const twice = l => [...l, ...l.map(x => x + TWICE)],
  TOWERS = twice([FIRST, FIRST + SPAN]),
  BLOCKS = twice([HOLD]),
  other = z => 2 * MID - z;
/* a bridge out at sea is brighter at night than the open road: its cables and towers are lit, from dusk on (town).  The moon stands where the sun was */
const MORE = {
  day: { clear: { fog: 0.0006 } },
  dusk: { clear: { town: 0.8, dust: 0.0012 }, cloudy: { town: 0.9 }, rain: { town: 0.9, dust: 0.003 } },
  night: {
    clear: {
      sun: {
        at: [0.72, 0.27, 0.64],
        light: [0.03, 0.036, 0.05],
        glow: [
          [0.012, 0.015, 0.022],
          [0.05, 0.06, 0.085]
        ]
      }
    },
    cloudy: { town: 1 },
    rain: { town: 0.8, dust: 0.002 }
  }
};

export default {
  id: 'sea',
  name: '跨海大橋',
  loop: LOOP,
  outline: {
    solid: [1.9, -5.4],
    dashed: [-1.75],
    centre: [],
    rails: [
      [L - 0.1, 1.2],
      [R + 0.1, 1.2]
    ],
    lamps: { every: LAMP.every, first: LAMP.first, at: MID, high: LAMP.high, arm: LAMP.side }
  },
  sound: { dry: 1, wet: 0.1, tail: 0.5, echo: [], sides: [] },
  settings: airs({}),
  light: outdoors({
    lamps: { every: LAMP.every, first: LAMP.first, color: [1, 0.86, 0.66], high: LAMP.high, side: LAMP.side, middle: MID, long: 0.7, strong: 1.7 },
    water: { high: SEA, strong: 2, reach: 16, wide: 5 },
    more: MORE,
    misty: 0
  }),
  camera: { lane: [-5.6, 4.9], far: 4.7, height: () => 1.55, ground: () => 0, top: 6.2 },
  build
};
const c3 = (...a) => vec3(...a),
  iS = varying(attribute('iS', 'vec4')),
  mid0 = (x, d, at = 0) => mod(x.add(d / 2 - at), d).sub(d / 2); // mid0: metres from the nearest of the places that come every d metres, one of them at `at`
/* how high the middle of a main cable hangs above the road, x metres along: a parabola in every span, as under an even load. For plain figures and for shaders */
const hang = (x, n) => {
    const u = n.mod(x - FIRST, TWICE),
      w = u - SPAN,
      d = Math.min(w, TWICE - SPAN - w) / END[0];
    return u < SPAN ? LOWEST + (TOP - LOWEST) * ((u / SPAN) * 2 - 1) ** 2 : TOP - (TOP - END[1]) * d - 4 * DIP * d * (1 - d);
  },
  cable = x => hang(x, { mod: (a, b) => ((a % b) + b) % b });
const cableAt = x => {
  const u = mod(x.sub(FIRST), TWICE).toVar(),
    w = u.sub(SPAN),
    d = min(w, w.negate().add(TWICE - SPAN))
      .div(END[0])
      .toVar();
  return select(
    u.lessThan(SPAN),
    sq(u.div(SPAN / 2).sub(1))
      .mul(TOP - LOWEST)
      .add(LOWEST),
    d
      .mul(END[1] - TOP)
      .add(TOP)
      .sub(d.mul(d.oneMinus()).mul(4 * DIP))
  );
};
/* what stands far along the road melts into the air before the world begins again there */
const away = P => smoothstep(1000, 1440, abs(P.x)),
  MELTS = { clear: ({ P }) => away(P) };
/* for what lies lower than the horizon: it dissolves, point by point */
const gone = () => dither(screenCoordinate.xy).lessThan(smoothstep(1240, 1470, abs(positionWorld.x)));
/* how much of the bridge's own light one sees: little of it as long as the sky is bright */
const own = () => Mood.town.mul(smoothstep(0.75, 0.06, Sky.above.r).mul(0.9).add(0.1));
/* light that is added to what is behind it */
const GLOWS = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.OneFactor,
  blendDst: T.OneFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor
};
/* shapes from flat pieces: [four corners, the way they face] */
function facets(list) {
  const P = [],
    N = [],
    Q = [],
    I = [];
  for (const [a, b, c, d, [fx, fy, fz]] of list) {
    const u = [0, 1, 2].map(i => c[i] - a[i]),
      v = [0, 1, 2].map(i => d[i] - b[i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1,
      s = n[0] * fx + n[1] * fy + n[2] * fz < 0 ? -1 : 1,
      k = P.length / 3;
    n = n.map(q => (q * s) / l);
    P.push(...a, ...b, ...c, ...d);
    N.push(...n, ...n, ...n, ...n);
    Q.push(0, 0, 1, 0, 1, 1, 0, 1);
    I.push(...(s > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  o.setIndex(I);
  return o;
}

/* The sea at P (W: in the world), seen from far metres away; V: towards the eye.  near: on the disc, where the bridge throws its shade on it and ships leave their waves */
const sea = (P, W, V, far, near) => {
  const { light: c, mid, small } = wideWater({ P, W, V, far }, { depth: c3(0.006, 0.027, 0.033), shaded: near, ships: near && WAKES });
  /* the lights of the coast (coast), drawn out towards whoever looks, broken by the waves */
  If(Mood.town.greaterThan(0), () => {
    const e = V.xz
        .negate()
        .div(max(length(V.xz), 0.01))
        .toVar(),
      lamps = pow(noise(e.mul(3.7).add(0.21)).b, 2).add(noise(e.mul(11)).b.mul(0.35)),
      warm = noise(e.mul(6).add(0.6)).g;
    c.addAssign(
      mix(c3(1, 0.58, 0.28), c3(0.75, 0.86, 1), smoothstep(0.45, 0.7, warm))
        .mul(lamps)
        .mul(coast(e))
        .mul(Mood.town)
        .mul(exp(V.y.mul(-16)))
        .mul(mid.g.mul(1.1).add(small.b.mul(0.6)).add(0.1))
        .mul(0.1)
    );
  });
  /* the air in between. On a clear day the horizon stays a line */
  return mix(
    c,
    skyAt(vec3(V.x.negate(), 0, V.z.negate())).mul(0.92),
    exp(far.mul(Air.haze).mul(-0.42))
      .oneMinus()
      .mul(mix(0.66, 1, smoothstep(0.0011, 0.0034, Air.haze)))
  );
};
/* towards e (flat, one long): how much there is of the city on the coast, 0 .. 1 */
const TOWN = -1.25,
  coast = e => smoothstep(0.3, 0.93, dot(e, vec2(Math.cos(TOWN), Math.sin(TOWN))));
/* what stands on the horizon, a few kilometres away: mountains, the city at their foot, islands before them. The foot of all this lies lower than the horizon, because one looks down on it.  ISLES: [towards, half as wide, how high], as angles */
const ISLES = [
  [0.42, 0.13, 0.02],
  [0.6, 0.06, 0.011],
  [1.02, 0.1, 0.014],
  [-0.42, 0.09, 0.012],
  [-2.2, 0.16, 0.022],
  [2.25, 0.2, 0.026],
  [2.62, 0.08, 0.012]
];
const shore = ({ c, d, az, hz, clear }) => {
  const down = world(cameraPosition).y.sub(SEA).toVar();
  If(d.y.lessThan(0.002).and(d.y.greaterThan(down.div(-2400))), () => {
    const far = down.div(max(d.y.negate(), 0.0018)).toVar(),
      p = cameraPosition.add(d.mul(far)).toVar(),
      e = max(fwidth(d.y), 1e-4);
    c.assign(mix(c, sea(p, world(p), d.negate(), far), smoothstep(e, e.negate(), d.y)));
  });
  /* the disc of the moon, or of the sun when it is low */
  {
    const g = max(0, dot(d, Sky.sun)).oneMinus().mul(2).sqrt(),
      moon = smoothstep(0.2, 0.06, Sky.sunlight.r).mul(step(0.02, Sky.glare.r)),
      low = smoothstep(0.45, 0.35, Sky.sun.y).mul(step(1, Sky.sunlight.r));
    c.addAssign(
      c3(1.15, 1.12, 1.02)
        .mul(noise(d.xy.mul(22)).g.mul(0.5).add(0.65))
        .mul(smoothstep(0.0062, 0.0052, g))
        .mul(moon)
    );
    c.addAssign(
      Sky.sunlight
        .mul(smoothstep(0.0085, 0.0065, g))
        .mul(low)
        .mul(3)
    );
  }
  If(abs(d.y.sub(0.03)).lessThan(0.047), () => {
    const e = d.xz.div(max(length(d.xz), 0.01)).toVar(),
      y = d.y,
      soft = max(fwidth(y), 2e-4).mul(1.2).toVar(),
      land = (foot, high, col, k) =>
        c.assign(
          mix(
            c,
            col,
            smoothstep(high.add(soft), high.sub(soft), y)
              .mul(smoothstep(foot - 0.0003, foot + 0.0003, y))
              .mul(smoothstep(foot, foot + 0.001, high))
              .mul(k)
          )
        );
    const town = coast(e).toVar(),
      wide = smoothstep(-0.55, 0.75, dot(e, vec2(Math.cos(TOWN - 0.25), Math.sin(TOWN - 0.25)))).toVar(),
      fine = noise(e.mul(2.9).add(0.37)).b.toVar();
    land(-0.005, noise(e.mul(0.46).add(0.11)).g.mul(0.052).add(fine.mul(0.012)).mul(wide).sub(0.006), hz.mul(c3(0.64, 0.7, 0.82)), clear.mul(0.85));
    land(
      -0.006,
      noise(e.mul(0.71).add(0.63))
        .b.mul(0.034)
        .add(noise(e.mul(5.1)).g.mul(0.005))
        .mul(wide)
        .sub(0.008),
      hz.mul(c3(0.46, 0.53, 0.64)),
      clear.mul(0.9)
    );
    skyline(c, vec3(d.x, y.add(0.004).mul(1.45), d.z), az.add(0.12 - TOWN), hz, clear.mul(0.9).add(0.1));
    land(
      -0.0075,
      fine
        .mul(0.004)
        .add(0.0015)
        .mul(smoothstep(0.02, 0.3, wide))
        .sub(0.0076),
      hz.mul(c3(0.3, 0.35, 0.38)),
      clear
    );
    /* its lamps: along the harbour, and up the slopes behind */
    If(Mood.town.greaterThan(0), () => {
      const q = vec2(az.mul(260), y.mul(620)).toVar(),
        i = floor(q).toVar(),
        r = chance(i).toVar(),
        s = chance(i.add(0.37));
      c.addAssign(
        mix(c3(1, 0.6, 0.27), c3(0.8, 0.9, 1), step(0.72, s))
          .mul(step(mix(0.93, 0.7, smoothstep(0.003, -0.006, y)), r))
          .mul(smoothstep(0.36, 0.08, length(fract(q).sub(0.5))))
          .mul(smoothstep(0.01, -0.004, y))
          .mul(smoothstep(-0.0075, -0.0065, y))
          .mul(town.add(wide.mul(0.12)))
          .mul(Mood.town)
          .mul(s.mul(0.8).add(0.4))
          .mul(clear.mul(0.9).add(0.1))
      );
    });
    for (const [a, w, h] of ISLES) {
      const q = abs(az.sub(a)).div(w).toVar();
      land(
        -0.0125,
        sq(q)
          .oneMinus()
          .max(0)
          .mul(noise(e.mul(3.1).add(a)).g.mul(0.9).add(0.45))
          .mul(h)
          .add(noise(e.mul(27).add(a)).b.mul(0.0016))
          .sub(0.0135),
        hz.mul(c3(0.27, 0.34, 0.37)),
        clear.mul(step(q, 1))
      );
    }
  });
};

function build() {
  const G = new T.Group(),
    X = 1500,
    HALF = other(L);
  /* Both halves of the road at once, z counted as in our half: two lanes, a hard shoulder, a narrow strip along the median. Asphalt on a deck of steel; long joints of steel beams and rubber at the towers and at the block, where the bridge moves */
  const beams = wx => {
    const x = wx.sub(FIRST),
      at = [0, SPAN, HOLD - FIRST - 45, HOLD - FIRST + 45].map(q => mid0(x, TWICE, q));
    return at.reduce((a, b) => select(abs(b).lessThan(abs(a)), b, a));
  };
  /* what is let into it: between the beams of a joint, j: metres from its middle; the slots of the gutter, side: metres from the kerb */
  const gapAt = j => {
      const q = fract(j.div(0.17));
      return step(abs(j), 0.79).mul(max(step(q, 0.33), step(0.95, q)));
    },
    slotAt = (wx, side) =>
      smoothstep(0.24, 0.23, side)
        .mul(step(0.05, side))
        .mul(step(abs(mid0(wx, 10)), 0.42)),
    bars = wx => step(0.42, fract(wx.mul(14)));
  G.add(
    solid(
      join([
        extrude(
          [L, -4.2, -1.7, 1.7, R].map(z => [z, 0]),
          -X,
          X
        ),
        extrude(
          [other(R), -16.5, -13, -10.5, HALF].map(z => [z, 0]),
          -X,
          X
        )
      ]),
      mat(({ P, W, V, wx: wx0 }) => {
        /* z: across, as in our half; turn: -1 in the other one, where it runs the other way */
        const ours = step(MID, W.z).toVar(),
          turn = ours.mul(2).sub(1).toVar(),
          across = z => mix(z.negate().add(2 * MID), z, ours),
          z0 = across(W.z).toVar(),
          sideOf = z => min(float(R).sub(z), z.sub(L)),
          side0 = sideOf(z0).toVar(),
          right = turn
            .mul(
              step(z0, (R + L) / 2)
                .mul(2)
                .sub(1)
            )
            .toVar(),
          j0 = beams(wx0).toVar(),
          shoulder0 = step(1.9, z0).toVar(),
          lane0 = mix(mod(z0.add(1.75), 3.5).sub(1.75), 1.72, shoulder0);
        const t = paved(vec2(wx0, W.z), P, V, {
          lane: lane0,
          row: floor(z0.add(1.75).div(3.5)).add(ours.oneMinus().mul(5)),
          much: smoothstep(1.33, 1.35, abs(j0)).mul(smoothstep(0.29, 0.31, side0)),
          holes: {
            deep: o =>
              max(
                gapAt(j0.add(o.x)).mul(0.05),
                slotAt(wx0.add(o.x), side0.add(o.y.mul(right)))
                  .mul(bars(wx0.add(o.x)).oneMinus())
                  .mul(0.035)
              ),
            most: 0.05
          }
        });
        const { w, al, g } = t,
          wx = w.x,
          z = across(w.y).toVar(),
          lz = t.lane,
          shoulder = step(1.9, z),
          wh = c3(0.64, 0.64, 0.63);
        paintLine(t, band(z, 1.9, 0.2).add(band(z, -5.4, 0.2)), wh, w);
        paintLine(
          t,
          band(z, -1.75, 0.15).mul(
            clamp(
              float(4)
                .sub(abs(mid0(wx, 20)))
                .div(max(fwidth(wx), 0.01))
                .add(0.5),
              0,
              1
            )
          ),
          wh,
          w
        );
        /* grit and salt where nobody drives, a gutter with slots along the kerb */
        const side = sideOf(z).toVar(),
          a = spots(w, 0.3, 0.7).toVar(),
          grit = noise(w.mul(0.71)).r,
          dust = shoulder
            .mul(smoothstep(1.9, 2.6, z))
            .mul(0.35)
            .add(smoothstep(0.9, 0.1, side))
            .min(1)
            .toVar();
        al.assign(mix(al, c3(0.135, 0.128, 0.115).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), dust.mul(grit.mul(0.45).add(0.22))));
        al.assign(mix(al, mix(c3(0.006, 0.006, 0.007), c3(0.1, 0.1, 0.098), bars(wx)), slotAt(wx, side)));
        al.mulAssign(smoothstep(0.05, 0.0, side).mul(0.55).oneMinus());
        al.mulAssign(band(side, 0.3, 0.015).mul(0.45).oneMinus());
        /* studs that throw the light of the headlamps back, beside the outer line */
        const stud = smoothstep(0.062, 0.05, max(abs(mid0(wx, 20, 10)), abs(z.sub(2.13)))).toVar();
        al.assign(mix(al, c3(0.3, 0.29, 0.26), stud));
        /* the long joints */
        const j = beams(wx).toVar(),
          on = smoothstep(0.8, 0.79, abs(j)).toVar(),
          steel = mix(0.62, gapAt(j).oneMinus(), smoothstep(0.1, 0.03, fwidth(j))).toVar(),
          worn = c3(0.2, 0.195, 0.185).mul(a.g.mul(0.5).add(0.65));
        al.assign(mix(al, c3(0.2, 0.195, 0.18).mul(a.g.mul(0.5).add(0.6)).mul(grit.mul(0.4).add(0.7)), smoothstep(1.35, 1.33, abs(j))));
        al.assign(mix(al, mix(c3(0.008, 0.008, 0.008), worn, steel), on));
        g.assign(mix(g, 0.6, on.mul(steel)));
        al.mulAssign(
          band(abs(j), 1.34, 0.03)
            .add(band(abs(j), 0.8, 0.03))
            .mul(0.6)
            .oneMinus()
        );
        al.mulAssign(exp(t.down.mul(-45)));
        const { normal, open } = t.look(),
          oc = under(P).toVar(),
          deep = float(0).toVar(),
          wet = float(0).toVar();
        If(Air.wet.greaterThan(0), () => {
          deep.assign(water(w, lz));
          al.mulAssign(mix(0.62, 0.42, deep));
          g.mulAssign(0.5);
          wet.assign(1);
        });
        return {
          color: al,
          normal,
          gloss: g,
          metal: on.mul(steel).mul(0.6),
          open: oc.x.mul(open).mul(smoothstep(0, 0.5, side).mul(0.28).add(0.72)),
          seen: oc.y,
          glow: al.mul(back(P)).mul(stud).mul(2),
          film: pool(P, V, deep, wet)
        };
      })
    )
  );
  /* what throws the shade of all this down onto the sea: nothing of it is seen */
  {
    const slab = solid(
      extrude(
        [
          [other(RIM), -1],
          [RIM, -1]
        ],
        -X,
        X
      ),
      mat(() => ({ color: c3(0, 0, 0) }), { casts: 1 })
    );
    slab.visible = false;
    G.add(slab);
  }

  /* the deck beside the road: kerbs of painted steel, ways for those who look after the bridge, partly a grating, and the open gap in the middle */
  const plate = mat(({ P, W, N, wx }) => {
    const z = mix(W.z.negate().add(2 * MID), W.z, step(MID, W.z)).toVar(),
      w = vec2(wx, W.z).toVar(),
      far = length(P.sub(cameraPosition)).toVar(),
      top = step(0.5, N.y).toVar(),
      a = spots(w, 0.11, 0.5).toVar(),
      b = spots(vec2(wx, W.y.add(W.z)), 0.7, 0.16, 0.3).toVar(),
      kerb = step(0.03, W.y).toVar(),
      gap = step(W.y, -0.2).mul(step(z, 0)).toVar(),
      fine = smoothstep(0.02, 0.006, fwidth(wx)).toVar();
    const al = mix(c3(0.15, 0.158, 0.156), c3(0.36, 0.37, 0.355), kerb)
      .mul(a.g.mul(0.55).add(0.62))
      .mul(noise(w.mul(0.83)).r.mul(0.3).add(0.8))
      .toVar();
    al.assign(mix(al, c3(0.17, 0.095, 0.05), smoothstep(0.72, 0.92, b.g).mul(0.55).mul(a.b)));
    al.mulAssign(
      smoothstep(0.035, 0.02, abs(mid0(wx, 6)))
        .mul(0.5)
        .oneMinus()
    );
    const lattice = step(0.3, fract(wx.mul(9)))
        .oneMinus()
        .max(step(fract(W.z.mul(26)), 0.22)),
      grid = smoothstep(6.95, 6.97, z)
        .mul(smoothstep(8.03, 8.01, z))
        .mul(kerb.oneMinus())
        .max(gap)
        .mul(top)
        .toVar();
    al.assign(
      mix(
        al,
        c3(0.17, 0.175, 0.17)
          .mul(mix(0.3, lattice, fine))
          .mul(0.8)
          .add(0.004),
        grid
      )
    );
    al.mulAssign(
      top
        .oneMinus()
        .mul(kerb)
        .mul(smoothstep(0.22, 0.02, W.y))
        .mul(0.45)
        .oneMinus()
    );
    al.mulAssign(mix(1, 0.5, gap));
    return { color: al, gloss: 0.3, open: mix(1, 0.45, gap), glow: aglow(al, W, 0).mul(0.25) };
  });
  G.add(
    solid(
      join(
        [
          [
            [R, 0],
            [R, 0.22],
            [R + 0.42, 0.22],
            [R + 0.42, 0],
            [RIM, 0],
            [RIM, -1.6]
          ],
          [
            [HALF, 0],
            [HALF, 0.22],
            [HALF + 0.42, 0.22],
            [HALF + 0.42, -0.5],
            [L - 0.42, -0.5],
            [L - 0.42, 0.22],
            [L, 0.22],
            [L, 0]
          ],
          [
            [other(RIM), -1.6],
            [other(RIM), 0],
            [other(R) - 0.42, 0],
            [other(R) - 0.42, 0.22],
            [other(R), 0.22],
            [other(R), 0]
          ]
        ].map(l => extrude(l, -X, X))
      ),
      plate
    )
  );

  /* 0 galvanised steel, 1 concrete, 2 the paint of the parapets, 3 lamp posts, 4 reflectors, 5 slats against the wind, 6 black, 7 orange, 8 machines, 9 the paint of the towers */
  const post = mat(
      ({ P, W, N, wx, k }) => {
        const a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.7), W.y.mul(0.7))).toVar(),
          b = noise(vec2(wx.add(W.z).mul(0.31), W.y.mul(0.035).add(W.z.mul(max(0, N.y)).mul(0.23)))).toVar(),
          on = i => k.lessThan(i + 0.5),
          dirt = a.g
            .mul(0.36)
            .add(0.75)
            .mul(max(0, N.y).mul(step(0.5, k)).mul(step(k, 1.5)).mul(0.35).oneMinus()),
          al = select(
            on(0),
            c3(0.3, 0.305, 0.3),
            select(
              on(1),
              c3(0.27, 0.265, 0.25),
              select(
                on(2),
                c3(0.42, 0.435, 0.42),
                select(
                  on(3),
                  c3(0.36, 0.365, 0.355),
                  select(
                    on(4),
                    c3(0.95, 0.42, 0.03),
                    select(
                      on(5),
                      c3(0.34, 0.37, 0.36),
                      select(on(6), c3(0.02, 0.02, 0.022), select(on(7), c3(0.62, 0.15, 0.02), select(on(8), c3(0.34, 0.345, 0.33), c3(0.4, 0.42, 0.405))))
                    )
                  )
                )
              )
            )
          )
            .mul(dirt)
            .toVar();
        al.mulAssign(smoothstep(0.5, 0.85, b.g).mul(step(k, 3.5)).mul(0.34).oneMinus());
        al.assign(
          mix(
            al,
            c3(0.18, 0.095, 0.045),
            smoothstep(0.74, 0.92, a.b)
              .mul(step(k, 2.5))
              .mul(smoothstep(0.55, 0.1, W.y))
              .mul(0.5)
          )
        );
        al.mulAssign(
          step(0.5, fract(W.y.mul(16)))
            .mul(0.5)
            .mul(smoothstep(50, 15, length(P.sub(cameraPosition))))
            .mul(step(7.5, k))
            .mul(step(k, 8.5))
            .mul(step(abs(N.y), 0.5))
            .oneMinus()
        );
        al.mulAssign(
          band(mod(W.y, 2.6), 1.3, 0.03)
            .mul(0.35)
            .mul(step(abs(N.y), 0.5))
            .mul(step(0.5, k))
            .mul(step(k, 1.5))
            .oneMinus()
        );
        return {
          color: al,
          gloss: select(k.lessThan(0.5), float(0.4), float(0.2)),
          metal: step(k, 0.5).mul(0.5),
          glow: al
            .mul(back(P))
            .mul(step(3.5, k))
            .mul(step(k, 4.5))
            .mul(1.4)
            .add(aglow(al, W, 0).mul(0.35))
            .add(
              al
                .mul(Lamps.colour)
                .mul(Mood.street)
                .mul(step(2.5, k))
                .mul(step(k, 3.5))
                .mul(smoothstep(9.6, 11.2, W.y))
                .mul(0.001)
            )
        }; // the arms of the lamps, which hang at their own height
      },
      { inst: 1, casts: 1 }
    ),
    cube = boxG(1, 1, 1, 0, 0.5, 0);
  /* the parapets: three rails of steel on posts, open between them, so that one sees the sea. All four edges of the road have one */
  const box = (z0, z1, y0, y1, c = 0.02) => [
      [z0, y1 - c],
      [z0 + c, y1],
      [z1 - c, y1],
      [z1, y1 - c],
      [z1, y0 + c],
      [z1 - c, y0],
      [z0 + c, y0],
      [z0, y0 + c]
    ],
    EDGES = [
      [R, 1],
      [L, -1],
      [HALF, 1],
      [other(R), -1]
    ];
  const pipe = mat(
    ({ W, wx }) => {
      const a = spots(vec2(wx, W.y.add(W.z.mul(0.7))), 0.13, 1.9),
        al = mix(c3(0.42, 0.435, 0.42), c3(0.33, 0.335, 0.33), step(R + 0.6, W.z).add(step(W.z, other(R + 0.6))))
          .mul(a.g.mul(0.36).add(0.74))
          .mul(
            smoothstep(0.16, 0.15, abs(mid0(wx, 8, 1)))
              .mul(0.16)
              .oneMinus()
          )
          .mul(
            smoothstep(0.012, 0.004, abs(abs(mid0(wx, 8, 1)).sub(0.155)))
              .mul(0.6)
              .oneMinus()
          );
      return { color: al, gloss: 0.45, glow: aglow(al, W, 0).mul(0.35) };
    },
    { casts: 1 }
  );
  G.add(
    solid(
      join([
        ...EDGES.flatMap(([z, s]) =>
          [0.56, 0.86, 1.16].map(y => extrude(s > 0 ? box(z + 0.06, z + 0.16, y - 0.06, y + 0.06) : box(z - 0.16, z - 0.06, y - 0.06, y + 0.06), -X, X, true))
        ),
        ...[0.42, 0.78, 1.12].flatMap(y => [RIM - 0.22, other(RIM - 0.22)].map(z => rod(z, y, y > 1 ? 0.026 : 0.014, X, 5)))
      ]),
      pipe
    )
  );
  {
    const up = (x0, z0, x1, z1, h, way) => [[x0, 0, z0], [x1, 0, z1], [x1, h, z1], [x0, h, z0], way],
      lid = (x, z0, z1, y) => [
        [-x, y, z0],
        [x, y, z0],
        [x, y, z1],
        [-x, y, z1],
        [0, 1, 0]
      ],
      beam = (z0, z1, h) => [
        up(-0.06, z0, 0.06, z0, h, [0, 0, -1]),
        up(-0.06, z1, 0.06, z1, h, [0, 0, 1]),
        up(-0.06, z0, -0.06, z1, h, [-1, 0, 0]),
        up(0.06, z0, 0.06, z1, h, [1, 0, 0]),
        lid(0.06, z0, z1, h)
      ],
      stem = facets([
        ...beam(0.16, 0.175, 0.98),
        ...beam(0.325, 0.34, 0.92),
        up(-0.006, 0.175, -0.006, 0.325, 0.9, [-1, 0, 0]),
        up(0.006, 0.175, 0.006, 0.325, 0.9, [1, 0, 0]),
        lid(0.12, 0.08, 0.38, 0.02),
        up(-0.12, 0.08, 0.12, 0.08, 0.02, [0, 0, -1]),
        up(-0.12, 0.08, -0.12, 0.38, 0.02, [-1, 0, 0])
      ]),
      bolts = join([
        stem,
        ...[-1, 1].flatMap(x => [-1, 1].map(z => new T.PlaneGeometry(0.036, 0.036).rotateX(-Math.PI / 2).translate(x * 0.09, 0.045, 0.23 + z * 0.115)))
      ]);
    G.add(
      many(
        bolts,
        post,
        nearby(2, (i, x) => [
          [x, 0.22, R, 0, 1, 1, 1, 2],
          [x, 0.22, L, Math.PI, 1, 1, 1, 2]
        ]),
        { loop: NEAR }
      )
    );
  }
  G.add(
    many(
      cube,
      post,
      [
        ...nearby(2, (i, x) => [
          [x, 0.22, HALF + 0.25, 0, 0.12, 0.97, 0.18, 2],
          [x, 0.22, other(R) - 0.25, 0, 0.12, 0.97, 0.18, 2]
        ]),
        ...nearby(2.5, (i, x) => [
          [x, 0, RIM - 0.22, 0, 0.045, 1.12, 0.045, 0],
          [x, 0, other(RIM - 0.22), 0, 0.045, 1.12, 0.045, 0]
        ]),
        ...nearby(20, (i, x) => [
          [x + 1, 1.24, R + 0.11, 0, 0.03, 0.12, 0.09, 4],
          [x + 1, 1.24, L - 0.11, 0, 0.03, 0.12, 0.09, 4]
        ]),
        /* in the gap: beams across it, and boxes on the way beside the road */
        ...nearby(5, (i, x) => [x + 1.3, -0.3, MID, 0, 0.14, 0.22, HALF - L - 0.8, 0]),
        ...nearby(
          100,
          (i, x) => [
            [x, 0.02, R + 0.72, 0, 0.62, 0.95, 0.34, 8],
            [x + 0.9, 0.02, R + 0.7, 0, 0.36, 0.6, 0.28, 8]
          ],
          44
        ),
        [36, 0.0, R + 0.72, 0, 0.55, 1.72, 0.36, 7]
      ],
      { loop: NEAR }
    )
  );
  /* two pipes and a duct for cables, in the gap */
  G.add(
    solid(join([rod(MID - 0.62, -0.12, 0.11, X, 8), rod(MID - 0.3, -0.15, 0.08, X, 7), extrude(box(MID + 0.34, MID + 0.72, -0.24, -0.06), -X, X, true)]), pipe)
  );

  /* lamps, two to a post, in the middle of the bridge */
  const lampAt = every(LAMP.every, (i, x) => [x, 0, 0], LAMP.first);
  {
    const arc = [
        [0, 0],
        [0, 8.6],
        [0.12, 9.7],
        [0.55, 10.7],
        [1.25, 11.25],
        [2.45, 11.45]
      ],
      tube = (l, r0, r1) =>
        l.slice(1).map(([z1, y1], i) => {
          const [z0, y0] = l[i],
            n = Math.hypot(z1 - z0, y1 - y0),
            r = q => r0 + ((r1 - r0) * q) / (l.length - 1);
          return new T.CylinderGeometry(r(i + 1), r(i), n + 0.02, 6, 1, true).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2);
        }),
      arm = tube(arc.slice(1), 0.075, 0.045),
      head = boxG(0.34, 0.09, 0.8, 0, 11.46, 2.72);
    const one = join([...arm, head]),
      two = one.clone().rotateY(Math.PI);
    G.add(
      many(
        join([...tube(arc.slice(0, 2), 0.125, 0.08), one, two, boxG(0.46, 0.05, 0.46, 0, 0.02, 0), boxG(0.05, 1.4, 0.13, 0.0, 1.2, 0.12)]),
        post,
        lampAt.map(([x]) => [x, -0.05, MID, 0, 1, 1, 1, 3])
      ),
      many(
        cube,
        post,
        lampAt.map(([x]) => [x, -0.32, MID, 0, 0.7, 0.3, HALF - L - 0.8, 0])
      )
    );
  }
  {
    const glass = many(
      boxG(0.28, 0.07, 0.66),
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
      lampAt.flatMap(([x]) => [-1, 1].map(s => [x, LAMP.high - 0.01, MID + s * 2.72, 0]))
    );
    glass.userData.lamp = true;
    G.add(glass);
  }

  /* the cables: laid with wire, painted, held every STEP metres by a clamp with bolts from which two ropes hang down to the deck; above them two ropes to hold on to for whoever climbs up there. */
  const lamps = wx => exp(sq(mid0(wx, STEP / 2, STEP / 4)).mul(-0.55)),
    CABLE = c3(0.42, 0.44, 0.43),
    slant = wx => cableAt(wx.add(0.5)).sub(cableAt(wx.sub(0.5)));
  const wire = mat(
    ({ W, N, wx }) => {
      const m = slant(wx).toVar(),
        n = normalize(vec3(N.x.sub(N.y.mul(m)), N.y, N.z)).toVar(),
        x = abs(mid0(wx, STEP)).toVar(),
        clamp1 = smoothstep(0.56, 0.54, x).toVar(),
        a = spots(vec2(wx, W.z), 0.23, 0.9),
        al = CABLE.mul(a.g.mul(0.34).add(0.7))
          .mul(
            noise(vec2(wx.mul(1.3), N.y.mul(0.21)))
              .g.mul(0.3)
              .add(0.8)
          )
          .toVar();
      al.mulAssign(
        step(0.5, fract(wx.mul(24)))
          .mul(smoothstep(0.022, 0.006, fwidth(wx)))
          .mul(clamp1.oneMinus())
          .mul(0.16)
          .oneMinus()
      );
      al.mulAssign(
        band(mid0(wx, 5, 2.5), 0, 0.03)
          .mul(clamp1.oneMinus())
          .mul(0.35)
          .oneMinus()
      );
      al.mulAssign(clamp1.mul(0.22).oneMinus());
      al.mulAssign(band(x, 0.56, 0.05).mul(0.6).oneMinus());
      al.mulAssign(
        step(0.55, fract(wx.mul(5)))
          .mul(clamp1)
          .mul(step(abs(N.y), 0.55))
          .mul(smoothstep(0.1, 0.03, fwidth(wx)))
          .mul(0.45)
          .oneMinus()
      );
      return {
        color: al,
        normal: n,
        gloss: 0.35,
        open: n.y.mul(0.2).add(0.8),
        glow: al
          .mul(c3(0.62, 0.8, 1))
          .mul(lamps(wx))
          .mul(own())
          .mul(0.45)
      };
    },
    {
      inst: 1,
      casts: 1,
      ...MELTS,
      bend: ({ x }) => vec3(0, cableAt(x), 0),
      cut: () =>
        world(positionWorld)
          .y.greaterThan(cableAt(world(positionWorld).x).add(0.55))
          .and(dither(screenCoordinate.xy).lessThan(smoothstep(60, 200, length(positionWorld.sub(cameraPosition)))))
    }
  );
  {
    const rings = [
        [-0.62, 0.385],
        [-0.54, 0.47],
        [0.54, 0.47],
        [0.62, 0.385],
        [14.4, 0.385]
      ],
      E = 10,
      tubeOf = (l, E, y, z) =>
        facets(
          l.slice(1).flatMap(([x1, r1], i) =>
            Array.from({ length: E }, (_, j) => {
              const [x0, r0] = l[i],
                [a, b] = [j, j + 1].map(q => (q / E) * 2 * Math.PI),
                p = (x, r, a) => [x, y + r * Math.sin(a), z + r * Math.cos(a)],
                m = (a + b) / 2;
              return [p(x0, r0, a), p(x1, r1, a), p(x1, r1, b), p(x0, r0, b), [0, Math.sin(m), Math.cos(m)]];
            })
          )
        );
    const round = g => {
        const N = g.attributes.normal,
          P = g.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const l = Math.hypot(P.getY(i), P.getZ(i));
          N.setXYZ(i, 0, P.getY(i) / l, P.getZ(i) / l);
        }
        return g;
      },
      thin = [
        [0, 0.018],
        [15, 0.018]
      ];
    const cables = twice(
      [...Array(60)].map((_, i) => FIRST + i * STEP).concat([...Array(18)].flatMap((_, i) => [FIRST + SPAN + i * STEP, FIRST + TWICE - (i + 1) * STEP]))
    );
    G.add(
      many(
        join([
          round(tubeOf(rings, E, 0, 0)),
          ...[-0.42, 0.42].flatMap(z => [tubeOf(thin, 3, 1.28, z), new T.CylinderGeometry(0.017, 0.017, 0.95, 3, 1, true).translate(0, 0.86, z)])
        ]),
        wire,
        cables.map(x => [x, 0, PLANE, 0])
      ),
      many(
        round(tubeOf(rings, 6, 0, 0)),
        wire,
        cables.map(x => [x, 0, other(PLANE), 0])
      )
    );
    const ROPE = 0.046,
      ropes = cables.filter(x => mod1(x - FIRST) % SPAN && cable(x) > 1.4 && Math.abs(mod1(x - HOLD + 750) - 750) > 48),
      rope = mat(
        ({ W }) => ({
          color: c3(0.36, 0.375, 0.37),
          gloss: 0.3,
          glow: c3(0.2, 0.25, 0.31)
            .mul(own())
            .mul(exp(max(0, cableAt(W.x).sub(W.y)).mul(-0.25)))
            .mul(0.35)
        }),
        {
          inst: 1,
          casts: 1,
          clear: ({ P }) => slender(ROPE, P).share.mul(away(P).oneMinus()).oneMinus(),
          bend: ({ base }) =>
            vec3(normalGeometry.x, 0, normalGeometry.z).mul(
              slender(ROPE, base.add(vec3(0, positionGeometry.y.mul(attribute('iS', 'vec4').y), 0))).wide.sub(ROPE)
            )
        }
      );
    G.add(
      many(
        join([-0.24, 0.24].map(x => new T.CylinderGeometry(0.046, 0.046, 1, 5, 1, true).translate(x, 0.5, 0))),
        rope,
        ropes.flatMap(x => [PLANE, other(PLANE)].map(z => [x, 0.5, z, 0, 1, cable(x) - 0.9, 1, 0]))
      )
    );
    /* where they are fastened: a fork with a bolt on a plate that comes up through the deck */
    G.add(
      many(
        join([boxG(0.72, 0.34, 0.05, 0, 0.17, 0), ...[-0.24, 0.24].map(x => new T.CylinderGeometry(0.055, 0.085, 0.46, 6, 1, true).translate(x, 0.54, 0))]),
        post,
        ropes.map(x => [x, 0, PLANE, 0, 1, 1, 1, 2])
      )
    );
  }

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
          al = c3(0.4, 0.425, 0.41).mul(a.g.mul(0.26).add(0.8)).toVar();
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
            c3(0.2, 0.115, 0.06),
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
            .mul(c3(0.8, 0.9, 1))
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

  /* the sea nearby.  It is drawn after everything that stands before it */
  {
    const g = new T.RingGeometry(0.5, 2560, 40, 5).rotateX(-Math.PI / 2).translate(0, SEA, 0),
      s = solid(
        g,
        mat(({ P, W, V }) => ({ glow: sea(P, W, V, length(P.sub(cameraPosition)), true) }), { kind: 'light', nohaze: 1 })
      );
    s.renderOrder = 1;
    G.add(s);
  }
  G.add(...afloat(), ...isles(), sparks(), dome({ shore }));
  return G;
}
const mod1 = x => ((x % TWICE) + TWICE) % TWICE;

/* signs: on frames that stand on the block, on arms from the middle of the bridge, and one of lamps */
const FRAMES = [
    [1352, 'bridge', 'air'],
    [2852, 'mid', 'down']
  ],
  ARM = [2250, 'far'],
  NOTE = 450;
const signs = () => {
  const arm = (x, y) => [[x, -0.3, L - 0.9, 0, 0.26, y + 1.4, 0.26, 0], ...[y - 0.55, y + 0.45].map(h => [x, h, (L - 0.9 - 0.2) / 2, 0, 0.13, 0.13, 6.6, 0])],
    round1 = [210, 1710, 960, 2460];
  return {
    steel: [
      ...FRAMES.flatMap(([x]) => [
        ...[R + 1.0, L - 0.95].map(z => [x, -0.3, z, 0, 0.32, 8.0, 0.32, 0]),
        ...[5.6, 7.4].flatMap(y => [-0.3, 0.3].map(d => [x + d, y, (R + L) / 2, 0, 0.1, 0.1, R - L + 2, 0])),
        ...Array.from({ length: 11 }, (_, i) => [x, 5.6, L - 0.8 + i * 1.31, 0, 0.06, 1.9, 0.06, 0])
      ]),
      ...arm(ARM[0], 6.4),
      ...arm(NOTE, 6.9),
      [NOTE, 6.2, -1.8, 0, 0.4, 1.4, 4.7, 6],
      ...round1.map(x => [x, -0.3, L - 0.75, 0, 0.09, 3.3, 0.09, 0])
    ],
    plates: [
      ...FRAMES.flatMap(([x, a, b]) => [board(x - 0.5, 6.5, 0.1, 3.4, a), board(x - 0.5, 6.5, -3.5, 3.4, b)]),
      board(ARM[0] - 0.14, 6.4, -1.7, 3.6, ARM[1]),
      ...round1.map(x => [x - 0.06, 2.55, L - 0.75, -Math.PI / 2, 0.95, 0.95, 1, cell('speed')]),
      ...every(600, (i, x) => [x + 36, 1.36, R + 0.53, Math.PI, 0.46, 0.46, 1, cell('sos')])
    ],
    lamps: [[NOTE - 0.22, 6.9, -1.8, -Math.PI / 2, 4.5, 1.12, 1, cell('slow')]]
  };
};

/* What floats down there. A ship is one hull and some boxes on it.  kind: 0 white with windows, 1 containers, 2 dark blue, 3 rust red, 4 grey, 5 a red buoy, 6 a green one, 7 black, 8 pale blue; 100 more: it lies at anchor. SPEED: metres per second of the others: they go along x for ever, so nothing may lie at their z.  [x, z, turn, what, long] */
const SPEED = 6.5,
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
const BUOYS = [450, 750, 1950, 2250].flatMap((x, i) => [-560, -260, 300, 620].map(z => [x, z, i % 2 ? 6 : 5]));
function afloat() {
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
          c3(0.58, 0.58, 0.55),
          select(
            on(1),
            c3(0.3, 0.3, 0.3),
            select(
              on(2),
              c3(0.035, 0.055, 0.1),
              select(
                on(3),
                c3(0.24, 0.055, 0.03),
                select(
                  on(4),
                  c3(0.2, 0.21, 0.21),
                  select(on(5), c3(0.5, 0.04, 0.02), select(on(6), c3(0.02, 0.24, 0.09), select(on(7), c3(0.02, 0.02, 0.02), c3(0.42, 0.47, 0.5))))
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
          mix(mix(c3(0.3, 0.06, 0.035), c3(0.045, 0.1, 0.2), step(0.36, r)), mix(c3(0.42, 0.4, 0.36), c3(0.3, 0.15, 0.04), step(0.86, r)), step(0.66, r))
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
          c3(0.2, 0.035, 0.025),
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
      al.assign(mix(al, c3(0.03, 0.035, 0.04), pane.mul(0.85)));
      return {
        color: al,
        gloss: 0.25,
        open: 0.95,
        glow: mix(inside(floor(q), 0.7), c3(0.62, 0.5, 0.36), smoothstep(0.3, 0.9, blur))
          .mul(pane)
          .mul(Mood.town)
          .mul(1.5)
          .add(
            al
              .mul(c3(0.9, 0.75, 0.5))
              .mul(Mood.town)
              .mul(0.1)
          )
      };
    },
    { inst: 1, sail: step(attribute('iS', 'vec4').w, 50).mul(SPEED), cut: gone }
  );
  return [many(facets(q), skin, hulls), many(boxG(1, 1, 1, 0, 0.5, 0), skin, boxes)];
}

/* islands with woods on them, rocks at the water: [x, z, turn, long, high, wide]. On the first one stands a lighthouse */
const ISLANDS = [
    [930, 700, 0.4, 150, 40, 95],
    [2260, -980, 1.1, 300, 92, 180],
    [1560, 1500, 0.2, 330, 78, 200],
    [2620, 470, 2.1, 46, 13, 30],
    [420, -1180, 0.7, 240, 66, 170]
  ],
  BEACON = [930, SEA + 40, 700];
function isles() {
  const n = 40,
    rings = [0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.84, 0.92, 0.97, 1.0, 1.02],
    wave = (a, r, s) => 0.5 + 0.5 * Math.sin(a * 2 + s + r * 3) * Math.cos(a * 3 - s * 1.7 + r * 4),
    P = [],
    Q = [],
    I = [];
  rings.forEach((r, i) => {
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * 2 * Math.PI,
        out = 1 + 0.16 * Math.sin(3 * a + 1) + 0.09 * Math.sin(5 * a + 2) + 0.05 * Math.sin(11 * a),
        h =
          i > 9
            ? -0.12
            : i === 9
              ? 0.02
              : (1 - r ** 2.1) ** 0.85 * (0.55 + 0.55 * wave(a, r, 1.3) * (0.4 + r)) + 0.05 + 0.075 * (hash(i * 41 + (j % n)) - 0.5) * (i ? 1 : 0);
      P.push(Math.cos(a) * r * out, h, Math.sin(a) * r * out);
      Q.push(r, a);
      if (i && j) {
        const k = i * (n + 1) + j;
        I.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const land = mat(
    ({ W, N, wx }) => {
      const y = W.y.sub(SEA).toVar(),
        w = vec2(wx, W.z),
        a = noise(vec2(w.x.mul(63 / LOOP), w.y.mul(0.021))).toVar(),
        b = noise(vec2(w.x.mul(207 / LOOP).add(y.mul(0.05)), w.y.mul(0.071))).toVar(),
        n = normalize(
          vec3(N.x.div(iS.x), N.y.div(iS.y), N.z.div(iS.z))
            .mul(iS.y)
            .add(vec3(b.g.sub(0.5), 0, b.b.sub(0.5)).mul(1.0))
        ).toVar(),
        leaf = noise(vec2(w.x.mul(0.19), w.y.mul(0.17).add(y.mul(0.11)))).toVar(),
        rock = smoothstep(5.5, 3, y.add(a.b.mul(5)).add(b.g.mul(3)).sub(3)).toVar();
      const wood = mix(c3(0.016, 0.036, 0.012), c3(0.052, 0.082, 0.022), a.g.mul(0.6).add(b.g.mul(0.4)))
          .mul(b.b.mul(0.9).add(0.45))
          .mul(leaf.g.mul(1.1).add(0.45)),
        al = mix(wood, c3(0.17, 0.155, 0.13).mul(b.b.mul(0.8).add(0.45)), rock).toVar();
      al.mulAssign(smoothstep(2.6, 0.6, y).mul(0.6).oneMinus());
      return { color: al, normal: n, gloss: 0.05, open: b.g.mul(0.5).add(0.55) };
    },
    { inst: 1, cut: gone }
  );
  const tower = mat(() => ({ color: c3(0.62, 0.62, 0.59), gloss: 0.2, glow: c3(0.9, 0.8, 0.6).mul(Mood.town).mul(0.06) }), { inst: 1, cut: gone }),
    [x, y, z] = BEACON;
  return [
    many(
      g,
      land,
      ISLANDS.map(([x, z, a, l, h, w]) => [x, SEA - 0.5, z, a, l, h, w, 0])
    ),
    many(new T.CylinderGeometry(0.36, 0.5, 1, 12).translate(0, 0.5, 0), tower, [
      [x, y - 6, z, 0, 5.4, 19, 5.4, 0],
      [x, y + 13, z, 0, 6.2, 0.5, 6.2, 0],
      [x, y + 13.5, z, 0, 3.4, 3.2, 3.4, 0],
      [x + 9, y - 6, z + 2, 0, 9, 8, 9, 0]
    ])
  ];
}

/* Points of light: never smaller than a pixel, but weaker instead, so that they do not flicker far away.  kind: 0 along the cables, 1 red, on the towers, for aeroplanes, 2 the lamps of ships, 3 the lighthouse, 4 and 5 red and green, on buoys, one after the other, 6 the street lamps, which a wet road mirrors by itself.  CORE: how large the light itself is. Its board turns to the camera and is just as wide as the light needs at its distance (wide; for a picture 300 pixels high, on higher ones the rest is cut), so that nearby it costs next to nothing */
const CORE = 0.07,
  TINY = 0.01;
function sparks() {
  const list = [],
    out = (x, y, z, k) => list.push([x, y, z, 0, TINY, TINY, TINY, k]);
  for (let x = FIRST + STEP / 4; x < FIRST + LOOP; x += STEP / 2) {
    const u = mod1(x - FIRST),
      d = Math.min(Math.abs(mod1(x - HOLD + 750) - 750));
    if (d < 42 || u < 5 || Math.abs(u - SPAN) < 5 || u > TWICE - 5) continue;
    for (const s of [1, -1]) out(x % LOOP, cable(x) + 0.26, MID + s * (PLANE - MID - 0.52), 0);
  }
  for (const x of TOWERS)
    for (const s of [1, -1]) {
      const z = y => MID + s * (PLANE - MID + 3.1 * (1 - y / TOP));
      out(x + 2.4, TOP + 4.4, z(TOP + 3), 1);
      out(x - 2.4, TOP + 4.4, z(TOP + 3), 1);
      out(x - 3.6, 48, z(48) + s * 1.2, 1);
      out(x + 3.6, 48, z(48) + s * 1.2, 1);
    }
  for (const [x, z, turn, what, l, anchor] of SHIPS)
    if (anchor) {
      const c = Math.cos(turn),
        s = Math.sin(turn),
        at = (a, y) => out(x + a * l * c, SEA + y, z - a * l * s, 2);
      if (what === 'boat') at(-0.05, 10.5);
      else {
        at(0.44, 21);
        at(-0.36, what === 'box' ? 43 : 32);
        for (const a of [-0.2, 0, 0.2]) at(a, 17);
      }
    }
  for (const [x, z, k] of BUOYS) out(x, SEA + 6.4, z, k - 1);
  out(BEACON[0], BEACON[1] + 15, BEACON[2], 3);
  for (let x = LAMP.first; x < LOOP; x += LAMP.every) for (const s of [1, -1]) out(x, LAMP.high - 0.06, MID + s * 2.72, 6);
  const wide = base => max(CORE, length(base.sub(cameraPosition)).div(cameraProjectionMatrix.element(1).y.mul(150)).mul(0.85)).mul(3.6);
  let w;
  const px = uv => max(fwidth(uv.x), fwidth(uv.y)).mul(w),
    core = uv => max(CORE, px(uv).mul(0.85)),
    off = uv => length(uv.sub(0.5)).mul(w);
  /* from the middle of the board to its corners, square to the line of sight */
  const bend = ({ base }) => {
    w = varying(wide(base));
    const to = normalize(cameraPosition.sub(base)),
      side = normalize(vec3(to.z, 0, to.x.negate())),
      up = cross(to, side),
      q = positionGeometry;
    return side.mul(q.x).add(up.mul(q.y)).mul(wide(base));
  };
  const m = mat(
    ({ P, W, uv, k: k0 }) => {
      const k = floor(k0.add(0.5)),
        e = core(uv).toVar(),
        r = off(uv).div(e).toVar(),
        on = i => k.lessThan(i + 0.5),
        t = Clock.now,
        blink = smoothstep(0.12, 0.75, sin(t.mul(2.1).add(1)).mul(0.5).add(0.5)),
        flash = every1 => smoothstep(0.93, 0.96, fract(t.div(every1).add(W.z.mul(0.0013))));
      const col = select(
        on(0),
        c3(0.66, 0.86, 1).mul(4),
        select(
          on(1),
          c3(2.8, 0.1, 0.05).mul(blink),
          select(
            on(2),
            c3(4.2, 3.6, 2.6),
            select(
              on(3),
              c3(6, 5.6, 4.6).mul(flash(5)),
              select(
                on(4),
                c3(4, 0.12, 0.06).mul(flash(4)),
                select(
                  on(5),
                  c3(0.1, 3.4, 0.9).mul(flash(4)),
                  Lamps.colour
                    .mul(7)
                    .mul(smoothstep(0, 30, Mood.street))
                    .mul(step(0, cameraPosition.y))
                )
              )
            )
          )
        )
      );
      return {
        glow: col
          .mul(exp(r.mul(r).mul(-1.6)))
          .mul(pow(float(CORE).div(e), 0.5))
          .mul(select(on(5), Mood.town, float(1)))
          .mul(exp(length(P.sub(cameraPosition)).mul(Air.haze).mul(-0.8)))
          .mul(away(P).oneMinus())
      };
    },
    {
      kind: 'light',
      inst: 1,
      bend,
      nohaze: 1,
      side: T.DoubleSide,
      cut: ({ uv }) => off(uv).greaterThan(core(uv).mul(1.7)),
      set: { ...GLOWS, forceSinglePass: true }
    }
  );
  return many(new T.PlaneGeometry(1, 1), m, list);
}
