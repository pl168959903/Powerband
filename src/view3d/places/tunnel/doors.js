/* The ways out, the cabinets for emergencies and their signs */
import * as T from '../../../../three.js';
import { abs, float, mix, select, step, vec2, vec3 } from '../../../../three.js';
import { sign } from '../../kit/patterns.js';
import { every } from '../../kit/placing.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { cell } from '../../textures.js';
import { C, CALL, DOOR, H } from './plan.js';

export function doors({ G, cube }) {
  /* the ways out: a frame, a door with its bar, two lamps. On both sides, because the vehicle may be seen from either */
  const steel = mat(
    ({ k, uv }) => {
      const door = k.greaterThan(0.5),
        a = noise(uv.mul(vec2(0.3, 0.7))),
        bar = band(uv.y, 0.47, 0.035).mul(band(uv.x, 0.5, 0.8)),
        pane = step(abs(uv.x.sub(0.5)), 0.16).mul(step(abs(uv.y.sub(0.74)), 0.1)),
        al = select(
          door,
          mix(mix(vec3(0.05, 0.2, 0.12), vec3(0.5, 0.5, 0.48), bar), vec3(0.02, 0.03, 0.03), pane).mul(band(uv.x, 0.5, 0.008).mul(0.7).oneMinus()),
          vec3(0.34, 0.34, 0.33)
        ).mul(a.g.mul(0.35).add(0.75));
      return { color: al, gloss: select(door, float(0.35), float(0.3)), glow: select(door, vec3(0.02, 0.1, 0.05), vec3(0, 0, 0)).mul(uv.y) };
    },
    { inst: 1 }
  );
  const wallZ = s => C + s * (H - 0.02);
  G.add(
    many(
      cube,
      steel,
      every(
        DOOR[0],
        (i, x) =>
          [1, -1].flatMap(s => [
            [x, 1.93, wallZ(s), 0, 1.24, 2.06, 0.1, 1],
            [x - 0.68, 1.96, wallZ(s), 0, 0.12, 2.12, 0.24, 0],
            [x + 0.68, 1.96, wallZ(s), 0, 0.12, 2.12, 0.24, 0],
            [x, 3.04, wallZ(s), 0, 1.48, 0.1, 0.24, 0]
          ]),
        DOOR[1]
      )
    )
  );
  /* lit signs, and the cabinets: what they show is in textures.js. The arrows point to the nearest way out */
  const lamp = mat(
      ({ k, uv }) => {
        const t = sign(k, uv).toVar();
        return { color: t.mul(0.4), gloss: 0.3, glow: t.mul(1.35) };
      },
      { inst: 1 }
    ),
    plate = mat(
      ({ k, uv }) => {
        const t = sign(k, uv).toVar();
        return { color: t, gloss: 0.35, glow: t.mul(0.16) };
      },
      { inst: 1 }
    ),
    pl = new T.PlaneGeometry(1, 1),
    face = (s, x, y, a, b, n, out = 0.14) => [x, y, C + s * (H - out), s > 0 ? Math.PI : 0, a, b, 1, cell(n)];
  G.add(
    many(pl, lamp, [
      ...every(
        50,
        (i, x) =>
          (x - DOOR[1]) % DOOR[0]
            ? [1, -1].map(s =>
                face(s, x, 2.58, 1.2, 0.3, ((((DOOR[1] - x) % DOOR[0]) + 1.5 * DOOR[0]) % DOOR[0]) - DOOR[0] / 2 > 0 === s > 0 ? 'exitL' : 'exitR')
              )
            : null,
        10
      ),
      ...every(DOOR[0], (i, x) => [face(1, x, 3.36, 2.0, 0.5, 'exitR', 0.32), face(-1, x, 3.36, 2.0, 0.5, 'exitL', 0.32)], DOOR[1]),
      ...every(
        300,
        (i, x) => [
          [x, 5.34, 0.1, -Math.PI / 2, 0.72, 0.72, 1, cell('go')],
          [x, 5.34, -3.55, -Math.PI / 2, 0.72, 0.72, 1, cell('shut')]
        ],
        145
      )
    ])
  );
  G.add(
    many(
      pl,
      plate,
      every(CALL[0], (i, x) => [1, -1].flatMap(s => [face(s, x, 1.9, 0.62, 0.62, 'sos', 0.26), face(s, x + 0.95, 1.9, 0.62, 0.62, 'fire', 0.26)]), CALL[1])
    )
  );
  const box = mat(
    ({ k }) => ({
      color: select(k.lessThan(0.5), vec3(0.55, 0.2, 0.02), select(k.lessThan(1.5), vec3(0.4, 0.03, 0.02), vec3(0.03, 0.03, 0.032))),
      gloss: 0.35
    }),
    { inst: 1 }
  );
  G.add(
    many(cube, box, [
      ...every(
        CALL[0],
        (i, x) =>
          [1, -1].flatMap(s => [
            [x, 1.72, C + s * (H - 0.12), 0, 0.72, 1.1, 0.26, 0],
            [x + 0.95, 1.72, C + s * (H - 0.12), 0, 0.72, 1.1, 0.26, 1]
          ]),
        CALL[1]
      ),
      ...every(DOOR[0], (i, x) => [1, -1].map(s => [x, 3.36, C + s * (H - 0.16), 0, 2.08, 0.56, 0.3, 2]), DOOR[1]),
      ...every(
        300,
        (i, x) => [
          [x + 0.08, 5.34, 0.1, 0, 0.14, 0.8, 0.8, 2],
          [x + 0.08, 5.34, -3.55, 0, 0.14, 0.8, 0.8, 2],
          [x + 0.08, 6.1, 0.1, 0, 0.04, 0.8, 0.04, 2],
          [x + 0.08, 6.1, -3.55, 0, 0.04, 0.8, 0.04, 2]
        ],
        145
      )
    ])
  );
}
