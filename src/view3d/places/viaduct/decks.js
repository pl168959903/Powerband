/* The decks above and beside the road, and what the signs say */
import * as T from '../../../../three.js';
import { abs, fract, length, mix, mod, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { every } from '../../kit/placing.js';
import { extrude } from '../../kit/shapes.js';
import { LOOP } from '../../math.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { board, plates, screens } from '../../signs.js';
import { cell } from '../../textures.js';
import { ABOVE, ARMS, BEND, BESIDE, BOARD, CROSS, FRAMES, STREET, edge, iP, iS, sweep, tilt } from './plan.js';

export function decks({ G }) {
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
        const al = mix(vec3(0.31, 0.345, 0.315), vec3(0.245, 0.24, 0.225), slab.max(arm.mul(0.7)))
          .mul(a.g.mul(0.35).add(0.76))
          .toVar();
        al.mulAssign(smoothstep(0.5, 0.85, run.g).mul(0.45).oneMinus());
        al.assign(
          mix(
            al,
            vec3(0.16, 0.085, 0.045),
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
  const arc = Array.from({ length: 13 }, (_, i) => {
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
}
