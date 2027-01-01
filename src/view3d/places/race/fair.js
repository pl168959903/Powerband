/* Behind the stands: tents, lorries, a big wheel, and people everywhere */
import * as T from '../../../../three.js';
import { boxG, join } from '../../kit/shapes.js';
import { LOOP, hash, round } from '../../math.js';
import { many } from '../../render/matter/placing.js';
import { one } from './people.js';
import { BANKS, ROOFS } from './plan.js';
import { bar, curved, flags } from './shapes.js';
import { K, cover } from './stuff.js';
import { said } from './words.js';

export function fair({ bank, persons, G, flagged, post, canvas, box, C }) {
  /* tents, lorries, a big wheel; people everywhere */
  const tent = (() => {
    const l = [],
      a = 4;
    for (const x of [-a, a]) for (const z of [-a, a]) l.push(boxG(0.12, 2.8, 0.12, x, 1.4, z));
    return join([
      ...l,
      curved(4, 4, (u, v) => {
        const x = u * 2 - 1,
          z = v * 2 - 1,
          r = Math.max(Math.abs(x), Math.abs(z));
        return [x * (a + 0.15), 2.7 + 3.4 * (1 - r) ** 1.7, z * (a + 0.15)];
      })
    ]);
  })();
  const TENTS = [
    ...Array.from({ length: 11 }, (_, i) => [2008 + 8.4 * i, 27]),
    ...Array.from({ length: 7 }, (_, i) => [2158 + 8.4 * i, 27]),
    ...Array.from({ length: 24 }, (_, i) => [2090 + 8.4 * i, -26]),
    ...Array.from({ length: 5 }, (_, i) => [745 + 8.4 * i, 31]),
    ...Array.from({ length: 5 }, (_, i) => [2690 + 8.4 * i, 26])
  ].filter(([x]) => Math.abs(x - 2130) > 14 && Math.abs(x - 2190) > 8);
  G.add(
    many(
      tent,
      canvas,
      TENTS.map(([x, z]) => [x, 0, z, 0, 1, 1, 1, K.cloth])
    )
  );
  C.push(...TENTS.filter((q, i) => i % 3).map(([x, z]) => box(x, 0, z + Math.sign(z) * 3.9, 8, 2.75, 0.06, K.cloth)));
  for (let i = 0; i < 34; i++) {
    const h = d => hash(i * 5.1 + d),
      x = 172 + i * 7 - (i > 16 ? 119 : 0),
      z = i > 16 ? -78 : -52,
      k = K.team + Math.floor(h(0.1) * 8);
    if (h(0.2) < 0.15) continue;
    C.push(
      box(x, 0.95, z, 2.55, 3.05, 13.4, h(0.4) > 0.4 ? k : K.white),
      box(x, 0.3, z - 3.5, 2.4, 0.7, 4.2, K.dark),
      box(x, 0.4, z + 8.6, 2.5, 3.0, 2.3, k),
      box(x, 2.0, z + 9.8, 2.2, 0.95, 0.08, K.glass)
    );
  }
  {
    const r = 25,
      y = 29,
      l = [],
      n = 24,
      p = (a, q, z) => [q * Math.cos(a), y + q * Math.sin(a), z],
      cabins = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        b = ((i + 1) / n) * 6.2832;
      for (const z of [-1.1, 1.1]) l.push(bar(p(a, r, z), p(b, r, z), 0.22), bar(p(a, r - 2, z), p(b, r - 2, z), 0.12), bar([0, y, z * 0.6], p(a, r, z), 0.09));
      l.push(bar(p(a, r, -1.1), p(a, r, 1.1), 0.1));
      cabins.push([1250 + (r + 0.2) * Math.cos(a), y + (r + 0.2) * Math.sin(a) - 2.3, -145, 0, 1.9, 2.0, 2.0, K.team + (i % 8)]);
    }
    G.add(
      many(join([...l, boxG(1.6, 1.6, 4, 0, y, 0), ...[-1, 1].flatMap(z => [-1, 1].map(x => bar([0, y, z * 2.4], [x * 11, 0, z * 5.5], 0.75)))]), post, [
        [1250, 0, -145, 0, 1, 1, 1, K.bulbs]
      ])
    );
    C.push(...cabins);
  }
  G.add(
    many(
      new T.CylinderGeometry(0.03, 0.045, 9, 6).translate(0, 4.5, 0),
      post,
      [
        ...Array.from({ length: 9 }, (_, i) => [214, 0, 11 + 1.6 * i]),
        ...Array.from({ length: 12 }, (_, i) => [600 + 9 * i + (i > 5 ? 1330 : 0), 0, 12.6])
      ].map(([x, y, z], i) => {
        flagged.push([x, 7.4, z, 0, 2.3, 1.5, 1, i % 5 === 2 ? said('check') : (i * 7) % 24]);
        return [x, y, z, 0, 1, 1, 1, K.white];
      })
    )
  );

  G.add(flags(flagged, cover));
  /* people: on the banks, behind the walls, photographers, before the tents */
  {
    let n = 2000;
    for (const [a, b] of BANKS)
      for (let i = 0; i < (b - a) * 1.5; i++) {
        const x = a + 8 + (b - a - 16) * hash(n + 0.13),
          z = 15 + 15 * hash(n + 0.37);
        persons.push(one(x, bank(x - a, z, b - a) - (hash(n + 0.6) > 0.45 ? 0.62 : 0.02), z, hash(n + 0.8) > 0.9 ? 'glad' : 'visitor', n));
        n++;
      }
    for (let i = 0; i < 520; i++, n++) {
      const x = hash(n + 0.2) * LOOP,
        z = 10.2 + 3.0 * hash(n + 0.4);
      if (
        (x > 1100 && x < 1390 && hash(n) > 0.25) ||
        (!ROOFS.some(([a, b]) => Math.abs(round(LOOP)(x - (a + b) / 2)) < (b - a) / 2 + 40) && hash(n + 0.9) > 0.45)
      )
        continue;
      persons.push(one(x, 0, z, hash(n + 0.5) > 0.95 ? 'glad' : 'visitor', n));
    }
    for (let i = 0; i < 5; i++) for (const d of [-2.6, -1.1, 0.4, 1.9]) persons.push(one(600 * i + d + hash(i * 4 + d), 0, 9.75, 'photo', n++));
    for (const [x, z] of TENTS)
      for (let j = 0; j < 3; j++, n++) persons.push(one(x - 3 + 6 * hash(n + 0.1), 0, z - Math.sign(z) * (1 + 5 * hash(n + 0.3)), 'visitor', n));
  }
}
