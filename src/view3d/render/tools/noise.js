/* One picture of noise, painted by the program, from which every surface, the mist and hot air take what is irregular in them. */
import * as T from '../../../../three.js';
import { crisp } from '../detail/crisp.js';
import { clamp, hash, mix } from './math.js';
import { empty } from './nodes.js';

const picture = empty();
/* R grains, G soft clouds, B other clouds, A blotches. It comes again after 1 */
export const noise = p => picture.sample(p).toConst();
/* the same where the shader has to say which of the smaller copies of the picture is read */
export const noiseAt = (p, level) => picture.sample(p).level(level);

function paint() {
  const n = 256,
    d = new Uint8Array(n * n * 4),
    lay = (cells, seed) => {
      const g = new Float32Array(cells * cells);
      for (let i = 0; i < g.length; i++) g[i] = hash(i * 1.37 + seed * 91.7);
      return (x, y) => {
        const u = (x / n) * cells,
          v = (y / n) * cells,
          i = Math.floor(u),
          j = Math.floor(v),
          f = u - i,
          k = v - j,
          a = f * f * (3 - 2 * f),
          b = k * k * (3 - 2 * k),
          G = (p, q) => g[(q % cells) * cells + (p % cells)];
        return mix(mix(G(i, j), G(i + 1, j), a), mix(G(i, j + 1), G(i + 1, j + 1), a), b);
      };
    };
  const A = [4, 8, 16, 32, 64].map((c, i) => lay(c, i + 1)),
    B = [6, 12, 24, 48, 96].map((c, i) => lay(c, i + 9)),
    C = [16, 32, 128].map((c, i) => lay(c, i + 21));
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o += 4) {
      let a = 0,
        b = 0,
        w = 0.5,
        t = 0;
      for (let i = 0; i < 5; i++) {
        a += w * A[i](x, y);
        b += w * B[i](x, y);
        t += w;
        w *= 0.55;
      }
      const h = hash(x * 3.1 + y * 517.3);
      d[o] = 255 * clamp(h * h * 0.75 + 0.35 * C[2](x, y), 0, 1);
      d[o + 1] = 255 * clamp((a / t - 0.5) * 1.9 + 0.5, 0, 1);
      d[o + 2] = 255 * clamp((b / t - 0.5) * 1.9 + 0.5, 0, 1);
      d[o + 3] = 255 * clamp((C[0](x, y) * 0.6 + C[1](x, y) * 0.4 - 0.55) * 5, 0, 1);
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
export function paintNoise() {
  picture.value = paint();
}
