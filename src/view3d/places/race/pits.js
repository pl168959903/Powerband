/* The pit building */
import { abs, dot, exp, float, floor, fract, length, max, min, mix, mod, normalize, pow, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { extrude } from '../../kit/shapes.js';
import { skyAt } from '../../render/lights/dome.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { band, chance } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { by, size } from './shapes.js';
import { TEAMS } from './teams.js';

/* ---------- the pit building ----------
   list: [x, 0, 0, 0, long, 1, 1, number of its first garage]. SHELL: from the back of the roof over the road down to the back wall of the garages, which are real rooms, BAY wide */
export const BAY = 16,
  SHELL = [
    [-45, 13.4],
    [-21.6, 14.7],
    [-21.4, 14.0],
    [-28.6, 13.0],
    [-28.6, 9.4],
    [-24.6, 9.4],
    [-24.6, 8.8],
    [-27.8, 8.8],
    [-27.8, 5.1],
    [-23.8, 5.1],
    [-23.8, 4.3],
    [-27, 4.3],
    [-27, 3.7],
    [-39, 3.7],
    [-39, 0]
  ];
export const pits = (list, cover) =>
  many(
    extrude(SHELL, 0, 1),
    mat(
      ({ W, N, V, k, uv }) => {
        const x = uv.x.mul(size.x).toVar(),
          y = W.y,
          up = step(0.5, N.y),
          down = step(N.y, -0.5).toVar(),
          front = step(0.5, N.z).toVar(),
          team = floor(x.div(BAY))
            .add(floor(k.add(0.5)))
            .toVar(),
          hue = by(
            mod(team, 8),
            TEAMS.map(q => vec3(...q))
          ),
          a = noise(vec2(x.mul(0.11), y.mul(0.3).add(W.z.mul(0.2)))).toVar(),
          deep = step(W.z, -27.02).mul(step(y, 3.75)).toVar();
        const al = mix(vec3(0.56, 0.565, 0.56), vec3(0.3, 0.305, 0.31), up)
          .mul(a.g.mul(0.16).add(0.88))
          .toVar();
        al.mulAssign(band(mod(x, 2), 1, 0.02).mul(0.35).mul(max(front, down)).oneMinus());
        al.mulAssign(band(mod(W.z, 1.2), 0.6, 0.02).mul(0.3).mul(down).oneMinus());
        /* the back wall of a garage: the colour of the team, white above, cupboards */
        const box = step(
            y,
            chance(vec2(floor(x.div(1.6)), team))
              .mul(0.9)
              .add(0.85)
          ),
          wall = mix(
            mix(vec3(0.6, 0.61, 0.61), hue.mul(0.8), step(y, 2.75).mul(step(1.0, y))),
            mix(vec3(0.1, 0.105, 0.11), hue.mul(0.55), step(0.5, fract(x.div(3.2)))),
            box
          ).mul(band(mod(x, 1.6), 0.8, 0.02).mul(0.5).oneMinus());
        al.assign(mix(al, wall, deep.mul(front)));
        const c = vec3(0).toVar(),
          dim = mix(1, 0.48, smoothstep(0, 90, Mood.street)).toVar();
        /* lamps under the ceilings: bright lines in the garages, small ones below the roof and the floors */
        const line = band(mod(W.z, 3), 1.5, 0.22).mul(step(abs(mod(x, BAY).sub(BAY / 2)), 6.4));
        c.addAssign(vec3(1, 0.98, 0.94).mul(line).mul(deep).mul(down).mul(3.4).mul(dim));
        const spot = smoothstep(0.16, 0.12, length(vec2(mod(x, 4).sub(2), mod(W.z.add(25.6), 2.4).sub(1.2))));
        c.addAssign(
          vec3(1, 0.84, 0.62)
            .mul(spot)
            .mul(down)
            .mul(deep.oneMinus())
            .mul(max(Mood.town, smoothstep(0, 60, Mood.street)))
            .mul(3)
        );
        /* the lounges: glass from floor to ceiling, a warm room behind it */
        const glass = front.mul(step(W.z, -27.7)).mul(step(5, y)).toVar(),
          foot = select(y.lessThan(9), float(5.1), float(9.4)).toVar(),
          ceil = select(y.lessThan(9), float(3.7), float(3.6)).toVar(),
          h = y.sub(foot).toVar(),
          D = V.negate(),
          into = max(0.03, dot(D, N).negate()).toVar(),
          al2 = D.x.toVar(),
          ROOM = 16,
          rx = mod(x, ROOM).toVar(),
          tb = float(8).div(into),
          ts = select(al2.greaterThan(0), float(ROOM).sub(rx), rx).div(max(abs(al2), 0.001)),
          tu = select(D.y.greaterThan(0), ceil.sub(h), h)
            .div(max(abs(D.y), 0.001))
            .toVar(),
          t = min(tb, min(ts, tu)).toVar(),
          hx = rx.add(al2.mul(t)).toVar(),
          hy = h.add(D.y.mul(t)).toVar(),
          hz = into.mul(t).toVar(),
          flat = step(tu, t.add(0.001)).toVar(),
          top = flat.mul(step(0, D.y)).toVar(),
          id = floor(x.div(ROOM)).add(foot).toVar();
        const lamp = smoothstep(0.42, 0.3, length(vec2(mod(hx, 2.6).sub(1.3), mod(hz, 2.2).sub(1.1))))
            .mul(4)
            .add(0.55),
          wood = mix(vec3(0.62, 0.46, 0.3), vec3(0.55, 0.54, 0.52), step(0.5, chance(vec2(id, 2.3)))),
          folk = smoothstep(
            0.3,
            0.22,
            length(
              vec2(
                mod(hx, 1.3).sub(0.65),
                hy
                  .sub(
                    chance(vec2(floor(hx.div(1.3)), id))
                      .mul(0.25)
                      .add(1.3)
                  )
                  .mul(0.8)
              )
            )
          )
            .add(step(abs(mod(hx, 1.3).sub(0.65)), 0.26).mul(step(hy, 1.3)))
            .min(1)
            .mul(step(chance(vec2(floor(hx.div(1.3)), id.add(7))), 0.6))
            .mul(flat.oneMinus()),
          room = mix(mix(wood.mul(hy.div(ceil).mul(0.4).add(0.35)).mul(folk.mul(0.75).oneMinus()), wood.mul(0.3), flat), vec3(lamp.mul(0.8)), top).mul(
            exp(hz.mul(-0.05))
          );
        const fr = pow(max(0, dot(N, V)).oneMinus(), 4),
          sky = skyAt(normalize(vec3(V.x.negate(), abs(V.y).add(0.06), V.z.negate()).add(N.mul(1.2))))
            .mul(fr.mul(0.6).add(0.2))
            .mul(0.8),
          lights = room.mul(mix(0.34, 0.52, max(Mood.town, smoothstep(0, 90, Mood.street)))),
          frame = max(band(mod(x, 2), 1, 0.07), max(smoothstep(0.12, 0.1, h), smoothstep(ceil.sub(0.14), ceil.sub(0.12), h)));
        c.assign(mix(c, sky.add(lights.mul(fr.oneMinus())), glass.mul(frame.oneMinus())));
        return cover({ W, N }, { color: al.mul(mix(1, frame.mul(0.55), glass)), gloss: 0.15, open: mix(1, 0.8, down), glow: c });
      },
      { inst: 1, casts: 1 }
    ),
    list
  );
