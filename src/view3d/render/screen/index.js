/* What is worked out from the picture itself. For this everything solid is drawn twice, the first time only what the surfaces are like:
     first        that first drawing, and how materials are drawn in it
     space        what it tells of a place in the picture
     corners      shade in corners and below things (ambient occlusion)
     reflections  what smooth surfaces mirror of the picture
     settle       smooth edges, by putting several pictures together (temporal anti-aliasing). From a single picture: picture/edges.js
   Without any of the last three nothing is drawn here at all */
import { Vehicle } from '../inputs/vehicle.js';
import { Origin } from '../inputs/origin.js';
import { Q } from '../quality.js';
import { corners } from './corners.js';
import { reflections } from './reflections.js';
import { settle } from './settle.js';
import { Space } from './space.js';

export { occ } from './corners.js';
export { BODIES, road, surface } from './first.js';
export { refl } from './reflections.js';

export function screen(R) {
  const space = new Space(R),
    shade = corners(space),
    shine = reflections(space),
    edges = settle(space);
  const run = (pass, to) => {
    R.setRenderTarget(to);
    pass.render(R);
  };
  return {
    size(x, y) {
      for (const q of [space, shade, shine, edges]) q.size(x, y);
    },
    /* Before the scene is drawn; what the camera shows is known already (inputs/view.js). The camera is shifted from here on until after().
       start: there is no picture before.  hands: something that changes when the instruments right in front of the eye do */
    before(scene, cam, { start, hands }) {
      const ao = Q.corners.value,
        ssr = Q.mirrors.value,
        taa = Q.edges.value > 1,
        /* changes when the vehicle drives, and when its lamps, brake lamps or flames do */
        state = [...Origin.at.value, ...[Vehicle.head, Vehicle.tail, Vehicle.flash, Vehicle.there].map(u => u.value)].join();
      shade.none();
      shine.none();
      edges.begin(cam, { on: taa, start, state, hands });
      space.turn.value = ((edges.count % 64) * 0.618034) % 1;
      space.set(cam);
      if (!ao && !ssr && !taa) return;
      space.draw(R, scene, cam, true);
      if (ao) shade.draw(run);
      if (ssr && !start) shine.draw(run);
      if (ao) shade.use();
      if (ssr && !start) shine.use();
    },
    /* the scene drawn on the target A, put together with the pictures before it: gives a texture */
    after(A, cam) {
      shade.none();
      shine.none();
      return edges.draw(run, A.texture, cam);
    },
    /* the same steps for nothing, so that whoever makes shaders ready sees what they need */
    rehearse(scene, cam) {
      space.draw(R, scene, cam);
      shade.draw(run);
      shine.draw(run);
      edges.rehearse(run);
    },
    debug: { first: space.target, occ: shade.target, refl: shine.target, past: edges.targets }
  };
}
