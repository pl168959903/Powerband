/* The main straight of a race circuit: the pits on the left, the stands on the right. The light comes from skies.js; what a circuit is made of, from circuit.js. */
import * as T from '../../../three.js';
import {
  If,
  abs,
  cameraPosition,
  cross,
  dot,
  float,
  floor,
  fract,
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
  vec2,
  vec3
} from '../../../three.js';
import {
  BAY,
  BRANDS,
  TEAMS,
  banner,
  bar,
  curved,
  facing,
  feet,
  flags,
  flank,
  folks,
  lampwall,
  one,
  pits,
  plate,
  prints,
  rows,
  said,
  says,
  steps,
  wire
} from '../circuit.js';
import { fronts, storeys } from '../city.js';
import { dome } from '../dome.js';
import { Mood } from '../kit/mood.js';
import { leaves } from '../kit/patterns.js';
import { every, near } from '../kit/placing.js';
import { boxG, extrude, join } from '../kit/shapes.js';
import { LOOP, NEAR, hash, round } from '../math.js';
import { beyond } from '../render/air/hot.js';
import { Air } from '../render/inputs/air.js';
import { Clock } from '../render/inputs/clock.js';
import { Lamps } from '../render/inputs/lamps.js';
import { Sky } from '../render/inputs/sky.js';
import { mover } from '../render/inputs/movers.js';
import { skyAt } from '../render/lights/dome.js';
import { mat } from '../render/matter/index.js';
import { paintLine, spots, water } from '../render/matter/patterns.js';
import { many, solid } from '../render/matter/placing.js';
import { relief } from '../render/matter/relief.js';
import { pool } from '../render/matter/wet.js';
import { shadeAt } from '../render/shadows/bridge.js';
import { under } from '../render/shadows/ground.js';
import { band, chance, sq } from '../render/tools/nodes.js';
import { noise } from '../render/tools/noise.js';
import { both } from '../signs.js';
import { airs, outdoors } from '../skies.js';

/* metres. Across: the track from L to R, the pit wall and the wall below the stands. Along: LINE the start line, GATE the lights above the track; the pits lie around 0 (HOUSE: from where to where a pit building stands, and its first garage), LANE: how far their lane goes, straight and until it is back on the track; LINK: here the road of a shorter lap leaves to the left and comes back.
   MAIN, SAILS, FRAMES: from where to where there is a stand with two tiers and a roof, one below white sails, one of scaffolding; BANKS: meadows to sit on.  LAMP: the flood lights, in two rows; BRIDGES: footbridges, GATES: more frames across the road */
const R = 4,
  L = -10,
  WALL = 9,
  PITWALL = -12,
  LINE = 11,
  GATE = 42,
  HOUSE = [
    [-336, 192, 0],
    [-128, 240, 12]
  ],
  LANE = [430, 600],
  LINK = 1660,
  MAIN = [-250, 170],
  SAILS = [
    [230, 398],
    [1420, 1576]
  ],
  FRAMES = [
    [880, 1080],
    [2240, 2400]
  ],
  BANKS = [
    [430, 720],
    [1640, 1960]
  ],
  LAMP = { every: 40, first: 20, high: 20, side: 20, middle: -3 },
  BRIDGES = [830, 2130],
  GATES = [1290, 2480],
  POSTS = [150, 450, 750, 1050, 1350, 1610, 1990, 2210, 2600, 2700];
/* A night race: as bright as television wants it. The sun stands more along the straight than elsewhere, the low one almost at its end, or the roofs of the stands would throw their shadow on road and vehicle */
const LIT = { sky: [0.04, 0.046, 0.062], horizon: [0.105, 0.1, 0.105], ground: [0.04, 0.038, 0.035] },
  MORE = {
    day: { clear: { sun: { at: [0.62, 0.74, 0.26] } } },
    dusk: { clear: { sun: { at: [0.93, 0.27, 0.13] } } },
    night: {
      clear: { sun: LIT, town: 0.8, exposure: 1.9 },
      cloudy: { sun: { ...LIT, horizon: [0.12, 0.108, 0.106] }, exposure: 1.9 },
      rain: { sun: LIT, town: 0.3, lamps: 170, exposure: 1.9, dust: 0.003 }
    }
  };

export default {
  id: 'race',
  name: '賽車場',
  loop: LOOP,
  outline: {
    solid: [3.8, -9.8],
    dashed: [],
    centre: [],
    rails: [
      [PITWALL, 1.1],
      [WALL - 0.05, 1]
    ],
    lamps: { every: LAMP.every, first: LAMP.first, at: 17, high: LAMP.high, arm: 1.2 }
  },
  sound: {
    dry: 1,
    wet: 0.15,
    tail: 0.7,
    echo: [],
    sides: [
      [14, 0.5],
      [-27, 0.6]
    ]
  },
  settings: airs({ time: 'day' }),
  light: outdoors({
    first: { time: 'day' },
    sun: { bridge: BRIDGES },
    lamps: { ...LAMP, color: [1, 0.97, 0.91], long: 2.2, strong: 5.2 },
    more: MORE,
    misty: 0.3
  }),
  camera: { lane: [-11.2, 7.9], far: 7.9, height: () => 1.5, ground: () => 0, top: 6 },
  build
};
const c3 = (...a) => vec3(...a);
/* how high the land is beside the road */
const up = z => (z < -80 ? (-80 - z) * 0.06 : z > 46 ? (z - 46) * 0.07 : 0);
/* 1 from a to b, metres along the world */
const span = (wx, a, b, soft = 0.1) => smoothstep((b - a) / 2 + soft, (b - a) / 2 - soft, abs(mod(wx.sub((a + b) / 2).add(LOOP / 2), LOOP).sub(LOOP / 2))),
  some = (wx, list, soft) => list.map(([a, b]) => span(wx, a, b, soft)).reduce((a, b) => a.add(b));
const night = () => smoothstep(0, 600, Mood.street);
/* ROOFS: from, to, the front edge, how high that is, the back, how much the roof falls with every metre towards the back. Below them hang lamps that light nothing else, and by day the sunny ground in front throws light in. Sails hang through, what is below them begins a little lower.  A garage has its own lamps, and little else gets in */
const ROOFS = [[...MAIN, 14.4, 21.4, 37, 0.062], ...SAILS.map(q => [...q, 14.6, 19.4, 30, 0.42])],
  below = (W, z0, y, fall) => W.z.sub(z0).max(0).mul(-fall).add(y),
  inside = W =>
    smoothstep(-26.9, -27.6, W.z)
      .mul(step(-39.3, W.z))
      .mul(step(W.y, 3.9))
      .mul(
        some(
          W.x,
          HOUSE.map(([a, l]) => [a, a + l])
        )
      );
const GARAGE = c3(1, 0.97, 0.92),
  bright = () => mix(0.62, 0.85, night());
/* a look (render/matter/matter.js) as it is at W, below one of them or in the open */
const cover = ({ W, N }, look) => {
  const room = inside(W).toVar(),
    roof = float(0).toVar();
  for (const [a, b, z, y, , fall] of ROOFS)
    roof.addAssign(
      span(W.x, a, b, 0.5)
        .mul(smoothstep(z - 2, z + 9, W.z))
        .mul(step(W.y, below(W, z, y + 0.5, fall)))
    );
  const day = Sky.sunlight.mul(0.085).mul(max(Sky.sun.y, 0.2)).add(Sky.above.mul(0.1)),
    lamps = Lamps.colour.mul(Mood.street).mul(N.y.mul(2).add(1).clamp(0.3, 1)).mul(5.2e-4);
  const shut = roof.mul(0.3).oneMinus().mul(room.mul(0.88).oneMinus()).toVar();
  return {
    ...look,
    open: shut.mul(look.open ?? 1),
    seen: shut.mul(look.seen ?? 1),
    glow: vec3(look.glow ?? 0).add(
      vec3(look.color).mul(
        day
          .add(lamps)
          .mul(roof)
          .add(GARAGE.mul(room).mul(bright()).mul(N.y.mul(0.25).add(0.75)))
      )
    )
  };
};

/* the kinds of stuff() below; from 16 on the colours of the teams */
const K = {
    steel: 0,
    stone: 1,
    white: 2,
    dark: 3,
    orange: 4,
    tyre: 5,
    step: 6,
    red: 7,
    sheet: 8,
    blue: 9,
    panel: 10,
    cloth: 11,
    glass: 12,
    bulbs: 13,
    team: 16
  },
  STUFF = [
    [0.32, 0.325, 0.325],
    [0.34, 0.335, 0.315],
    [0.62, 0.625, 0.62],
    [0.055, 0.058, 0.063],
    [0.72, 0.2, 0.025],
    [0.02, 0.02, 0.021],
    [0.31, 0.305, 0.29],
    [0.52, 0.03, 0.025],
    [0.42, 0.43, 0.44],
    [0.03, 0.09, 0.3],
    [0.6, 0.61, 0.61],
    [0.74, 0.74, 0.71],
    [0.03, 0.035, 0.04],
    [0.7, 0.7, 0.68]
  ];
const stuff = (o = {}) =>
  mat(
    ({ P, W, N: N0, V, wx, k, front }) => {
      const N = both(N0, front),
        far = length(P.sub(cameraPosition)).toVar(),
        a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.31), W.y.mul(0.43))).toVar(),
        b = noise(vec2(wx.add(W.z).mul(0.23), W.y.mul(0.035))).toVar(),
        is = i => step(i - 0.5, k).mul(step(k, i + 0.5)),
        side = step(abs(N.y), 0.5);
      const hue = STUFF.slice(0, -1).reduceRight((r, q, i) => select(k.lessThan(i + 0.5), vec3(...q), r), vec3(...STUFF[STUFF.length - 1])),
        team = mod(k.sub(16), 8).add(0.5),
        al = select(
          k.lessThan(15.5),
          hue,
          TEAMS.slice(0, -1).reduceRight((r, q, i) => select(team.lessThan(i + 1), vec3(...q), r), vec3(...TEAMS[7]))
        )
          .mul(a.g.mul(0.24).add(0.84))
          .toVar();
      /* rain has run down concrete; joints every 5 m; the edge of a step; ribs of sheet metal; the tyres of a stack */
      const rough = is(1).add(is(6)).toVar();
      al.mulAssign(smoothstep(0.48, 0.85, b.g).mul(side).mul(rough).mul(0.42).oneMinus());
      al.mulAssign(
        noise(vec2(wx.mul(0.9), W.y.mul(0.9).add(W.z.mul(0.9))))
          .r.mul(0.35)
          .mul(rough)
          .oneMinus()
      );
      al.mulAssign(band(mod(wx, 10), 5, 0.025).mul(side).mul(rough).mul(0.6).oneMinus());
      al.mulAssign(is(6).mul(side).mul(0.25).oneMinus());
      al.mulAssign(
        max(band(mod(W.z, 3.2), 1.6, 0.2), band(mod(wx, 4), 2, 0.12))
          .mul(is(2))
          .mul(step(N.y, -0.5))
          .mul(0.42)
          .oneMinus()
      );
      al.mulAssign(
        step(0.5, fract(wx.add(W.z).mul(3)))
          .mul(smoothstep(70, 25, far))
          .mul(0.28)
          .mul(is(8))
          .oneMinus()
      );
      al.mulAssign(
        band(fract(W.y.mul(4.4)), 0.5, 0.32)
          .mul(is(5))
          .mul(side)
          .mul(0.75)
          .oneMinus()
      );
      const gl = is(0)
          .mul(0.4)
          .add(is(12).mul(0.95))
          .add(is(2).add(is(3)).mul(0.2))
          .add(step(15.5, k).mul(0.35))
          .add(0.05),
        c = vec3(0).toVar();
      /* light through white cloth; panes with a lit room behind; coloured bulbs at night */
      const lights = max(night(), smoothstep(0, 0.6, Mood.town)).toVar();
      c.addAssign(
        al
          .mul(c3(1, 0.82, 0.58))
          .mul(is(11))
          .mul(lights)
          .mul(0.32)
      );
      c.addAssign(
        skyAt(normalize(vec3(V.x.negate(), abs(V.y).add(0.1), V.z.negate()).add(N)))
          .mul(0.22)
          .add(
            c3(1, 0.78, 0.5)
              .mul(lights.mul(0.5).add(0.1))
              .mul(
                chance(floor(vec2(wx.div(2.5), W.y.div(3))))
                  .mul(0.7)
                  .add(0.3)
              )
              .mul(
                smoothstep(
                  0.06,
                  0.1,
                  abs(fract(wx.div(2.5)).sub(0.5))
                    .oneMinus()
                    .sub(0.5)
                )
              )
          )
          .mul(is(12))
          .mul(side)
      );
      c.addAssign(
        mix(c3(1, 0.25, 0.12), c3(0.2, 0.5, 1), chance(floor(vec2(W.y.div(4), wx.div(6)))))
          .mul(is(13))
          .mul(lights)
          .mul(0.9)
      );
      return cover({ W, N }, { color: al, normal: N, gloss: gl, metal: is(0).mul(0.5).add(is(8).mul(0.6)), through: al, glow: c });
    },
    { inst: 1, casts: 1, ...o }
  );

/* grass in three sizes, mown in stripes. close: 1 where one sees the blades */
function grass(w, close) {
  const a = spots(w, 0.021, 0.021).toVar(),
    b = spots(w, 0.17, 0.17).toVar(),
    d = spots(vec2(w.x, w.y.add(w.x.mul(0.2))), 0.29, 0.37, 0.6).toVar(),
    e = noise(vec2(w.x.mul(0.9).add(w.y.mul(0.5)), w.y.mul(0.8).sub(w.x.mul(0.3)))).toVar();
  const al = mix(c3(0.042, 0.082, 0.016), c3(0.105, 0.118, 0.032), smoothstep(0.3, 0.8, a.g.mul(0.6).add(b.b.mul(0.4))))
    .mul(d.r.mul(0.4).add(0.62).add(b.g.mul(0.34)))
    .mul(mix(1, e.b.mul(1.0).add(e.r.mul(0.45)).add(0.3), close))
    .toVar();
  al.assign(mix(al, c3(0.125, 0.092, 0.055).mul(e.r.mul(0.7).add(0.65)), smoothstep(0.74, 0.88, a.b.mul(0.7).add(d.b.mul(0.3))).mul(0.55)));
  return { al, d, bump: vec3(b.r.sub(0.5).mul(0.6).add(e.g.sub(0.5).mul(close)), 0, b.b.sub(0.5).mul(0.6).add(e.b.sub(0.5).mul(close))) };
}
/* The track: fine asphalt laid in strips, darker where everybody drives, with the rubber of years in thin streaks, and black tracks of those who braked. on: 1 where races are driven, stone: from relief() */
function tarmac(w, on, far, stone) {
  const [wx, z] = [w.x, w.y],
    a = noise(w.mul(1.9)).toVar(),
    s = spots(w, 0.57, 0.57).toVar(),
    b = spots(w, 0.043, 0.11, 0.3).toVar(),
    c = spots(w, 0.011, 0.03).toVar(),
    strip = z
      .sub(L)
      .div(14 / 3)
      .toVar(),
    id = floor(strip);
  const al = vec3(0.108, 0.106, 0.103)
      .mul(stone.g.mul(0.3).add(a.r.mul(0.25)).add(s.r.mul(s.r).mul(0.45)).add(0.58))
      .mul(b.g.mul(0.24).add(0.86))
      .mul(c.b.mul(0.26).add(0.86))
      .mul(chance(vec2(id, 3.3)).mul(0.12).add(0.93))
      .toVar(),
    g = b.b.mul(0.06).add(0.12).toVar();
  al.mulAssign(
    band(abs(fract(strip).sub(0.5)).mul(14 / 3), 14 / 6, 0.03)
      .mul(0.35)
      .oneMinus()
  );
  /* laid anew: every 250 m a different stretch, with a joint across */
  {
    const i = mod(floor(wx.div(250)), LOOP / 250);
    al.mulAssign(chance(vec2(i, 1.7)).mul(0.16).add(0.9));
    al.mulAssign(
      band(abs(mod(wx, 250).sub(125)), 125, 0.06)
        .mul(0.45)
        .oneMinus()
    );
  }
  const line = spots(vec2(wx, 0.37), 0.001, 1).g.sub(0.5).mul(4).sub(1.6).toVar(),
    off = z.sub(line).toVar(),
    core = sq(off.div(2.1)).negate().exp().toVar(),
    wide = sq(off.div(4.0)).negate().exp(),
    fine = spots(w, 0.0037, 0.83, 0.2)
      .g.mul(0.6)
      .add(spots(w, 0.0053, 1.9, 0.7).b.mul(0.4))
      .toVar(),
    thin = spots(w, 0.0073, 2.7, 0.6).b.toVar();
  const rub = core
    .mul(fine.mul(0.7).add(0.3))
    .add(wide.mul(smoothstep(0.45, 0.85, thin)).mul(0.24))
    .mul(on)
    .min(1)
    .toVar();
  al.mulAssign(rub.mul(0.6).oneMinus());
  g.addAssign(rub.mul(0.13));
  const flat = rub.mul(0.45).toVar(); // rubber and paint fill the gaps between the stones
  /* single tracks, in pairs as wide as a car: they swing a little, grow darker, and end */
  for (const [far1, long, seed, low] of [
    [60, 34, 2.1, 0.34],
    [100, 70, 6.4, 0.25],
    [150, 40, 11.7, 0.3]
  ]) {
    const i = mod(floor(wx.div(far1)), LOOP / far1).toVar(),
      r = chance(vec2(i, seed)).toVar(),
      q = chance(vec2(i, seed + 1.9)).toVar(),
      t = mod(wx, far1)
        .sub(r.mul(far1 - long))
        .div(q.mul(long * 0.6).add(long * 0.4))
        .toVar(),
      mid = q
        .sub(0.5)
        .mul(7.5)
        .sub(2.6)
        .add(sin(t.mul(q.mul(3).add(1)).add(r.mul(6))).mul(0.35)),
      x = abs(abs(z.sub(mid)).sub(0.78)).toVar(),
      k = smoothstep(0.17, 0.1, x)
        .mul(smoothstep(0, 0.55, t))
        .mul(step(t, 1))
        .mul(step(low, r))
        .mul(
          abs(fract(z.mul(17)).sub(0.5))
            .mul(0.6)
            .add(0.6)
        )
        .mul(a.r.mul(0.4).add(0.65));
    al.mulAssign(k.min(1).mul(on).mul(0.55).oneMinus());
    g.addAssign(k.mul(on).mul(0.05));
  }
  /* cracks filled with tar */
  If(far.lessThan(90), () => {
    const i = mod(floor(wx.div(50)), LOOP / 50),
      r = chance(vec2(i, 5.1)).toVar(),
      x = mod(wx, 50)
        .sub(r.mul(34).add(8))
        .sub(
          noise(vec2(i.mul(0.37), z.mul(0.045)))
            .g.sub(0.5)
            .mul(2.6)
        )
        .sub(
          noise(vec2(i.mul(0.11), z.mul(0.37)))
            .b.sub(0.5)
            .mul(0.3)
        );
    al.mulAssign(band(x, 0, 0.045).mul(step(0.55, r)).mul(0.5).oneMinus());
  });
  return { al, g, flat };
}

/* the same shape without the side it stands on */
const open = g => {
  const N = g.attributes.normal,
    I = g.index.array,
    o = [];
  for (let i = 0; i < I.length; i += 3) if (N.getY(I[i]) > -0.5) o.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(o);
  return g;
};
function build() {
  const G = new T.Group(),
    X = LOOP / 2,
    white = c3(0.66, 0.66, 0.65),
    red = c3(0.5, 0.022, 0.018);
  /* how far from the middle of the road that leaves to the left, or comes back: a quarter of a circle, then straight away. x: metres from LINK, z */
  const TURN = 70,
    away = (x, z) => {
      const u = float(100).sub(abs(x));
      return select(z.lessThan(-3 - TURN), abs(x).sub(100 - TURN), select(u.lessThan(0), float(-60), length(vec2(u, z.add(3 + TURN))).sub(TURN)));
    };
  const zs = [-420, -240, -140, -80, -60, -45, -39, -27, -20, -12, -10, -5, 0, 4, 9, 14, 26, 46, 80, 140, 240, 420];
  G.add(
    solid(
      extrude(
        zs.map(z => [z, up(z)]),
        -X,
        X
      ),
      mat(
        ({ P, W, N, V, wx: along }) => {
          const wx = mod(along, LOOP).toVar(),
            z = W.z.toVar(),
            w = vec2(wx, z).toVar(),
            far = length(P.sub(cameraPosition)).toVar(),
            close = smoothstep(40, 4, far).toVar(),
            al = vec3(0).toVar(),
            g = float(0).toVar(),
            oc = vec2(1).toVar(),
            wet = float(0).toVar(),
            deep = float(0).toVar(),
            green = vec3(0).toVar(),
            room = float(0).toVar();
          /* where there is asphalt: the track, the pits (px: metres from their middle, lane: the middle of their lane), the road that leaves, ways for people and vans */
          const px = abs(mod(wx.add(LOOP / 2), LOOP).sub(LOOP / 2)).toVar(),
            track = step(L, z).mul(step(z, R)).toVar(),
            lane = smoothstep(...LANE, px)
              .mul(9)
              .sub(18.5)
              .toVar(),
            ways = step(px, 700).mul(step(z, L)).toVar(),
            pit = max(
              step(px, 402)
                .mul(step(z, PITWALL + 0.1))
                .mul(step(-45, z)),
              step(abs(z.sub(lane)), 2.8).mul(step(px, LANE[1] + 20))
            )
              .mul(ways)
              .toVar(),
            isle = step(lane.add(2.8), z)
              .mul(step(px, LANE[1] - 20))
              .mul(ways)
              .mul(pit.oneMinus())
              .toVar();
          const lx = wx.sub(LINK).toVar(),
            d = away(lx, z).toVar(),
            link = step(abs(d), 6.6)
              .mul(step(abs(lx), 101))
              .mul(step(z, L))
              .toVar(),
            kerbIn = step(-7.9, d)
              .mul(step(d, -6.4))
              .mul(step(abs(lx), 92))
              .mul(step(-62, z))
              .mul(step(z, L + 0.2))
              .toVar(),
            kerbOut = step(R - 0.1, z)
              .mul(step(z, 5.3))
              .mul(span(wx, LINK + 70, LINK + 190))
              .toVar(),
            kerb = max(kerbIn, kerbOut).toVar();
          const flat = max(
              step(R, z)
                .mul(step(z, WALL))
                .mul(
                  some(wx, [
                    [-262, 420],
                    [860, 1100],
                    [2220, 2420]
                  ])
                ),
              max(step(WALL, z).mul(step(z, 13.4)), step(z, -45).mul(step(-125, z)).mul(step(px, 420)))
            ).toVar(),
            stones = step(R, z)
              .mul(step(z, WALL))
              .mul(span(wx, LINK + 70, LINK + 215))
              .mul(kerb.oneMinus())
              .add(step(abs(lx), 60).mul(step(z, -9.9)).mul(step(6.6, d)).mul(step(-34, z)))
              .toVar();
          If(max(max(track, pit), max(max(link, isle), max(flat, kerb))).greaterThan(0.5), () => {
            /* between the stones, and what of them is seen there. Kerbs are smooth */
            const r = relief(w, P, V, { much: kerb.oneMinus() });
            w.assign(r.w);
            z.assign(w.y);
            wx.assign(w.x);
            const top = tarmac(w, track, far, r.stone),
              only = float(track).toVar();
            al.assign(top.al);
            g.assign(top.g);
            /* the pits: darker and smoother, with the spilt oil of every stop; the paddock paler */
            const oil = spots(w, 0.11, 0.13).g;
            al.assign(mix(al, al.mul(0.72).mul(smoothstep(0.55, 0.8, oil).mul(0.4).oneMinus()), pit));
            al.assign(mix(al, al.mul(1.35).add(0.02), max(flat, isle)));
            g.addAssign(pit.mul(0.06));
            paintLine(
              top,
              band(z, R - 0.13, 0.16)
                .add(band(z, L + 0.13, 0.16))
                .mul(mix(1, step(6.6, abs(d)).max(step(101, abs(lx))), step(z, -8))),
              white,
              w
            );
            al.assign(mix(al, top.al, only.max(step(L - 0.3, z).mul(step(z, R + 0.3)))));
            const paint = { al, g, flat: top.flat };
            /* the grid: a bar with two short legs for each, in two rows, the front one eight metres behind the line; the line itself of squares */
            If(px.lessThan(230), () => {
              const x = mod(wx.add(LOOP / 2), LOOP)
                .sub(LOOP / 2)
                .toVar();
              for (const [z0, x0] of [
                [0, 3],
                [-6.2, -5]
              ]) {
                const u = float(x0).sub(x).toVar(),
                  i = floor(u.add(1).div(16)).toVar(),
                  q = u.sub(i.mul(16)).toVar(),
                  lz = abs(z.sub(z0)).toVar(),
                  on = step(-0.5, i).mul(step(i, 11.5)).toVar();
                paintLine(
                  paint,
                  max(
                    band(q, 0.075, 0.15).mul(smoothstep(1.36, 1.34, lz)),
                    band(lz, 1.28, 0.15)
                      .mul(smoothstep(-0.01, 0.01, q))
                      .mul(smoothstep(1.21, 1.19, q))
                  ).mul(on),
                  white,
                  w
                );
                /* where they have spun their wheels: short and black behind the bar, then long and thin */ const t = q.negate().add(2.8).div(26).toVar(),
                  u2 = x
                    .sub(float(x0).sub(i.mul(16)))
                    .add(3.2)
                    .toVar(),
                  spin = smoothstep(0.2, 0.12, abs(lz.sub(0.8)))
                    .mul(smoothstep(0, 0.6, u2))
                    .mul(smoothstep(11.5, 3, u2))
                    .mul(on)
                    .mul(chance(vec2(i, z0)).mul(0.4).add(0.45));
                al.mulAssign(
                  spin
                    .mul(noise(w.mul(1.3)).r.mul(0.4).add(0.7))
                    .min(1)
                    .mul(0.62)
                    .oneMinus()
                );
              }
              const f = x.sub(LINE).toVar(),
                sqr = mod(floor(f.mul(2).add(20)).add(floor(z.mul(2).add(60))), 2);
              al.assign(
                mix(
                  al,
                  mix(c3(0.035, 0.035, 0.036), white, sqr).mul(noise(w.mul(0.8)).g.mul(0.3).add(0.75)),
                  smoothstep(1.0, 0.985, abs(f))
                    .mul(step(L + 0.22, z))
                    .mul(step(z, R - 0.22))
                    .mul(0.92)
                )
              );
            });
            /* the pit lane: its edges, a box for every garage with the colour of the team, the line where the limit begins, and the island before the exit in green and white */
            If(max(pit, isle).greaterThan(0.5), () => {
              const m = z.sub(lane).toVar(),
                x = mod(wx.add(LOOP / 2), LOOP)
                  .sub(LOOP / 2)
                  .toVar(),
                house = some(
                  wx,
                  HOUSE.map(([a, l]) => [a, a + l])
                ).toVar(),
                n = floor(x.add(336).div(BAY)).toVar(),
                q = abs(mod(x.add(336), BAY).sub(BAY / 2)).toVar();
              paintLine(paint, max(band(m, 2.3, 0.14), band(m, -2.3, 0.14)).mul(pit), white, w);
              paintLine(paint, max(band(px, 396, 0.5), band(px, 394.8, 0.15)).mul(step(abs(m), 2.3)), mix(red, white, step(395.4, px)), w);
              const yellow = c3(0.62, 0.4, 0.03),
                box = max(band(q, 6.2, 0.14).mul(step(-26.4, z)).mul(step(z, -21.6)), max(band(z, -21.6, 0.14), band(z, -26.4, 0.14)).mul(step(q, 6.27))).mul(
                  house
                );
              paintLine(paint, box, yellow, w);
              paintLine(
                paint,
                step(q, 2.7)
                  .mul(step(abs(z.add(24)), 0.1))
                  .add(step(abs(q.sub(2.4)), 0.08).mul(step(abs(z.add(24)), 1.1)))
                  .min(1)
                  .mul(house),
                white,
                w
              );
              al.assign(
                mix(
                  al,
                  mix(c3(0.05, 0.2, 0.09), white, step(0.5, fract(wx.add(z.mul(1.2)).div(3)))).mul(noise(w.mul(0.6)).g.mul(0.4).add(0.6)),
                  isle
                    .mul(step(px, LANE[1] - 30))
                    .mul(step(402, px))
                    .mul(0.85)
                )
              );
              /* the garages: a smooth pale floor, with a dark mat below each car */
              room.assign(inside(W));
              al.assign(
                mix(
                  al,
                  mix(
                    c3(0.4, 0.41, 0.42),
                    TEAMS.slice(0, -1)
                      .reduceRight((r, t, i) => select(mod(n, 8).lessThan(i + 0.5), vec3(...t), r), vec3(...TEAMS[7]))
                      .mul(0.6),
                    step(6.6, q)
                  ).mul(noise(w.mul(0.3)).g.mul(0.25).add(0.8)),
                  room
                )
              );
              g.assign(mix(g, 0.5, room));
            });
            /* big letters painted beside the track, to be read from the stands across */
            {
              const i = floor(wx.div(60)).toVar(),
                u = mod(wx, 60).sub(17).div(26).toVar(),
                v = z.sub(4.75).div(3.5).toVar(),
                on = step(0, u)
                  .mul(step(u, 1))
                  .mul(step(0, v))
                  .mul(step(v, 1))
                  .mul(
                    some(wx, [
                      [-262, 420],
                      [860, 1100],
                      [2220, 2420]
                    ])
                  ),
                n = mod(i, 4),
                t = says(
                  select(
                    n.lessThan(0.5),
                    float(said('korvant')),
                    select(n.lessThan(1.5), float(said('mirendo')), select(n.lessThan(2.5), float(said('varnolex')), float(said('tulvara'))))
                  ),
                  vec2(u, v)
                );
              al.assign(mix(al, t.mul(0.55).mul(noise(w.mul(0.7)).g.mul(0.35).add(0.68)), on.mul(0.9)));
            }
            /* the road that leaves: lines at its edges. Kerbs, red and white, black where they are driven over */
            paintLine(paint, band(abs(d), 6.25, 0.16).mul(link), white, w);
            {
              const at = select(
                  kerbOut.greaterThan(0.5),
                  wx,
                  select(
                    z.lessThan(-3 - TURN),
                    z,
                    lx
                      .sign()
                      .mul(60)
                      .mul(
                        abs(lx)
                          .sub(100)
                          .negate()
                          .div(z.add(3 + TURN))
                          .atan()
                      )
                  )
                ),
                up1 = select(kerbOut.greaterThan(0.5), z.sub(R).div(1.3), d.add(6.4).negate().div(1.5)).toVar(),
                worn = noise(w.mul(vec2(0.13, 0.9))).g;
              al.assign(
                mix(
                  al,
                  mix(red, white, step(0.5, fract(at.div(2.6))))
                    .mul(noise(w.mul(0.8)).g.mul(0.35).add(0.72))
                    .mul(
                      smoothstep(0.45, 0.8, worn)
                        .mul(smoothstep(0.9, 0.1, up1))
                        .mul(0.7)
                        .oneMinus()
                    ),
                  kerb
                )
              );
              g.assign(mix(g, 0.2, kerb));
            }
            /* dust and small stones where nobody drives, and against the walls */
            const side = min(abs(z.sub(WALL)), abs(z.sub(PITWALL)).add(step(402, px).mul(9))).toVar(),
              grit = noise(w.mul(0.71)).r;
            al.assign(mix(al, c3(0.15, 0.132, 0.105).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), smoothstep(1.3, 0.1, side).mul(grit.mul(0.4).add(0.22))));
            al.mulAssign(smoothstep(0.12, 0, side).mul(0.4).oneMinus());
            N.assign(r.normal(max(top.flat, room)));
            oc.assign(under(P));
            oc.x.mulAssign(r.low.mul(top.flat.oneMinus()).mul(-0.45).add(1));
            If(Air.wet.greaterThan(0), () => {
              const dry = shadeAt(wx).mul(0.7).add(0.3).mul(room.oneMinus()).mul(step(z, 13.4));
              deep.assign(water(w, float(9)).mul(dry));
              al.mulAssign(mix(1, mix(0.62, 0.42, deep), dry));
              g.mulAssign(0.5);
              wet.assign(dry);
            });
          }).Else(() => {
            const t = grass(w, smoothstep(26, 4, far));
            al.assign(
              t.al.mul(
                step(0.5, fract(wx.div(12)))
                  .mul(smoothstep(60, 40, abs(z)))
                  .mul(0.16)
                  .add(0.92)
              )
            );
            const e = noise(w.mul(0.62)).r,
              edge = min(min(abs(z.sub(R)), abs(z.sub(L))), min(abs(z.sub(WALL)), abs(abs(d).sub(6.6)))).add(t.d.g.sub(0.5).mul(0.5));
            al.assign(mix(al, c3(0.17, 0.16, 0.13).mul(e.mul(e).add(0.4)), smoothstep(0.4, 0.12, edge)));
            /* beds of gravel, raked */
            const rock = noise(w.mul(0.9)),
              bed = c3(0.36, 0.32, 0.25)
                .mul(rock.r.mul(0.9).add(0.45))
                .mul(rock.b.mul(0.3).add(0.8))
                .mul(sin(z.mul(17)).mul(0.1).add(0.94));
            al.assign(mix(al, bed, stones));
            N.assign(normalize(N.add(t.bump.mul(stones.mul(0.6).oneMinus()))));
            oc.x.assign(t.d.g.mul(0.3).add(0.75));
            green.assign(al.mul(stones.oneMinus()));
          });
          const roof = float(0).toVar();
          for (const [a, b, z0] of ROOFS) roof.addAssign(span(wx, a, b, 2).mul(smoothstep(z0 - 5, z0 + 3, z)));
          oc.x.mulAssign(roof.mul(0.7).oneMinus());
          oc.x.mulAssign(room.mul(0.88).oneMinus());
          /* mirage: at a grazing angle the hot road mirrors the sky, but never where the vehicle stands */
          const hot = beyond(far, length(cameraPosition))
              .mul(
                smoothstep(
                  0.0125,
                  0.0045,
                  V.y.add(
                    noise(vec2(wx.mul(0.011), Clock.now.mul(0.1)))
                      .g.sub(0.5)
                      .mul(0.005)
                  )
                )
              )
              .mul(0.85)
              .mul(track)
              .mul(Mood.hot)
              .toVar(),
            rest = hot.oneMinus();
          return {
            color: al.mul(rest),
            normal: N,
            gloss: g,
            open: oc.x.mul(rest),
            seen: oc.y.mul(rest),
            through: green,
            glow: al
              .mul(GARAGE)
              .mul(room)
              .mul(bright())
              .add(
                skyAt(normalize(vec3(V.x.negate(), 0.02, V.z.negate())))
                  .mul(0.8)
                  .mul(hot)
              ),
            film: pool(P, V, deep, wet)
          };
        },
        { kind: 'leaf' }
      )
    )
  );

  const post = stuff(),
    canvas = stuff({ kind: 'cloth', side: T.DoubleSide, apart: 3 }),
    cube = open(boxG(1, 1, 1, 0, 0.5, 0)),
    box = (x, y, z, a, h, b, k, turn = 0) => [x, y, z, turn, a, h, b, k],
    C = [],
    pole = open(new T.CylinderGeometry(0.5, 0.5, 1, 9).translate(0, 0.5, 0)),
    O = []; // C: whatever is a box, O: what is round
  /* pieces along a line of points [x, z]: f(x, z, turn, length) */
  const along = (l, most, f) =>
    l.slice(1).flatMap(([x1, z1], i) => {
      const [x0, z0] = l[i],
        n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / most - 1e-6),
        a = Math.atan2(z0 - z1, x1 - x0);
      return Array.from({ length: n }, (_, j) => f(x0 + ((x1 - x0) * j) / n, z0 + ((z1 - z0) * j) / n, a, Math.hypot(x1 - x0, z1 - z0) / n));
    });

  /* the wall on the right with its fence, open where photographers stand; and the pit wall */
  const wall = extrude(
      [
        [0, 0],
        [0.03, 1],
        [0.32, 1],
        [0.32, 0]
      ],
      0,
      1
    ),
    HOLE = 4,
    right = every(20, (i, x) => [x, 0, WALL, 0, 20, 1, 1, K.stone]),
    wires = [];
  for (let i = 0; i < 5; i++)
    wires.push(
      ...along(
        [
          [600 * i + HOLE, 0],
          [600 * i + 600 - HOLE, 0]
        ],
        60,
        (x, z, a, l) => [x, 1, WALL + 0.16, 0, l, 2.9, 1, 0]
      )
    );
  const pw = along(
    [
      [-400, 0],
      [400, 0]
    ],
    20,
    (x, z, a, l) => [x + l, 0, PITWALL, Math.PI, l, 1.1, 1, K.white]
  );
  wires.push(
    ...along(
      [
        [-396, 0],
        [396, 0]
      ],
      44,
      (x, z, a, l) => [x + l, 1.1, PITWALL - 0.16, Math.PI, l, 1.35, 0.35, 0]
    )
  );
  G.add(many(wall, post, [...right, ...pw]));
  const stake = join([boxG(0.1, 2.3, 0.14, 0, 1.15, 0), bar([0, 2.27, 0], [0, 2.92, -0.62], 0.08, 0.1), boxG(0.22, 0.5, 0.04, 0, -0.3, -0.13)]);
  G.add(
    many(
      stake,
      post,
      near(4, (i, x) => (Math.abs(round(NEAR)(x)) < HOLE - 0.1 ? null : [x, 1, WALL + 0.22, 0, 1, 1, 1, K.steel])),
      { loop: NEAR }
    ),
    many(
      stake,
      post,
      every(6, (i, x) => (Math.abs(round(LOOP)(x)) > 397 ? null : [x, 1.1, PITWALL - 0.22, Math.PI, 0.8, 0.46, 0.35, K.steel]))
    )
  );

  /* rails of steel, three on top of each other: along the pit lane's way out and in, the left of the track, and around the road that leaves */
  const W = [
      [0, 0],
      [0.06, 0.05],
      [0.06, 0.1],
      [0.012, 0.14],
      [0.012, 0.18],
      [0.06, 0.22],
      [0.06, 0.27],
      [0, 0.32]
    ],
    beam = join([0.16, 0.52, 0.88].map(y => extrude(W.map(([z, h]) => [z, y + h]).reverse(), 0, 1))),
    ring = (r, a, b) =>
      Array.from({ length: 9 }, (_, i) => {
        const q = ((a + ((b - a) * i) / 8) * Math.PI) / 180;
        return [LINK - 100 + r * Math.sin(q), -73 + r * Math.cos(q)];
      }),
    flip = (l, m) => l.map(([x, z]) => [2 * m - x, z]).reverse();
  const out = [
      [152, -24.6],
      [440, -24.6],
      [500, -21.8],
      [560, -15.6],
      [620, -12.7],
      [660, -12.4]
    ],
    inner = [[660, -12.4], ...ring(60.6, 0, 90), [1620.6, -190]],
    isle = ring(79.5, 42, 90),
    front = [isle[0], [2 * LINK - isle[0][0], isle[0][1]]],
    RAILS = [out, inner, [...isle].reverse(), front, flip(isle, LINK).reverse(), flip(inner.slice(1), LINK), flip(out, 0)];
  /* the last ends where the way into the pits begins */
  RAILS[5] = [...RAILS[5], [LOOP - 660, -12.4]];
  const rail = [],
    leg = [];
  for (const l of RAILS) {
    rail.push(...along(l, 40, (x, z, a, d) => [x, 0, z, a, d, 1, 1, K.steel]));
    leg.push(...along(l, 5, (x, z, a) => [x, 0, z - 0.06, a, 0.1, 1.2, 0.12, K.steel]));
  }
  G.add(many(beam, post, rail));
  C.push(...leg.filter(q => q[2] > -80));
  /* tyres before the rails where somebody might hit them, wrapped in red and white, and the wall there */
  const tyres = (l, n, k = 0) =>
    along(l, 0.66, (x, z, a) =>
      Array.from({ length: n }, (_, j) => [x + Math.sin(a) * j * 0.64, 0, z + Math.cos(a) * j * 0.64, 0, 0.64, 1.14, 0.64, K.tyre])
    ).flat();
  O.push(
    ...tyres(
      front.map(([x, z]) => [x, z + 0.45]),
      2
    ),
    ...tyres(
      [
        [isle[1][0] - 1, isle[1][1] + 1],
        [isle[0][0] - 0.5, isle[0][1] + 0.5]
      ],
      1
    )
  );
  C.push(...along(front, 3, (x, z, a, l) => [x + l / 2, 0.1, z + 1.46, 0, l - 0.02, 0.92, 0.05, Math.floor(x / 3) % 2 ? K.red : K.white]));

  /* the pit building, two halves with a stair between them, and the tower of race control */
  G.add(
    pits(
      HOUSE.map(([x, l, n]) => [x, 0, 0, 0, l, 1, 1, n]),
      cover
    )
  );
  const P = [],
    screens = [],
    printed = [],
    card = [],
    persons = [],
    flagged = []; // card: rows of people, persons: single ones
  for (const [x0, l, n0] of HOUSE) {
    for (const x of [x0 + 0.2, x0 + l - 0.2]) C.push(box(x, 0, -34.6, 0.5, 13.2, 20.6, K.white));
    for (let i = 0; i <= l / BAY; i++) C.push(box(x0 + i * BAY, 0, -33, 0.3, 3.75, 12, K.panel), box(x0 + i * BAY, 5.1, -24.9, 0.12, 8.9, 0.22, K.white));
    for (let i = 0; i < l / 8; i++) C.push(box(x0 + 8 * i + (i % 2 ? 0 : 0.02), 0, -27.05, 0.8, 4.3, 0.5, i % 2 ? K.white : K.team + ((n0 + i / 2) % 8)));
    for (let i = 0; i < l / 2; i++)
      for (const [y, z] of [
        [5.1, -23.95],
        [9.4, -24.75]
      ])
        C.push(box(x0 + 2 * i + 1, y, z, 0.05, 1.06, 0.05, K.steel));
    for (const [y, z] of [
      [6.14, -23.95],
      [10.44, -24.75]
    ])
      for (let x = x0; x < x0 + l; x += 48) C.push(box(x + 24, y, z, 48, 0.06, 0.07, K.steel));
    for (let i = 0; i < l / BAY; i++) {
      const n = n0 + i,
        h = d => hash(n * 3.7 + d),
        x = x0 + BAY * i,
        k = K.team + (n % 8);
      printed.push([x + BAY / 2, 4.02, -23.76 - 3.2, 0, 4.8, 0.6, 1, said('team' + (n % 8))]);
      for (let j = 0; j < 4; j++) screens.push(banner(x + 2 + 4 * j, 4.7, -23.77, 3.0, 0.75, BRANDS[(n * 4 + j) % 8], -1));
      /* a door that is shut; tools, spare tyres, cars below their covers; a set of tyres outside, lamps on an arm */
      if (h(0.1) > 0.8) C.push(box(x + 4.2, 0, -27.12, 7.3, 3.72, 0.1, K.sheet));
      C.push(
        box(x + 3 + 9 * h(0.2), 0, -37.9, 3.4, 1.05, 0.8, k),
        box(x + 12, 0, -36.8 + h(0.3), 1.0, 1.35, 0.7, K.red),
        box(x + 8 + h(0.3), 0.0, -29.5, 0.7, 1.0, 1.1, h(0.31) > 0.5 ? K.red : K.dark)
      );
      for (let j = 0; j < 2; j++) if (h(0.4 + j) > 0.22) P.push([x + 4 + 8 * j, 0, -32.4, 0, 1, 1, 1, h(0.5 + j) > 0.5 ? k : [K.dark, K.blue, K.cloth][n % 3]]);
      for (let j = 0; j < 4; j++)
        for (let t = 0; t < 2; t++)
          if (h(0.6 + t) > 0.3) O.push([x + 1.2 + t * 12.6 + (j % 2) * 0.72, 0, -25.6 + (j >> 1) * 0.72, 0, 0.68, 1.28, 0.68, K.tyre]);
      if (h(0.7) > 0.15) C.push(box(x + 8, 3.0, -24.4, 0.12, 0.12, 5.2, K.steel), box(x + 8, 2.86, -22.1, 2.6, 0.1, 0.3, K.dark));
      /* the stand of each team at the pit wall */
      if (n % 2 === 0) {
        const s = x + 5;
        C.push(
          box(s, 0, -14, 5.6, 0.35, 2.0, K.dark),
          box(s, 2.62, -13.8, 6.0, 0.16, 2.4, k),
          box(s, 0.35, -13.0, 5.4, 1.0, 0.5, K.dark),
          ...[-2.7, 0, 2.7].map(d => box(s + d, 0.35, -14.75, 0.08, 2.3, 0.08, K.steel)),
          ...[-1.8, -0.6, 0.6, 1.8].map(d => box(s + d, 1.45, -13.05, 0.95, 0.55, 0.08, K.dark))
        );
        for (let j = 0; j < 4; j++) persons.push(one(s - 2 + 1.3 * j, 0.3, -14.1, 'crew', n * 9 + j));
      }
      for (let j = 0; j < 5; j++)
        if (h(1.3 + j * 0.7) > 0.35) persons.push(one(x + 2 + 12 * h(2.1 + j), 0, -22.4 - 4.6 * h(3.3 + j), 'crew', (n % 8) + 16 * j));
    }
    card.push([x0 + l - 0.5, 5.1, -24.3, Math.PI, l - 1, 1.8, 1, 32 * (n0 + 3) + 3], [x0 + l - 0.5, 9.4, -25.1, Math.PI, l - 1, 1.8, 1, 32 * (n0 + 5) + 3]);
    for (let i = 0; i < l / 24; i++)
      (flagged.push([x0 + 6 + 24 * i, 16.6, -23.2, 0, 2.4, 1.5, 1, i % 4 === 1 ? said('check') : i % 24]),
        C.push(box(x0 + 6 + 24 * i, 14.3, -23.2, 0.07, 3.9, 0.07, K.white)));
  }
  C.push(box(-136, 0, -35.5, 15.4, 16, 17, K.glass), box(-136, 16, -35.5, 16.4, 0.5, 18.5, K.white), box(-136, 0, -26.8, 1.2, 16, 0.6, K.white));
  printed.push(banner(-136, 14.2, -26.9, 12, 1.5, 'ring', -1), banner(-10, 15.7, -21.6, 26, 3.25, 'ring', -1));
  C.push(...[-22, -14, -6, 2].map(x => box(x, 14.4, -21.9, 0.12, 2.6, 0.12, K.steel)));
  /* covers over cars: low in front, high in the middle */
  const tarp = curved(11, 6, (u, v) => {
    const x = u * 4.7 - 2.35,
      top = 0.22 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.1)) ** 0.5 + 0.62 * Math.exp(-(((u - 0.46) / 0.2) ** 2)) + 0.1 * u,
      w = 0.99 * Math.min(1, 6 * Math.min(u, 1 - u) + 0.25) ** 0.4,
      a = Math.PI * v,
      s = q => Math.sign(q) * Math.abs(q) ** 0.55;
    return [x, Math.max(0, top * s(Math.sin(a)) * (u === 0 || u === 1 ? 0.5 : 1) + 0.02), -w * s(Math.cos(a))];
  });
  G.add(many(tarp, post, P));
  const HOMES = [
    [132, 0, -36, 0, 30, storeys(26, 0)[1], 17, 0],
    [930, 0, -82, 0, 74, storeys(23, 2)[1], 17, 2],
    [1004, 0, -88, 0, 40, storeys(34, 1)[1], 17, 1],
    [700, 0, -44, 0, 44, storeys(7, 4)[1], 14, 4],
    [1900, 0, -66, 0, 96, storeys(11, 9)[1], 30, 9],
    [2560 - 60, 0, -70, 0, 60, storeys(10, 8)[1], 18, 8]
  ];
  C.push(box(132, storeys(26, 0)[1], -36, 32, 0.5, 19, K.white), box(132, 0, -27.2, 0.8, 27.6, 0.5, K.red));
  screens.push(facing(116.6, 20, -32.4, 8.4, 4.2, 'order'), [132, 22.5, -27.35, 0, 8.4, 4.2, 1, said('lap')]);
  printed.push(banner(132, 27.8, -27.0, 20, 2.5, 'ring', -1));
  C.push(...[-6, 6].map(d => box(132 + d, 26, -27.3, 0.14, 2.4, 0.14, K.steel)));
  G.add(fronts(HOMES, { more: (al, N, P) => al.mul(Lamps.colour).mul(Mood.street).mul(1.1e-4) }));

  /* ---------- the stands ---------- */
  const A1 = { z: 14, y: 1.6, n: 12, deep: 0.82, rise: 0.4 },
    A2 = { z: 24.2, y: 9.3, n: 14, deep: 0.82, rise: 0.52 },
    B = { z: 14, y: 1.4, n: 17, deep: 0.82, rise: 0.46 },
    S = { z: 19.5, y: 1.9, n: 14, deep: 0.8, rise: 0.42 };
  const seats = (st, x, l, full, tone, n) => {
    for (let i = 0; i < st.n; i++) {
      const [y, z] = feet(st, i);
      card.push([
        x + 0.5,
        y + 0.2,
        z,
        0,
        l - 1,
        1.12,
        1,
        32 * (n * 20 + i) + 8 * tone + Math.max(1, Math.min(7, Math.round(full + 1.2 * (hash(n * 7 + i) - 0.5))))
      ]);
    }
  };
  const shellA = extrude([[14, 0], ...steps(A1), [24, 10.25], ...steps(A2), [35.84, 20.6]], 0, 1),
    roofA = extrude(
      [
        [14.4, 21.7],
        [14.4, 22.25],
        [37, 20.9],
        [37, 20.3]
      ],
      0,
      1,
      true
    ),
    ribA = join([
      plate(
        [
          [
            [35.9, 0],
            [36.9, 0],
            [36.9, 20.4],
            [35.9, 20.4]
          ],
          [
            [37, 20.8],
            [37, 23.8],
            [33.5, 23.5],
            [14.6, 22.7],
            [14.6, 22.2]
          ]
        ],
        0.34
      ),
      bar([0.17, 20.4, 36], [0.17, 21.1, 27], 0.22, 0.34)
    ]),
    endA = plate(
      [
        ...flank(A1),
        ...flank(A2, 0),
        [
          [14, 0],
          [14.16, 0],
          [14.16, 2.5],
          [14, 2.5]
        ]
      ],
      0.3
    ),
    stands = [],
    roofs = [],
    ribs = [],
    ends = [];
  for (let j = 0; j < (MAIN[1] - MAIN[0]) / 60; j++) {
    const x = MAIN[0] + 60 * j,
      mid = 1 - Math.abs(x + 30 + 20) / 260;
    stands.push([x, 0, 0, 0, 60, 1, 1, K.step]);
    roofs.push([x, 0, 0, 0, 60, 1, 1, K.white]);
    for (let i = 0; i < 5; i++) ribs.push([x + 12 * i, 0, 0, 0, 1, 1, 1, K.white]);
    ends.push([x, 0, 0, 0, 1, 1, 1, K.stone]);
    seats(A1, x, 60, 4.6 + 2.6 * mid, j % 2 ? 0 : 1, j);
    seats(A2, x, 60, 3.6 + 3.2 * mid, j % 2 ? 2 : 0, j + 10);
    C.push(box(x + 30, 6.5, 23.98, 59, 2.4, 0.12, K.glass));
    for (const d of [15, 45]) C.push(box(x + d, 2.8, 17.6, 2.6, 2.4, 1.6, K.stone), box(x + d, 2.9, 16.78, 1.9, 2.1, 0.06, K.dark));
  }
  ribs.push([MAIN[1] - 0.34, 0, 0, 0, 1, 1, 1, K.white]);
  ends.push([MAIN[1] - 0.3, 0, 0, 0, 1, 1, 1, K.stone]);
  for (let x = MAIN[0] + 3; x < MAIN[1] - 2; x += 6) printed.push(banner(x, 1.86, 13.96, 5.2, 1.3, BRANDS[Math.abs(Math.floor(x / 18)) % 8], 1));
  for (let x = MAIN[0] + 4; x < MAIN[1] - 4; x += 8) screens.push(banner(x, 9.75, 23.94, 6.4, 0.8, BRANDS[Math.abs(Math.floor(x / 40) + 3) % 8], 1));
  for (let x = MAIN[0] + 10; x < MAIN[1]; x += 20) {
    flagged.push([x, 27, 34, 0, 2.6, 1.6, 1, (Math.abs(x) / 10) % 24]);
    C.push(box(x, 23.4, 34, 0.08, 5.3, 0.08, K.white));
  }
  G.add(many(shellA, post, stands), many(roofA, post, roofs), many(ribA, post, ribs), many(endA, post, ends));
  /* one tier below sails that hang from masts, twelve metres each */
  const sail = (s, y) =>
      curved(8, 6, (u, v) => {
        const e = s > 0 ? u : 1 - u;
        return [e * 12, y + 20.6 - 6.4 * v ** 0.85 - 1.5 * Math.sin(Math.PI * e) * (1 - 0.4 * v), 14.4 + 15.4 * v + 0.9 * Math.sin(Math.PI * e) * (1 - v)];
      }),
    shellB = extrude([[14, 0], ...steps(B), [28.1, 11.2]], 0, 1),
    ribB = join([
      bar([0, 0, 30], [0, 23.4, 27], 0.5),
      bar([0, 23.3, 27], [0, 20.6, 14.5], 0.1),
      bar([0, 23.3, 27], [0, 14.3, 29.9], 0.1),
      bar([0, 23.3, 27], [0, 0, 36], 0.12),
      bar([0, 14.2, 29.7], [0, 20.5, 14.6], 0.22)
    ]),
    endB = plate(
      [
        ...flank(B),
        [
          [14, 0],
          [14.16, 0],
          [14.16, 2.3],
          [14, 2.3]
        ]
      ],
      0.3
    ),
    sB = [],
    sails = [],
    rB = [],
    eB = [];
  SAILS.forEach(([a, b], n) => {
    sB.push([a, 0, 0, 0, b - a, 1, 1, K.step]);
    for (let x = a; x < b; x += 12) sails.push([x, 0, 0, 0, 1, 1, 1, K.cloth]);
    for (let x = a; x <= b; x += 12) rB.push([x, 0, 0, 0, 1, 1, 1, K.white]);
    eB.push([a, 0, 0, 0, 1, 1, 1, K.stone], [b - 0.3, 0, 0, 0, 1, 1, 1, K.stone]);
    for (let x = a, l = (b - a) / 3, i = 0; i < 3; i++, x += l) seats(B, x, l, n ? 6.2 : 5.2, n ? 1 : 3, 30 + 4 * n + i);
    for (let x = a + 3; x < b - 2; x += 6) printed.push(banner(x, 1.7, 13.96, 4.8, 1.2, BRANDS[(Math.floor(x / 24) + n) % 8], 1));
  });
  G.add(many(shellB, post, sB), many(join([sail(1, 0), sail(-1, -0.05)]), canvas, sails), many(ribB, post, rB), many(endB, post, eB));
  /* and those of scaffolding, open below */
  const shellC = extrude([[19.5, 1.5], ...steps(S)], 0, 1),
    ribC = join([
      ...[
        [19.6, 1.8],
        [23.2, 3.6],
        [26.8, 5.5],
        [30.6, 8.4]
      ].map(([z, y]) => bar([0, 0, z], [0, y, z], 0.07)),
      ...[
        [19.6, 0, 23.2, 3.5],
        [23.2, 0, 26.8, 5.4],
        [26.8, 0, 30.6, 7.2]
      ].map(([a, y, b, h]) => bar([0, y, a], [0, h, b], 0.05)),
      bar([0, 1.6, 19.6], [5, 0, 19.6], 0.05),
      bar([0, 7.3, 30.6], [5, 0, 30.6], 0.05),
      bar([0, 8.3, 30.6], [5, 8.3, 30.6], 0.06)
    ]),
    sC = [],
    rC = [];
  FRAMES.forEach(([a, b], n) => {
    sC.push([a, 0, 0, 0, b - a, 1, 1, K.step]);
    for (let x = a; x < b; x += 5) rC.push([x, 0, 0, 0, 1, 1, 1, K.steel]);
    for (let x = a, i = 0; x < b; x += 40, i++) seats(S, x, 40, n ? 4.4 : 5.4, n ? 1 : 0, 50 + 6 * n + i);
    for (let x = a + 2.5; x < b; x += 5) printed.push(banner(x, 2.2, 19.46, 4.6, 1.15, BRANDS[(Math.floor(x / 20) + 5) % 8], 1));
  });
  G.add(many(shellC, post, sC), many(ribC, post, rC));
  G.add(rows(card, cover));

  /* ---------- banks, hills, trees ---------- */
  const soft = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    },
    bank = (x, z, l) => 5.4 * soft(13.6, 27, z) * soft(46, 34, z) * soft(0, 26, x) * soft(l, l - 26, x),
    HILL = [190, 34, 130],
    bump = (x, z) => Math.max(0, 1 - x * x - z * z) ** 1.6 * (1 + 0.22 * Math.sin(x * 5 + 1) * Math.cos(z * 4)),
    H = Array.from({ length: 26 }, (_, i) => {
      const h = d => hash(i * 2.3 + d),
        s = i % 2 ? 1 : -1;
      const x = ((i + 0.7 * h(0.1)) * LOOP) / 26,
        back = s < 0 && Math.abs(x - LINK) < 240 ? 130 : 0;
      return [x, up(s * (300 + back)) - 14, s * (265 + 120 * h(0.2) + back), 0, 0.7 + 0.6 * h(0.3), 0.55 + 0.85 * h(0.4), 0.7 + 0.5 * h(0.5), 1];
    });
  const land = (x, z) => {
    let y = up(z);
    if (z > 13) for (const [a, b] of BANKS) if (x > a && x < b) y = Math.max(y, bank(x - a, z, b - a));
    for (const [hx, hy, hz, , a, b, c] of H) {
      const u = round(LOOP)(x - hx) / (HILL[0] * a),
        v = (z - hz) / (HILL[2] * c);
      if (u * u + v * v < 1) y = Math.max(y, hy + HILL[1] * b * bump(u, v));
    }
    return y;
  };
  const turf = mat(
    ({ P, W, N, wx, k }) => {
      const w = vec2(wx, W.z.add(W.y)),
        t = grass(w, smoothstep(26, 4, length(P.sub(cameraPosition)))),
        wood = spots(w, 0.053, 0.053).toVar(),
        al = mix(
          t.al,
          mix(c3(0.03, 0.052, 0.014), c3(0.082, 0.098, 0.03), wood.g)
            .mul(spots(w, 0.013, 0.013).b.mul(0.5).add(0.75))
            .mul(noise(w.mul(0.11)).r.mul(0.5).add(0.7)),
          step(0.5, k)
        );
      return { color: al, normal: normalize(N.add(t.bump).add(vec3(wood.r.sub(0.4), 0, wood.b.sub(0.5)).mul(k))), open: 0.85, through: al };
    },
    { inst: 1, kind: 'leaf' }
  );
  for (const [a, b] of BANKS) {
    const m = curved(40, 14, (u, v) => {
      const x = u * (b - a),
        z = 13 + 33 * v;
      return [x, bank(x, z, b - a) - 0.03, z];
    });
    G.add(many(m, turf, [[a, 0, 0, 0, 1, 1, 1, 0]]));
  }
  {
    const m = curved(16, 9, (u, v) => {
      const x = u * 2 - 1,
        z = v * 2 - 1;
      return [x * HILL[0], HILL[1] * bump(x, z), z * HILL[2]];
    });
    G.add(many(m, turf, H));
  }
  /* no tree where something else stands: [from, to, z, z] */
  const TAKEN = [
      [-275, 215, 8, 50],
      [215, 412, 8, 42],
      [430, 720, 8, 31],
      [815, 845, -60, 60],
      [865, 1095, 8, 40],
      [1405, 1592, 8, 42],
      [1640, 1960, 8, 31],
      [1995, 2250, 8, 50],
      [2115, 2145, -60, 60],
      [2225, 2415, 8, 42],
      [-420, 425, -140, 0],
      [400, 670, -30, 0],
      [-670, -400, -30, 0],
      [1545, 1775, -175, 0],
      [885, 1030, -102, -20],
      [672, 728, -56, -20],
      [1845, 1955, -86, -20],
      [2460, 2540, -84, -20],
      [1205, 1295, -170, -118],
      [2060, 2330, -48, 0]
    ],
    free = (x, z, r) => !TAKEN.some(([a, b, c, d]) => Math.abs(round(LOOP)(x - (a + b) / 2)) < (b - a) / 2 + r && z > c - r && z < d + r),
    trees = [];
  for (let i = 0; i < 2600; i++) {
    const h = d => hash(i * 1.31 + d),
      x = h(0.1) * LOOP,
      s = h(0.2) > 0.5 ? 1 : -1,
      band1 = i % 5,
      z = s * (band1 < 2 ? 21 + 50 * h(0.3) ** 1.3 : band1 < 4 ? 60 + 130 * h(0.3) : 190 + 200 * h(0.3)),
      wood = Math.sin((x / LOOP) * 6.283 * 7 + s) + Math.sin((x / LOOP) * 6.283 * 17 + 2 * s) * 0.6;
    if ((band1 < 2 && wood < -0.35) || !free(x, z, 3.5)) continue;
    const k = Math.floor(h(0.5) * 4.7),
      t = (6.5 + 7.5 * h(0.4)) * (k > 3 ? 1.35 : 1) * (band1 === 4 ? 1.25 : 1);
    trees.push([x, land(x, z) - 0.8, z, 0, t * (0.92 + 0.3 * h(0.6)) * (k > 3 ? 0.8 : 1), t, 1, k]);
    if (band1 < 3 && h(0.7) > 0.45) {
      const x1 = x + 6 * (h(0.8) - 0.5),
        z1 = z - s * 3 * h(0.9);
      if (free(x1, z1, 2) && Math.abs(z1) > 19) trees.push([x1, land(x1, z1) - 0.4, z1, 0, 3 + 3 * h(0.91), 1.6 + 1.8 * h(0.92), 1, Math.floor(h(0.93) * 4)]);
    }
  }
  for (const [i, [hx, , hz, , a, , c]] of H.entries())
    for (let j = 0; j < 34; j++) {
      const h = d => hash(i * 40 + j * 1.7 + d),
        x = hx + HILL[0] * a * (1.7 * h(0.1) - 0.85),
        z = hz + HILL[2] * c * (1.5 * h(0.2) - 0.75),
        t = 11 + 8 * h(0.3),
        k = Math.floor(h(0.4) * 4.8);
      trees.push([(x + LOOP) % LOOP, land((x + LOOP) % LOOP, z) - 1.5, z, 0, t * (1.0 + 0.5 * h(0.5)) * (k > 3 ? 0.65 : 1), t, 1, k]);
    }
  /* each is a flat board, but takes the light like a ball */
  const green = mat(
    ({ W, N, uv, k }) => {
      const t = leaves(uv, k),
        al = t.rgb.mul(t.rgb).mul(1.75).toVar(),
        r = fract(sin(k.add(floor(W.z)).mul(12.9898)).mul(43758.5453)),
        rt = normalize(cross(vec3(0, 1, 0), vec3(N.x, 0, N.z))),
        q = uv.sub(vec2(0.5, 0.42)).mul(2),
        n = normalize(
          N.mul(0.75)
            .add(rt.mul(q.x))
            .add(vec3(0, q.y.mul(0.9), 0))
        );
      al.mulAssign(mix(c3(0.86, 1, 0.8), c3(1.18, 1.05, 0.7), r));
      return { color: al, normal: n, open: uv.y.mul(0.65).add(0.4), through: al };
    },
    { kind: 'leaf', inst: 1, tall: 1, side: T.DoubleSide, casts: 1, apart: 2.5, cut: q => leaves(q.uv, q.k).a.lessThan(0.45) }
  );
  G.add(many(new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), green, trees));

  /* ---------- across the road, and beside it ---------- */
  /* a frame of steel tubes: both feet behind the walls */
  const Z0 = -13.6,
    Z1 = 10.6,
    girder = (() => {
      const l = [],
        n = 14,
        d = (Z1 - Z0) / n;
      for (const x of [-0.45, 0.45]) {
        for (const y of [6.7, 8.3]) l.push(bar([x, y, Z0], [x, y, Z1], 0.13));
        for (let i = 0; i < n; i++) l.push(bar([x, i % 2 ? 8.3 : 6.7, Z0 + d * i], [x, i % 2 ? 6.7 : 8.3, Z0 + d * (i + 1)], 0.07));
      }
      for (let i = 0; i <= n; i += 2) for (const y of [6.7, 8.3]) l.push(bar([-0.45, y, Z0 + d * i], [0.45, y, Z0 + d * i], 0.07));
      return join(l);
    })();
  const leg0 = join([
    ...[-0.45, 0.45].map(x => bar([x, 0, 0], [x, 8.3, 0], 0.2)),
    ...Array.from({ length: 6 }, (_, i) => bar([-0.45, i * 1.1, 0], [0.45, i * 1.1 + 1.1, 0], 0.06)),
    boxG(1.5, 0.5, 1.0, 0, 0.25, 0)
  ]);
  G.add(
    many(
      girder,
      post,
      [GATE, ...GATES].map(x => [x, 0, 0, 0, 1, 1, 1, K.steel])
    ),
    many(
      leg0,
      post,
      [GATE, ...GATES].flatMap(x => [Z0, Z1].map(z => [x, 0, z, 0, 1, 1, 1, K.steel]))
    )
  );
  printed.push(
    facing(GATE - 0.56, 7.75, -1.5, 16, 2.0, 'start'),
    ...GATES.flatMap((x, i) => [facing(x - 0.56, 7.6, -5.4, 7.6, 1.9, BRANDS[i * 3 + 1]), facing(x - 0.56, 7.6, 2.4, 7.6, 1.9, BRANDS[i * 3 + 1])]),
    [GATE + 0.56, 7.6, -1.5, Math.PI / 2, 16, 2, 1, said('ring')]
  );
  /* the lights of the start: red as long as the vehicle stands */
  C.push(...[-2, -1, 0, 1, 2].map(i => box(GATE - 0.55, 5.25, i * 1.35 - 3, 0.28, 1.45, 0.95, K.dark)));
  G.add(
    many(
      new T.PlaneGeometry(1, 1),
      mat(
        ({ uv }) => {
          const q = vec2(uv.x.mul(2), uv.y.mul(3)),
            i = floor(q),
            r = length(fract(q).sub(0.5)),
            on = step(i.y, 1.5).mul(smoothstep(1.2, 0.3, mover(0).speed));
          return { glow: mix(c3(0.012, 0.012, 0.013), c3(1, 0.035, 0.02).mul(on.mul(5).add(0.06)).add(0.004), smoothstep(0.36, 0.3, r)) };
        },
        { inst: 1, kind: 'light' }
      ),
      [-2, -1, 0, 1, 2].map(i => [GATE - 0.7, 5.975, i * 1.35 - 3, -Math.PI / 2, 0.86, 1.36, 1, 0])
    )
  );
  /* footbridges, with stairs at both ends; what they carry can be read from the road */
  for (const [i, x] of BRIDGES.entries()) {
    C.push(
      box(x, 6.0, 1, 8.6, 0.55, 58, K.stone),
      ...[-4.2, 4.2].flatMap(d => [box(x + d, 6.5, 1, 0.14, 1.9, 58, K.white), box(x + d, 9.0, 1, 0.12, 0.12, 58, K.steel)]),
      box(x, 9.3, 1, 9.0, 0.22, 58.6, K.white),
      ...Array.from({ length: 11 }, (_, j) => [-4.2, 4.2].map(d => box(x + d, 8.4, -27 + 5.6 * j, 0.1, 1.0, 0.1, K.steel))).flat(),
      ...[-15.4, 11.2].map(z => box(x, 0, z, 5, 6, 0.9, K.stone)),
      ...[-28.5, 30.5].flatMap(z => [box(x, 0, z, 8.6, 6, 1.2, K.stone), box(x - 7, 0, z, 5.6, 4.4, 2.4, K.stone), box(x - 11, 0, z, 3.6, 2.4, 2.4, K.stone)])
    );
    for (const z of [-4, 6.5, -14.5])
      printed.push(facing(x - 4.3, 7.46, z, 10, 1.85, z === -4 ? 'welcome' : BRANDS[i * 2 + 4]), [
        x + 4.3,
        7.46,
        z,
        Math.PI / 2,
        10,
        1.85,
        1,
        said(BRANDS[i * 2 + 5])
      ]);
    persons.push(...Array.from({ length: 12 }, (_, j) => one(x - 3.4 + 6.8 * hash(j), 7.3, -10 + 24 * hash(j + 40 * i + 0.5), 'visitor', 700 + j + 20 * i)));
  }
  /* how far it is to where one has to brake; posts of the marshals with their lit panel; boards on the walls */
  for (const [n, x] of [
    ['b150', 1410],
    ['b100', 1460],
    ['b50', 1510]
  ]) {
    printed.push(facing(x, 1.95, 9.12, 1.15, 1.53, n));
    C.push(box(x + 0.05, 1, 9.12, 0.06, 1.7, 0.06, K.steel));
  }
  for (const [i, x] of POSTS.entries()) {
    C.push(
      box(x, 0, 10.9, 3.0, 1.0, 1.9, K.orange),
      box(x, 3.2, 10.9, 3.4, 0.12, 2.3, K.white),
      ...[-1.4, 1.4].flatMap(d => [10.05, 11.75].map(z => box(x + d, 1, z, 0.07, 2.2, 0.07, K.steel))),
      box(x - 2.05, 1, 9.75, 0.14, 1.55, 0.14, K.steel),
      box(x - 2.0, 2.5, 9.75, 0.16, 1.2, 1.2, K.dark)
    );
    screens.push(facing(x - 2.09, 3.1, 9.75, 1.08, 1.08, 'clear'));
    persons.push(one(x - 0.7, 1, 10.7, 'marshal', i * 3), one(x + 0.6, 1, 10.9, 'marshal', i * 3 + 1), one(x + 3, 0, 10.6, 'marshal', i * 3 + 2));
  }
  for (const [a, b, n] of [
    [-258, 418, 0],
    [862, 1096, 3],
    [1400, 1590, 5],
    [1650, 1950, 1],
    [2224, 2416, 6]
  ])
    for (let x = a, i = 0; x < b; x += 3.75, i++)
      if (Math.abs(round(600)(x)) > 5) printed.push(banner(x + 1.875, 0.5, WALL - 0.012, 3.6, 0.9, BRANDS[(Math.floor(i / 6) + n) % 8], 1));
  for (let x = -396; x < 396; x += 7.5) printed.push(banner(x + 3.75, 0.62, PITWALL + 0.012, 3.2, 0.8, BRANDS[Math.abs(Math.floor(x / 60) + 2) % 8], -1));
  for (const [a, b, n] of [
    [700, 820, 2],
    [1080, 1200, 4],
    [1320, 1500, 0],
    [1800, 1890, 6],
    [2010, 2060, 7],
    [2150, 2300, 3]
  ])
    for (let x = a, i = 0; x < b; x += 10.4, i++) {
      printed.push(banner(x + 5, 1.35, -14.8, 9.6, 2.4, BRANDS[(Math.floor(i / 3) + n) % 8], -1));
      C.push(box(x + 1, 0, -14.95, 0.1, 2.5, 0.1, K.steel), box(x + 9, 0, -14.95, 0.1, 2.5, 0.1, K.steel));
    }
  /* walls of lamps: a high one beside the way out of the pits, wide ones opposite the stands */
  C.push(box(196.3, 0, -30, 1.0, 22.6, 4.4, K.dark));
  screens.push(facing(195.7, 13, -30, 4.0, 18.6, 'pylon'));
  for (const [x, z, n] of [
    [200, 18.5, 'lap'],
    [760, 19, 'order'],
    [1376, 20, 'lap'],
    [2190, -21, 'order'],
    [2430, 21, 'lap']
  ]) {
    screens.push(facing(x - 0.45, 7.9, z, 11, 5.5, n));
    C.push(box(x, 5.0, z, 0.8, 5.9, 11.4, K.dark), ...[-4, 4].map(d => box(x + 0.2, 0, z + d, 0.35, 5.2, 0.35, K.steel)));
  }
  printed.push(facing(405, 2.4, -13.4, 3.2, 0.8, 'exit'));
  C.push(box(405.1, 0, -13.4, 0.08, 2.9, 0.08, K.steel));

  /* flood lights: on masts, on the roof of the pits, below the front edge of the roofs */
  const masts = [],
    heads = every(
      LAMP.every,
      (i, x) =>
        [
          [x, LAMP.middle + LAMP.side, 1],
          [x, LAMP.middle - LAMP.side, -1]
        ]
          .filter(([x, z, s]) => !(s < 0 && Math.abs(Math.abs(x - LINK) - 40) < 1))
          .map(([x, z, s]) => {
            const at = round(LOOP)(x),
              roof = s > 0 ? ROOFS.some(([a, b]) => [x, at].some(q => q > a && q < b)) : HOUSE.some(([a, l]) => at > a - 1 && at < a + l + 1);
            if (!roof) masts.push([x, 0, z, 0, 1, 1, 1, K.steel]);
            else if (s < 0) C.push(...[-1, 1].map(d => box(x + d, 14.4, z, 0.12, 5.6, 0.12, K.steel)));
            return [x, LAMP.high, z, s > 0 ? 0 : Math.PI, 1, 1, 1, K.dark];
          }),
      LAMP.first
    );
  const spots8 = Array.from({ length: 8 }, (_, i) => [((i % 4) - 1.5) * 0.74, i < 4 ? 0.32 : -0.32]),
    tilt = g => g.rotateX(0.62),
    lampBox = join([
      ...[-0.32, 0.32].map(y => tilt(boxG(2.86, 0.5, 0.22)).translate(0, y, y * 0.3)),
      boxG(0.1, 0.95, 0.14, -1.0, 0, 0.22),
      boxG(0.1, 0.95, 0.14, 1.0, 0, 0.22)
    ]),
    pane = join(spots8.map(([x, y]) => tilt(new T.PlaneGeometry(0.54, 0.42).rotateY(Math.PI).translate(0, 0, -0.115)).translate(x, y, y * 0.3)));
  G.add(
    many(join([new T.CylinderGeometry(0.13, 0.3, 19.8, 10, 1, true).translate(0, 9.9, 0.35), boxG(1.0, 0.5, 1.0, 0, 0.1, 0.35)]), post, masts),
    many(lampBox, post, heads)
  );
  {
    const glass = many(
      pane,
      mat(
        ({ N, V }) => ({
          color: c3(0.42, 0.43, 0.44),
          gloss: 0.6,
          glow: Lamps.colour.mul(smoothstep(0, 60, Mood.street)).mul(max(dot(N, V), 0).mul(16).add(6))
        }),
        { inst: 1 }
      ),
      heads
    );
    glass.userData.lamp = true;
    G.add(glass);
  }

  /* tents, lorries, a big wheel; people everywhere */
  const tent = (() => {
    const l = [],
      a = 4;
    for (const x of [-a, a]) for (const z of [-a, a]) l.push(boxG(0.12, 2.8, 0.12, x, 1.4, z));
    return join([
      ...l,
      curved(4, 4, (u, v) => {
        const x = u * 2 - 1,
          z = v * 2 - 1,
          r = Math.max(Math.abs(x), Math.abs(z));
        return [x * (a + 0.15), 2.7 + 3.4 * (1 - r) ** 1.7, z * (a + 0.15)];
      })
    ]);
  })();
  const TENTS = [
    ...Array.from({ length: 11 }, (_, i) => [2008 + 8.4 * i, 27]),
    ...Array.from({ length: 7 }, (_, i) => [2158 + 8.4 * i, 27]),
    ...Array.from({ length: 24 }, (_, i) => [2090 + 8.4 * i, -26]),
    ...Array.from({ length: 5 }, (_, i) => [745 + 8.4 * i, 31]),
    ...Array.from({ length: 5 }, (_, i) => [2690 + 8.4 * i, 26])
  ].filter(([x]) => Math.abs(x - 2130) > 14 && Math.abs(x - 2190) > 8);
  G.add(
    many(
      tent,
      canvas,
      TENTS.map(([x, z]) => [x, 0, z, 0, 1, 1, 1, K.cloth])
    )
  );
  C.push(...TENTS.filter((q, i) => i % 3).map(([x, z]) => box(x, 0, z + Math.sign(z) * 3.9, 8, 2.75, 0.06, K.cloth)));
  for (let i = 0; i < 34; i++) {
    const h = d => hash(i * 5.1 + d),
      x = 172 + i * 7 - (i > 16 ? 119 : 0),
      z = i > 16 ? -78 : -52,
      k = K.team + Math.floor(h(0.1) * 8);
    if (h(0.2) < 0.15) continue;
    C.push(
      box(x, 0.95, z, 2.55, 3.05, 13.4, h(0.4) > 0.4 ? k : K.white),
      box(x, 0.3, z - 3.5, 2.4, 0.7, 4.2, K.dark),
      box(x, 0.4, z + 8.6, 2.5, 3.0, 2.3, k),
      box(x, 2.0, z + 9.8, 2.2, 0.95, 0.08, K.glass)
    );
  }
  {
    const r = 25,
      y = 29,
      l = [],
      n = 24,
      p = (a, q, z) => [q * Math.cos(a), y + q * Math.sin(a), z],
      cabins = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        b = ((i + 1) / n) * 6.2832;
      for (const z of [-1.1, 1.1]) l.push(bar(p(a, r, z), p(b, r, z), 0.22), bar(p(a, r - 2, z), p(b, r - 2, z), 0.12), bar([0, y, z * 0.6], p(a, r, z), 0.09));
      l.push(bar(p(a, r, -1.1), p(a, r, 1.1), 0.1));
      cabins.push([1250 + (r + 0.2) * Math.cos(a), y + (r + 0.2) * Math.sin(a) - 2.3, -145, 0, 1.9, 2.0, 2.0, K.team + (i % 8)]);
    }
    G.add(
      many(join([...l, boxG(1.6, 1.6, 4, 0, y, 0), ...[-1, 1].flatMap(z => [-1, 1].map(x => bar([0, y, z * 2.4], [x * 11, 0, z * 5.5], 0.75)))]), post, [
        [1250, 0, -145, 0, 1, 1, 1, K.bulbs]
      ])
    );
    C.push(...cabins);
  }
  G.add(
    many(
      new T.CylinderGeometry(0.03, 0.045, 9, 6).translate(0, 4.5, 0),
      post,
      [
        ...Array.from({ length: 9 }, (_, i) => [214, 0, 11 + 1.6 * i]),
        ...Array.from({ length: 12 }, (_, i) => [600 + 9 * i + (i > 5 ? 1330 : 0), 0, 12.6])
      ].map(([x, y, z], i) => {
        flagged.push([x, 7.4, z, 0, 2.3, 1.5, 1, i % 5 === 2 ? said('check') : (i * 7) % 24]);
        return [x, y, z, 0, 1, 1, 1, K.white];
      })
    )
  );
  G.add(flags(flagged, cover));
  {
    let n = 2000;
    for (const [a, b] of BANKS)
      for (let i = 0; i < (b - a) * 1.5; i++) {
        const x = a + 8 + (b - a - 16) * hash(n + 0.13),
          z = 15 + 15 * hash(n + 0.37);
        persons.push(one(x, bank(x - a, z, b - a) - (hash(n + 0.6) > 0.45 ? 0.62 : 0.02), z, hash(n + 0.8) > 0.9 ? 'glad' : 'visitor', n));
        n++;
      }
    for (let i = 0; i < 520; i++, n++) {
      const x = hash(n + 0.2) * LOOP,
        z = 10.2 + 3.0 * hash(n + 0.4);
      if (
        (x > 1100 && x < 1390 && hash(n) > 0.25) ||
        (!ROOFS.some(([a, b]) => Math.abs(round(LOOP)(x - (a + b) / 2)) < (b - a) / 2 + 40) && hash(n + 0.9) > 0.45)
      )
        continue;
      persons.push(one(x, 0, z, hash(n + 0.5) > 0.95 ? 'glad' : 'visitor', n));
    }
    for (let i = 0; i < 5; i++) for (const d of [-2.6, -1.1, 0.4, 1.9]) persons.push(one(600 * i + d + hash(i * 4 + d), 0, 9.75, 'photo', n++));
    for (const [x, z] of TENTS)
      for (let j = 0; j < 3; j++, n++) persons.push(one(x - 3 + 6 * hash(n + 0.1), 0, z - Math.sign(z) * (1 + 5 * hash(n + 0.3)), 'visitor', n));
  }
  G.add(
    folks(persons, cover),
    many(
      cube,
      post,
      C.filter(q => q[7] !== K.cloth)
    ),
    many(
      cube,
      canvas,
      C.filter(q => q[7] === K.cloth)
    ),
    many(pole, post, O),
    many(new T.PlaneGeometry(1, 1), prints(cover), printed),
    many(new T.PlaneGeometry(1, 1), lampwall(), screens),
    wire(wires)
  );
  G.add(dome({ hills: true }));
  return G;
}
