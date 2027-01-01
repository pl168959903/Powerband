/* The number plates */
import * as T from '../../../three.js';
import { crisp } from '../render/detail/crisp.js';

export function plates({ head, col, mats }) {
  /* number plate: text painted over the blank plates, front and rear.  look.plate = [text, paper, ink] */
  if (col.plate)
    for (const p of head.parts)
      if (p.m === 'plate' && p.n === 'full') {
        const P = p.g.attributes.position,
          uv = new Float32Array(P.count * 2),
          B = [1, -1].map(s => {
            const b = new T.Box3(),
              q = new T.Vector3();
            for (let i = 0; i < P.count; i++) if (P.getX(i) * s > 0) b.expandByPoint(q.fromBufferAttribute(P, i));
            return b;
          }),
          z = b => [b.max.z - b.min.z, b.max.y - b.min.y],
          a = B.find(b => !b.isEmpty());
        if (!a || z(a)[0] < 0.1 || z(a)[1] < 0.05) break;
        for (let i = 0; i < P.count; i++) {
          const f = P.getX(i) > 0,
            b = B[f ? 0 : 1],
            u = (P.getZ(i) - b.min.z) / (z(b)[0] || 1);
          uv[2 * i] = f ? 1 - u : u;
          uv[2 * i + 1] = (P.getY(i) - b.min.y) / (z(b)[1] || 1);
        }
        p.g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        const [text, paper, ink] = col.plate,
          c = document.createElement('canvas'),
          h = 128,
          w = (c.width = Math.round(h * Math.min(3.2, z(a)[0] / z(a)[1])));
        c.height = h;
        const g = c.getContext('2d');
        g.fillStyle = paper;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = g.fillStyle = ink;
        g.lineWidth = 3;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.font = `700 ${h * 0.74}px "Barlow Semi Condensed","Arial Narrow",Arial,sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const k = Math.min(1, (w - 26) / g.measureText(text).width);
        g.translate(w / 2, h * 0.54);
        g.scale(k, 1);
        g.fillText(text, 0, 0);
        const t = (mats.plate.map = new T.CanvasTexture(c));
        t.colorSpace = T.SRGBColorSpace;
        crisp(t, 4);
        mats.plate.color.set(0xffffff);
        mats.plate.needsUpdate = true;
      }
}
