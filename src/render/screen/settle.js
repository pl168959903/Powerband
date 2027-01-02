/* Smooth edges, by putting several pictures together (temporal anti-aliasing): every picture is shifted by a part of a pixel, and mixed into what came before, which is fetched from where each point was then.
   What no longer fits the neighbours of a point is brought back to their range, or it would trail behind; not while the vehicle stands and the light is steady, because then a lamp post far away, thinner than a pixel, is missing from most pictures. (While it drives, the sky stands still and the posts before it do not: they would stay behind on it. Nor do the hands of the instruments.) The longer all is at rest, the less one picture counts: it then stands quite still.
   What moves by itself beside the road, such as a flag, leaves a mark (MARK, as the alpha) where it was, and what comes to light there begins anew */
import * as T from '../../../three.js';
import { If, abs, clamp, float, length, max, min, mix, screenUV, smoothstep, step, texture, vec2, vec4 } from '../../../three.js';
import { View } from '../inputs/view.js';
import { luma, shared, sheet, spot } from '../tools/nodes.js';
import { LOST } from './first.js';
import { AROUND, SOFT } from './space.js';

/* GLARE: figures well above this count less, or the edge of a lamp would stay jagged; too low, and lamps far away go out */
const GLARE = 8,
  MARK = -1;
/* the parts of a pixel by which the pictures are shifted, one after the other: well spread (Halton) */
const halton = (i, b) => {
    let f = 1,
      r = 0;
    while (i > 0) {
      f /= b;
      r += f * (i % b);
      i = Math.floor(i / b);
    }
    return r;
  },
  SHIFTS = [...Array(16)].map((_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

const soft = c => vec4(c.rgb.div(luma(c.rgb).div(GLARE).add(1)), c.a),
  loud = c => vec4(c.rgb.div(max(luma(c.rgb).div(GLARE).oneMinus(), 0.1)), c.a);

export function settle({ px, past, clip, deep, look }) {
  const two = [0, 1].map(() => new T.RenderTarget(2, 2, SOFT)),
    src = texture(two[0].texture),
    pick = u => soft(src.sample(u).min(vec4(60)).max(vec4(0)));
  /* far: from the picture to the world.  fresh: there is no picture before.  steady: nothing drives, and no lamp changes, whole: nor do the instruments.  least: how much one picture counts at the least */
  const far = shared(new T.Matrix4()),
    fresh = shared(1),
    steady = shared(1),
    whole = shared(1),
    least = shared(0.07);
  /* the past picture, resampled without losing sharpness (Catmull-Rom in five samples) */
  const recall = u => {
    const p = u.div(px).toVar(),
      c = p.sub(0.5).floor().add(0.5).toVar(),
      f = p.sub(c).toVar(),
      w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)).toVar(),
      w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar(),
      w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)).toVar(),
      w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar(),
      m = w1.add(w2).toVar(),
      a = c.sub(1).mul(px).toVar(),
      b = c.add(w2.div(m)).mul(px).toVar(),
      d = c.add(2).mul(px).toVar();
    const L = [
      [b.x, a.y, m.x.mul(w0.y)],
      [a.x, b.y, w0.x.mul(m.y)],
      [b.x, b.y, m.x.mul(m.y)],
      [d.x, b.y, w3.x.mul(m.y)],
      [b.x, d.y, m.x.mul(w3.y)]
    ].map(([x, y, w]) => ({
      c: soft(past.sample(vec2(x, y)))
        .mul(w.toVar())
        .toVar(),
      w
    }));
    return L.map(q => q.c)
      .reduce((x, y) => x.add(y))
      .div(L.map(q => q.w).reduce((x, y) => x.add(y)));
  };
  const together = sheet(() => {
    const u = screenUV.toVar(),
      c = pick(u).toVar(),
      m1 = c.toVar(),
      m2 = c.mul(c).toVar(),
      lo = c.a.toVar(),
      hi = c.toVar(),
      z = deep(u).toVar(),
      near = u.toVar();
    for (const [x, y] of AROUND) {
      const q = u.add(vec2(x, y).mul(px)).toVar(),
        s = pick(q).toVar();
      m1.addAssign(s);
      m2.addAssign(s.mul(s));
      lo.assign(min(lo, s.a));
      hi.assign(max(hi, s));
      if (x * y) {
        const d = deep(q).toVar();
        If(d.lessThan(z), () => {
          z.assign(d);
          near.assign(q);
        });
      }
    }
    /* the sky was not in the first drawing: it moves only as the camera turns */
    const was = look(near).toVar(),
      v = was.zw.toVar(),
      waves = step(6, was.x).toVar();
    If(z.greaterThanEqual(1), () => {
      const q = far.mul(clip(u, float(1))).toVar();
      v.assign(u.sub(spot(View.was.mul(vec4(q.xyz.div(q.w), 1)))));
    });
    const h = u.sub(v).toVar(),
      mean = m1.div(9).toVar(),
      wide = m2.div(9).sub(mean.mul(mean)).max(0).sqrt().toVar(),
      fast = length(v.div(px)).toVar(),
      use = step(abs(h.x.sub(0.5)), 0.5)
        .mul(step(abs(h.y.sub(0.5)), 0.5))
        .mul(step(v.x, LOST / 2))
        .mul(fresh.oneMinus())
        .toVar(),
      p = vec4(0).toVar();
    If(use.greaterThan(0), () => {
      p.assign(recall(h));
      use.mulAssign(max(waves, step(MARK / 3, p.a)));
      p.assign(p.max(vec4(0)));
      use.mulAssign(step(lo.sub(0.5), p.a)).mulAssign(step(p.a, hi.a.add(0.5)));
      const still = smoothstep(0.6, 0.05, fast)
          .mul(max(step(hi.a, 0.5), whole))
          .mul(steady)
          .toVar(),
        e = wide
          .mul(mix(1.1, 0.6, clamp(fast.div(40), 0, 1)).add(smoothstep(0.6, 0.05, fast).mul(steady).mul(1.4)))
          .add(1e-4)
          .toVar(),
        o = p.sub(mean).toVar(),
        r = abs(o.rgb).div(e.rgb).toVar(),
        over = max(1, max(r.x, max(r.y, r.z)));
      p.assign(vec4(mix(min(mean.rgb.add(o.rgb.div(over)), hi.rgb), p.rgb, still), clamp(p.a, lo, hi.a)));
    });
    const w = mix(1, mix(least, 0.2, clamp(fast.div(60), 0, 1)), use),
      out = loud(mix(p, c, w)).toVar();
    return vec4(out.rgb, mix(out.a, MARK, waves));
  });

  /* n: pictures so far, k: on which of the two the last one is, held, shows: state and hands as they were then, calm: for so many pictures nothing has moved */
  const shift = new T.Matrix4(),
    plain = new T.Matrix4();
  let n = 0,
    k = 0,
    held = '',
    shows = 0,
    calm = 0,
    lays = true,
    last = two[0].texture;
  past.value = last;
  return {
    targets: two,
    get count() {
      return n;
    },
    size(x, y) {
      for (const t of two) t.setSize(x, y);
      k = 0; // so that the next picture is not drawn onto the one it reads
      last = two[0].texture;
    },
    /* before the picture is drawn: the camera is shifted, until draw(). on: whether that is wanted. For the rest see before() in index.js */
    begin(cam, { on, start, state, hands }) {
      const { x, y } = px.value,
        [a, b] = on ? SHIFTS[n++ % SHIFTS.length] : [0, 0];
      lays = on;
      fresh.value = start ? 1 : 0;
      steady.value = state === held ? 1 : 0;
      whole.value = hands === shows ? 1 : 0;
      calm = steady.value && whole.value && View.now.value.equals(View.was.value) ? calm + 1 : 0;
      least.value = 1 / (14 + Math.min(calm, 34));
      held = state;
      shows = hands;
      plain.copy(cam.projectionMatrix);
      cam.projectionMatrix.premultiply(shift.makeTranslation(2 * a * x, 2 * b * y, 0));
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      far.value.copy(View.now.value).invert();
      past.value = last;
    },
    /* the scene as it was drawn now, put together with the pictures before it: gives a texture */
    draw(run, now, cam) {
      cam.projectionMatrix.copy(plain);
      cam.projectionMatrixInverse.copy(plain).invert();
      if (!lays) return (last = now);
      src.value = now;
      past.value = last;
      k = 1 - k;
      run(together, two[k]);
      return (last = two[k].texture);
    },
    rehearse(run) {
      run(together, two[k]);
    }
  };
}
