/* The road and the land on both sides, all in one surface */
import {
  If,
  abs,
  cameraPosition,
  clamp,
  cos,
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
} from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { extrude } from '../../kit/shapes.js';
import { beyond } from '../../render/air/hot.js';
import { Air } from '../../render/inputs/air.js';
import { Clock } from '../../render/inputs/clock.js';
import { skyAt } from '../../render/lights/dome.js';
import { paved } from '../../render/matter/asphalt.js';
import { mat } from '../../render/matter/index.js';
import { paintLine, spots, water } from '../../render/matter/patterns.js';
import { solid } from '../../render/matter/placing.js';
import { pool } from '../../render/matter/wet.js';
import { shadeAt } from '../../render/shadows/bridge.js';
import { under } from '../../render/shadows/ground.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { up } from './plan.js';

export function ground({ G, X }) {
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
            wh = vec3(0.62, 0.62, 0.62),
            ye = vec3(0.62, 0.38, 0.05),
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
            stone = vec3(0.235, 0.228, 0.21)
              .mul(a.g.mul(0.5).add(0.6))
              .mul(noise(w.mul(0.9)).r.mul(0.3).add(0.75))
              .mul(band(mod(wx, 5), 2.5, 0.016).mul(0.6).oneMinus())
              .toVar(),
            grate = grateAt(wx, side);
          stone.assign(mix(stone, mix(vec3(0.1, 0.098, 0.094), vec3(0.012, 0.012, 0.012), slots(wx)), grate));
          stone.mulAssign(smoothstep(0.2, 0.0, side).mul(0.4).oneMinus());
          al.assign(mix(al, stone, gut));
          g.assign(mix(g, 0.06, gut));
          al.mulAssign(band(side, 0.55, 0.025).mul(0.6).oneMinus());
          const du = smoothstep(2.2, 5.2, z)
              .add(smoothstep(-22.2, -25.5, z))
              .toVar(),
            grit = noise(w.mul(0.71)).r;
          al.assign(
            mix(al, vec3(0.13, 0.115, 0.09).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), du.mul(0.4).add(du.mul(smoothstep(0.45, 0.8, grit)).mul(0.25)))
          );
          al.assign(mix(al, vec3(0.075, 0.085, 0.03).mul(grit.mul(0.6).add(0.6)), smoothstep(0.02, -0.03, side.sub(a.b.sub(0.42).mul(0.55)))));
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
            mix(vec3(0.052, 0.074, 0.018), vec3(0.135, 0.122, 0.04), smoothstep(0.3, 0.75, a.g.mul(0.6).add(b.b.mul(0.4))))
              .mul(d.r.mul(0.55).add(0.5).add(b.g.mul(0.4)))
              .mul(mix(1, e.b.mul(1.1).add(e.r.mul(0.5)).add(0.25), close))
          );
          al.assign(mix(al, vec3(0.115, 0.085, 0.055).mul(e.r.mul(0.7).add(0.65)), smoothstep(0.68, 0.84, a.b.mul(0.7).add(d.b.mul(0.3))).mul(0.65)));
          const edge = min(abs(z.sub(5.6)), abs(z.add(26.2)))
              .add(b.g.sub(0.5).mul(0.8))
              .toVar(),
            stones = noise(w.mul(0.62)).r;
          al.assign(mix(al, vec3(0.2, 0.19, 0.17).mul(stones.mul(stones).mul(1.2).add(0.35)), smoothstep(0.75, 0.35, edge)));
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
}
