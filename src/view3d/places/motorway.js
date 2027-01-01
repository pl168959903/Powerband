/* Expressway at the edge of a city. The light, by time of day and weather, comes from skies.js. */
import * as T from '../../../three.js';
import {
  If,
  abs,
  cameraPosition,
  clamp,
  cos,
  cross,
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
  select,
  sin,
  smoothstep,
  step,
  vec2,
  vec3
} from '../../../three.js';
import { beacons, towers } from '../city.js';
import { dome } from '../dome.js';
import { Mood } from '../kit/mood.js';
import { leaves } from '../kit/patterns.js';
import { every, near as nearby } from '../kit/placing.js';
import { boxG, extrude, join } from '../kit/shapes.js';
import { LOOP, NEAR, hash } from '../math.js';
import { beyond } from '../render/air/hot.js';
import { Air } from '../render/inputs/air.js';
import { Clock } from '../render/inputs/clock.js';
import { Lamps } from '../render/inputs/lamps.js';
import { skyAt } from '../render/lights/dome.js';
import { paved } from '../render/matter/asphalt.js';
import { mat } from '../render/matter/index.js';
import { paintLine, spots, water } from '../render/matter/patterns.js';
import { many, solid } from '../render/matter/placing.js';
import { pool } from '../render/matter/wet.js';
import { shadeAt } from '../render/shadows/bridge.js';
import { under } from '../render/shadows/ground.js';
import { band, chance } from '../render/tools/nodes.js';
import { noise } from '../render/tools/noise.js';
import { back, board, both, plates, screens } from '../signs.js';
import { AIR, outdoors } from '../skies.js';
import { cell } from '../textures.js';

/* the lamp posts stand in the middle, with a lamp on either side: metres.  What else there is along the 3000 m until all comes again: bridges, frames over the road with three signs, posts with one, boards of lamps; and where walls keep the noise from the houses. The listener stands at 0, 600, 1200 ..: whatever has a post on that side is at least 150 m away from there */
const POSTS = { every: 50, first: 20 },
  BRIDGES = [150, 1350, 2250],
  FRAMES = [
    [420, 'down', 'bridge', 'mid'],
    [930, 'bridge', 'down', 'off'],
    [2020, 'loop', 'air', 'mid'],
    [2720, 'down', 'bridge', 'off']
  ],
  ARMS = [
    [60, 'far'],
    [1080, 'loop'],
    [1700, 'far'],
    [2160, 'bridge']
  ],
  BOARDS = [270, 1590],
  WALLS = [
    [190, 262],
    [440, 560],
    [780, 1040],
    [1400, 1660],
    [2080, 2232],
    [2560, 2900]
  ];

export default {
  id: 'open',
  name: '公路',
  loop: LOOP,
  outline: {
    solid: [1.93],
    dashed: [-1.825, -5.475],
    centre: [-9.05],
    rails: [
      [-10.6, 0.9],
      [5.6, 0.75]
    ],
    lamps: { every: 50, first: 20, at: -10.9, high: 12.3, arm: 2.75 }
  }, // the road as lines, for the start screen (ui/start/neon.js): z of the painted lines, z and height of the rails, the lamps
  sound: { dry: 1, wet: 0, tail: 0.3, echo: [] },
  settings: AIR,
  light: outdoors({ sun: { bridge: BRIDGES }, lamps: { ...POSTS, color: [1, 0.86, 0.66], high: 12.5, side: 2.75, middle: -10.9, long: 0.3 } }), // bridge: where bridges throw their shadow across the road
  camera: { lane: [-8, 5.1], height: z => Math.max(1.35, z * 0.21), ground: z => up(z), top: 9 },
  build
};
/* how high the land is beside the road */
const up = z =>
  z < -27 ? Math.min(5.5, (-27 - z) * 0.3) + Math.max(0, -48 - z) * 0.05 : z > 6.4 ? Math.min(3.2, (z - 6.4) * 0.16) + Math.max(0, z - 40) * 0.06 : 0;
const c3 = (...a) => vec3(...a);
function build() {
  const G = new T.Group(),
    X = 1500;
  const zs = [420, 160, 90, 40, 26, 15, 9, 6.4, 5.6, 0, -10, -20, -26.2, -27, -32, -40, -46, -60, -110, -220, -420];
  const land = solid(
    extrude(
      zs.reverse().map(z => [z, up(z) - (z > 5.6 || z < -26.2 ? 0.04 : 0)]),
      -X,
      X
    ),
    mat(
      ({ P, W, N, V, wx }) => {
        const z = W.z,
          w = vec2(wx, z).toVar(),
          z0 = z,
          w0 = w,
          wx0 = wx,
          road = step(-26.2, z).mul(step(z, 5.6)).toVar(),
          al = vec3(0).toVar(),
          g = float(0).toVar(),
          oc = vec2(1).toVar(),
          far = length(P.sub(cameraPosition)).toVar(),
          wet = float(0).toVar(),
          deep = float(0).toVar(),
          green = vec3(0).toVar(); // green: the sun shines through blades of grass
        If(road.greaterThan(0.5), () => {
          const ours = z0.greaterThan(-10.2),
            from = select(ours, z0.add(1.825), z0.add(12.9 + 1.825)).toVar(),
            side0 = select(z0.greaterThan(-10), float(5.6).sub(z0), z0.add(26.2)).toVar(),
            right = select(z0.greaterThan(-10), float(-1), float(1)); // right: side0 grows that way
          const grateAt = (wx, side) => step(abs(mod(wx, 25).sub(12.5)), 0.45).mul(step(abs(side.sub(0.27)), 0.19)),
            slots = wx => step(fract(wx.mul(16)), 0.45);
          const top = paved(w0, P, V, {
              lane: mod(from, 3.65).sub(1.825),
              row: floor(from.div(3.65)).add(select(ours, float(0), float(7))),
              much: smoothstep(0.54, 0.56, side0),
              holes: {
                deep: o =>
                  grateAt(wx0.add(o.x), side0.add(o.y.mul(right)))
                    .mul(slots(wx0.add(o.x)))
                    .mul(0.035),
                most: 0.035
              }
            }),
            { w, lane: lz } = top,
            wx = w.x,
            z = w.y,
            wh = c3(0.62, 0.62, 0.62),
            ye = c3(0.62, 0.38, 0.05),
            ds = clamp(
              float(2)
                .sub(abs(mod(wx, 10).sub(5)))
                .div(max(fwidth(wx), 0.01))
                .add(0.5),
              0,
              1
            ),
            line = (...at) => at.map(([c, b]) => band(z, c, b)).reduce((a, b) => a.add(b));
          paintLine(top, line([1.93, 0.16], [-22.0, 0.16]), wh, w);
          paintLine(top, line([-1.825, 0.13], [-5.475, 0.13], [-14.7, 0.13], [-18.35, 0.13]).mul(ds), wh, w);
          paintLine(top, line([-9.05, 0.16], [-12.75, 0.16]), ye, w);
          al.assign(top.al);
          g.assign(top.g);
          const seam = band(z, spots(vec2(wx, 0.5), 0.02, 1).g.mul(0.02).add(2.12), 0.02).add(band(z, -5.62, 0.018)),
            jt = band(mod(wx, 100).sub(50), 0, 0.5),
            teeth = step(0.5, fract(z.mul(5).add(step(0, mod(wx, 100).sub(50)).mul(0.5))));
          al.mulAssign(
            seam
              .mul(0.55)
              .add(jt.mul(teeth.mul(0.35).add(0.35)))
              .oneMinus()
          );
          /* grooves that wake whoever leaves the lane; the gutter, of concrete, with a grating every 25 m; grit and dust where nobody drives, and grass that creeps in from the side */
          const rib = sin(wx.mul(6.2832 * 3)).toVar(),
            groove = smoothstep(0.19, 0.16, abs(z.sub(2.52)))
              .add(smoothstep(0.19, 0.16, abs(z.add(9.65))))
              .toVar();
          al.mulAssign(
            groove
              .mul(smoothstep(-0.1, 0.5, rib))
              .mul(smoothstep(60, 15, far))
              .mul(0.24)
              .oneMinus()
          );
          const side = select(z.greaterThan(-10), float(5.6).sub(z), z.add(26.2)).toVar(),
            gut = smoothstep(0.56, 0.545, side).toVar(),
            a = spots(w, 0.3, 0.7).toVar(),
            stone = c3(0.235, 0.228, 0.21)
              .mul(a.g.mul(0.5).add(0.6))
              .mul(noise(w.mul(0.9)).r.mul(0.3).add(0.75))
              .mul(band(mod(wx, 5), 2.5, 0.016).mul(0.6).oneMinus())
              .toVar(),
            grate = grateAt(wx, side);
          stone.assign(mix(stone, mix(c3(0.1, 0.098, 0.094), c3(0.012, 0.012, 0.012), slots(wx)), grate));
          stone.mulAssign(smoothstep(0.2, 0.0, side).mul(0.4).oneMinus());
          al.assign(mix(al, stone, gut));
          g.assign(mix(g, 0.06, gut));
          al.mulAssign(band(side, 0.55, 0.025).mul(0.6).oneMinus());
          const du = smoothstep(2.2, 5.2, z)
              .add(smoothstep(-22.2, -25.5, z))
              .toVar(),
            grit = noise(w.mul(0.71)).r;
          al.assign(mix(al, c3(0.13, 0.115, 0.09).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), du.mul(0.4).add(du.mul(smoothstep(0.45, 0.8, grit)).mul(0.25))));
          al.assign(mix(al, c3(0.075, 0.085, 0.03).mul(grit.mul(0.6).add(0.6)), smoothstep(0.02, -0.03, side.sub(a.b.sub(0.42).mul(0.55)))));
          al.mulAssign(exp(top.down.mul(-45)));
          const { normal, open } = top.look();
          N.assign(
            normalize(
              normal.add(
                vec3(
                  cos(wx.mul(6.2832 * 3))
                    .mul(groove)
                    .mul(smoothstep(30, 8, far))
                    .mul(0.16),
                  0,
                  0
                )
              )
            )
          );
          oc.assign(under(P));
          oc.x.mulAssign(open);
          If(Air.wet.greaterThan(0), () => {
            const dry = shadeAt(wx).mul(0.7).add(0.3);
            deep.assign(water(w, lz).mul(dry));
            al.mulAssign(mix(1, mix(0.62, 0.42, deep), dry));
            g.mulAssign(0.5);
            wet.assign(dry);
          });
        }).Else(() => {
          /* grass in three sizes: meadows, tufts, blades; earth where it is thin, and gravel beside the road */
          const a = spots(w, 0.021, 0.021).toVar(),
            b = spots(w, 0.17, 0.17).toVar(),
            d = spots(vec2(w.x, w.y.add(w.x.mul(0.2))), 0.29, 0.37, 0.6).toVar(),
            e = noise(vec2(w.x.mul(0.9).add(w.y.mul(0.5)), w.y.mul(0.8).sub(w.x.mul(0.3)))).toVar(),
            close = smoothstep(26, 4, far).toVar();
          al.assign(
            mix(c3(0.052, 0.074, 0.018), c3(0.135, 0.122, 0.04), smoothstep(0.3, 0.75, a.g.mul(0.6).add(b.b.mul(0.4))))
              .mul(d.r.mul(0.55).add(0.5).add(b.g.mul(0.4)))
              .mul(mix(1, e.b.mul(1.1).add(e.r.mul(0.5)).add(0.25), close))
          );
          al.assign(mix(al, c3(0.115, 0.085, 0.055).mul(e.r.mul(0.7).add(0.65)), smoothstep(0.68, 0.84, a.b.mul(0.7).add(d.b.mul(0.3))).mul(0.65)));
          const edge = min(abs(z.sub(5.6)), abs(z.add(26.2)))
              .add(b.g.sub(0.5).mul(0.8))
              .toVar(),
            stones = noise(w.mul(0.62)).r;
          al.assign(mix(al, c3(0.2, 0.19, 0.17).mul(stones.mul(stones).mul(1.2).add(0.35)), smoothstep(0.75, 0.35, edge)));
          N.assign(normalize(N.add(vec3(b.r.sub(0.5).mul(0.7).add(e.g.sub(0.5).mul(close)), 0, b.b.sub(0.5).mul(0.7).add(e.b.sub(0.5).mul(close))))));
          oc.x.assign(d.g.mul(0.3).add(0.75));
          green.assign(al);
        });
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
            .mul(road)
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
          glow: skyAt(normalize(vec3(V.x.negate(), 0.02, V.z.negate())))
            .mul(0.8)
            .mul(hot),
          film: pool(P, V, deep, wet)
        };
      },
      { kind: 'leaf' }
    )
  );
  G.add(land);
  /* crash barriers: W-beam on posts, both outer edges. Pieces of 4 m lie over each other, held by eight bolts; rust runs down from there */
  const W = [
      [0, 0.52],
      [0.055, 0.56],
      [0.055, 0.6],
      [0.012, 0.64],
      [0.012, 0.67],
      [0.055, 0.71],
      [0.055, 0.75],
      [0, 0.79]
    ],
    steel = mat(
      ({ W, N, wx, front }) => {
        const n = both(N, front),
          a = spots(vec2(wx, W.y), 0.13, 1.9),
          b = spots(vec2(wx, W.y), 1.1, 0.5, 0.3),
          x = mod(wx, 4).sub(2).toVar(),
          al = c3(0.36, 0.365, 0.36)
            .mul(a.g.mul(0.35).add(0.74))
            .mul(
              chance(vec2(floor(wx.div(4)), 2))
                .mul(0.14)
                .add(0.9)
            )
            .toVar(),
          dots = length(vec2(abs(abs(x).sub(0.1)).sub(0.055), abs(abs(W.y.sub(0.655)).sub(0.075)).sub(0.028)));
        al.assign(
          mix(
            al,
            c3(0.2, 0.12, 0.06),
            smoothstep(0.75, 0.9, a.b)
              .mul(0.5)
              .add(
                smoothstep(0.55, 0.85, b.g)
                  .mul(smoothstep(0.45, 0.05, abs(x)))
                  .mul(0.55)
              )
              .min(0.8)
          )
        );
        al.mulAssign(band(x, 0.17, 0.012).mul(0.65).oneMinus());
        al.mulAssign(smoothstep(0.016, 0.012, dots).mul(0.55).oneMinus());
        return { color: al, normal: n, gloss: 0.55, open: smoothstep(-0.8, 0.1, n.y).mul(0.45).add(0.55) };
      },
      { kind: 'steel', side: T.DoubleSide, casts: 1 }
    );
  G.add(
    solid(
      extrude(
        W.map(([z, y]) => [5.55 - z, y]),
        -X,
        X
      ),
      steel
    ),
    solid(
      extrude(
        W.map(([z, y]) => [-26.1 + z, y]),
        -X,
        X
      ),
      steel
    )
  );
  /* kind 0 galvanised steel, 1 glare screen, 2 pale paint, 3 lamp posts, 4 reflectors, 5 concrete, 6 noise barriers, 7 black */
  const post = mat(
      ({ P, W, wx, k }) => {
        const a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.7), W.y.mul(0.7))).toVar(),
          b = noise(vec2(wx.add(W.z).mul(0.31), W.y.mul(0.035))).toVar(),
          on = i => k.lessThan(i + 0.5),
          rough = c3(0.26, 0.25, 0.235)
            .mul(a.g.mul(0.4).add(0.72))
            .mul(smoothstep(0.55, 0.85, b.g).mul(0.45).oneMinus())
            .mul(
              band(mod(W.z.add(wx), 2.4), 1.2, 0.02)
                .mul(0.35)
                .oneMinus()
            ),
          wave = sin(wx.mul(31.4)).mul(0.18).add(0.82);
        const al = select(
          on(0),
          c3(0.3, 0.305, 0.3).mul(a.g.mul(0.5).add(0.7)),
          select(
            on(1),
            c3(0.05, 0.16, 0.09).mul(a.g.mul(0.4).add(0.8)),
            select(
              on(2),
              c3(0.62, 0.6, 0.52),
              select(
                on(3),
                c3(0.33, 0.33, 0.32).mul(a.g.mul(0.3).add(0.8)),
                select(
                  on(4),
                  c3(0.9, 0.35, 0.02),
                  select(
                    on(5),
                    rough,
                    select(
                      on(6),
                      mix(c3(0.16, 0.22, 0.19), c3(0.3, 0.33, 0.31), step(3.0, W.y))
                        .mul(wave)
                        .mul(b.b.mul(0.4).add(0.75)),
                      c3(0.02, 0.02, 0.022)
                    )
                  )
                )
              )
            )
          )
        ).toVar();
        return {
          color: al,
          gloss: select(k.lessThan(1.5), float(0.4), float(0.15)),
          metal: step(k, 0.5).mul(0.5),
          open: smoothstep(0, 0.35, W.y).mul(0.35).add(0.65),
          glow: al.mul(back(P)).mul(step(3.5, k)).mul(step(k, 4.5))
        };
      },
      { inst: 1, casts: 1 }
    ),
    cube = boxG(1, 1, 1, 0, 0.5, 0);
  G.add(
    many(
      cube,
      post,
      [
        ...nearby(4, (i, x) => [
          [x, 0, 5.66, 0, 0.12, 0.74, 0.07, 0],
          [x, 0.54, 5.6, 0, 0.11, 0.24, 0.09, 0],
          [x, 0, -26.24, 0, 0.12, 0.74, 0.07, 0],
          [x, 0.54, -26.17, 0, 0.11, 0.24, 0.09, 0]
        ]),
        ...nearby(8, (i, x) => [
          [x, 0.79, 5.58, 0, 0.02, 0.1, 0.08, 4],
          [x, 0.79, -26.15, 0, 0.02, 0.1, 0.08, 4]
        ]),
        ...nearby(2, (i, x) => [x, 0.98, -10.9, 0.5, 0.02, 0.62, 0.24, 1])
      ],
      { loop: NEAR }
    )
  );
  /* concrete divider: cast in pieces of 6 m, black where tyres have climbed it, streaks below the joints, a hole for the water in each */
  G.add(
    solid(
      extrude(
        [
          [-10.55, 0],
          [-10.57, 0.07],
          [-10.74, 0.34],
          [-10.8, 0.98],
          [-11.0, 0.98],
          [-11.06, 0.34],
          [-11.23, 0.07],
          [-11.25, 0]
        ],
        -X,
        X
      ),
      mat(
        ({ W, wx }) => {
          const w = vec2(wx, W.y).toVar(),
            a = spots(w, 0.05, 0.4),
            b = spots(w, 0.9, 0.22),
            run = spots(w, 1.3, 0.05, 0.4),
            rub = spots(w, 0.045, 1.7, 0.6),
            al = c3(0.31, 0.3, 0.28)
              .mul(a.g.mul(0.45).add(0.66))
              .mul(b.b.mul(0.25).add(0.82))
              .mul(noise(w.mul(1.3)).r.mul(0.22).add(0.85))
              .toVar(),
            x = abs(mod(wx, 6).sub(3)).toVar();
          al.mulAssign(mix(0.45, 1, smoothstep(0, 0.5, W.y.add(a.b.mul(0.25)))));
          al.mulAssign(
            smoothstep(0.5, 0.85, run.g)
              .mul(smoothstep(0.2, 0.95, W.y))
              .mul(0.42)
              .oneMinus()
          );
          al.mulAssign(
            smoothstep(0.55, 0.72, rub.g)
              .mul(smoothstep(0.62, 0.3, W.y))
              .mul(0.62)
              .oneMinus()
          );
          al.mulAssign(band(x, 0, 0.022).mul(0.7).oneMinus());
          al.mulAssign(
            smoothstep(0.16, 0.12, max(abs(x.sub(1.5)), W.y.mul(1.6)))
              .mul(0.8)
              .oneMinus()
          );
          return { color: al, gloss: 0.05, open: smoothstep(0, 0.3, W.y).mul(0.3).add(0.7) };
        },
        { casts: 1 }
      )
    )
  );
  /* lamp posts: a foot with a small door, a tapered pole, two arms that bend over, flat heads */
  const pole = new T.CylinderGeometry(0.055, 0.11, 11.3, 12, 1, true).translate(0, 5.65, 0),
    bend = [
      [0, 11.2],
      [0.25, 11.55],
      [0.8, 11.72],
      [2.45, 11.74]
    ],
    bow = s =>
      bend.slice(1).map(([z1, y1], i) => {
        const [z0, y0] = bend[i],
          l = Math.hypot(z1 - z0, y1 - y0);
        return new T.CylinderGeometry(0.04, 0.045, l, 8, 1, true).rotateX(Math.atan2(z1 - z0, y1 - y0) * s).translate(0, (y0 + y1) / 2, ((z0 + z1) / 2) * s);
      }),
    head = s => boxG(0.32, 0.07, 0.8, 0, 11.72, 2.75 * s);
  G.add(
    many(
      join([pole, ...bow(1), ...bow(-1), head(1), head(-1), boxG(0.34, 0.03, 0.34, 0, 0.015, 0), boxG(0.15, 0.42, 0.06, -0.02, 0.75, 0.085)]),
      post,
      nearby(POSTS.every, (i, x) => [x, 0.9, -10.9, 0, 1, 1, 1, 3], POSTS.first),
      { loop: NEAR }
    )
  );
  G.add(
    many(
      join([boxG(0.16, 11.5, 0.16, 0, 5.75, 0), boxG(0.09, 0.09, 5.4, 0, 11.7, 0)]),
      post,
      every(POSTS.every, (i, x) => [x, 0.9, -10.9, 0, 1, 1, 1, 3], POSTS.first),
      { from: NEAR / 2 }
    )
  ); // the same, seen from far away
  {
    const glass = many(
      boxG(0.24, 0.03, 0.56),
      mat(({ N }) => ({ color: c3(0.4, 0.4, 0.38), gloss: 0.4, glow: Lamps.colour.mul(Mood.street).mul(step(N.y, 0.5)).mul(0.2) }), { inst: 1 }),
      every(
        POSTS.every,
        (i, x) => [
          [x, 12.57, -13.65, 0],
          [x, 12.57, -8.15, 0]
        ],
        POSTS.first
      )
    );
    glass.userData.lamp = true;
    G.add(glass);
  }
  /* a bridge on five girders, and the frames that carry the signs. On the listener's side the bridge rests on the bank, not on columns: they would hide the passing vehicle from someone standing 30 m away */
  const frame = x => [
    [x, 0, 6.6, 0, 0.3, 8.3, 0.3, 0],
    [x, 0, -10.9, 0, 0.3, 8.3, 0.3, 0],
    [x, 0, 6.6, 0, 0.6, 0.25, 0.6, 5],
    ...[6.3, 8.1].flatMap(y => [-0.35, 0.35].map(d => [x + d, y, -2.15, 0, 0.09, 0.09, 17.6, 0])),
    ...Array.from({ length: 13 }, (_, i) => [x, 6.3, -10.6 + i * 1.42, 0, 0.8, 1.84, 0.05, 0]),
    [x - 0.5, 6.16, -2.6, 0, 0.5, 0.05, 13.4, 7]
  ];
  const bridge = x => [
    [x, 7.0, -2.5, 0, 10.2, 0.32, 78, 5],
    ...[-4.2, -2.1, 0, 2.1, 4.2].map(d => [x + d, 5.85, -2.5, 0, 0.55, 1.2, 78, 5]),
    ...[-5, 5].flatMap(d => [
      [x + d, 7.3, -2.5, 0, 0.22, 0.95, 78, 5],
      [x + d, 8.5, -2.5, 0, 0.06, 0.06, 78, 0],
      ...Array.from({ length: 40 }, (_, i) => [x + d, 8.2, -40 + i * 1.95, 0, 0.05, 0.34, 0.05, 0])
    ]),
    [x, 2, 33.5, 0, 10.4, 4.1, 3, 5],
    ...[-10.9, -28.2].flatMap(z => [
      [x - 3.2, 0, z, 0, 1.0, 5.3, 1.0, 5],
      [x + 3.2, 0, z, 0, 1.0, 5.3, 1.0, 5],
      [x, 5.05, z, 0, 9.4, 0.8, 1.4, 5]
    ])
  ];
  const arm = x => [
      [x, 0, -10.9, 0, 0.22, 8.0, 0.22, 0],
      [x, 7.5, -8.7, 0, 0.16, 0.16, 4.4, 0],
      [x, 6.4, -8.7, 0, 0.16, 0.16, 4.4, 0]
    ],
    fence = WALLS.flatMap(([a, b]) =>
      Array.from({ length: (b - a) / 4 + 1 }, (_, i) => [
        [a + 4 * i, 0.3, -27.6, 0, 0.16, 4.4, 0.16, 0],
        ...(a + 4 * i < b ? [[a + 4 * i + 2, 0.3, -27.6, 0, 3.86, 4.2, 0.08, 6]] : [])
      ]).flat()
    );
  G.add(
    many(cube, post, [
      ...BRIDGES.flatMap(bridge),
      ...[...FRAMES.map(q => q[0]), ...BOARDS].flatMap(frame),
      ...ARMS.flatMap(q => arm(q[0])),
      ...BOARDS.map(x => [x + 0.1, 6.42, -3.65, 0, 0.5, 1.6, 6.5, 7]),
      ...fence
    ])
  );
  /* what they say is in textures.js. kind + the number of a sign; the lit one is made of lamps */
  const plate = plates(),
    flat = new T.PlaneGeometry(1, 1);
  G.add(
    many(flat, plate, [
      ...FRAMES.flatMap(([x, ...n]) => n.map((q, i) => board(x - 0.55, 7.25, 0.15 - 3.8 * (2 - i), 3.5, q))),
      ...ARMS.map(([x, n]) => board(x - 0.15, 6.95, -7.6, 3.9, n)),
      ...BRIDGES.flatMap((x, i) => [
        board(x - 5.14, 7.75, -1.8, 4.2, ['air', 'mid', 'bridge'][i]),
        board(x - 5.14, 7.75, -7.3, 4.2, ['loop', 'down', 'air'][i])
      ])
    ])
  );
  G.add(
    many(
      new T.CircleGeometry(0.5, 32),
      plate,
      every(200, (i, x) => [[x - 0.02, 2.35, -10.9, -Math.PI / 2, 0.9, 0.9, 1, cell('speed')]], 95)
    ),
    many(
      flat,
      screens(),
      BOARDS.map(x => [x - 0.2, 7.22, -3.65, -Math.PI / 2, 6.2, 1.5, 1, cell('slow')])
    ),
    many(
      cube,
      post,
      every(200, (i, x) => [x + 0.04, 0.95, -10.9, 0, 0.05, 1.8, 0.05, 0], 95)
    )
  );
  /* trees and bushes on both banks. On the listener's side no leaf reaches nearer than 31.5 m, or it would hang in front of the camera */
  const L = [];
  for (let i = 0; i < LOOP * 0.7; i++) {
    const l = i % 5 > 1,
      x = hash(i) * LOOP,
      z = l ? -34 - 44 * hash(i + 0.3) ** 1.5 : 34 + 50 * hash(i + 0.3) ** 1.4,
      h = 5.5 + 6.5 * hash(i + 0.6),
      k = Math.floor(hash(i + 0.1) * 4.6);
    L.push([x, up(z) - 0.9, z, 0, h * (0.95 + 0.35 * hash(i + 0.8)), h * (k > 3 ? 1.25 : 1), 1, k]);
  }
  for (let i = 0; i < LOOP * 0.7; i++) {
    const l = i % 5 > 1,
      z = l ? -29.5 - 14 * hash(i + 7.3) : 33 + 14 * hash(i + 7.3),
      h = 1.2 + 2.6 * hash(i + 7.6) ** 1.5;
    L.push([hash(i + 7) * LOOP, up(z) - 0.4, z, 0, h * 1.7, h * 1.5, 1, Math.floor(hash(i + 7.1) * 4)]);
  }
  for (const q of L)
    if (q[2] > 0) {
      q[2] = Math.max(q[2], 31.5 + q[4] / 2);
      q[1] = up(q[2]) - 0.6;
    }
  /* each is a flat board, but takes the light like a ball: brighter towards the sun and above, dark inside and below */
  const green = mat(
      ({ W, N, uv, k }) => {
        const t = leaves(uv, k),
          al = t.rgb.mul(t.rgb).mul(1.6).toVar(),
          r = fract(sin(k.add(floor(W.z)).mul(12.9898)).mul(43758.5453)),
          right = normalize(cross(vec3(0, 1, 0), vec3(N.x, 0, N.z))),
          q = uv.sub(vec2(0.5, 0.42)).mul(2),
          n = normalize(
            N.mul(0.75)
              .add(right.mul(q.x))
              .add(vec3(0, q.y.mul(0.9), 0))
          ).toVar();
        al.mulAssign(mix(vec3(1), c3(1.25, 1.05, 0.7), r.mul(0.6)));
        const low = step(4.5, k).toVar();
        al.assign(mix(al, mix(c3(0.05, 0.074, 0.02), c3(0.09, 0.084, 0.036), r.mul(0.7)).mul(t.g.mul(4.6).add(0.12)), low));
        n.assign(normalize(mix(n, vec3(0, 1, 0), low.mul(0.85))));
        return { color: al, normal: n, open: uv.y.mul(0.65).add(0.4), through: al };
      },
      {
        kind: 'leaf',
        inst: 1,
        tall: 1,
        side: T.DoubleSide,
        casts: 1,
        apart: 2.5,
        cut: q => leaves(q.uv, q.k).a.lessThan(select(q.k.greaterThan(4.5), float(0.62), float(0.45)))
      }
    ),
    board1 = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  G.add(many(board1, green, L));
  /* tufts of grass along both edges. There are so many that the same ones come again every 200 m */
  G.add(
    many(
      board1,
      green,
      Array.from({ length: 1500 }, (_, i) => {
        const q = hash(i + 0.7) ** 2.4,
          z = i % 3 ? 5.78 + q * 1.9 : -26.42 - q * 1.6,
          h = 0.12 + 0.26 * hash(i + 0.2) ** 1.6;
        return [hash(i + 0.4) * 200, up(z) - 0.06, z, 0, h * 1.7, h, 1, 5];
      }),
      { loop: 200 }
    )
  );
  /* the city: towers behind the trees, the nearest 130 m away, higher in three places */
  const N = LOOP / 13,
    C = Array.from({ length: N }, (_, i) => {
      const l = i % 3,
        z = l ? -130 - 230 * hash(i + 0.5) : 150 + 200 * hash(i + 0.5),
        h = 16 + (50 + 34 * Math.sin((i / N) * 6.283 * 3 + 1.2)) * hash(i + 0.9) ** 2;
      return [((i + hash(i + 0.1) * 0.8) * LOOP) / N, l ? 5 : 8, z, 0, 14 + 20 * hash(i + 0.2), h, 14 + 22 * hash(i + 0.3), i];
    });
  G.add(towers(C), beacons(C));
  G.add(dome({ hills: true }));
  return G;
}
