/* The finished scene, as the shaders of this folder ask for it: what colour is there, how far away is it, where in the world is that?
   Here a picture is measured from its bottom left corner, as directions in the scene are: up is up. (screenUV and the textures count from the top.) */
import * as T from '../../../../three.js';
import { float, step, texture, uniform, vec2, vec4 } from '../../../../three.js';
import { drawn } from '../tools/nodes.js';

/* from the top to the bottom, and back */
export const turned = p => vec2(p.x, p.y.oneMinus());
/* what the picture t shows at p */
export const see = (t, p) => t.sample(turned(p));

export function view(gpu) {
  const scene = drawn(),
    depth = texture(new T.DepthTexture(1, 1)),
    pixel = uniform(new T.Vector2()),
    back = uniform(new T.Matrix4()),
    now = uniform(new T.Matrix4());
  return {
    /* scene: its alpha is 1 where the vehicle is. pixel: the size of one. now: from the world to the picture */
    scene,
    depth,
    pixel,
    now,
    set(shot) {
      scene.value = shot.scene;
      depth.value = shot.depth;
      pixel.value.set(1 / shot.width, 1 / shot.height);
      back.value.copy(shot.back);
      now.value.copy(shot.now);
    },
    /* the point of the world that lies at p of the picture, with the depth z; still to be divided by w. One over w is how far away it is, along the view */
    world: (p, z) => back.mul(vec4(p.x.mul(2).sub(1), p.y.mul(2).sub(1), gpu ? z : z.mul(2).sub(1), 1)),
    /* where a point of the world lies in the picture. m: which camera */
    place(m, p) {
      const q = m.mul(vec4(p, 1));
      return q.xy.div(q.w).mul(0.5).add(0.5);
    },
    /* All that is known about what is seen at q. behind: 1 where it is not the vehicle. at: where it is in the world, far: how far away */
    look(q) {
      const colour = see(scene, q).toVar(),
        w = this.world(q, see(depth, q).r).toVar();
      return { q, colour, behind: step(colour.a, 0.5).toVar(), at: w.xyz.div(w.w).toVar(), far: float(1).div(w.w) };
    }
  };
}
