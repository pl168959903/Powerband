/* What is there, or is not, only for the picture from the driver's seat */
import * as T from '../../../three.js';
import { BODIES } from '../render/screen/index.js';
import { C } from '../render/tools/nodes.js';
import { M } from './materials.js';

export function lined({ role, body, mats }) {
  /* the shell seen from inside: roof lining, pillars and doors, only for the driver's view */
  for (const m of [mats.glass, ...role('glass')]) {
    m.userData.surface = BODIES[2];
    m.transparent = true;
  }
  const lining = M({ color: C('#3a3b3e'), roughness: 0.95, side: T.BackSide }),
    inner = [];
  for (const m of [...body.children])
    if (/^(paint\d?|gloss|black|carbon|chrome|grey|alu|gap|body)$/.test(m.name)) {
      const q = new T.Mesh(m.geometry, lining);
      q.scale.copy(m.scale);
      q.visible = false;
      q.name = 'lining';
      body.add(q);
      inner.push(q);
    }
  mats.lining = lining;

  return { inner };
}

export function seat({ head, M0 }) {
  /* where the picture is taken from in the driver's seat.  On a sports bike the head is right above the instruments, which would put them out of sight, so there it moves back */
  let eye = M0.eye ? [...M0.eye] : null;
  const face = head.parts.find(p => p.m === 'dash');
  if (eye && M0.bike) {
    eye[0] -= 0.1;
    eye[1] -= 0.1;
    if (face) {
      const a = face.g.boundingBox;
      eye[0] = Math.min(eye[0], (a.min.x + a.max.x) / 2 - Math.max(0.3, eye[1] - (a.min.y + a.max.y) / 2));
    }
    if (M0.hand) eye[0] = Math.min(eye[0], M0.hand[0] - 0.42 * (eye[1] - M0.hand[1]));
    else if (M0.bars) eye[0] = Math.min(eye[0], M0.bars[0] - 0.74 * (eye[1] - M0.bars[1])); /* far enough back to have both hands in view */
  }

  return { eye, face };
}

export function ownHead({ body, M0, eye }) {
  /* the rider's own head must not stand in their view: those faces are left out while the picture is taken from there */
  const heads = [];
  if (M0.bike && M0.eye)
    for (const q of body.children) {
      const g = q.geometry;
      if (!g) continue;
      const ud = g.userData || (g.userData = {});
      if (!ud.all) {
        const ix = g.index.array,
          P = g.attributes.position.array,
          E = M0.eye,
          keep = [];
        for (let i = 0; i < ix.length; i += 3) {
          const a = ix[i] * 3,
            b = ix[i + 1] * 3,
            c = ix[i + 2] * 3,
            x = (P[a] + P[b] + P[c]) / 3 - E[0] + 0.07,
            y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - E[1],
            z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - E[2];
          if (
            x * x + y * y + z * z > 0.0441 &&
            ((x - 0.17) / 0.19) ** 4 + (y / 0.18) ** 4 + (z / 0.155) ** 4 > 1 &&
            (P[a] - eye[0]) ** 2 + (P[a + 1] - eye[1]) ** 2 + (P[a + 2] - eye[2]) ** 2 > 0.04
          )
            keep.push(ix[i], ix[i + 1], ix[i + 2]);
        }
        ud.all = g.index;
        ud.own = keep.length === ix.length ? g.index : new T.BufferAttribute(new ix.constructor(keep), 1);
      }
      g.setIndex(ud.all);
      if (ud.own !== ud.all) heads.push(g);
    }

  return { heads };
}
