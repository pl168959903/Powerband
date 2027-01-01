/* The stones in asphalt, as one picture painted by the program. */
import * as T from '../../../../three.js';
import { crisp } from '../detail/crisp.js';
import { clamp, hash, mix } from '../tools/math.js';
import { empty } from '../tools/nodes.js';

/* metres to each side of the picture, and its points */
export const STONES = 0.8;
const picture = empty();
/* x how high, 0 .. 1, y how light, z, w how steeply they go up. More than one look at them: see relief.js */
export const stones = w => picture.sample(w.div(STONES));

/* Seen from above: of many sizes, close together, worn flat on top, with tar between them; some have come out.  r: how high, g: how light (.425 in the mean, as the first figure of the noise), b, a: how steeply it goes up along x and y, .5: not at all */
function paint() {
  const n = 512,
    cells = 88,
    q = n / cells,
    H = new Float32Array(n * n),
    L = new Float32Array(n * n),
    m = cells * cells,
    X = new Float32Array(m),
    Y = new Float32Array(m),
    W = new Float32Array(m),
    A = new Float32Array(m),
    C = new Float32Array(m),
    at = k => (k + cells) % cells;
  for (let i = 0; i < m; i++) {
    const r = k => hash(i * 0.731 + k * 37.7);
    X[i] = ((i % cells) + 0.5 + 0.8 * (r(1) - 0.5)) * q;
    Y[i] = (((i / cells) | 0) + 0.5 + 0.8 * (r(2) - 0.5)) * q;
    W[i] = r(3) ** 2 * 0.9 * q * q * 0.5;
    A[i] = r(4) < 0.12 ? 0.15 + 0.2 * r(5) : 0.68 + 0.32 * r(5);
    C[i] = 0.16 + 0.6 * r(6) ** 1.6 + (r(7) > 0.93 ? 0.35 : 0);
  }
  let sum = 0;
  for (let y = 0, o = 0; y < n; y++) {
    const j = (y / q) | 0;
    for (let x = 0; x < n; x++, o++) {
      const i = (x / q) | 0;
      let a = 1e9,
        b = 1e9,
        c = 0;
      for (let v = -1; v < 2; v++)
        for (let u = -1; u < 2; u++) {
          const k = at(j + v) * cells + at(i + u);
          let dx = Math.abs(X[k] - x - 0.5),
            dy = Math.abs(Y[k] - y - 0.5);
          if (dx > n / 2) dx = n - dx;
          if (dy > n / 2) dy = n - dy;
          const d = dx * dx + dy * dy - W[k];
          if (d < a) {
            b = a;
            a = d;
            c = k;
          } else if (d < b) b = d;
        }
      const e = Math.min(1, (b - a) / (q * q * 0.55)),
        up = 1 - (1 - e) ** 2.4,
        h = hash(x * 3.1 + y * 517.3);
      H[o] = clamp(A[c] * up + 0.1 * (h - 0.5) * (1.1 - up), 0, 1);
      sum += L[o] = mix(0.13, C[c], Math.min(1, e * 2.2)) * (0.86 + 0.28 * h);
    }
  }
  const d = new Uint8Array(n * n * 4),
    k = 0.425 / (sum / n / n);
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o++) {
      const l = ((x + n - 1) % n) + y * n,
        r = ((x + 1) % n) + y * n,
        u = x + ((y + n - 1) % n) * n,
        v = x + ((y + 1) % n) * n;
      d.set(
        [255 * H[o], 255 * clamp(L[o] * k, 0, 1), 255 * clamp(0.5 + (H[r] - H[l]) * 0.5, 0, 1), 255 * clamp(0.5 + (H[v] - H[u]) * 0.5, 0, 1)],
        o * 4
      );
    }
  const t = new T.DataTexture(d, n, n, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  crisp(t, 8);
  t.needsUpdate = true;
  return t;
}

/* has to be called once before anything is drawn */
export function paintStones() {
  picture.value = paint();
}
