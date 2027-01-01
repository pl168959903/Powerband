/* The main cables and the ropes that hang down from them */
import * as T from '../../../../three.js';
import { abs, attribute, cameraPosition, exp, fract, fwidth, length, max, normalGeometry, normalize, positionGeometry, positionWorld, screenCoordinate, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { boxG, join } from '../../kit/shapes.js';
import { world } from '../../render/inputs/origin.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { many, slender } from '../../render/matter/placing.js';
import { band, dither, sq } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { own } from '../sea.js';
import { FIRST, HOLD, MELTS, PLANE, SPAN, STEP, TWICE, away, cable, cableAt, facets, mid0, other, twice } from './plan.js';
import { mod1 } from './signs.js';

export function cables({ G, post }) {
  /* the cables: laid with wire, painted, held every STEP metres by a clamp with bolts from which two ropes hang down to the deck; above them two ropes to hold on to for whoever climbs up there. */
  const lamps = wx => exp(sq(mid0(wx, STEP / 2, STEP / 4)).mul(-0.55)),
    CABLE = vec3(0.42, 0.44, 0.43),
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
          .mul(vec3(0.62, 0.8, 1))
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
          color: vec3(0.36, 0.375, 0.37),
          gloss: 0.3,
          glow: vec3(0.2, 0.25, 0.31)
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
}
