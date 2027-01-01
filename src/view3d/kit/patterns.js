/* Patterns: noise, leaves and lettering from the pictures in textures.js, and what a road is made of. They give colour and gloss, and know nothing of light. */
import { If, abs, cameraPosition, exp, float, floor, fract, length, max, mix, mod, smoothstep, step, vec2, vec3, vec4 } from '../../../three.js';
import { LOOP } from '../math.js';
import { band, chance, sq } from '../nodes.js';
import { STONES, TREES } from '../textures.js';
import { U } from './state.js';

/* the pictures, and the lettering, whose colours are stored as they look. sign: k is the number of a sign, from cell() in textures.js; from: another picture divided in the same way.
   spots: the noise for something that goes along the road, w: metres along and across. The road closes on itself after LOOP metres, so the noise has to fit into that */
export const noise = p => U.nz.sample(p).toConst(),
  spots = (w, x, y = x, off = 0) => noise(w.mul(vec2(Math.round(x * LOOP) / LOOP, y)).add(off)),
  leaves = (uv, k) => U.tree.sample(vec2(uv.x.add(k).div(TREES), uv.y)).toConst();
export const sign = (k, uv, from = U.sign) => {
  const n = floor(k.add(0.5)).toVar(),
    x = mod(n, 32),
    y = mod(floor(n.div(32)), 16),
    w = mod(floor(n.div(512)), 32),
    h = floor(n.div(16384));
  return sq(from.sample(vec2(x.add(uv.x.mul(w)).div(32), y.add(uv.y.oneMinus().mul(h)).div(16).oneMinus())).rgb).toConst();
};

/* The stones in asphalt (textures.js): x how high, 0 .. 1, y how light, z, w how steeply they go up. More than one look at them: see matter/relief.js */
export const stones = w => U.stone.sample(w.div(STONES));
/* Cracks in it, every 25 m one across, and some along the lane. Most are filled with tar, the others stand open.  x, y: metres from the one across and from the one along; r: which kind that across is, on: whether there is one along. Only where one is close enough to see them */
export function cracks(w, row = float(0)) {
  const c = vec4(9, 9, 0, 0).toVar();
  If(length(vec3(w.x.sub(U.uS), 0, w.y).sub(cameraPosition)).lessThan(110), () => {
    const i = mod(floor(w.x.div(25)), LOOP / 25),
      r = chance(vec2(i, 5.1)).toVar(),
      x = mod(w.x, 25)
        .sub(r.mul(14).add(5))
        .sub(
          noise(vec2(i.mul(0.37), w.y.mul(0.045)))
            .g.sub(0.5)
            .mul(2.6)
        )
        .sub(
          noise(vec2(i.mul(0.11), w.y.mul(0.37)))
            .b.sub(0.5)
            .mul(0.28)
        ),
      y = w.y
        .sub(row.mul(3.65))
        .sub(spots(vec2(w.x, 0.31), 0.023, 1).g.sub(0.5).mul(3))
        .sub(spots(vec2(w.x, 0.77), 0.31, 1).b.sub(0.5).mul(0.16));
    c.assign(vec4(x, y, r, smoothstep(0.52, 0.6, spots(vec2(w.x, row.mul(0.13)), 0.009, 1).b)));
  });
  return c;
}
/* How deep an open crack is, metres, o metres beside the point at which c was taken */
const SEALED = 0.42;
export const CRACK = 0.014;
export const openCrack = (c, o) => smoothstep(0.0055, 0.0025, abs(c.x.add(o.x))).mul(step(c.z, SEALED)).mul(CRACK);

/* asphalt: stones, wear, polished wheel tracks, oil, skid marks, cracks, pieces that were laid anew. Gives colour and gloss, and flat: how much lies over the stones, so that they do not stand out.  lane: metres from the middle of the lane, row: which lane.  a: the stones there, c: the cracks, where they are known already */
export function asphalt(w, lane, row = float(0), a = stones(w).toConst(), c0 = cracks(w, row)) {
  const     s = spots(w, 0.43, 0.43),
    b = spots(w, 0.043, 0.19, 0.3),
    c = spots(w, 0.011, 0.06),
    d = spots(w, 0.37, 0.37),
    side = abs(lane).toVar(),
    tr = exp(sq(side.sub(0.82).mul(3.2)).negate()).toVar(),
    oil = exp(sq(lane.mul(2.6)).negate());
  const flat = float(0).toVar(),
    al = vec3(0.092, 0.089, 0.085)
      .mul(a.g.mul(0.62).add(s.r.mul(s.r).mul(0.62)).add(0.52))
      .mul(b.g.mul(0.44).add(0.78))
      .mul(c.b.mul(0.28).add(0.86))
      .toVar(),
    g = tr.mul(0.16).add(0.1).add(d.g.mul(0.06)).toVar();
  al.mulAssign(
    tr
      .mul(0.16)
      .add(oil.mul(0.2).mul(b.b.mul(0.5).add(0.5)))
      .oneMinus()
  );
  al.mulAssign(mix(1, 0.72, smoothstep(0.62, 0.68, c.g).mul(0.8)));
  /* a piece laid anew in every third stretch of 40 m: darker, finer, with tar around it */
  {
    const i = vec2(mod(floor(w.x.div(40)), LOOP / 40), row).toVar(),
      r = chance(i).toVar(),
      e = chance(i.add(1.3)).toVar(),
      q = abs(vec2(mod(w.x, 40).sub(e.mul(20).add(10)), lane.sub(e.sub(0.5).mul(0.5))))
        .sub(vec2(r.mul(7).sub(1), 1.25))
        .toVar(),
      n = max(q.x, q.y).add(d.b.sub(0.5).mul(0.03)).toVar(),
      on = step(0.66, r).toVar(),
      k = smoothstep(0.02, -0.02, n).mul(on);
    al.assign(mix(al, vec3(0.058, 0.057, 0.056).mul(a.g.mul(0.7).add(0.65)), k.mul(0.75)));
    const tar = band(n, 0, 0.07).mul(on);
    al.mulAssign(tar.mul(0.62).oneMinus());
    g.addAssign(tar.mul(0.16));
    flat.assign(tar.mul(0.9));
  }
  /* cracks, across and along, filled with tar or open */
  {
    const tar = band(c0.x, 0, 0.05)
      .mul(step(SEALED, c0.z))
      .add(band(c0.y, 0, 0.045).mul(c0.w))
      .min(1)
      .toVar();
    al.mulAssign(tar.mul(0.58).oneMinus());
    al.mulAssign(band(c0.x, 0, 0.008).mul(step(c0.z, SEALED)).mul(0.8).oneMinus());
    g.addAssign(tar.mul(0.15));
    flat.assign(max(flat, tar.mul(0.9)));
  }
  /* somebody braked: two black tracks that grow darker and end at once */
  {
    const i = vec2(mod(floor(w.x.div(75)), LOOP / 75), row.add(9.2)),
      r = chance(i).toVar(),
      t = mod(w.x, 75).sub(r.mul(30).add(5)).div(r.mul(18).add(9)).toVar(),
      k = smoothstep(0.13, 0.06, abs(side.sub(0.74)))
        .mul(smoothstep(0, 0.7, t))
        .mul(step(t, 1))
        .mul(step(0.45, r))
        .mul(fract(lane.mul(26)).sub(0.5).abs().mul(0.7).add(0.5))
        .mul(a.g.mul(0.5).add(0.6));
    al.mulAssign(k.min(1).mul(0.55).oneMinus());
  }
  return { al, g, flat };
}
/* paint on it: m how much of the point is paint, col its colour. It is as thick as a coin and lies on the stones: worn through where they stand out, with dirt at its edges */
export function paintLine({ al, g, flat }, m, col, w) {
  const s = spots(w, 0.43, 0.43).r,
    worn = spots(w, 0.047, 0.31, 0.17)
      .g.mul(0.75)
      .add(noise(w.mul(1.9)).r.mul(0.38))
      .toVar(),
    k = m
      .mul(smoothstep(0.22, 0.52, worn).mul(0.45).add(0.55))
      .mul(
        smoothstep(0.42, 0.16, s.mul(smoothstep(0.75, 0.35, worn)))
          .mul(0.55)
          .add(0.45)
      )
      .toVar();
  al.mulAssign(m.mul(m.oneMinus()).mul(1.4).oneMinus());
  al.assign(mix(al, col.mul(worn.mul(0.4).add(0.72)), k));
  g.assign(mix(g, 0.22, k));
  flat?.assign(max(flat, k.mul(0.55)));
}

/* Rain on the road. How much water stands at w, 0 a wet film .. 1 a puddle: in hollows, and in the ruts that wheels have pressed */
export const water = (w, lane) => {
  const a = spots(w, 0.013, 0.06).g,
    b = spots(w, 0.07, 0.29, 0.21).b,
    tr = exp(sq(abs(lane).sub(0.82).mul(3.2)).negate());
  return smoothstep(0.5, 0.69, a.mul(0.62).add(b.mul(0.38)).add(tr.mul(0.08)));
};
