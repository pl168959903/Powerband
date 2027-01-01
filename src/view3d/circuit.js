/* What stands along a race track: stands and the people in them, boards, screens, flags, fences, the pit building, and the simple shapes all this is made of. Where it stands says the place (places/race.js). It also hands over `cover`, which changes a look (render/matter/matter.js) where a roof hangs above: cover({ W, N }, look). */
import * as T from '../../three.js';
import {
  Fn,
  abs,
  attribute,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  length,
  log2,
  max,
  min,
  mix,
  mod,
  normalize,
  pow,
  select,
  smoothstep,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4
} from '../../three.js';
import { Mood } from './kit/mood.js';
import { sign } from './kit/patterns.js';
import { extrude } from './kit/shapes.js';
import { hash } from './math.js';
import { crisp } from './render/detail/crisp.js';
import { Air } from './render/inputs/air.js';
import { skyAt } from './render/lights/dome.js';
import { mat } from './render/matter/index.js';
import { many } from './render/matter/placing.js';
import { flying, sheet } from './render/moving/cloth.js';
import { band, chance, sq } from './render/tools/nodes.js';
import { noise } from './render/tools/noise.js';
import { both } from './signs.js';

const c3 = (...a) => vec3(...a),
  size = varying(attribute('iS', 'vec4')),
  by = (n, l) => l.slice(0, -1).reduceRight((r, q, i) => select(n.lessThan(i + 0.5), q, r), l[l.length - 1]);

/* ---------- shapes ---------- */
/* a bar from p to q, w wide and h high */
export function bar(p, q, w, h = w) {
  const a = new T.Vector3(...p),
    b = new T.Vector3(...q),
    l = a.distanceTo(b);
  return new T.BoxGeometry(w, h, l).applyMatrix4(
    new T.Matrix4().lookAt(b, a, new T.Vector3(...(Math.abs(b.y - a.y) > l * 0.99 ? [1, 0, 0] : [0, 1, 0]))).setPosition(a.add(b).multiplyScalar(0.5))
  );
}
/* plates standing across the road, t thick from x on: each a convex outline [[z, y], …] */
export function plate(list, t, x = 0) {
  const P = [],
    N = [],
    Q = [],
    I = [],
    face = (l, n) => {
      const b = P.length / 3,
        [p, q, r] = l.map(v => new T.Vector3(...v)),
        turn =
          q
            .clone()
            .sub(p)
            .cross(r.clone().sub(p))
            .dot(new T.Vector3(...n)) < 0;
      for (const v of l) {
        P.push(...v);
        N.push(...n);
        Q.push(v[2], v[1]);
      }
      for (let i = 1; i < l.length - 1; i++) turn ? I.push(b, b + i + 1, b + i) : I.push(b, b + i, b + i + 1);
    };
  for (const l of list) {
    for (const [d, s] of [
      [0, -1],
      [t, 1]
    ])
      face(
        l.map(([z, y]) => [x + d, y, z]),
        [s, 0, 0]
      );
    const mz = l.reduce((a, q) => a + q[0], 0) / l.length,
      my = l.reduce((a, q) => a + q[1], 0) / l.length;
    l.forEach(([z, y], i) => {
      const [z1, y1] = l[(i + 1) % l.length],
        k = Math.hypot(z1 - z, y1 - y) || 1;
      let n = [0, (z1 - z) / k, -(y1 - y) / k];
      if (n[1] * ((y + y1) / 2 - my) + n[2] * ((z + z1) / 2 - mz) < 0) n = n.map(v => -v);
      face(
        [
          [x, y, z],
          [x + t, y, z],
          [x + t, y1, z1],
          [x, y1, z1]
        ],
        n
      );
    });
  }
  return shape(P, N, Q, I);
}
const shape = (P, N, Q, I) => {
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  if (N) o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  o.setIndex(I);
  if (!N) o.computeVertexNormals();
  return o;
};
/* a curved sheet of a by b pieces, f(u, v) = [x, y, z] with u and v from 0 to 1. It is seen from above when u goes along the road and v to the right */
export function curved(a, b, f) {
  const P = [],
    Q = [],
    I = [];
  for (let i = 0; i <= a; i++)
    for (let j = 0; j <= b; j++) {
      P.push(...f(i / a, j / b));
      Q.push(i / a, j / b);
      if (i && j) {
        const k = i * (b + 1) + j;
        I.push(k - b - 2, k - b - 1, k, k - b - 2, k, k - 1);
      }
    }
  return shape(P, null, Q, I);
}

/* ---------- a stand ----------
   steps(z, y, n, deep, rise): the floors of n rows as a cross-section, the lowest at y; behind a wall as high as a hand rail.  at: where the feet of row i are */
export const steps = ({ z, y, n, deep, rise, wall = 0.95 }) => [
  [z, y + wall],
  [z + 0.16, y + wall],
  [z + 0.16, y],
  ...Array.from({ length: n }, (_, i) => [
    [z + 0.16 + deep * i, y + rise * i],
    [z + 0.16 + deep * (i + 1), y + rise * i]
  ])
    .flat()
    .slice(1)
];
export const feet = ({ z, y, deep, rise }, i) => [y + rise * i, z + 0.16 + deep * (i + 0.52)];
/* the closed side of one: from the ground, or from low on, up to each floor */
export const flank = ({ z, y, n, deep, rise }, low = 0) =>
  Array.from({ length: n }, (_, i) => [
    [z + 0.16 + deep * i, low],
    [z + 0.16 + deep * (i + 1), low],
    [z + 0.16 + deep * (i + 1), y + rise * i + (i === n - 1 ? 0 : 0.02)],
    [z + 0.16 + deep * i, y + rise * i + 0.02]
  ]);

/* ---------- people ----------
   One picture, 16 by 2: above, people on their seats and two empty seats (each .56 by 1.12 m); below, people who stand (.9 by 1.8 m): 0-4 visitors, 5-6 marshals, 7-10 a crew, 11-12 photographers, 13-15 visitors with their arms up. What is painted in pure magenta takes the colour of a shirt, in pure cyan that of the seats */
export const STANDS = { visitor: [0, 5], marshal: [5, 2], crew: [7, 4], photo: [11, 2], glad: [13, 3] };
function people() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const g = c.getContext('2d');
  let q = 5;
  const r = () => hash(q++ * 0.917),
    SKIN = ['#d9a883', '#c98f69', '#a86f4b', '#6f4630', '#e2b694'],
    HAIR = ['#1d1713', '#2e2118', '#4a3322', '#8a6a42', '#15120f', '#6b6660'],
    LEGS = ['#24262b', '#33363d', '#3b3a36', '#565149', '#1b1d22', '#6e675a'],
    pick = l => l[Math.floor(r() * l.length)],
    key = v => `rgb(${v | 0},0,${v | 0})`,
    dark = (h, k) => {
      const n = parseInt(h.slice(1), 16);
      return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map(v => (v * k) | 0)})`;
    };
  /* a limb, thick at one end and thin at the other */
  const limb = (x0, y0, x1, y1, a, b, ink) => {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1,
      nx = -(y1 - y0) / l,
      ny = (x1 - x0) / l;
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x0 + nx * a, y0 + ny * a);
    g.lineTo(x1 + nx * b, y1 + ny * b);
    g.lineTo(x1 - nx * b, y1 - ny * b);
    g.lineTo(x0 - nx * a, y0 - ny * a);
    g.fill();
    g.beginPath();
    g.arc(x0, y0, a, 0, 7);
    g.arc(x1, y1, b, 0, 7);
    g.fill();
  };
  const head = (x, y, R, skin, what) => {
    const hair = pick(HAIR);
    g.fillStyle = dark(skin, 0.72);
    g.fillRect(x - R * 0.42, y + R * 0.5, R * 0.84, R * 1.1);
    if (what === 2) {
      g.fillStyle = hair;
      g.beginPath();
      g.ellipse(x, y + R * 0.35, R * 1.12, R * 1.45, 0, 0, 7);
      g.fill();
    }
    const f = g.createLinearGradient(x - R, 0, x + R, 0);
    f.addColorStop(0, dark(skin, 0.78));
    f.addColorStop(0.4, skin);
    f.addColorStop(1, dark(skin, 0.66));
    g.fillStyle = f;
    g.beginPath();
    g.ellipse(x, y, R * 0.8, R * 1.05, 0, 0, 7);
    g.fill();
    g.fillStyle = dark(skin, 0.5);
    g.fillRect(x - R * 0.5, y - R * 0.12, R * 0.34, R * 0.16);
    g.fillRect(x + R * 0.16, y - R * 0.12, R * 0.34, R * 0.16);
    g.fillRect(x - R * 0.22, y + R * 0.48, R * 0.44, R * 0.1);
    if (what === 1) {
      g.fillStyle = r() > 0.5 ? key(210) : '#22252b';
      g.beginPath();
      g.ellipse(x, y - R * 0.42, R * 0.92, R * 0.74, 0, Math.PI, 0);
      g.fill();
      g.fillRect(x - R * 0.95, y - R * 0.5, R * 1.9, R * 0.2);
    } else if (what === 3) {
      g.fillStyle = key(215);
      g.beginPath();
      g.ellipse(x, y - R * 0.08, R * 1.08, R * 1.22, 0, 0, 7);
      g.fill();
      g.fillStyle = '#101216';
      g.beginPath();
      g.ellipse(x, y - R * 0.02, R * 0.82, R * 0.4, 0, 0, 7);
      g.fill();
    } else {
      g.fillStyle = hair;
      g.beginPath();
      g.ellipse(x, y - R * 0.38, R * 0.9, R * 0.78, 0, Math.PI, 0);
      g.fill();
      g.fillRect(x - R * 0.88, y - R * 0.45, R * 0.24, R * 0.5);
      g.fillRect(x + R * 0.64, y - R * 0.45, R * 0.24, R * 0.5);
    }
    if (r() > 0.72 && what !== 3) {
      g.fillStyle = '#0c0d10';
      g.fillRect(x - R * 0.66, y - R * 0.2, R * 1.32, R * 0.28);
    }
  };
  /* a trunk, its light from above and the left */
  const trunk = (x, top, foot, a, b, ink) => {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x - a * 0.45, top);
    g.quadraticCurveTo(x - a, top + 2, x - a * 1.02, top + a * 0.5);
    g.lineTo(x - b, foot);
    g.lineTo(x + b, foot);
    g.lineTo(x + a * 1.02, top + a * 0.5);
    g.quadraticCurveTo(x + a, top + 2, x + a * 0.45, top);
    g.fill();
  };
  const tone = (x, a, y0, y1, v) => {
    const f = g.createLinearGradient(x - a, y0, x + a, y1);
    f.addColorStop(0, key(v));
    f.addColorStop(0.45, key(v * 0.86));
    f.addColorStop(1, key(v * 0.5));
    return f;
  };
  for (let i = 0; i < 16; i++) {
    // on their seats: 228 pixels are a metre, the lower edge is .22 m above the floor
    g.save();
    g.beginPath();
    g.rect(i * 128, 0, 128, 256);
    g.clip();
    const x = i * 128 + 64,
      f = g.createLinearGradient(0, 118, 0, 236);
    f.addColorStop(0, 'rgb(0,215,215)');
    f.addColorStop(0.7, 'rgb(0,150,150)');
    f.addColorStop(1, 'rgb(0,70,70)');
    g.fillStyle = f;
    g.beginPath();
    g.roundRect(x - 50, 120, 100, 92, 14);
    g.fill();
    g.fillStyle = 'rgb(0,235,235)';
    g.beginPath();
    g.roundRect(x - 48, 196, 96, 20, 9);
    g.fill();
    g.fillStyle = 'rgb(0,60,60)';
    g.fillRect(x - 44, 216, 88, 26);
    if (i < 14) {
      const skin = pick(SKIN),
        leg = pick(LEGS),
        lean = (r() - 0.5) * 12,
        top = 74 + r() * 12,
        a = 38 + r() * 9,
        v = 205 + r() * 45,
        up = i === 4 || i === 9,
        clap = i === 7,
        wave = i === 11,
        hx = x + lean;
      for (const s of [-1, 1]) {
        limb(x + s * 17, 204, x + s * (24 + r() * 8), 214, 17, 16, leg);
        limb(x + s * 26, 216, x + s * 24, 256, 13, 11, dark(leg.slice(0, 7), 0.7));
      }
      trunk(hx, top, 206, a, a * 0.82, tone(hx, a, top, 206, v));
      g.strokeStyle = 'rgba(0,0,0,.28)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(hx - a * 0.3, top + 40);
      g.quadraticCurveTo(hx, top + 60, hx + a * 0.5, top + 52);
      g.moveTo(hx - a * 0.6, 188);
      g.quadraticCurveTo(hx, 200, hx + a * 0.6, 186);
      g.stroke();
      const bare = r() > 0.45;
      for (const s of [-1, 1]) {
        const sx = hx + s * (a - 5),
          sy = top + 17,
          raise = up || (wave && s > 0);
        const [ex, ey, wx, wy] = raise
          ? [sx + s * 12, top + 2, sx + s * (2 + r() * 8), top - 48]
          : clap
            ? [sx + s * 5, top + 62, hx + s * 7, top + 42]
            : i % 3
              ? [sx + s * 6, top + 66, hx + s * (8 + r() * 14), 190 + r() * 10]
              : [sx + s * 4, top + 62, hx - s * 14, top + 60 + s * 5];
        limb(sx, sy, ex, ey, 12, 9, key(v * (s < 0 ? 0.95 : 0.62)));
        limb(ex, ey, wx, wy, 8, 6, bare ? dark(skin, s < 0 ? 0.95 : 0.7) : key(v * (s < 0 ? 0.85 : 0.55)));
        g.fillStyle = skin;
        g.beginPath();
        g.arc(wx, wy, 7.5, 0, 7);
        g.fill();
        if (wave && s > 0) {
          g.fillStyle = '#5b564c';
          g.fillRect(wx - 1.5, wy - 44, 3, 48);
          g.fillStyle = key(245);
          g.fillRect(wx + 1, wy - 44, 30, 22);
        }
      }
      if (i === 2 || i === 12) {
        g.fillStyle = '#0d0f12';
        g.fillRect(hx - 9, top + 34, 18, 28);
      }
      head(hx + (r() - 0.5) * 5, top - 25, 24, skin, [0, 1, 2][Math.floor(r() * 3)]);
    }
    g.restore();
  }
  for (let i = 0; i < 16; i++) {
    // standing: 142 pixels are a metre
    g.save();
    g.beginPath();
    g.rect(i * 128, 256, 128, 256);
    g.clip();
    const x = i * 128 + 64,
      Y = m => 510 - m * 142,
      crew = i > 6 && i < 11,
      marshal = i === 5 || i === 6,
      photo = i === 11 || i === 12,
      glad = i > 12,
      skin = pick(SKIN),
      v = 200 + r() * 45,
      leg = marshal ? '#d2581a' : crew ? null : pick(LEGS),
      wide = (r() - 0.5) * 8,
      top = Y(1.47),
      hip = Y(0.9),
      a = 27 + r() * 4,
      ink = marshal ? '#e0641c' : null,
      tint = k => (ink ? dark(ink, k) : key(v * k));
    for (const s of [-1, 1]) {
      const kx = x + s * (12 + r() * 4),
        fx = x + s * (13 + r() * 5 + wide * 0.4),
        col = k => (leg ? dark(leg, k) : key(v * 0.62 * k));
      limb(x + s * 11, hip, kx, Y(0.48), 13, 9.5, col(s < 0 ? 1 : 0.72));
      limb(kx, Y(0.48), fx, Y(0.08), 9.5, 7, col(s < 0 ? 0.92 : 0.66));
      limb(fx - 2, Y(0.035), fx + s * 6, Y(0.03), 6, 5, '#17181b');
      if (marshal || crew) {
        g.fillStyle = marshal ? '#d8d6c8' : 'rgba(255,255,255,.55)';
        g.fillRect(kx - 10, Y(0.36), 20, 5);
      }
    }
    const f = ink
      ? (() => {
          const f = g.createLinearGradient(x - a, 0, x + a, 0);
          f.addColorStop(0, ink);
          f.addColorStop(1, dark(ink, 0.55));
          return f;
        })()
      : tone(x, a, top, hip, v);
    trunk(x, top, hip + 8, a, a * 0.78, f);
    if (marshal || crew) {
      g.fillStyle = marshal ? '#d8d6c8' : 'rgba(255,255,255,.6)';
      g.fillRect(x - a * 0.86, Y(1.14), a * 1.72, 6);
    }
    if (photo) {
      g.fillStyle = '#c9c23a';
      g.fillRect(x - a * 0.9, top + 8, a * 0.62, 66);
      g.fillRect(x + a * 0.28, top + 8, a * 0.62, 66);
    }
    for (const s of [-1, 1]) {
      const sx = x + s * (a - 3),
        sy = Y(1.4),
        [ex, ey, wx, wy] =
          glad && (s > 0 || i === 14)
            ? [sx + s * 13, Y(1.5), sx + s * 9, Y(1.74)]
            : photo
              ? [sx + s * 9, Y(1.18), x + s * 9, Y(1.5)]
              : crew && i % 2
                ? [sx + s * 10, Y(1.12), x + s * 4, Y(1.1)]
                : [sx + s * 7, Y(1.12), sx + s * (3 + r() * 5), Y(0.86)];
      limb(sx, sy, ex, ey, 8.5, 7, tint(s < 0 ? 0.95 : 0.6));
      limb(ex, ey, wx, wy, 6.5, 5, marshal || crew ? tint(s < 0 ? 0.88 : 0.54) : dark(skin, s < 0 ? 1 : 0.75));
      g.fillStyle = marshal || crew ? '#16181b' : skin;
      g.beginPath();
      g.arc(wx, wy, 5.6, 0, 7);
      g.fill();
    }
    head(x + (r() - 0.5) * 4, Y(1.635), 15.5, skin, crew ? (i === 10 ? 1 : 3) : marshal ? 1 : [0, 1, 2][Math.floor(r() * 3)]);
    if (photo) {
      g.fillStyle = '#101113';
      g.fillRect(x - 15, Y(1.68), 30, 17);
      g.fillStyle = i === 12 ? '#d9d6cc' : '#1c1d20';
      g.beginPath();
      g.arc(x, Y(1.61), i === 12 ? 12 : 9, 0, 7);
      g.fill();
      g.fillStyle = '#05070c';
      g.beginPath();
      g.arc(x, Y(1.61), i === 12 ? 9 : 6.5, 0, 7);
      g.fill();
    }
    g.restore();
  }
  const t = new T.CanvasTexture(c);
  crisp(t, 4);
  return t;
}
let folk = null;
const crowd = () => (folk ||= texture(people()));
export const TEAMS = [
  [0.6, 0.035, 0.025],
  [0.03, 0.1, 0.42],
  [0.62, 0.6, 0.56],
  [0.02, 0.3, 0.27],
  [0.7, 0.22, 0.02],
  [0.045, 0.05, 0.06],
  [0.05, 0.3, 0.62],
  [0.6, 0.44, 0.04]
];
const SHIRTS = [
    [0.58, 0.57, 0.54],
    [0.045, 0.05, 0.06],
    [0.05, 0.08, 0.22],
    [0.42, 0.04, 0.04],
    [0.52, 0.52, 0.5],
    [0.2, 0.21, 0.23],
    [0.12, 0.28, 0.44],
    [0.48, 0.36, 0.1],
    [0.1, 0.11, 0.13],
    [0.07, 0.17, 0.1],
    [0.3, 0.27, 0.22],
    [0.07, 0.07, 0.09]
  ],
  SEATS = [
    [0.03, 0.1, 0.38],
    [0.5, 0.04, 0.03],
    [0.38, 0.39, 0.4],
    [0.02, 0.22, 0.24]
  ];
const shirt = r =>
    by(
      floor(r.mul(11.99)),
      SHIRTS.map(q => vec3(...q))
    ),
  key = (t, r, s, seat) => {
    const m = max(min(t.r, t.b).sub(t.g), 0),
      c = max(min(t.g, t.b).sub(t.r), 0);
    return sq(max(t.rgb.sub(vec3(m, 0, m)).sub(vec3(0, c, c)), 0))
      .add(s.mul(m.mul(m).mul(0.6).add(m.mul(0.4))))
      .add(seat.mul(c))
      .toVar();
  };
/* rows of seats and who sits there. list: [x, y, z, turn, long, 1.12 or 1.8, 1, kind]: the feet are at y - .22 (at y for who stands); kind = 32 * a number of its own + how full (0 to 7 eighths) + 8 * colour of the seats (0 to 3)*/
export function rows(list, cover) {
  const face = new T.PlaneGeometry(1, 1).rotateY(Math.PI).translate(0.5, 0.5, 0),
    what = ({ k: k0, uv }) => {
      const k = floor(k0.add(0.5)).toVar(),
        row = floor(k.div(32)).toVar(),
        full = mod(k, 8).div(8).toVar(),
        tone = mod(floor(k.div(8)), 4).toVar(),
        stand = step(1.5, size.y).toVar(),
        wide = mix(0.56, 0.9, stand).toVar(),
        x = uv.x.oneMinus().mul(size.x).toVar(),
        q = x.div(wide).toVar(),
        i = floor(q).toVar(),
        f = q.sub(i).toVar(),
        r = chance(vec2(i, row)).toVar(),
        s = chance(vec2(i.add(0.37), row.add(3.1))).toVar(),
        here = step(r, full).toVar();
      const n = mix(
          select(here.greaterThan(0.5), floor(s.mul(13.99)), floor(s.mul(1.99)).add(14)),
          select(s.lessThan(0.72), floor(s.mul(6.9)), floor(s.sub(0.72).mul(10.6)).add(13)),
          stand
        ),
        f1 = mix(f, f.oneMinus(), step(0.5, fract(s.mul(17)))),
        l = max(
          log2(max(fwidth(x), 1e-5).div(wide).mul(128))
            .add(log2(max(fwidth(uv.y), 1e-5).mul(256)))
            .mul(0.5)
            .sub(0.3),
          0
        ).toVar();
      const t = crowd()
        .sample(vec2(n.add(f1.mul(0.97).add(0.015)).div(16), mix(uv.y.mul(0.5).add(0.5), uv.y.mul(0.5), stand)))
        .level(l)
        .toVar();
      t.a.mulAssign(mix(1, here, stand));
      /* the way up between the seats */ t.a.mulAssign(mix(smoothstep(1.0, 1.02, mod(x.add(7), 15)), 1, stand));
      return { t, r, s, row, tone, stand, l, x, blur: smoothstep(3.4, 5.6, l) };
    };
  return many(
    face,
    mat(
      ({ W, N, k, uv }) => {
        const { t, r, s, row, tone, blur, x } = what({ k, uv }),
          team = by(
            mod(floor(x.add(row.mul(0.6)).div(13)).add(floor(row.div(5)).mul(3)), 8),
            TEAMS.map(q => vec3(...q))
          ),
          own = mix(shirt(fract(s.mul(23.7))), team, step(0.76, fract(r.mul(31.3)))).toVar();
        /* in the rain many wear a cape */
        own.assign(
          mix(
            own,
            mix(
              c3(0.42, 0.46, 0.5),
              by(floor(fract(r.mul(7.7)).mul(3.99)), [vec3(0.1, 0.24, 0.5), vec3(0.55, 0.5, 0.12), vec3(0.5, 0.52, 0.54), vec3(0.12, 0.34, 0.22)]),
              0.55
            ),
            Air.wet.mul(step(fract(s.mul(5.3)), 0.62))
          )
        );
        const al = key(
          vec4(t.rgb.div(max(t.a, 0.12)), 1),
          r,
          own,
          by(
            tone,
            SEATS.map(q => vec3(...q))
          )
        ).mul(s.mul(0.35).add(0.78));
        al.assign(mix(vec3(dot(al, vec3(0.3, 0.55, 0.15))), al, 0.8));
        return cover({ W, N }, { color: al, normal: normalize(vec3(0, 0.45, N.z)), open: uv.y.mul(0.55).add(0.38) });
      },
      {
        inst: 1,
        cut: q => {
          const { t, blur } = what(q);
          return t.a.lessThan(mix(0.5, 0.16, blur));
        }
      }
    ),
    list
  );
}
/* single ones, who turn towards whoever looks. list: [x, y, z, 0, .9, 1.8, 1, kind], see one() */
export const one = (x, y, z, what, n, tall = 1) => {
  const [a, l] = STANDS[what],
    h = tall * (0.94 + 0.1 * hash(n + 0.3));
  return [x, y, z, 0, 0.9 * h * (hash(n + 0.7) > 0.5 ? 1 : -1), 1.8 * h, 1, a + Math.floor(hash(n + 0.1) * l) + 16 * Math.floor(hash(n + 0.5) * 48)];
};
export function folks(list, cover) {
  const pic = ({ k: k0, uv }) => {
    const k = floor(k0.add(0.5)).toVar(),
      l = max(log2(max(max(fwidth(uv.x).mul(128), fwidth(uv.y).mul(256)), 1)).sub(0.4), 0);
    return [
      crowd()
        .sample(vec2(mod(k, 16).add(uv.x.mul(0.97).add(0.015)).div(16), uv.y.mul(0.5)))
        .level(l)
        .toVar(),
      floor(k.div(16)).toVar()
    ];
  };
  return many(
    new T.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    mat(
      ({ W, N, k, uv }) => {
        const [t, n] = pic({ k, uv }),
          r = fract(n.mul(0.381)),
          crew = step(6.5, mod(floor(k.add(0.5)), 16)).mul(step(mod(floor(k.add(0.5)), 16), 10.5)),
          al = key(
            vec4(t.rgb.div(max(t.a, 0.12)), 1),
            r,
            mix(
              shirt(fract(n.mul(0.618))),
              by(
                mod(n, 8),
                TEAMS.map(q => vec3(...q))
              ),
              crew
            ),
            vec3(0)
          );
        return cover({ W, N }, { color: al, normal: normalize(vec3(N.x.mul(0.6), 0.55, N.z.mul(0.6))), open: uv.y.mul(0.35).add(0.6) });
      },
      { inst: 1, tall: 1, side: T.DoubleSide, cut: q => pic(q)[0].a.lessThan(0.42) }
    ),
    list
  );
}

/* ---------- boards and screens ----------
   A picture of 32 by 16 squares like that of the road signs: [x, y, wide, high]. No such firm, team or circuit is known to us */
const SAY = {
  varnolex: [0, 0, 8, 2],
  korvant: [8, 0, 8, 2],
  zolpha: [16, 0, 8, 2],
  heliqor: [24, 0, 8, 2],
  mirendo: [0, 2, 8, 2],
  ostreva: [8, 2, 8, 2],
  tulvara: [16, 2, 8, 2],
  pyxenda: [24, 2, 8, 2],
  ring: [0, 4, 16, 2],
  start: [16, 4, 16, 2],
  order: [0, 6, 8, 4],
  lap: [8, 6, 8, 4],
  pylon: [16, 6, 3, 10],
  b150: [19, 6, 3, 4],
  b100: [22, 6, 3, 4],
  b50: [25, 6, 3, 4],
  clear: [28, 6, 4, 4],
  team0: [0, 10, 8, 1],
  team1: [8, 10, 8, 1],
  team2: [0, 11, 8, 1],
  team3: [8, 11, 8, 1],
  team4: [0, 12, 8, 1],
  team5: [8, 12, 8, 1],
  team6: [0, 13, 8, 1],
  team7: [8, 13, 8, 1],
  exit: [0, 14, 8, 2],
  welcome: [8, 14, 8, 2],
  check: [20, 10, 4, 4],
  first: [24, 10, 4, 4]
};
export const BRANDS = ['varnolex', 'korvant', 'zolpha', 'heliqor', 'mirendo', 'ostreva', 'tulvara', 'pyxenda'];
export const said = n => {
  const [x, y, w, h] = SAY[n];
  return x + 32 * (y + 16 * (w + 32 * h));
};
function painted() {
  const Q = 64,
    c = document.createElement('canvas');
  c.width = 32 * Q;
  c.height = 16 * Q;
  const g = c.getContext('2d'),
    t = new T.CanvasTexture(c),
    F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif';
  crisp(t, 8);
  g.lineJoin = g.lineCap = 'round';
  const text = (q, x, y, px, { at = 0, wide = 0.03, ink = '#fff', bold = 700, most = 1e4, slant = 0, tall = 1 } = {}) => {
    g.font = `${bold} ${px}px ${F}`;
    g.fillStyle = ink;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const gap = px * wide,
      w = [...q].reduce((a, l) => a + g.measureText(l).width + gap, -gap),
      k = Math.min(1.25, most / w);
    g.save();
    g.translate(x - w * k * at, y);
    g.transform(k, 0, -slant, tall, 0, 0);
    let to = 0;
    for (const l of q) {
      g.fillText(l, to, 0);
      to += g.measureText(l).width + gap;
    }
    g.restore();
  };
  const on = (n, bg, f) => {
      const [x, y, w, h] = SAY[n].map(q => q * Q);
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      f(w, h);
      g.restore();
    },
    poly = (l, ink) => {
      g.fillStyle = ink;
      g.beginPath();
      l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.fill();
    },
    arc = (x, y, r, a, b, ink, w) => {
      g.strokeStyle = ink;
      g.lineWidth = w;
      g.beginPath();
      g.arc(x, y, r, a, b);
      g.stroke();
    },
    disc = (x, y, r, ink) => {
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
  /* small squares of light, as on a wall of lamps */
  const grid = (w, h) => {
    g.fillStyle = 'rgba(0,0,0,.20)';
    for (let i = 0; i < w; i += 4) g.fillRect(i, 0, 1, h);
    for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1);
  };
  const paint = () => {
    on('varnolex', '#c4161c', () => {
      poly(
        [
          [34, 98],
          [74, 26],
          [98, 26],
          [58, 98]
        ],
        '#fff'
      );
      poly(
        [
          [70, 98],
          [92, 58],
          [116, 98]
        ],
        '#f4c21a'
      );
      text('VARNOLEX', 136, 94, 92, { most: 350, slant: 0.14 });
    });
    on('korvant', '#f3c412', () => {
      disc(66, 64, 40, '#111');
      disc(66, 64, 22, '#f3c412');
      disc(66, 64, 10, '#111');
      text('KORVANT', 126, 96, 98, { ink: '#111', most: 356, wide: 0.05 });
    });
    on('zolpha', '#0b0d10', () => {
      poly(
        [
          [62, 14],
          [30, 72],
          [58, 72],
          [44, 116],
          [94, 52],
          [64, 52],
          [84, 14]
        ],
        '#8ae01c'
      );
      text('ZOLPHA', 122, 98, 104, { ink: '#8ae01c', most: 350, slant: 0.2, wide: 0 });
    });
    on('heliqor', '#0c3a2c', () => {
      arc(66, 64, 36, 0.6, 5.7, '#d8c48a', 9);
      poly(
        [
          [62, 34],
          [70, 34],
          [70, 66],
          [90, 78],
          [86, 85],
          [62, 71]
        ],
        '#d8c48a'
      );
      text('HELIQOR', 130, 92, 80, { ink: '#efe4c4', most: 346, bold: 600, wide: 0.12 });
    });
    on('mirendo', '#f2f4f6', () => {
      poly(
        [
          [26, 92],
          [104, 30],
          [82, 92]
        ],
        '#1455a8'
      );
      poly(
        [
          [60, 98],
          [112, 42],
          [104, 98]
        ],
        '#e2452b'
      );
      text('mirendo', 128, 90, 92, { ink: '#123d78', most: 352, wide: 0.01 });
    });
    on('ostreva', '#10357e', () => {
      for (let i = 0; i < 3; i++) {
        g.fillStyle = '#fff';
        g.fillRect(34 + i * 24, 34 + i * 14, 15, 62 - i * 14);
      }
      text('OSTREVA', 126, 94, 84, { most: 352, wide: 0.08, bold: 600 });
    });
    on('tulvara', '#0a86b8', () => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(66, 20);
      g.bezierCurveTo(96, 62, 102, 74, 98, 86);
      g.arc(66, 80, 33, 0.2, Math.PI - 0.2);
      g.bezierCurveTo(30, 74, 36, 62, 66, 20);
      g.fill();
      text('Tulvara', 124, 94, 100, { most: 350, slant: 0.1 });
    });
    on('pyxenda', '#5a1f8a', () => {
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [2, 1],
        [1, 2],
        [2, 2]
      ]) {
        g.fillStyle = (i + j) % 2 ? '#ff7a3c' : '#fff';
        g.fillRect(30 + i * 25, 28 + j * 25, 20, 20);
      }
      text('PYXENDA', 128, 94, 88, { most: 348, wide: 0.05 });
    });
    on('ring', '#e9ecee', (w, h) => {
      poly(
        [
          [30, 104],
          [62, 24],
          [100, 24],
          [68, 104]
        ],
        '#c4161c'
      );
      poly(
        [
          [76, 104],
          [108, 24],
          [146, 24],
          [114, 104]
        ],
        '#15181c'
      );
      text('HALVERN RING', 178, 100, 104, { ink: '#15181c', most: 806, wide: 0.07 });
    });
    on('start', '#101317', (w, h) => {
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++)
          for (const x of [0, w - 192]) {
            g.fillStyle = (i + j) % 2 ? '#0b0d10' : '#f2f3f3';
            g.fillRect(x + i * 32, j * 32, 32, 32);
          }
      text('START  FINISH', w / 2, 98, 96, { at: 0.5, most: 590, wide: 0.05 });
    });
    const ORDER = [
        ['1', 'ARD', 'LEADER'],
        ['7', 'KEL', '+0.412'],
        ['23', 'VOS', '+1.905'],
        ['4', 'MAR', '+2.338'],
        ['31', 'OKA', '+5.870'],
        ['12', 'REN', '+6.114'],
        ['58', 'TIL', '+9.002'],
        ['9', 'HAL', '+11.47'],
        ['16', 'BRU', '+13.90'],
        ['44', 'SOR', '+14.26'],
        ['3', 'DAV', '+19.75'],
        ['27', 'LIN', '+22.08'],
        ['81', 'PET', '+25.51'],
        ['6', 'WIK', '+31.40'],
        ['19', 'ESP', '+33.83'],
        ['5', 'NYL', '+40.17'],
        ['11', 'FAL', '1 LAP'],
        ['70', 'GRE', '1 LAP']
      ],
      INK = ['#e2352b', '#2f6fe0', '#d8d8d2', '#15b09a', '#f08a1c', '#9aa0a8', '#46b4ee', '#ecc52e'];
    on('order', '#05070a', (w, h) => {
      g.fillStyle = '#1b2430';
      g.fillRect(0, 0, w, 44);
      text('LAP 24 / 58', 16, 34, 34);
      text('27.4°C  TRACK 41°C', w - 16, 32, 24, { at: 1, bold: 600, ink: '#9fb4c8' });
      ORDER.slice(0, 7).forEach(([n, a, d], i) => {
        const y = 74 + i * 27.5;
        g.fillStyle = INK[i % 8];
        g.fillRect(56, y - 19, 7, 22);
        text(String(i + 1), 42, y, 25, { at: 1 });
        text(a, 76, y, 25);
        text(n, 186, y, 25, { at: 1, ink: '#8b98a5' });
        text(d, 330, y, 25, { at: 1, bold: 600, ink: i ? '#d8dde2' : '#f3c412' });
        text(`1:2${3 + (i % 2)}.${((417 + i * 173) % 900) + 100}`, w - 18, y, 25, { at: 1, bold: 600, ink: i === 2 ? '#c06cff' : '#4fd27a' });
      });
      grid(w, h);
    });
    on('lap', '#0a0d12', (w, h) => {
      const f = g.createLinearGradient(0, 0, w, h);
      f.addColorStop(0, '#14263e');
      f.addColorStop(1, '#3a0f14');
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
      poly(
        [
          [0, h],
          [0, h * 0.62],
          [w * 0.5, h * 0.44],
          [w, h * 0.56],
          [w, h]
        ],
        '#23262a'
      );
      poly(
        [
          [0, h * 0.6],
          [w * 0.5, h * 0.42],
          [w, h * 0.54],
          [w, h * 0.5],
          [w * 0.5, h * 0.38],
          [0, h * 0.54]
        ],
        '#4b7a3a'
      );
      for (let i = 0; i < 9; i++)
        poly(
          [
            [i * 30 + 6, h * 0.8 - i * 7],
            [i * 30 + 21, h * 0.8 - i * 7 - 3],
            [i * 30 + 27, h * 0.82 - i * 7],
            [i * 30 + 12, h * 0.82 - i * 7 + 3]
          ],
          i % 2 ? '#d22' : '#eee'
        );
      g.fillStyle = '#e2352b';
      g.beginPath();
      g.ellipse(w * 0.6, h * 0.66, 74, 16, -0.08, 0, 7);
      g.fill();
      g.fillStyle = '#0c0e11';
      g.beginPath();
      g.ellipse(w * 0.59, h * 0.6, 34, 13, -0.08, 0, 7);
      g.fill();
      disc(w * 0.5, h * 0.71, 14, '#0a0a0b');
      disc(w * 0.71, h * 0.68, 14, '#0a0a0b');
      g.fillStyle = 'rgba(8,11,15,.82)';
      g.fillRect(18, 16, 214, 60);
      g.fillStyle = INK[0];
      g.fillRect(18, 16, 9, 60);
      text('1  ARDEN', 40, 60, 42);
      g.fillStyle = 'rgba(8,11,15,.82)';
      g.fillRect(w - 176, 16, 158, 60);
      text('24/58', w - 32, 60, 44, { at: 1 });
      grid(w, h);
    });
    on('pylon', '#040506', (w, h) => {
      text('LAP', 14, 52, 46, { ink: '#f3c412' });
      text('24', w - 12, 54, 56, { at: 1, ink: '#f3c412' });
      ORDER.forEach(([n], i) => {
        const y = 98 + i * 31;
        text(String(i + 1), 52, y, 31, { at: 1, ink: '#9aa4ad' });
        g.fillStyle = INK[i % 8];
        g.fillRect(66, y - 23, 112, 27);
        text(n, 122, y, 31, { at: 0.5, ink: [2, 5, 7].includes(i % 8) ? '#0b0c0e' : '#fff' });
      });
      grid(w, h);
    });
    for (const [n, q] of [
      ['b150', '150'],
      ['b100', '100'],
      ['b50', '50']
    ])
      on(n, '#f1f2ef', (w, h) => {
        text(q, w / 2, 128, 132, { at: 0.5, ink: '#101214', most: 168, wide: 0 });
        const m = { 150: 3, 100: 2, 50: 1 }[q];
        for (let i = 0; i < m; i++)
          poly(
            [
              [14, 236 - i * 32],
              [w - 14, 200 - i * 32],
              [w - 14, 218 - i * 32],
              [14, 254 - i * 32]
            ],
            '#101214'
          );
      });
    on('clear', '#030604', (w, h) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) disc(x * 16 + 8, y * 16 + 8, 5.4, '#17e05a');
    });
    ['ARDENT RACING', 'NORTHFOLD', 'TEAM OSTREVA', 'KELLAN MOTORSPORT', 'VOSSEL & HALE', 'BLACKMERE', 'MIRENDO GP', 'SOLWICK TECHNIC'].forEach((q, i) =>
      on('team' + i, ['#b3211b', '#1d3f9a', '#dfe2e2', '#0d6f63', '#d8701a', '#15181c', '#2f86c4', '#dcae22'][i], (w, h) => {
        const dark = i === 2 || i === 7;
        text(q, 22, 49, 47, { ink: dark ? '#14171b' : '#fff', wide: 0.06, most: 400 });
        text(String(i * 2 + 1).padStart(2, '0'), w - 18, 50, 50, { at: 1, ink: dark ? '#14171b' : '#fff' });
      })
    );
    on('exit', '#101418', (w, h) => {
      text('PIT EXIT', 28, 92, 82, { most: 330 });
      poly(
        [
          [400, 64],
          [448, 24],
          [448, 48],
          [492, 48],
          [492, 80],
          [448, 80],
          [448, 104]
        ].map(([x, y]) => [892 - x, y]),
        '#f3c412'
      );
    });
    on('welcome', '#c4161c', w => {
      text('HALVERN RING', w / 2, 60, 50, { at: 0.5, most: 460, wide: 0.06 });
      text('INTERNATIONAL CIRCUIT', w / 2, 106, 32, { at: 0.5, most: 460, wide: 0.1, bold: 600 });
    });
    on('check', '#f4f4f2', (w, h) => {
      g.fillStyle = '#0c0d0f';
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) g.fillRect(i * 32, j * 32, 32, 32);
    });
    on('first', '#0a8a4c', () => {
      g.fillStyle = '#fff';
      g.fillRect(104, 48, 48, 160);
      g.fillRect(48, 104, 160, 48);
    });
    t.needsUpdate = true;
  };
  paint();
  document.fonts?.load?.(`700 84px ${F}`).then(paint, () => {});
  return t;
}
let page = null;
export const says = (k, uv) => sign(k, uv, (page ||= texture(painted())));
/* printed ones: painted sheet in front, bare metal behind.  And those made of lamps */
export const prints = cover =>
  mat(
    ({ W, N, wx, k, uv, front }) => {
      const t = says(k, uv).toVar(),
        n = both(N, front),
        dirt = noise(vec2(wx.add(W.z).mul(0.23), W.y.mul(0.31)))
          .g.mul(0.28)
          .add(0.8);
      return cover({ W, N: n }, { color: select(front, t.mul(0.72).mul(dirt), c3(0.26, 0.265, 0.26)), normal: n, gloss: 0.22, open: 0.9 });
    },
    { inst: 1, side: T.DoubleSide, casts: 1 }
  );
export const lampwall = () =>
  mat(
    ({ k, uv }) => ({
      glow: says(k, uv)
        .mul(mix(2.2, 1.15, smoothstep(0, 90, Mood.street)))
        .add(float(0.004))
    }),
    { inst: 1, kind: 'light' }
  );
/* one on a wall along the road, w wide and h high: s 1 on the right of the road, -1 on the left */
export const banner = (x, y, z, w, h, n, s) => [x, y, z, s > 0 ? Math.PI : 0, w, h, 1, said(n)];
export const facing = (x, y, z, w, h, n) => [x, y, z, -Math.PI / 2, w, h, 1, said(n)];

/* ---------- a fence of wire ----------
   list: [x, y, z, turn, long, high, 1, 0]. Close by one sees every wire, from further away only a veil, the denser the more one looks along it; and the cables that hold it */
export function wire(list) {
  const share = Fn(([W, V]) => {
    const x = W.x.add(W.z),
      y = W.y,
      cell = 0.075,
      u = vec2(x.add(y), x.sub(y)).div(cell).toVar(),
      px = max(fwidth(u.x), fwidth(u.y)).toVar(),
      f = abs(fract(u).sub(0.5)),
      w = float(0.045).add(px.mul(0.5)),
      one = max(smoothstep(w, w.mul(0.4), f.x), smoothstep(w, w.mul(0.4), f.y)).mul(float(0.045).div(w).mul(0.6).add(0.4)),
      much = float(0.115),
      along = max(abs(V.z), 0.09),
      veil = mix(one, much, smoothstep(0.25, 0.9, px)),
      rope = max(band(mod(y, 0.52), 0.26, 0.022), band(y, 1.02, 0.05));
    return min(max(pow(veil.oneMinus(), float(1).div(along).min(5)).oneMinus(), rope.mul(0.9)), 0.92);
  });
  return many(
    extrude(
      [
        [0, 0],
        [0, 0.78],
        [-0.62, 1]
      ],
      0,
      1
    ),
    mat(
      ({ N, V }) => ({
        color: c3(0.3, 0.305, 0.3),
        normal: normalize(
          select(dot(N, V).greaterThan(0), N, N.negate())
            .mul(0.4)
            .add(vec3(0, 0.7, 0))
        ),
        gloss: 0.3,
        open: 0.9
      }),
      { inst: 1, side: T.DoubleSide, share: ({ W, V }) => share(W, V) }
    ),
    list
  );
}

/* ---------- flags ---------- [x, y, z, turn, long, high, 1, kind]: kind below 100 a colour with a stripe, else a sign of the picture above. How they fly: render/moving/cloth.js */
export function flags(list, cover) {
  return many(
    sheet(),
    mat(
      ({ W, N, k, uv, front }) => {
        const r = floor(k.add(0.5)),
          a = by(
            mod(r, 8),
            TEAMS.map(q => vec3(...q))
          ),
          b = by(mod(floor(r.div(8)), 3), [vec3(0.62, 0.62, 0.6), vec3(0.05, 0.055, 0.065), vec3(0.6, 0.44, 0.04)]),
          al = select(r.greaterThan(99.5), says(k, uv).mul(0.7), mix(a, b, step(abs(uv.y.sub(0.5)), 0.17))).toVar(),
          n = both(N, front);
        return cover({ W, N: n }, { color: al, normal: n, gloss: 0.05, open: 0.95, through: al });
      },
      { inst: 1, kind: 'cloth', side: T.DoubleSide, shape: flying() }
    ),
    list
  );
}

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
        const al = mix(c3(0.56, 0.565, 0.56), c3(0.3, 0.305, 0.31), up)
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
            mix(c3(0.6, 0.61, 0.61), hue.mul(0.8), step(y, 2.75).mul(step(1.0, y))),
            mix(c3(0.1, 0.105, 0.11), hue.mul(0.55), step(0.5, fract(x.div(3.2)))),
            box
          ).mul(band(mod(x, 1.6), 0.8, 0.02).mul(0.5).oneMinus());
        al.assign(mix(al, wall, deep.mul(front)));
        const c = vec3(0).toVar(),
          dim = mix(1, 0.48, smoothstep(0, 90, Mood.street)).toVar();
        /* lamps under the ceilings: bright lines in the garages, small ones below the roof and the floors */
        const line = band(mod(W.z, 3), 1.5, 0.22).mul(step(abs(mod(x, BAY).sub(BAY / 2)), 6.4));
        c.addAssign(c3(1, 0.98, 0.94).mul(line).mul(deep).mul(down).mul(3.4).mul(dim));
        const spot = smoothstep(0.16, 0.12, length(vec2(mod(x, 4).sub(2), mod(W.z.add(25.6), 2.4).sub(1.2))));
        c.addAssign(
          c3(1, 0.84, 0.62)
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
          wood = mix(c3(0.62, 0.46, 0.3), c3(0.55, 0.54, 0.52), step(0.5, chance(vec2(id, 2.3)))),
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
