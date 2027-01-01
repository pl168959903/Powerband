/* What can be read at the circuit: boards, banners and walls of lamps, painted onto one sheet */
import * as T from '../../../../three.js';
import { float, mix, select, smoothstep, texture, vec2, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { sign } from '../../kit/patterns.js';
import { crisp } from '../../render/detail/crisp.js';
import { mat } from '../../render/matter/index.js';
import { noise } from '../../render/tools/noise.js';
import { both } from '../../signs.js';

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
      return cover({ W, N: n }, { color: select(front, t.mul(0.72).mul(dirt), vec3(0.26, 0.265, 0.26)), normal: n, gloss: 0.22, open: 0.9 });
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
