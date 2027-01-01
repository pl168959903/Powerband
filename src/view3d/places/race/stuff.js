/* What the circuit is made of: one material for all that is concrete, steel, paint and cloth (stuff), and what a roof above it changes (cover) */
import { abs, cameraPosition, float, floor, fract, length, max, mix, mod, normalize, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { Sky } from '../../render/inputs/sky.js';
import { skyAt } from '../../render/lights/dome.js';
import { mat } from '../../render/matter/index.js';
import { band, chance } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { both } from '../../signs.js';
import { ROOFS, below, inside, night, span } from './plan.js';
import { TEAMS } from './teams.js';

export const GARAGE = vec3(1, 0.97, 0.92),
  bright = () => mix(0.62, 0.85, night());
/* a look (render/matter/matter.js) as it is at W, below one of them or in the open */
export const cover = ({ W, N }, look) => {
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
export const K = {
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
export const stuff = (o = {}) =>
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
          .mul(vec3(1, 0.82, 0.58))
          .mul(is(11))
          .mul(lights)
          .mul(0.32)
      );
      c.addAssign(
        skyAt(normalize(vec3(V.x.negate(), abs(V.y).add(0.1), V.z.negate()).add(N)))
          .mul(0.22)
          .add(
            vec3(1, 0.78, 0.5)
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
        mix(vec3(1, 0.25, 0.12), vec3(0.2, 0.5, 1), chance(floor(vec2(W.y.div(4), wx.div(6)))))
          .mul(is(13))
          .mul(lights)
          .mul(0.9)
      );
      return cover({ W, N }, { color: al, normal: N, gloss: gl, metal: is(0).mul(0.5).add(is(8).mul(0.6)), through: al, glow: c });
    },
    { inst: 1, casts: 1, ...o }
  );
