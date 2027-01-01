/* Both roads of the bridge, and the shade that the bridge throws onto the sea */
import { If, abs, clamp, exp, float, floor, fract, fwidth, max, min, mix, mod, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { extrude, join } from '../../kit/shapes.js';
import { Air } from '../../render/inputs/air.js';
import { paved } from '../../render/matter/asphalt.js';
import { mat } from '../../render/matter/index.js';
import { paintLine, spots, water } from '../../render/matter/patterns.js';
import { solid } from '../../render/matter/placing.js';
import { pool } from '../../render/matter/wet.js';
import { under } from '../../render/shadows/ground.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { back } from '../../signs.js';
import { FIRST, HOLD, L, MID, R, RIM, SPAN, TWICE, mid0, other } from './plan.js';

export function road({ G, X, HALF }) {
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
          wh = vec3(0.64, 0.64, 0.63);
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
        al.assign(mix(al, vec3(0.135, 0.128, 0.115).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), dust.mul(grit.mul(0.45).add(0.22))));
        al.assign(mix(al, mix(vec3(0.006, 0.006, 0.007), vec3(0.1, 0.1, 0.098), bars(wx)), slotAt(wx, side)));
        al.mulAssign(smoothstep(0.05, 0.0, side).mul(0.55).oneMinus());
        al.mulAssign(band(side, 0.3, 0.015).mul(0.45).oneMinus());
        /* studs that throw the light of the headlamps back, beside the outer line */
        const stud = smoothstep(0.062, 0.05, max(abs(mid0(wx, 20, 10)), abs(z.sub(2.13)))).toVar();
        al.assign(mix(al, vec3(0.3, 0.29, 0.26), stud));
        /* the long joints */
        const j = beams(wx).toVar(),
          on = smoothstep(0.8, 0.79, abs(j)).toVar(),
          steel = mix(0.62, gapAt(j).oneMinus(), smoothstep(0.1, 0.03, fwidth(j))).toVar(),
          worn = vec3(0.2, 0.195, 0.185).mul(a.g.mul(0.5).add(0.65));
        al.assign(mix(al, vec3(0.2, 0.195, 0.18).mul(a.g.mul(0.5).add(0.6)).mul(grit.mul(0.4).add(0.7)), smoothstep(1.35, 1.33, abs(j))));
        al.assign(mix(al, mix(vec3(0.008, 0.008, 0.008), worn, steel), on));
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
      mat(() => ({ color: vec3(0, 0, 0) }), { casts: 1 })
    );
    slab.visible = false;
    G.add(slab);
  }
}
