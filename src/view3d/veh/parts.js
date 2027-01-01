/* Every part of a model in its place: on the body, on a wheel, on an arm, or on what moves by itself */
import * as T from '../../../three.js';
import { sit } from '../rider.js';

export function assemble({ head, own, body, M0, mats, hub, bb, lampB, arms, spin, mv, hands, shiny }) {
  for (const p of head.parts) {
    const w = p.n === 'wf' ? 0 : p.n === 'wr' ? 1 : -1,
      mt = own[p.own] || mats[w === 1 && p.m === 'tyre' ? 'tyre2' : p.m] || mats.black,
      twin = p.n !== 'full' && p.n !== 'needle' && !p.once,
      put = (g, flip) => {
        const m = new T.Mesh(p.g, mt);
        m.castShadow = !/glass|screen|gap/.test(p.m) && !(own[p.own] && mt.transparent);
        m.receiveShadow = true;
        m.name = p.m;
        if (flip) m.scale.z = -1;
        if (/glass|screen/.test(p.m)) m.renderOrder = 3;
        g.add(m);
        return m;
      };
    if (p.n === 'needle') put(hands.groups[p.needle]);
    else if (w < 0) {
      const G = p.arm !== undefined ? arms[p.arm] : mv[p.n] || body,
        put2 = f => {
          const q = put(G, f);
          if (mv[p.n]) q.position.set(-M0[p.n][0], -M0[p.n][1], 0);
        };
      if (mt === mats.mirror && G === body) shiny.push({ g: p.g, twin });
      else {
        put2();
        if (twin) put2(true);
      }
      if (!/skin|helmet|cloth|flesh/.test(p.m)) bb.union(p.g.boundingBox);
      const q = p.g.boundingBox,
        cz = twin ? (q.min.z + q.max.z) / 2 : 0,
        c = new T.Vector3((q.min.x + q.max.x) / 2, (q.min.y + q.max.y) / 2, cz);
      if (/^(led|bulb)$/.test(p.m) && q.max.x > 0) {
        c.setX(q.max.x);
        if (p.n === 'pop') {
          const s = Math.sin(mv.pop.userData.a),
            o = Math.cos(mv.pop.userData.a),
            X = c.x - M0.pop[0],
            Y = c.y - M0.pop[1];
          c.set(M0.pop[0] + X * o - Y * s, M0.pop[1] + X * s + Y * o, cz);
        }
        lampB.f.push([p.m === 'bulb' ? 2 : 1, c]);
      } else if (/^(ledr|tail|stop)$/.test(p.m) && q.min.x < 0) lampB.r.push([p.m === 'stop' ? 1 : 2, c.setX(q.min.x)]);
    } else if (M0.z && M0.z[w])
      for (const s of p.side ? [p.side] : [1, -1]) {
        let h = spin[w].find(q => q.userData.s === s);
        if (!h) {
          h = new T.Group();
          h.userData.s = s;
          h.position.z = s * M0.z[w];
          hub[w].add(h);
          spin[w].push(h);
        }
        put(h, s < 0 && !p.side);
      }
    else {
      let h = spin[w][0];
      if (!h) {
        h = new T.Group();
        hub[w].add(h);
        spin[w].push(h);
      }
      put(h);
    }
  }
}

export function space({ head, body, M0, R, mats, hub, bb }) {
  /* the space it takes up, wheels and both sides included (bb knows only one side) */
  const wide = Math.max(-bb.min.z, bb.max.z),
    box = new T.Box3(
      new T.Vector3(Math.min(bb.min.x, ...hub.map((p, i) => p.position.x - R[i])), 0, -wide),
      new T.Vector3(Math.max(bb.max.x, ...hub.map((p, i) => p.position.x + R[i])), Math.max(bb.max.y, M0.top || 0), wide)
    );
  const man = head.figure ? sit(head.figure, M0, mats) : null;
  if (man) {
    body.add(man.group);
    man.along();
    const p = man.pos;
    for (let i = 0; i < p.length; i += 3) {
      box.min.x = Math.min(box.min.x, p[i]);
      box.max.y = Math.max(box.max.y, p[i + 1]);
      box.max.z = Math.max(box.max.z, Math.abs(p[i + 2]));
    }
    box.min.z = -box.max.z;
    man.pose({ v: 0, on: false }, 0, 0);
  }

  return { wide, box, man };
}
