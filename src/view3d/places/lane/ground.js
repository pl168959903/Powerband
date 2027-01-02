/* The road with its holes, patches and gravel, and the fields on both sides, all in one surface */
import * as T from '../../../../three.js';
import { If, abs, cameraPosition, clamp, cos, exp, float, floor, fract, length, max, mix, mod, normalize, select, sin, smoothstep, step, texture, vec2, vec3 } from '../../../../three.js';
import { extrude } from '../../kit/shapes.js';
import { Air, band, chance, mat, noise, paved, pool, relief, solid, spots, sq, under } from '../../../render/parts.js';
import { water } from '../../kit/standing.js';
import { DITCH, EVERY, GRAVEL, HALF, HOLE, HOLES, PATCH, PATCHES, up } from './plan.js';

/* the lists of plan.js for the shader, one thing in a column. Rows: the holes (the middle, from the middle of its stretch and of the road, half as long, half as wide), how deep they are, the patches */
function lists() {
  const n = HOLES.length,
    d = new Uint16Array(n * 3 * 4),
    put = (row, i, l) => l.forEach((x, k) => (d[(row * n + i) * 4 + k] = T.DataUtils.toHalfFloat(x))),
    box = (q, i, every) => (q ? [q.at - (i + 0.5) * every, q.z, q.long / 2, q.wide / 2] : [99, 99, 1, 1]);
  HOLES.forEach((q, i) => {
    put(0, i, box(q, i, HOLE));
    put(1, i, [q?.deep || 0]);
  });
  PATCHES.forEach((q, i) => put(2, i, box(q, i, PATCH)));
  const t = new T.DataTexture(d, n, 3, T.RGBAFormat, T.HalfFloatType);
  t.needsUpdate = true;
  const all = texture(t);
  return (row, i) => all.sample(vec2(i.add(0.5).div(n), (row + 0.5) / 3)).level(0);
}
const DEEPEST = Math.max(...HOLES.map(q => q?.deep || 0)),
  /* gravel is the picture of the stones in asphalt, so many times as large */
  COARSE = 3.4,
  EARTH = vec3(0.17, 0.142, 0.105);

let table = null;
const list = (row, i) => (table ||= lists())(row, i);
/* how much water stands at w when it rains, for what drives through it (wading.js): the holes are full */
export const deep = w => {
  const along = mod(w.x, EVERY).toVar(),
    i = floor(along.div(HOLE)).toVar(),
    hole = list(0, i).toVar(),
    far = length(vec2(along.sub(i.add(0.5).mul(HOLE)), w.y).sub(hole.xy).div(hole.zw));
  return max(water(w, w.y).mul(0.8), smoothstep(1.05, 0.75, far).mul(step(0.001, list(1, i).x)));
};

export function ground({ G, X }) {
  const of = list,
    [D0, D1, DEEP] = DITCH,
    sides = [3.9, 4.7, 9, 18, 30, 45, 70, 95, 110, 180, 420];
  const prof = [
    ...[...sides].reverse().map(z => [-z, up(-z)]),
    [-2.7, 0],
    [0, 0],
    [2.7, 0],
    [D0 - 0.12, 0.03],
    [D0, 0.03],
    [D0 + 0.01, DEEP],
    [D1 - 0.01, DEEP],
    [D1, 0.03],
    [D1 + 0.12, 0.03],
    ...sides.map(z => [z, up(z)])
  ];
  const look = ({ P, W, N, V, wx }) => {
    const z = W.z,
      w = vec2(wx, z).toVar(),
      al = vec3(0).toVar(),
      g = float(0).toVar(),
      oc = vec2(1).toVar(),
      far = length(P.sub(cameraPosition)).toVar(),
      wet = float(0).toVar(),
      deep = float(0).toVar(),
      green = vec3(0).toVar(),
      a = spots(w, 0.17, 0.17).toVar(),
      e = noise(vec2(w.x.mul(0.9).add(w.y.mul(0.5)), w.y.mul(0.8).sub(w.x.mul(0.3)))).toVar(),
      /* grass in tufts and blades, earth where it is thin */
      grass = mix(vec3(0.05, 0.073, 0.017), vec3(0.125, 0.115, 0.038), smoothstep(0.35, 0.7, a.g))
        .mul(a.b.mul(0.7).add(0.6))
        .mul(e.b.mul(0.9).add(e.r.mul(0.5)).add(0.25))
        .toVar();
    If(abs(z).lessThan(2.7), () => {
      const along = mod(wx, EVERY).toVar(),
        i = floor(along.div(HOLE)).toVar(),
        x = along.sub(i.add(0.5).mul(HOLE)).toVar(),
        hole = of(0, i).toVar(),
        most = of(1, i).x.toVar(),
        j = floor(along.div(PATCH)).toVar(),
        patch = of(2, j).toVar();
      /* how far into the hole a spot is that lies o beside this one: 1 at its rim, 0 in its middle */
      const rim = o => {
          const p = vec2(x.add(o.x), z.add(o.y)).sub(hole.xy).toVar();
          return length(p.div(hole.zw)).add(sin(p.x.mul(9).add(p.y.mul(6)).add(i)).mul(0.1)).add(sin(p.y.mul(17).sub(p.x.mul(5))).mul(0.06));
        },
        downAt = o => smoothstep(1.03, 0.7, rim(o)).mul(most);
      const ragged = spots(w, 0.61, 0.61, 0.2).g.sub(0.5).add(e.g.sub(0.5).mul(0.5)).toVar(),
        loose = min2(along.sub(GRAVEL[0]), float(GRAVEL[1]).sub(along)).add(ragged.mul(1.6)).toVar(),
        edge = float(HALF).sub(abs(z)).add(ragged.mul(0.42)).toVar(),
        tracks = exp(sq(abs(z).sub(0.78).mul(2.7)).negate()).toVar(),
        here = rim(vec2(0)).toVar(),
        down = float(0).toVar(),
        open = float(1).toVar();
      If(loose.greaterThan(0), () => {
        const r = relief(w.div(COARSE), P, V, { holes: { deep: o => downAt(o.mul(COARSE)).div(COARSE), most: DEEPEST / COARSE } }),
          q = r.w.mul(COARSE).toVar(),
          s = noise(q.mul(0.37)).toVar(),
          tone = chance(floor(q.mul(23))).toVar();
        /* pale stones of several colours in earth, pressed flat where the wheels go */
        al.assign(mix(vec3(0.205, 0.192, 0.168), vec3(0.15, 0.135, 0.115), tone).mul(r.stone.g.mul(0.9).add(0.55)).mul(s.r.mul(0.5).add(0.72)));
        al.assign(mix(EARTH.mul(s.g.mul(0.7).add(0.6)), al, r.stone.r.mul(1.5).sub(tracks.mul(0.42)).add(s.b.mul(0.5)).sub(0.1).clamp(0, 1)));
        al.mulAssign(tracks.mul(0.16).add(0.94));
        N.assign(r.normal(tracks.mul(0.35)));
        down.assign(r.down.mul(COARSE));
        open.assign(r.low.mul(-0.6).add(1));
        g.assign(0.03);
      }).Else(() => {
        const t = paved(w, P, V, { lane: z, much: smoothstep(-0.02, 0.02, edge), holes: { deep: downAt, most: DEEPEST } }),
          s = noise(t.w.mul(0.9)).toVar();
        /* years in the sun: grey, and the stones stand out */
        al.assign(t.al.mul(vec3(1.5, 1.46, 1.38)).mul(a.g.mul(0.3).add(0.85)));
        g.assign(t.g.mul(0.6));
        /* where it breaks up: a net of cracks around every hole, and here and there without one */
        const net = spots(w, 1.9, 1.9, 0.11).toVar(),
          tired = max(smoothstep(2.6, 1.1, here), smoothstep(0.55, 0.66, spots(w, 0.06, 0.21, 0.4).b).mul(0.8)).toVar(),
          cracks = max(smoothstep(0.03, 0.006, abs(net.g.sub(0.5))), smoothstep(0.028, 0.006, abs(net.b.sub(0.47)))).mul(tired).mul(smoothstep(45, 12, far));
        al.mulAssign(cracks.mul(0.62).add(tired.mul(0.14)).oneMinus());
        /* a patch: newer, darker, with tar around it */
        const p = abs(vec2(along.sub(j.add(0.5).mul(PATCH)), z).sub(patch.xy)).sub(patch.zw).toVar(),
          n = max(p.x, p.y).add(s.b.sub(0.5).mul(0.07)).toVar(),
          on = smoothstep(0.015, -0.015, n).toVar();
        al.assign(mix(al, vec3(0.06, 0.059, 0.058).mul(t.al.y.mul(7).add(0.45)), on.mul(0.85)));
        al.mulAssign(band(n, 0, 0.07).mul(0.55).oneMinus());
        /* under it: stones and earth */
        al.assign(mix(al, EARTH.mul(s.r.mul(0.7).add(0.3)), smoothstep(1.0, 0.82, here).mul(step(0.001, most)).mul(0.85)));
        al.mulAssign(band(here, 1.02, 0.12).mul(step(0.001, most)).mul(0.6).oneMinus());
        const l = t.look();
        N.assign(l.normal);
        down.assign(t.down);
        open.assign(l.open);
        /* the end of the asphalt stands a little above the gravel */
        al.mulAssign(smoothstep(-0.07, 0, loose).mul(0.6).oneMinus());
      });
      al.mulAssign(exp(down.mul(-14)));
      /* its walls face inwards, and its floor is damp: so it is seen from far away, too */
      const there = step(0.001, most),
        wall = smoothstep(1.08, 0.95, here).mul(smoothstep(0.55, 0.75, here)).mul(there),
        off = vec2(x, z).sub(hole.xy);
      N.assign(normalize(N.sub(vec3(off.x, 0, off.y).div(max(length(off), 0.05)).mul(wall.mul(0.55)))));
      al.mulAssign(smoothstep(1.02, 0.8, here).mul(there).mul(0.62).oneMinus());
      /* dust and grit beside the tracks, then earth, then grass that creeps in from the side */
      al.assign(mix(al, EARTH.mul(e.r.mul(0.7).add(0.6)), smoothstep(0.55, 0.0, edge).mul(0.55).add(smoothstep(0.02, -0.02, edge).mul(0.4))));
      const grown = smoothstep(-0.05, -0.3, edge).toVar();
      al.assign(mix(al, grass, grown));
      N.assign(normalize(mix(N, normalize(vec3(a.r.sub(0.5).mul(0.6), 1, e.g.sub(0.5))), grown)));
      oc.assign(under(P));
      oc.x.mulAssign(open);
      If(Air.wet.greaterThan(0), () => {
        /* the holes are full of water */
        deep.assign(max(water(w, z).mul(0.8), smoothstep(0.98, 0.8, here).mul(step(0.001, most))).mul(grown.oneMinus()));
        al.mulAssign(mix(0.66, 0.42, deep));
        g.mulAssign(0.5);
        wet.assign(grown.oneMinus());
      });
    }).Else(() => {
      const d = abs(z).toVar(),
        channel = step(D0 - 0.13, z).mul(step(z, D1 + 0.13)).toVar(),
        /* fields of 75 m, low walls of earth between them: young rice, ripe rice, and some that are ploughed */
        side = step(0, z),
        plot = vec2(mod(floor(wx.div(75)), 40), side.add(floor(d.sub(4.7).div(42)).mul(2))).toVar(),
        kind = chance(plot.add(0.7)).toVar(),
        u = abs(fract(wx.div(75)).sub(0.5)).mul(75).toVar(),
        wall = max(smoothstep(37.0, 37.25, u), smoothstep(41.4, 41.7, mod(d.sub(4.7), 42))).toVar(),
        rows = smoothstep(0.5, 0.95, cos(mod(z, 0.3).mul(6.2832 / 0.3)).mul(0.5).add(0.5)).mul(smoothstep(40, 12, far)).toVar(),
        young = vec3(0.058, 0.098, 0.017),
        ripe = vec3(0.19, 0.145, 0.036),
        crop = mix(young, ripe, step(0.56, kind))
          .mul(a.g.mul(0.5).add(0.68))
          .mul(e.r.mul(0.5).add(0.6))
          .mul(rows.mul(0.5).add(0.72)),
        bare = EARTH.mul(0.72).mul(e.r.mul(0.7).add(0.55)).mul(rows.mul(0.35).add(0.75)),
        field = mix(crop, bare, step(0.82, kind)).toVar(),
        on = smoothstep(4.6, 4.9, d).mul(wall.oneMinus()).mul(select(z.lessThan(0), smoothstep(30.5, 29.5, d), smoothstep(96, 94, d)));
      al.assign(mix(grass, field, on));
      const stone = vec3(0.25, 0.243, 0.225)
        .mul(a.g.mul(0.5).add(0.62))
        .mul(band(mod(wx, 2), 1, 0.014).mul(0.6).oneMinus())
        .mul(mix(0.3, 1, smoothstep(DEEP, 0.02, W.y)));
      al.assign(mix(al, stone, channel));
      N.assign(normalize(N.add(vec3(a.r.sub(0.5).mul(0.6).add(e.g.sub(0.5)), 0, a.b.sub(0.5).mul(0.6).add(e.b.sub(0.5))).mul(channel.oneMinus()).mul(0.9))));
      oc.x.assign(mix(0.85, clamp(W.y.sub(DEEP).mul(1.4), 0, 1).mul(0.6).add(0.35), channel));
      green.assign(al.mul(channel.oneMinus()).mul(0.8));
    });
    return { color: al, normal: N, gloss: g, open: oc.x, seen: oc.y, through: green, film: pool(P, V, deep, wet) };
  };
  G.add(solid(extrude(prof, -X, X), mat(look, { kind: 'leaf' })));
}
const min2 = (a, b) => select(a.lessThan(b), a, b);
