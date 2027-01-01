/* The road of the viaduct and its barriers of concrete */
import * as T from '../../../../three.js';
import { If, abs, clamp, exp, float, floor, fract, fwidth, length, max, min, mix, mod, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { every } from '../../kit/placing.js';
import { extrude } from '../../kit/shapes.js';
import { Air } from '../../render/inputs/air.js';
import { paved } from '../../render/matter/asphalt.js';
import { mat } from '../../render/matter/index.js';
import { paintLine, spots, water } from '../../render/matter/patterns.js';
import { many, solid } from '../../render/matter/placing.js';
import { pool } from '../../render/matter/wet.js';
import { shadeAt } from '../../render/shadows/bridge.js';
import { under } from '../../render/shadows/ground.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { once } from '../viaduct.js';
import { BAY, L, R, STREET, edge, edgeAt, tilt } from './plan.js';

export function road({ G, X }) {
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
      wh = vec3(0.6, 0.6, 0.59),
      ye = vec3(0.6, 0.34, 0.035),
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
      stone = vec3(0.215, 0.21, 0.195)
        .mul(a.g.mul(0.5).add(0.6))
        .mul(noise(w.mul(0.9)).r.mul(0.3).add(0.75))
        .toVar(),
      grate = grateAt(wx, side);
    stone.assign(mix(stone, mix(vec3(0.09, 0.088, 0.084), vec3(0.01, 0.01, 0.01), slots(wx)), grate));
    al.assign(mix(al, stone, gut));
    g.assign(mix(g, 0.06, gut));
    al.mulAssign(band(side, 0.355, 0.02).mul(0.6).oneMinus());
    al.assign(mix(al, vec3(0.115, 0.105, 0.088).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), smoothstep(1.1, 0.2, side).mul(grit.mul(0.55).add(0.2))));
    al.mulAssign(smoothstep(0.1, 0.0, side).mul(0.45).oneMinus());
    /* a joint: two combs of steel that reach into each other, between two strips of rubber */
    const j = mod(wx, 40).sub(20).toVar(),
      steel = smoothstep(0.21, 0.2, abs(j)).toVar(),
      metal = vec3(0.17, 0.165, 0.155).mul(a.g.mul(0.5).add(0.7)),
      gap = gapAt(j, z).toVar();
    al.assign(mix(al, mix(metal, vec3(0.006, 0.006, 0.006), gap), steel));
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
          al = vec3(0.3, 0.295, 0.275)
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
}
