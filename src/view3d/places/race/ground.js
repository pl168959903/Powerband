/* The ground of the circuit, all in one surface from one fence to the other: the track, the lane and the apron of the pits, kerbs, gravel and grass */
import {
  If,
  abs,
  cameraPosition,
  float,
  floor,
  fract,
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
import { LOOP } from '../../math.js';
import { beyond } from '../../render/air/hot.js';
import { Air } from '../../render/inputs/air.js';
import { Clock } from '../../render/inputs/clock.js';
import { skyAt } from '../../render/lights/dome.js';
import { mat } from '../../render/matter/index.js';
import { paintLine, spots, water } from '../../render/matter/patterns.js';
import { solid } from '../../render/matter/placing.js';
import { relief } from '../../render/matter/relief.js';
import { pool } from '../../render/matter/wet.js';
import { shadeAt } from '../../render/shadows/bridge.js';
import { under } from '../../render/shadows/ground.js';
import { band, chance, sq } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { BAY } from './pits.js';
import { HOUSE, L, LANE, LINE, LINK, PITWALL, R, ROOFS, WALL, inside, some, span, up } from './plan.js';
import { GARAGE, bright } from './stuff.js';
import { TEAMS } from './teams.js';
import { said, says } from './words.js';

/* grass in three sizes, mown in stripes. close: 1 where one sees the blades */
export function grass(w, close) {
  const a = spots(w, 0.021, 0.021).toVar(),
    b = spots(w, 0.17, 0.17).toVar(),
    d = spots(vec2(w.x, w.y.add(w.x.mul(0.2))), 0.29, 0.37, 0.6).toVar(),
    e = noise(vec2(w.x.mul(0.9).add(w.y.mul(0.5)), w.y.mul(0.8).sub(w.x.mul(0.3)))).toVar();
  const al = mix(vec3(0.042, 0.082, 0.016), vec3(0.105, 0.118, 0.032), smoothstep(0.3, 0.8, a.g.mul(0.6).add(b.b.mul(0.4))))
    .mul(d.r.mul(0.4).add(0.62).add(b.g.mul(0.34)))
    .mul(mix(1, e.b.mul(1.0).add(e.r.mul(0.45)).add(0.3), close))
    .toVar();
  al.assign(mix(al, vec3(0.125, 0.092, 0.055).mul(e.r.mul(0.7).add(0.65)), smoothstep(0.74, 0.88, a.b.mul(0.7).add(d.b.mul(0.3))).mul(0.55)));
  return { al, d, bump: vec3(b.r.sub(0.5).mul(0.6).add(e.g.sub(0.5).mul(close)), 0, b.b.sub(0.5).mul(0.6).add(e.b.sub(0.5).mul(close))) };
}
/* The track: fine asphalt laid in strips, darker where everybody drives, with the rubber of years in thin streaks, and black tracks of those who braked. on: 1 where races are driven, stone: from relief() */
function tarmac(w, on, far, stone) {
  const [wx, z] = [w.x, w.y],
    a = noise(w.mul(1.9)).toVar(),
    s = spots(w, 0.57, 0.57).toVar(),
    b = spots(w, 0.043, 0.11, 0.3).toVar(),
    c = spots(w, 0.011, 0.03).toVar(),
    strip = z
      .sub(L)
      .div(14 / 3)
      .toVar(),
    id = floor(strip);
  const al = vec3(0.108, 0.106, 0.103)
      .mul(stone.g.mul(0.3).add(a.r.mul(0.25)).add(s.r.mul(s.r).mul(0.45)).add(0.58))
      .mul(b.g.mul(0.24).add(0.86))
      .mul(c.b.mul(0.26).add(0.86))
      .mul(chance(vec2(id, 3.3)).mul(0.12).add(0.93))
      .toVar(),
    g = b.b.mul(0.06).add(0.12).toVar();
  al.mulAssign(
    band(abs(fract(strip).sub(0.5)).mul(14 / 3), 14 / 6, 0.03)
      .mul(0.35)
      .oneMinus()
  );
  /* laid anew: every 250 m a different stretch, with a joint across */
  {
    const i = mod(floor(wx.div(250)), LOOP / 250);
    al.mulAssign(chance(vec2(i, 1.7)).mul(0.16).add(0.9));
    al.mulAssign(
      band(abs(mod(wx, 250).sub(125)), 125, 0.06)
        .mul(0.45)
        .oneMinus()
    );
  }
  const line = spots(vec2(wx, 0.37), 0.001, 1).g.sub(0.5).mul(4).sub(1.6).toVar(),
    off = z.sub(line).toVar(),
    core = sq(off.div(2.1)).negate().exp().toVar(),
    wide = sq(off.div(4.0)).negate().exp(),
    fine = spots(w, 0.0037, 0.83, 0.2)
      .g.mul(0.6)
      .add(spots(w, 0.0053, 1.9, 0.7).b.mul(0.4))
      .toVar(),
    thin = spots(w, 0.0073, 2.7, 0.6).b.toVar();
  const rub = core
    .mul(fine.mul(0.7).add(0.3))
    .add(wide.mul(smoothstep(0.45, 0.85, thin)).mul(0.24))
    .mul(on)
    .min(1)
    .toVar();
  al.mulAssign(rub.mul(0.6).oneMinus());
  g.addAssign(rub.mul(0.13));
  const flat = rub.mul(0.45).toVar(); // rubber and paint fill the gaps between the stones
  /* single tracks, in pairs as wide as a car: they swing a little, grow darker, and end */
  for (const [far1, long, seed, low] of [
    [60, 34, 2.1, 0.34],
    [100, 70, 6.4, 0.25],
    [150, 40, 11.7, 0.3]
  ]) {
    const i = mod(floor(wx.div(far1)), LOOP / far1).toVar(),
      r = chance(vec2(i, seed)).toVar(),
      q = chance(vec2(i, seed + 1.9)).toVar(),
      t = mod(wx, far1)
        .sub(r.mul(far1 - long))
        .div(q.mul(long * 0.6).add(long * 0.4))
        .toVar(),
      mid = q
        .sub(0.5)
        .mul(7.5)
        .sub(2.6)
        .add(sin(t.mul(q.mul(3).add(1)).add(r.mul(6))).mul(0.35)),
      x = abs(abs(z.sub(mid)).sub(0.78)).toVar(),
      k = smoothstep(0.17, 0.1, x)
        .mul(smoothstep(0, 0.55, t))
        .mul(step(t, 1))
        .mul(step(low, r))
        .mul(
          abs(fract(z.mul(17)).sub(0.5))
            .mul(0.6)
            .add(0.6)
        )
        .mul(a.r.mul(0.4).add(0.65));
    al.mulAssign(k.min(1).mul(on).mul(0.55).oneMinus());
    g.addAssign(k.mul(on).mul(0.05));
  }
  /* cracks filled with tar */
  If(far.lessThan(90), () => {
    const i = mod(floor(wx.div(50)), LOOP / 50),
      r = chance(vec2(i, 5.1)).toVar(),
      x = mod(wx, 50)
        .sub(r.mul(34).add(8))
        .sub(
          noise(vec2(i.mul(0.37), z.mul(0.045)))
            .g.sub(0.5)
            .mul(2.6)
        )
        .sub(
          noise(vec2(i.mul(0.11), z.mul(0.37)))
            .b.sub(0.5)
            .mul(0.3)
        );
    al.mulAssign(band(x, 0, 0.045).mul(step(0.55, r)).mul(0.5).oneMinus());
  });
  return { al, g, flat };
}

/* the paint on the kerbs and lines */
const white = vec3(0.66, 0.66, 0.65),
  red = vec3(0.5, 0.022, 0.018);
export function ground({ G, X }) {
  /* how far from the middle of the road that leaves to the left, or comes back: a quarter of a circle, then straight away. x: metres from LINK, z */
  const TURN = 70,
    away = (x, z) => {
      const u = float(100).sub(abs(x));
      return select(z.lessThan(-3 - TURN), abs(x).sub(100 - TURN), select(u.lessThan(0), float(-60), length(vec2(u, z.add(3 + TURN))).sub(TURN)));
    };
  const zs = [-420, -240, -140, -80, -60, -45, -39, -27, -20, -12, -10, -5, 0, 4, 9, 14, 26, 46, 80, 140, 240, 420];
  G.add(
    solid(
      extrude(
        zs.map(z => [z, up(z)]),
        -X,
        X
      ),
      mat(
        ({ P, W, N, V, wx: along }) => {
          const wx = mod(along, LOOP).toVar(),
            z = W.z.toVar(),
            w = vec2(wx, z).toVar(),
            far = length(P.sub(cameraPosition)).toVar(),
            close = smoothstep(40, 4, far).toVar(),
            al = vec3(0).toVar(),
            g = float(0).toVar(),
            oc = vec2(1).toVar(),
            wet = float(0).toVar(),
            deep = float(0).toVar(),
            green = vec3(0).toVar(),
            room = float(0).toVar();
          /* where there is asphalt: the track, the pits (px: metres from their middle, lane: the middle of their lane), the road that leaves, ways for people and vans */
          const px = abs(mod(wx.add(LOOP / 2), LOOP).sub(LOOP / 2)).toVar(),
            track = step(L, z).mul(step(z, R)).toVar(),
            lane = smoothstep(...LANE, px)
              .mul(9)
              .sub(18.5)
              .toVar(),
            ways = step(px, 700).mul(step(z, L)).toVar(),
            pit = max(
              step(px, 402)
                .mul(step(z, PITWALL + 0.1))
                .mul(step(-45, z)),
              step(abs(z.sub(lane)), 2.8).mul(step(px, LANE[1] + 20))
            )
              .mul(ways)
              .toVar(),
            isle = step(lane.add(2.8), z)
              .mul(step(px, LANE[1] - 20))
              .mul(ways)
              .mul(pit.oneMinus())
              .toVar();
          const lx = wx.sub(LINK).toVar(),
            d = away(lx, z).toVar(),
            link = step(abs(d), 6.6)
              .mul(step(abs(lx), 101))
              .mul(step(z, L))
              .toVar(),
            kerbIn = step(-7.9, d)
              .mul(step(d, -6.4))
              .mul(step(abs(lx), 92))
              .mul(step(-62, z))
              .mul(step(z, L + 0.2))
              .toVar(),
            kerbOut = step(R - 0.1, z)
              .mul(step(z, 5.3))
              .mul(span(wx, LINK + 70, LINK + 190))
              .toVar(),
            kerb = max(kerbIn, kerbOut).toVar();
          const flat = max(
              step(R, z)
                .mul(step(z, WALL))
                .mul(
                  some(wx, [
                    [-262, 420],
                    [860, 1100],
                    [2220, 2420]
                  ])
                ),
              max(step(WALL, z).mul(step(z, 13.4)), step(z, -45).mul(step(-125, z)).mul(step(px, 420)))
            ).toVar(),
            stones = step(R, z)
              .mul(step(z, WALL))
              .mul(span(wx, LINK + 70, LINK + 215))
              .mul(kerb.oneMinus())
              .add(step(abs(lx), 60).mul(step(z, -9.9)).mul(step(6.6, d)).mul(step(-34, z)))
              .toVar();
          If(max(max(track, pit), max(max(link, isle), max(flat, kerb))).greaterThan(0.5), () => {
            /* between the stones, and what of them is seen there. Kerbs are smooth */
            const r = relief(w, P, V, { much: kerb.oneMinus() });
            w.assign(r.w);
            z.assign(w.y);
            wx.assign(w.x);
            const top = tarmac(w, track, far, r.stone),
              only = float(track).toVar();
            al.assign(top.al);
            g.assign(top.g);
            /* the pits: darker and smoother, with the spilt oil of every stop; the paddock paler */
            const oil = spots(w, 0.11, 0.13).g;
            al.assign(mix(al, al.mul(0.72).mul(smoothstep(0.55, 0.8, oil).mul(0.4).oneMinus()), pit));
            al.assign(mix(al, al.mul(1.35).add(0.02), max(flat, isle)));
            g.addAssign(pit.mul(0.06));
            paintLine(
              top,
              band(z, R - 0.13, 0.16)
                .add(band(z, L + 0.13, 0.16))
                .mul(mix(1, step(6.6, abs(d)).max(step(101, abs(lx))), step(z, -8))),
              white,
              w
            );
            al.assign(mix(al, top.al, only.max(step(L - 0.3, z).mul(step(z, R + 0.3)))));
            const paint = { al, g, flat: top.flat };
            /* the grid: a bar with two short legs for each, in two rows, the front one eight metres behind the line; the line itself of squares */
            If(px.lessThan(230), () => {
              const x = mod(wx.add(LOOP / 2), LOOP)
                .sub(LOOP / 2)
                .toVar();
              for (const [z0, x0] of [
                [0, 3],
                [-6.2, -5]
              ]) {
                const u = float(x0).sub(x).toVar(),
                  i = floor(u.add(1).div(16)).toVar(),
                  q = u.sub(i.mul(16)).toVar(),
                  lz = abs(z.sub(z0)).toVar(),
                  on = step(-0.5, i).mul(step(i, 11.5)).toVar();
                paintLine(
                  paint,
                  max(
                    band(q, 0.075, 0.15).mul(smoothstep(1.36, 1.34, lz)),
                    band(lz, 1.28, 0.15)
                      .mul(smoothstep(-0.01, 0.01, q))
                      .mul(smoothstep(1.21, 1.19, q))
                  ).mul(on),
                  white,
                  w
                );
                /* where they have spun their wheels: short and black behind the bar, then long and thin */ const t = q.negate().add(2.8).div(26).toVar(),
                  u2 = x
                    .sub(float(x0).sub(i.mul(16)))
                    .add(3.2)
                    .toVar(),
                  spin = smoothstep(0.2, 0.12, abs(lz.sub(0.8)))
                    .mul(smoothstep(0, 0.6, u2))
                    .mul(smoothstep(11.5, 3, u2))
                    .mul(on)
                    .mul(chance(vec2(i, z0)).mul(0.4).add(0.45));
                al.mulAssign(
                  spin
                    .mul(noise(w.mul(1.3)).r.mul(0.4).add(0.7))
                    .min(1)
                    .mul(0.62)
                    .oneMinus()
                );
              }
              const f = x.sub(LINE).toVar(),
                sqr = mod(floor(f.mul(2).add(20)).add(floor(z.mul(2).add(60))), 2);
              al.assign(
                mix(
                  al,
                  mix(vec3(0.035, 0.035, 0.036), white, sqr).mul(noise(w.mul(0.8)).g.mul(0.3).add(0.75)),
                  smoothstep(1.0, 0.985, abs(f))
                    .mul(step(L + 0.22, z))
                    .mul(step(z, R - 0.22))
                    .mul(0.92)
                )
              );
            });
            /* the pit lane: its edges, a box for every garage with the colour of the team, the line where the limit begins, and the island before the exit in green and white */
            If(max(pit, isle).greaterThan(0.5), () => {
              const m = z.sub(lane).toVar(),
                x = mod(wx.add(LOOP / 2), LOOP)
                  .sub(LOOP / 2)
                  .toVar(),
                house = some(
                  wx,
                  HOUSE.map(([a, l]) => [a, a + l])
                ).toVar(),
                n = floor(x.add(336).div(BAY)).toVar(),
                q = abs(mod(x.add(336), BAY).sub(BAY / 2)).toVar();
              paintLine(paint, max(band(m, 2.3, 0.14), band(m, -2.3, 0.14)).mul(pit), white, w);
              paintLine(paint, max(band(px, 396, 0.5), band(px, 394.8, 0.15)).mul(step(abs(m), 2.3)), mix(red, white, step(395.4, px)), w);
              const yellow = vec3(0.62, 0.4, 0.03),
                box = max(band(q, 6.2, 0.14).mul(step(-26.4, z)).mul(step(z, -21.6)), max(band(z, -21.6, 0.14), band(z, -26.4, 0.14)).mul(step(q, 6.27))).mul(
                  house
                );
              paintLine(paint, box, yellow, w);
              paintLine(
                paint,
                step(q, 2.7)
                  .mul(step(abs(z.add(24)), 0.1))
                  .add(step(abs(q.sub(2.4)), 0.08).mul(step(abs(z.add(24)), 1.1)))
                  .min(1)
                  .mul(house),
                white,
                w
              );
              al.assign(
                mix(
                  al,
                  mix(vec3(0.05, 0.2, 0.09), white, step(0.5, fract(wx.add(z.mul(1.2)).div(3)))).mul(noise(w.mul(0.6)).g.mul(0.4).add(0.6)),
                  isle
                    .mul(step(px, LANE[1] - 30))
                    .mul(step(402, px))
                    .mul(0.85)
                )
              );
              /* the garages: a smooth pale floor, with a dark mat below each car */
              room.assign(inside(W));
              al.assign(
                mix(
                  al,
                  mix(
                    vec3(0.4, 0.41, 0.42),
                    TEAMS.slice(0, -1)
                      .reduceRight((r, t, i) => select(mod(n, 8).lessThan(i + 0.5), vec3(...t), r), vec3(...TEAMS[7]))
                      .mul(0.6),
                    step(6.6, q)
                  ).mul(noise(w.mul(0.3)).g.mul(0.25).add(0.8)),
                  room
                )
              );
              g.assign(mix(g, 0.5, room));
            });
            /* big letters painted beside the track, to be read from the stands across */
            {
              const i = floor(wx.div(60)).toVar(),
                u = mod(wx, 60).sub(17).div(26).toVar(),
                v = z.sub(4.75).div(3.5).toVar(),
                on = step(0, u)
                  .mul(step(u, 1))
                  .mul(step(0, v))
                  .mul(step(v, 1))
                  .mul(
                    some(wx, [
                      [-262, 420],
                      [860, 1100],
                      [2220, 2420]
                    ])
                  ),
                n = mod(i, 4),
                t = says(
                  select(
                    n.lessThan(0.5),
                    float(said('korvant')),
                    select(n.lessThan(1.5), float(said('mirendo')), select(n.lessThan(2.5), float(said('varnolex')), float(said('tulvara'))))
                  ),
                  vec2(u, v)
                );
              al.assign(mix(al, t.mul(0.55).mul(noise(w.mul(0.7)).g.mul(0.35).add(0.68)), on.mul(0.9)));
            }
            /* the road that leaves: lines at its edges. Kerbs, red and white, black where they are driven over */
            paintLine(paint, band(abs(d), 6.25, 0.16).mul(link), white, w);
            {
              const at = select(
                  kerbOut.greaterThan(0.5),
                  wx,
                  select(
                    z.lessThan(-3 - TURN),
                    z,
                    lx
                      .sign()
                      .mul(60)
                      .mul(
                        abs(lx)
                          .sub(100)
                          .negate()
                          .div(z.add(3 + TURN))
                          .atan()
                      )
                  )
                ),
                up1 = select(kerbOut.greaterThan(0.5), z.sub(R).div(1.3), d.add(6.4).negate().div(1.5)).toVar(),
                worn = noise(w.mul(vec2(0.13, 0.9))).g;
              al.assign(
                mix(
                  al,
                  mix(red, white, step(0.5, fract(at.div(2.6))))
                    .mul(noise(w.mul(0.8)).g.mul(0.35).add(0.72))
                    .mul(
                      smoothstep(0.45, 0.8, worn)
                        .mul(smoothstep(0.9, 0.1, up1))
                        .mul(0.7)
                        .oneMinus()
                    ),
                  kerb
                )
              );
              g.assign(mix(g, 0.2, kerb));
            }
            /* dust and small stones where nobody drives, and against the walls */
            const side = min(abs(z.sub(WALL)), abs(z.sub(PITWALL)).add(step(402, px).mul(9))).toVar(),
              grit = noise(w.mul(0.71)).r;
            al.assign(mix(al, vec3(0.15, 0.132, 0.105).mul(noise(w.mul(0.5)).g.mul(0.6).add(0.6)), smoothstep(1.3, 0.1, side).mul(grit.mul(0.4).add(0.22))));
            al.mulAssign(smoothstep(0.12, 0, side).mul(0.4).oneMinus());
            N.assign(r.normal(max(top.flat, room)));
            oc.assign(under(P));
            oc.x.mulAssign(r.low.mul(top.flat.oneMinus()).mul(-0.45).add(1));
            If(Air.wet.greaterThan(0), () => {
              const dry = shadeAt(wx).mul(0.7).add(0.3).mul(room.oneMinus()).mul(step(z, 13.4));
              deep.assign(water(w, float(9)).mul(dry));
              al.mulAssign(mix(1, mix(0.62, 0.42, deep), dry));
              g.mulAssign(0.5);
              wet.assign(dry);
            });
          }).Else(() => {
            const t = grass(w, smoothstep(26, 4, far));
            al.assign(
              t.al.mul(
                step(0.5, fract(wx.div(12)))
                  .mul(smoothstep(60, 40, abs(z)))
                  .mul(0.16)
                  .add(0.92)
              )
            );
            const e = noise(w.mul(0.62)).r,
              edge = min(min(abs(z.sub(R)), abs(z.sub(L))), min(abs(z.sub(WALL)), abs(abs(d).sub(6.6)))).add(t.d.g.sub(0.5).mul(0.5));
            al.assign(mix(al, vec3(0.17, 0.16, 0.13).mul(e.mul(e).add(0.4)), smoothstep(0.4, 0.12, edge)));
            /* beds of gravel, raked */
            const rock = noise(w.mul(0.9)),
              bed = vec3(0.36, 0.32, 0.25)
                .mul(rock.r.mul(0.9).add(0.45))
                .mul(rock.b.mul(0.3).add(0.8))
                .mul(sin(z.mul(17)).mul(0.1).add(0.94));
            al.assign(mix(al, bed, stones));
            N.assign(normalize(N.add(t.bump.mul(stones.mul(0.6).oneMinus()))));
            oc.x.assign(t.d.g.mul(0.3).add(0.75));
            green.assign(al.mul(stones.oneMinus()));
          });
          const roof = float(0).toVar();
          for (const [a, b, z0] of ROOFS) roof.addAssign(span(wx, a, b, 2).mul(smoothstep(z0 - 5, z0 + 3, z)));
          oc.x.mulAssign(roof.mul(0.7).oneMinus());
          oc.x.mulAssign(room.mul(0.88).oneMinus());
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
              .mul(track)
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
            glow: al
              .mul(GARAGE)
              .mul(room)
              .mul(bright())
              .add(
                skyAt(normalize(vec3(V.x.negate(), 0.02, V.z.negate())))
                  .mul(0.8)
                  .mul(hot)
              ),
            film: pool(P, V, deep, wet)
          };
        },
        { kind: 'leaf' }
      )
    )
  );
}
