/* Glow around what is very bright: a narrow one and a wide one, from two small pictures of the bright parts. */
import * as T from '../../../../three.js';
import { max, min, screenUV, uniform, vec2, vec3, vec4 } from '../../../../three.js';
import { Q } from '../quality.js';
import { drawn, sheet } from '../tools/nodes.js';
import { softener } from './soften.js';
import { see } from './view.js';

/* CUT: only what is brighter glows. MOST: nothing counts for more than that, or a single point would flicker. NEAR, WIDE: how strong the two are */
const CUT = 1.5,
  MOST = 40,
  NEAR = 0.1,
  WIDE = 0.11,
  CORNERS = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
  ];

export function glow() {
  const from = drawn(),
    step = uniform(new T.Vector2()),
    cut = uniform(CUT),
    near = drawn(),
    wide = drawn(),
    much = uniform(1),
    soften = softener();
  /* a smaller picture of what is brighter than cut */
  const bright = sheet(() => {
    const c = vec3(0).toVar();
    for (const [x, y] of CORNERS) {
      const s = min(vec3(MOST), from.sample(screenUV.add(step.mul(vec2(x, y)))).rgb).toVar(),
        l = max(s.r, max(s.g, s.b)).toVar();
      c.addAssign(s.mul(max(0, l.sub(cut))).div(max(l, 1e-4)));
    }
    return vec4(c.mul(0.25), 1);
  });
  return {
    draw(on, run, shot) {
      much.value = Q.glow.value;
      if (!much.value) return;
      const small = on.other('glow', 4),
        tiny = on.other('wide glow', 16);
      from.value = shot.scene;
      step.value.set(1 / shot.width, 1 / shot.height);
      cut.value = CUT;
      run(bright, small);
      soften(run, small, on.other('spare', 4), 1);
      from.value = small.texture;
      step.value.set(1.5 / small.width, 1.5 / small.height);
      cut.value = 0;
      run(bright, tiny);
      soften(run, tiny, on.other('tiny spare', 16), 1.1);
      near.value = small.texture;
      wide.value = tiny.texture;
    },
    over: (c, p) => c.addAssign(see(near, p).rgb.mul(NEAR).add(see(wide, p).rgb.mul(WIDE)).mul(much))
  };
}
