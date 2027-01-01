/* The lights on the water: far lamps and their streaks */
import * as T from '../../../../three.js';
import { cameraPosition, cameraProjectionMatrix, cross, exp, float, floor, fract, fwidth, length, max, normalize, positionGeometry, pow, select, sin, smoothstep, step, varying, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { LOOP } from '../../math.js';
import { Air } from '../../render/inputs/air.js';
import { Clock } from '../../render/inputs/clock.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { GLOWS } from '../sea.js';
import { BEACON } from './isles.js';
import { FIRST, HOLD, LAMP, MID, PLANE, SEA, SPAN, STEP, TOP, TOWERS, TWICE, away, cable } from './plan.js';
import { BUOYS, SHIPS } from './ships.js';
import { mod1 } from './signs.js';

/* Points of light: never smaller than a pixel, but weaker instead, so that they do not flicker far away.  kind: 0 along the cables, 1 red, on the towers, for aeroplanes, 2 the lamps of ships, 3 the lighthouse, 4 and 5 red and green, on buoys, one after the other, 6 the street lamps, which a wet road mirrors by itself.  CORE: how large the light itself is. Its board turns to the camera and is just as wide as the light needs at its distance (wide; for a picture 300 pixels high, on higher ones the rest is cut), so that nearby it costs next to nothing */
const CORE = 0.07,
  TINY = 0.01;
export function sparks() {
  const list = [],
    out = (x, y, z, k) => list.push([x, y, z, 0, TINY, TINY, TINY, k]);
  for (let x = FIRST + STEP / 4; x < FIRST + LOOP; x += STEP / 2) {
    const u = mod1(x - FIRST),
      d = Math.min(Math.abs(mod1(x - HOLD + 750) - 750));
    if (d < 42 || u < 5 || Math.abs(u - SPAN) < 5 || u > TWICE - 5) continue;
    for (const s of [1, -1]) out(x % LOOP, cable(x) + 0.26, MID + s * (PLANE - MID - 0.52), 0);
  }
  for (const x of TOWERS)
    for (const s of [1, -1]) {
      const z = y => MID + s * (PLANE - MID + 3.1 * (1 - y / TOP));
      out(x + 2.4, TOP + 4.4, z(TOP + 3), 1);
      out(x - 2.4, TOP + 4.4, z(TOP + 3), 1);
      out(x - 3.6, 48, z(48) + s * 1.2, 1);
      out(x + 3.6, 48, z(48) + s * 1.2, 1);
    }
  for (const [x, z, turn, what, l, anchor] of SHIPS)
    if (anchor) {
      const c = Math.cos(turn),
        s = Math.sin(turn),
        at = (a, y) => out(x + a * l * c, SEA + y, z - a * l * s, 2);
      if (what === 'boat') at(-0.05, 10.5);
      else {
        at(0.44, 21);
        at(-0.36, what === 'box' ? 43 : 32);
        for (const a of [-0.2, 0, 0.2]) at(a, 17);
      }
    }
  for (const [x, z, k] of BUOYS) out(x, SEA + 6.4, z, k - 1);
  out(BEACON[0], BEACON[1] + 15, BEACON[2], 3);
  for (let x = LAMP.first; x < LOOP; x += LAMP.every) for (const s of [1, -1]) out(x, LAMP.high - 0.06, MID + s * 2.72, 6);
  const wide = base => max(CORE, length(base.sub(cameraPosition)).div(cameraProjectionMatrix.element(1).y.mul(150)).mul(0.85)).mul(3.6);
  let w;
  const px = uv => max(fwidth(uv.x), fwidth(uv.y)).mul(w),
    core = uv => max(CORE, px(uv).mul(0.85)),
    off = uv => length(uv.sub(0.5)).mul(w);
  /* from the middle of the board to its corners, square to the line of sight */
  const bend = ({ base }) => {
    w = varying(wide(base));
    const to = normalize(cameraPosition.sub(base)),
      side = normalize(vec3(to.z, 0, to.x.negate())),
      up = cross(to, side),
      q = positionGeometry;
    return side.mul(q.x).add(up.mul(q.y)).mul(wide(base));
  };
  const m = mat(
    ({ P, W, uv, k: k0 }) => {
      const k = floor(k0.add(0.5)),
        e = core(uv).toVar(),
        r = off(uv).div(e).toVar(),
        on = i => k.lessThan(i + 0.5),
        t = Clock.now,
        blink = smoothstep(0.12, 0.75, sin(t.mul(2.1).add(1)).mul(0.5).add(0.5)),
        flash = every1 => smoothstep(0.93, 0.96, fract(t.div(every1).add(W.z.mul(0.0013))));
      const col = select(
        on(0),
        vec3(0.66, 0.86, 1).mul(4),
        select(
          on(1),
          vec3(2.8, 0.1, 0.05).mul(blink),
          select(
            on(2),
            vec3(4.2, 3.6, 2.6),
            select(
              on(3),
              vec3(6, 5.6, 4.6).mul(flash(5)),
              select(
                on(4),
                vec3(4, 0.12, 0.06).mul(flash(4)),
                select(
                  on(5),
                  vec3(0.1, 3.4, 0.9).mul(flash(4)),
                  Lamps.colour
                    .mul(7)
                    .mul(smoothstep(0, 30, Mood.street))
                    .mul(step(0, cameraPosition.y))
                )
              )
            )
          )
        )
      );
      return {
        glow: col
          .mul(exp(r.mul(r).mul(-1.6)))
          .mul(pow(float(CORE).div(e), 0.5))
          .mul(select(on(5), Mood.town, float(1)))
          .mul(exp(length(P.sub(cameraPosition)).mul(Air.haze).mul(-0.8)))
          .mul(away(P).oneMinus())
      };
    },
    {
      kind: 'light',
      inst: 1,
      bend,
      nohaze: 1,
      side: T.DoubleSide,
      cut: ({ uv }) => off(uv).greaterThan(core(uv).mul(1.7)),
      set: { ...GLOWS, forceSinglePass: true }
    }
  );
  return many(new T.PlaneGeometry(1, 1), m, list);
}
