/* The pits: their building, the tower of race control, what stands in the garages and behind them */
import { fronts, storeys } from '../../city.js';
import { Mood } from '../../kit/mood.js';
import { hash } from '../../math.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { many } from '../../render/matter/placing.js';
import { one } from './people.js';
import { BAY, pits } from './pits.js';
import { HOUSE } from './plan.js';
import { curved } from './shapes.js';
import { K, cover } from './stuff.js';
import { BRANDS } from './teams.js';
import { banner, facing, said } from './words.js';

export function paddock({ G, screens, printed, card, persons, flagged, post, box, C, O }) {
  /* the pit building, two halves with a stair between them, and the tower of race control */
  G.add(
    pits(
      HOUSE.map(([x, l, n]) => [x, 0, 0, 0, l, 1, 1, n]),
      cover
    )
  );
  const P = []; // cars under covers
  for (const [x0, l, n0] of HOUSE) {
    for (const x of [x0 + 0.2, x0 + l - 0.2]) C.push(box(x, 0, -34.6, 0.5, 13.2, 20.6, K.white));
    for (let i = 0; i <= l / BAY; i++) C.push(box(x0 + i * BAY, 0, -33, 0.3, 3.75, 12, K.panel), box(x0 + i * BAY, 5.1, -24.9, 0.12, 8.9, 0.22, K.white));
    for (let i = 0; i < l / 8; i++) C.push(box(x0 + 8 * i + (i % 2 ? 0 : 0.02), 0, -27.05, 0.8, 4.3, 0.5, i % 2 ? K.white : K.team + ((n0 + i / 2) % 8)));
    for (let i = 0; i < l / 2; i++)
      for (const [y, z] of [
        [5.1, -23.95],
        [9.4, -24.75]
      ])
        C.push(box(x0 + 2 * i + 1, y, z, 0.05, 1.06, 0.05, K.steel));
    for (const [y, z] of [
      [6.14, -23.95],
      [10.44, -24.75]
    ])
      for (let x = x0; x < x0 + l; x += 48) C.push(box(x + 24, y, z, 48, 0.06, 0.07, K.steel));
    for (let i = 0; i < l / BAY; i++) {
      const n = n0 + i,
        h = d => hash(n * 3.7 + d),
        x = x0 + BAY * i,
        k = K.team + (n % 8);
      printed.push([x + BAY / 2, 4.02, -23.76 - 3.2, 0, 4.8, 0.6, 1, said('team' + (n % 8))]);
      for (let j = 0; j < 4; j++) screens.push(banner(x + 2 + 4 * j, 4.7, -23.77, 3.0, 0.75, BRANDS[(n * 4 + j) % 8], -1));
      /* a door that is shut; tools, spare tyres, cars below their covers; a set of tyres outside, lamps on an arm */
      if (h(0.1) > 0.8) C.push(box(x + 4.2, 0, -27.12, 7.3, 3.72, 0.1, K.sheet));
      C.push(
        box(x + 3 + 9 * h(0.2), 0, -37.9, 3.4, 1.05, 0.8, k),
        box(x + 12, 0, -36.8 + h(0.3), 1.0, 1.35, 0.7, K.red),
        box(x + 8 + h(0.3), 0.0, -29.5, 0.7, 1.0, 1.1, h(0.31) > 0.5 ? K.red : K.dark)
      );
      for (let j = 0; j < 2; j++) if (h(0.4 + j) > 0.22) P.push([x + 4 + 8 * j, 0, -32.4, 0, 1, 1, 1, h(0.5 + j) > 0.5 ? k : [K.dark, K.blue, K.cloth][n % 3]]);
      for (let j = 0; j < 4; j++)
        for (let t = 0; t < 2; t++)
          if (h(0.6 + t) > 0.3) O.push([x + 1.2 + t * 12.6 + (j % 2) * 0.72, 0, -25.6 + (j >> 1) * 0.72, 0, 0.68, 1.28, 0.68, K.tyre]);
      if (h(0.7) > 0.15) C.push(box(x + 8, 3.0, -24.4, 0.12, 0.12, 5.2, K.steel), box(x + 8, 2.86, -22.1, 2.6, 0.1, 0.3, K.dark));
      /* the stand of each team at the pit wall */
      if (n % 2 === 0) {
        const s = x + 5;
        C.push(
          box(s, 0, -14, 5.6, 0.35, 2.0, K.dark),
          box(s, 2.62, -13.8, 6.0, 0.16, 2.4, k),
          box(s, 0.35, -13.0, 5.4, 1.0, 0.5, K.dark),
          ...[-2.7, 0, 2.7].map(d => box(s + d, 0.35, -14.75, 0.08, 2.3, 0.08, K.steel)),
          ...[-1.8, -0.6, 0.6, 1.8].map(d => box(s + d, 1.45, -13.05, 0.95, 0.55, 0.08, K.dark))
        );
        for (let j = 0; j < 4; j++) persons.push(one(s - 2 + 1.3 * j, 0.3, -14.1, 'crew', n * 9 + j));
      }
      for (let j = 0; j < 5; j++)
        if (h(1.3 + j * 0.7) > 0.35) persons.push(one(x + 2 + 12 * h(2.1 + j), 0, -22.4 - 4.6 * h(3.3 + j), 'crew', (n % 8) + 16 * j));
    }
    card.push([x0 + l - 0.5, 5.1, -24.3, Math.PI, l - 1, 1.8, 1, 32 * (n0 + 3) + 3], [x0 + l - 0.5, 9.4, -25.1, Math.PI, l - 1, 1.8, 1, 32 * (n0 + 5) + 3]);
    for (let i = 0; i < l / 24; i++)
      (flagged.push([x0 + 6 + 24 * i, 16.6, -23.2, 0, 2.4, 1.5, 1, i % 4 === 1 ? said('check') : i % 24]),
        C.push(box(x0 + 6 + 24 * i, 14.3, -23.2, 0.07, 3.9, 0.07, K.white)));
  }
  C.push(box(-136, 0, -35.5, 15.4, 16, 17, K.glass), box(-136, 16, -35.5, 16.4, 0.5, 18.5, K.white), box(-136, 0, -26.8, 1.2, 16, 0.6, K.white));
  printed.push(banner(-136, 14.2, -26.9, 12, 1.5, 'ring', -1), banner(-10, 15.7, -21.6, 26, 3.25, 'ring', -1));
  C.push(...[-22, -14, -6, 2].map(x => box(x, 14.4, -21.9, 0.12, 2.6, 0.12, K.steel)));
  /* covers over cars: low in front, high in the middle */
  const tarp = curved(11, 6, (u, v) => {
    const x = u * 4.7 - 2.35,
      top = 0.22 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.1)) ** 0.5 + 0.62 * Math.exp(-(((u - 0.46) / 0.2) ** 2)) + 0.1 * u,
      w = 0.99 * Math.min(1, 6 * Math.min(u, 1 - u) + 0.25) ** 0.4,
      a = Math.PI * v,
      s = q => Math.sign(q) * Math.abs(q) ** 0.55;
    return [x, Math.max(0, top * s(Math.sin(a)) * (u === 0 || u === 1 ? 0.5 : 1) + 0.02), -w * s(Math.cos(a))];
  });
  G.add(many(tarp, post, P));
  const HOMES = [
    [132, 0, -36, 0, 30, storeys(26, 0)[1], 17, 0],
    [930, 0, -82, 0, 74, storeys(23, 2)[1], 17, 2],
    [1004, 0, -88, 0, 40, storeys(34, 1)[1], 17, 1],
    [700, 0, -44, 0, 44, storeys(7, 4)[1], 14, 4],
    [1900, 0, -66, 0, 96, storeys(11, 9)[1], 30, 9],
    [2560 - 60, 0, -70, 0, 60, storeys(10, 8)[1], 18, 8]
  ];
  C.push(box(132, storeys(26, 0)[1], -36, 32, 0.5, 19, K.white), box(132, 0, -27.2, 0.8, 27.6, 0.5, K.red));
  screens.push(facing(116.6, 20, -32.4, 8.4, 4.2, 'order'), [132, 22.5, -27.35, 0, 8.4, 4.2, 1, said('lap')]);
  printed.push(banner(132, 27.8, -27.0, 20, 2.5, 'ring', -1));
  C.push(...[-6, 6].map(d => box(132 + d, 26, -27.3, 0.14, 2.4, 0.14, K.steel)));
  G.add(fronts(HOMES, { more: (al, N, P) => al.mul(Lamps.colour).mul(Mood.street).mul(1.1e-4) }));
}
