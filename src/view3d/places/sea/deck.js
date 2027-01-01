/* The deck beside the road: kerbs, ways for those who look after the bridge, a grating, the open middle */
import { abs, cameraPosition, fract, fwidth, length, mix, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { extrude, join } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { solid } from '../../render/matter/placing.js';
import { noise } from '../../render/tools/noise.js';
import { L, MID, R, RIM, mid0, other } from './plan.js';

export function deck({ G, X, HALF }) {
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
    const al = mix(vec3(0.15, 0.158, 0.156), vec3(0.36, 0.37, 0.355), kerb)
      .mul(a.g.mul(0.55).add(0.62))
      .mul(noise(w.mul(0.83)).r.mul(0.3).add(0.8))
      .toVar();
    al.assign(mix(al, vec3(0.17, 0.095, 0.05), smoothstep(0.72, 0.92, b.g).mul(0.55).mul(a.b)));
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
        vec3(0.17, 0.175, 0.17)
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
}
