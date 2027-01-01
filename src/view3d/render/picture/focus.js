/* Depth of field: how far out of focus each point is, by its distance in space. What is in focus is said by the camera (lens.js), here it is only carried out. The vehicle is always sharp.
   lens: soft: out of focus all over, blur: far behind, both as shares of the picture; clear: sharp up to this distance, fade: complete so many metres further on */
import * as T from '../../../../three.js';
import { cos, float, max, min, screenUV, select, sin, smoothstep, sqrt, step, uniform, vec2, vec3, vec4 } from '../../../../three.js';
import { Q } from '../quality.js';
import { drawn, sheet } from '../tools/nodes.js';
import { softener } from './soften.js';
import { turned } from './view.js';

/* WIDEST: no disc is larger, as a share of the picture. MOST: no light counts for more */
const WIDEST = 0.0352,
  MOST = 24,
  CORNERS = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
  ];

export function focus(view) {
  /* x: pixels out of focus all over, y: far behind, z: sharp up to here, w: complete so far behind that */
  const lens = uniform(new T.Vector4()),
    widest = uniform(1),
    far = drawn(),
    soften = softener();
  const softAt = d => smoothstep(lens.z, lens.z.add(lens.w), d);
  /* Wide discs are looked up in a small picture without the vehicle, so that they are smooth. a: the weight. What is sharp hardly counts, so that it leaves no glow in what is soft */
  const behind = sheet(() => {
    const c = vec4(0).toVar();
    for (const [x, y] of CORNERS) {
      const q = screenUV.add(view.pixel.mul(vec2(x, y))).toVar(),
        s = view.scene.sample(q).toVar(),
        d = float(1).div(view.world(turned(q), view.depth.sample(q).r).w);
      c.addAssign(
        vec4(min(s.rgb, vec3(MOST)), 1)
          .mul(step(s.a, 0.02))
          .mul(max(0.004, softAt(d)))
      );
    }
    return c.mul(0.25);
  });
  return {
    draw(on, run, shot) {
      const { soft, blur, clear, fade } = shot.lens,
        k = Q.focus.value ? shot.tall * shot.height : 0;
      lens.value.set(soft * k, blur * k, clear, fade);
      widest.value = Math.min(shot.width, shot.height) * WIDEST;
      if (!lens.value.x && !lens.value.y) return;
      const small = on.other('behind', 4);
      run(behind, small);
      soften(run, small, on.other('spare', 4), 0.6);
      far.value = small.texture;
    },
    /* For the point p (view.look). size: pixels out of focus. wide: from 0 to 1 the small picture takes over. disc(i, n, j): the i-th of n points that are spread over it, j: turned by that much.  far: the small picture */
    at(p) {
      const size = min(lens.x.add(lens.y.mul(p.behind).mul(softAt(p.far))), widest).toVar(),
        wide = smoothstep(2, 5, size).toVar();
      const disc = (i, n, j) => {
        const a = i.mul(2.39996).add(j.mul(6.2832)).toVar();
        return view.pixel
          .mul(size)
          .mul(sqrt(i.add(0.5).div(n)))
          .mul(vec2(cos(a), sin(a)));
      };
      return { size, wide, disc, far, more: select(wide.greaterThan(0), float(2), float(1)) };
    }
  };
}
