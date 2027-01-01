/* Pictures painted by the program: trees and signs. Noise and the stones of a road belong to the renderer (render/tools/noise.js, render/matter/stones.js). */
import * as T from '../../three.js';
import { clamp } from '../util.js';
import { crisp } from './render/detail/crisp.js';
import { hash } from './render/tools/math.js';

/* TREES pictures side by side: four broad-leaved trees, painted leaf by leaf from the shade outwards, a slender one, and a tuft of grass */
export const TREES = 6;
export function treeTex() {
  const n = 384,
    c = document.createElement('canvas');
  c.width = n * TREES;
  c.height = n;
  const g = c.getContext('2d');
  let q = 1;
  const r = () => hash(q++ * 0.731);
  for (let k = 0; k < 5; k++) {
    const X = k * n + n / 2,
      slim = k === 4,
      wide = [0.4, 0.3, 0.43, 0.36, 0.15][k],
      hi = [0.46, 0.47, 0.38, 0.44, 0.47][k],
      cy = n * [0.5, 0.49, 0.56, 0.52, 0.5][k],
      bl = [];
    g.strokeStyle = '#1b1610';
    g.lineCap = 'round';
    g.lineWidth = slim ? 6 : 9;
    g.beginPath();
    g.moveTo(X, n);
    g.lineTo(X + 3, n * 0.6);
    g.stroke();
    for (let i = 0; i < 38; i++) {
      const a = r() * 6.283,
        d = Math.sqrt(r()),
        up = Math.sin(a) * d,
        x = X + Math.cos(a) * d * n * wide * (slim ? 0.45 + 0.55 * Math.min(1, up + 1) : 1),
        y = cy + up * n * hi * (up > 0 ? 0.75 : 1),
        R = n * (0.045 + 0.07 * r()) * (1.15 - 0.4 * d) * (slim ? 0.6 : 1);
      bl.push([x, y, R]);
      g.lineWidth = 1.2 + 2 * r();
      g.beginPath();
      g.moveTo(X, n * (0.9 - 0.2 * r()));
      g.quadraticCurveTo(X + (x - X) * 0.2, y + (n * 0.75 - y) * 0.4, x, y);
      g.stroke();
    }
    const L = [];
    for (const [x, y, R] of bl)
      for (let i = 0; i < 300; i++) {
        const a = r() * 6.283,
          d = Math.pow(r(), 0.55) * R * (0.9 + 0.5 * r()),
          px = x + Math.cos(a) * d * 1.15,
          py = y + Math.sin(a) * d * 0.9,
          sh = 0.4 - ((0.55 * (py - cy)) / (n * hi)) * 0.6 - (0.52 * Math.sin(a) * d) / R + (0.22 * Math.cos(a) * d) / R + (r() - 0.5) * 0.7;
        L.push([px, py, sh]);
      }
    L.sort((a, b) => a[2] - b[2]);
    for (const [x, y, l] of L) {
      const v = clamp(l, 0, 1.2),
        h = 64 + r() * 30 - 8 * v;
      g.fillStyle = `hsl(${h},${20 + 18 * r()}%,${4 + 20 * v}%)`;
      g.beginPath();
      g.ellipse(clamp(x, k * n + 3, k * n + n - 3), clamp(y, 3, n), 1.2 + 1.5 * r(), 0.8 + 0.8 * r(), r() * 3, 0, 7);
      g.fill();
    }
  }
  const X = 5 * n + n / 2;
  for (let i = 0; i < 230; i++) {
    const f = i / 230,
      a = (r() - 0.5) * 1.3,
      l = n * (0.25 + 0.72 * r() ** 1.3) * (1 - 0.25 * Math.abs(a)),
      x = X + (r() - 0.5) * n * 0.66,
      dry = r() < 0.3;
    g.strokeStyle = `hsl(${dry ? 44 + 8 * r() : 66 + 22 * r()},${22 + 20 * r()}%,${7 + 17 * f + 6 * r()}%)`;
    g.lineWidth = 2 + 1.6 * r();
    g.beginPath();
    g.moveTo(x, n);
    g.quadraticCurveTo(x + a * l * 0.15, n - l * 0.7, clamp(x + a * l * 0.6, 5 * n + 4, 6 * n - 4), n - l);
    g.stroke();
  }
  const t = new T.CanvasTexture(c);
  crisp(t, 4);
  return t;
}
/* Signs, all on one picture of 32 by 16 squares: [x, y, wide, high]. The towns are nowhere in particular. A sign is chosen by its number (cell), see sign() in kit/patterns.js */
const SIGN = {
  down: [0, 0, 8, 4],
  bridge: [8, 0, 8, 4],
  air: [16, 0, 8, 4],
  mid: [24, 0, 8, 4],
  off: [0, 4, 8, 4],
  far: [8, 4, 8, 4],
  exitL: [16, 4, 8, 2],
  exitR: [16, 6, 8, 2],
  speed: [24, 4, 4, 4],
  tall: [28, 4, 4, 4],
  sos: [0, 8, 4, 4],
  fire: [4, 8, 4, 4],
  bay0: [8, 8, 4, 4],
  bay1: [12, 8, 4, 4],
  bay2: [16, 8, 4, 4],
  bay3: [20, 8, 4, 4],
  go: [24, 8, 4, 4],
  shut: [28, 8, 4, 4],
  way: [0, 12, 8, 2],
  slow: [0, 14, 8, 2],
  level: [8, 12, 4, 4],
  lift: [12, 12, 4, 4],
  volt: [16, 12, 4, 4],
  loop: [20, 12, 8, 4],
  turn: [28, 12, 4, 4]
};
export const cell = n => {
  const [x, y, w, h] = SIGN[n];
  return x + 32 * (y + 16 * (w + 32 * h));
};
export function signTex() {
  const Q = 64,
    c = document.createElement('canvas');
  c.width = 32 * Q;
  c.height = 16 * Q;
  const g = c.getContext('2d'),
    t = new T.CanvasTexture(c),
    F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif',
    GREEN = '#0b5b3b',
    WHITE = '#f2f5f1';
  crisp(t, 8);
  g.textBaseline = 'alphabetic';
  g.lineCap = g.lineJoin = 'round';
  /* letters stand further apart than in a book: that is what makes them readable from far away. at: where the text begins, or its middle or its end; most: how much room it has, for a letter that is wider than ours */
  const text = (q, x, y, size, { at = 0, wide = 0.05, ink = WHITE, bold = 700, most = 999 } = {}) => {
    g.font = `${bold} ${size}px ${F}`;
    g.fillStyle = ink;
    g.textAlign = 'left';
    const gap = size * wide,
      w = [...q].reduce((a, l) => a + g.measureText(l).width + gap, -gap),
      k = Math.min(1, most / w);
    g.save();
    g.translate(x - w * k * at, y);
    g.scale(k, 1);
    let to = 0;
    for (const l of q) {
      g.fillText(l, to, 0);
      to += g.measureText(l).width + gap;
    }
    g.restore();
  };
  const path = (l, ink, line) => {
      g.beginPath();
      l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (line) {
        g.strokeStyle = ink;
        g.lineWidth = line;
        g.stroke();
      } else {
        g.closePath();
        g.fillStyle = ink;
        g.fill();
      }
    },
    dot = (x, y, r, ink) => {
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
  const arrow = (x, y, l, turn, ink = WHITE) => {
    g.save();
    g.translate(x, y);
    g.rotate((turn * Math.PI) / 180);
    path(
      [
        [0, -l / 2],
        [l * 0.4, -l * 0.06],
        [l * 0.24, l * 0.02],
        [l * 0.1, -l * 0.13],
        [l * 0.1, l / 2],
        [-l * 0.1, l / 2],
        [-l * 0.1, -l * 0.13],
        [-l * 0.24, l * 0.02],
        [-l * 0.4, -l * 0.06]
      ],
      ink
    );
    g.restore();
  };
  /* a route: a plate with its lower corners cut off, a band above */
  const route = (x, y, h, n, ink = '#1f4d8f') => {
    const w = h * 0.92,
      q = k =>
        [
          [-w / 2 + k, k],
          [w / 2 - k, k],
          [w / 2 - k, h * 0.66 - k * 0.3],
          [w * 0.16, h - k * 1.2],
          [-w * 0.16, h - k * 1.2],
          [-w / 2 + k, h * 0.66 - k * 0.3]
        ].map(([a, b]) => [x + a, y + b]);
    path(q(0), WHITE);
    path(q(h * 0.055), ink);
    path(
      [
        [x - w * 0.36, y + h * 0.2],
        [x + w * 0.36, y + h * 0.2]
      ],
      '#e9b63a',
      h * 0.045
    );
    text(n, x, y + h * 0.7, h * 0.5, { at: 0.5, wide: 0.02 });
  };
  /* a man on the run through a door */
  const man = (x, y, h, ink) => {
    const k = h / 100,
      p = (...l) =>
        path(
          l.map(([a, b]) => [x + a * k, y + b * k]),
          ink,
          11 * k
        );
    dot(x + 14 * k, y + 10 * k, 9 * k, ink);
    p([6, 26], [-6, 56]);
    p([6, 27], [24, 42], [38, 36]);
    p([4, 27], [-16, 32], [-24, 48]);
    p([-6, 56], [16, 68], [12, 94]);
    p([-6, 56], [-14, 76], [-38, 80]);
  };
  const plane = (x, y, r, turn) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    path(
      [
        [0, -r],
        [r * 0.13, -r * 0.72],
        [r * 0.13, -r * 0.25],
        [r * 0.95, r * 0.28],
        [r * 0.95, r * 0.46],
        [r * 0.13, r * 0.2],
        [r * 0.1, r * 0.66],
        [r * 0.36, r * 0.86],
        [r * 0.36, r],
        [0, r * 0.9],
        [-r * 0.36, r],
        [-r * 0.36, r * 0.86],
        [-r * 0.1, r * 0.66],
        [-r * 0.13, r * 0.2],
        [-r * 0.95, r * 0.46],
        [-r * 0.95, r * 0.28],
        [-r * 0.13, -r * 0.25],
        [-r * 0.13, -r * 0.72]
      ],
      WHITE
    );
    g.restore();
  };
  const on = (n, bg, edge, f) => {
    const [x, y, w, h] = SIGN[n].map(q => q * Q);
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = h * 0.022;
      g.beginPath();
      g.roundRect(h * 0.035, h * 0.035, w - h * 0.07, h - h * 0.07, h * 0.08);
      g.stroke();
    }
    f(w, h);
    g.restore();
  };
  const lamps = (l, ink) => {
    for (let y = 0; y < 128 / 8; y++) for (let x = 0; x < 512 / 8; x++) dot(x * 8 + 4, y * 8 + 4, 2.6, l(x, y) ? ink : '#0d0d0c');
  };
  const paint = () => {
    on('down', GREEN, WHITE, () => {
      route(82, 40, 92, '7');
      text('DOWNTOWN', 148, 112, 84, { most: 336 });
      text('CITY CENTER', 148, 172, 52, { bold: 600, most: 336 });
      arrow(150, 216, 58, 180);
      arrow(362, 216, 58, 180);
    });
    on('bridge', GREEN, WHITE, () => {
      route(82, 40, 92, '21');
      text('HARBOR', 148, 104, 74, { most: 330 });
      text('BRIDGE', 148, 176, 74, { most: 330 });
      arrow(256, 216, 58, 180);
    });
    on('air', GREEN, WHITE, () => {
      plane(84, 92, 48, 0.9);
      text('AIRPORT', 156, 116, 88, { most: 326 });
      g.fillStyle = '#e9b63a';
      g.fillRect(28, 156, 456, 74);
      text('EXIT 14', 50, 210, 54, { ink: '#14181a' });
      text('1 km', 462, 210, 54, { at: 1, ink: '#14181a' });
    });
    on('mid', GREEN, WHITE, () => {
      text('MIDTOWN', 40, 104, 76, { most: 320 });
      text('RIVERSIDE', 40, 180, 76, { most: 320 });
      arrow(430, 136, 128, 42);
      text('EXIT 15', 40, 230, 36, { bold: 600 });
    });
    on('off', GREEN, WHITE, () => {
      text('EXIT', 44, 118, 92, { wide: 0.1 });
      text('14', 44, 218, 104);
      arrow(372, 132, 176, 48);
    });
    on('far', GREEN, WHITE, () =>
      ['MIDTOWN,3', 'HARBOR BRIDGE,8', 'AIRPORT,12'].forEach((q, i) => {
        const [a, b] = q.split(',');
        text(a, 36, 84 + i * 66, 52, { most: 370 });
        text(b, 474, 84 + i * 66, 52, { at: 1 });
      })
    );
    /* the man is white, and green where he stands before the open door */
    for (const [n, d] of [
      ['exitL', -1],
      ['exitR', 1]
    ])
      on(n, '#0a8a4c', null, () => {
        const W = '#eafff1',
          x = d < 0 ? 26 : 410,
          one = ink => {
            g.save();
            g.translate(d < 0 ? 98 : 414, 18);
            g.scale(d, 1);
            man(0, 0, 92, ink);
            g.restore();
          };
        g.fillStyle = W;
        g.fillRect(x, 12, 76, 104);
        one(W);
        g.save();
        g.beginPath();
        g.rect(x, 12, 76, 104);
        g.clip();
        one('#0a8a4c');
        g.restore();
        text('EXIT', 256, 94, 84, { at: 0.5, wide: 0.08, ink: W, most: 210 });
        arrow(d < 0 ? 448 : 64, 64, 78, d < 0 ? -90 : 90, W);
      });
    on('speed', '#8f9493', null, () => {
      dot(128, 128, 124, '#c3211d');
      dot(128, 128, 96, WHITE);
      text('80', 128, 172, 124, { at: 0.5, wide: 0, ink: '#15171a' });
    });
    on('tall', '#e9b63a', '#15171a', () => {
      text('2.1 m', 128, 150, 78, { at: 0.5, ink: '#15171a' });
      path(
        [
          [60, 52],
          [196, 52]
        ],
        '#15171a',
        12
      );
      path(
        [
          [60, 206],
          [196, 206]
        ],
        '#15171a',
        12
      );
    });
    on('sos', '#e06a10', WHITE, () => {
      g.strokeStyle = WHITE;
      g.lineWidth = 34;
      g.beginPath();
      g.arc(128, 168, 74, 3.75, 5.67);
      g.stroke();
      path(
        [
          [72, 112],
          [58, 142]
        ],
        WHITE,
        44
      );
      path(
        [
          [184, 112],
          [198, 142]
        ],
        WHITE,
        44
      );
      text('SOS', 128, 222, 62, { at: 0.5 });
    });
    on('fire', '#b3201b', WHITE, () => {
      g.fillStyle = WHITE;
      g.beginPath();
      g.roundRect(84, 88, 74, 132, 20);
      g.fill();
      g.fillRect(108, 60, 26, 30);
      path(
        [
          [84, 52],
          [146, 52]
        ],
        WHITE,
        14
      );
      path(
        [
          [96, 66],
          [62, 92],
          [58, 160]
        ],
        WHITE,
        12
      );
      g.fillStyle = '#b3201b';
      g.fillRect(96, 130, 50, 40);
      path(
        [
          [186, 214],
          [172, 180],
          [190, 148],
          [196, 170],
          [212, 184],
          [204, 214]
        ],
        WHITE
      );
    });
    ['#c8881a', '#2a6a99', '#a8382a', '#4a7a3a'].forEach((q, i) =>
      on('bay' + i, q, null, () => {
        text('ABCD'[i], 128, 150, 150, { at: 0.5, wide: 0 });
        text(String(i * 6 + 5).padStart(2, '0'), 128, 224, 64, { at: 0.5 });
      })
    );
    on('go', '#040605', null, () => {
      arrow(128, 128, 200, 180, '#1ae06a');
    });
    on('shut', '#060404', null, () => {
      path(
        [
          [56, 56],
          [200, 200]
        ],
        '#ff2a1c',
        30
      );
      path(
        [
          [200, 56],
          [56, 200]
        ],
        '#ff2a1c',
        30
      );
    });
    on('way', '#0a8a4c', null, () => {
      arrow(66, 64, 84, 0, '#eafff1');
      text('WAY OUT', 130, 94, 84, { ink: '#eafff1', most: 350 });
    });
    {
      const s = document.createElement('canvas');
      s.width = 64;
      s.height = 16;
      const k = s.getContext('2d', { willReadFrequently: true });
      k.font = `600 14px ${F}`;
      k.textAlign = 'center';
      k.textBaseline = 'middle';
      k.fillStyle = '#fff';
      k.fillText('KEEP LEFT', 32, 9);
      const d = k.getImageData(0, 0, 64, 16).data;
      on('slow', '#050505', null, () => lamps((x, y) => d[(y * 64 + x) * 4 + 3] > 110, '#ffab1a'));
    }
    on('level', '#23282b', null, () => {
      text('B2', 128, 190, 190, { at: 0.5, wide: 0.02 });
    });
    on('lift', '#2a6a99', WHITE, () => {
      g.strokeStyle = WHITE;
      g.lineWidth = 10;
      g.strokeRect(60, 60, 136, 160);
      path(
        [
          [128, 60],
          [128, 220]
        ],
        WHITE,
        8
      );
      path(
        [
          [92, 112],
          [108, 140],
          [76, 140]
        ],
        WHITE
      );
      path(
        [
          [164, 168],
          [180, 140],
          [148, 140]
        ],
        WHITE
      );
    });
    on('volt', '#e9b63a', '#15171a', () =>
      path(
        [
          [146, 40],
          [78, 142],
          [122, 142],
          [106, 216],
          [180, 108],
          [134, 108]
        ],
        '#15171a'
      )
    );
    on('loop', GREEN, WHITE, () => {
      route(92, 60, 130, '3', '#7a2f86');
      text('INNER LOOP', 184, 116, 60, { most: 300 });
      text('NORTH', 184, 188, 60, { bold: 600 });
    });
    on('turn', '#15171a', null, () => {
      path(
        [
          [70, 50],
          [170, 128],
          [70, 206]
        ],
        '#e9b63a',
        40
      );
    });
    t.needsUpdate = true;
  };
  paint();
  document.fonts?.load?.(`700 84px ${F}`).then(paint, () => {});
  return t;
}
