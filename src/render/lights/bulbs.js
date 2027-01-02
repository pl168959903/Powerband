/* Lamps that stand anywhere (inputs/bulbs.js), on places and movers alike. Small ones, so each leaves a bright spot on whatever is smooth. */
import { Loop, If, dot, float, inverseSqrt, max, min, normalize, sqrt, vec3 } from '../../../three.js';
import { Bulbs, bulbs as there } from '../inputs/bulbs.js';
import { world } from '../inputs/origin.js';
import { pastPlace } from '../shadows/bulbs.js';
import { sq } from '../tools/nodes.js';
import { lamp, shines } from './lamp.js';

/* DAZZLE: no brighter than that in a mirror, see inputs/lamps.js */
const DAZZLE = 26;

export const bulbs = lamp(
  'Bulbs',
  s => {
    const { N, V, mirrors } = s,
      W = world(s.P).toVar(),
      all = vec3(0).toVar(),
      shown = mirrors.map(() => vec3(0).toVar()),
      faces = mirrors.map(m => m.N.toVar()),
      dull = mirrors.map(m => float(m.rough).toVar()),
      when = shines(mirrors);
    Loop(Bulbs.count.toInt(), ({ i }) => {
      const k = i.toVar(),
        place = Bulbs.at.element(k).toVar(),
        light = Bulbs.light.element(k).toVar(),
        D = place.xyz.sub(W).toVar(),
        d2 = dot(D, D).toVar(),
        /* to nothing at the end of its reach */
        ends = max(0, sq(sq(d2.div(sq(place.w)))).oneMinus()).toVar(),
        L = D.mul(inverseSqrt(d2)).toVar(),
        falls = dot(N, L).toVar();
      If(ends.greaterThan(0).and(falls.greaterThan(0)), () => {
        const gets = light.xyz.mul(ends).div(d2.add(sq(light.w))).mul(pastPlace(float(k), D.negate(), N)).toVar();
        all.addAssign(gets.mul(falls));
        /* what a surface of that roughness shows of it: GGX, as in rows.js. The lamp is no point: near by it is a wider spot */
        mirrors.forEach((m, j) => {
          If(when[j], () => {
            const n = faces[j],
              a = max(sq(dull[j]), light.w.mul(0.5).mul(inverseSqrt(d2))).toVar(),
              a2 = sq(a).toVar(),
              nl = max(dot(n, L), 0).toVar(),
              nv = max(dot(n, V), 0.05).toVar(),
              h = max(dot(n, normalize(L.add(V))), 0).toVar(),
              d = h.mul(h).mul(a2.sub(1)).add(1).toVar(),
              g = nl.mul(sqrt(nv.mul(nv).mul(a2.oneMinus()).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(a2.oneMinus()).add(a2))));
            shown[j].addAssign(gets.mul(a2).div(d.mul(d)).mul(0.5).div(max(g, 1e-4)).mul(nl));
          });
        });
      });
    });
    s.diffuse(all.mul(s.seen));
    mirrors.forEach((m, j) => {
      const add = () => m.add(min(shown[j], vec3(DAZZLE)).mul(s.seen));
      If(when[j], add);
    });
  },
  () => there().length > 0
);
