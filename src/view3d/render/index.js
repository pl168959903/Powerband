/* The renderer's light, as the scene (scene.js) sees it. The rest of this folder is not its business:
     table.js     which lights there are, in figures
     lights/      how each kind of light falls on a surface
     shadows/     what stands in its way: place on vehicle, vehicle on place, both on themselves
     matter/      what surfaces are made of
     mirrors/     pictures of the place, taken from elsewhere: all around the vehicle, behind it for the looking glasses, and from below a road or a floor that mirrors
     bounce/      what the ground, the walls and all else throw back onto each other
     cabin.js     light inside a closed car
     air/         haze, mist, light that is seen in the air
     moving/      small things that fall and fly: rain, splashes, spray
     screen/      what is worked out from the picture itself: shade in corners, reflections, smooth edges
     picture/     what the camera and the film make of the finished scene
     detail/      how finely shapes are drawn, how sharp the pictures on them are
     tools/       small helpers for figures and for shaders, and the noise that all take what is irregular from
     options.js   all that can be turned up, turned down or left out, as one table
     quality.js   how much of it the device is given to do
   None of these files knows a certain place or vehicle. */
import { Row } from './bounce/row.js';
import { cabinMeter } from './cabin.js';
import { paintStones } from './matter/stones.js';
import { Around } from './mirrors/around.js';
import { Rear, RearCamera, notBehind } from './mirrors/rear.js';
import { Ground } from './mirrors/road.js';
import { SixCamera } from './mirrors/six.js';
import { Q } from './quality.js';
import { shades } from './shadows/ground.js';
import { vehicleShadows } from './shadows/vehicle.js';
import { worldShadows } from './shadows/world.js';
import { U } from './state.js';
import { lightTable } from './table.js';
import { paintNoise } from './tools/noise.js';

export { sharpen } from './detail/crisp.js';
export { fine } from './detail/fine.js';
export { drops } from './moving/drops.js';
export { RAIN } from './moving/rain.js';
export { Frames, picture } from './picture/index.js';
export { View } from './inputs/view.js';
export { quality } from './quality.js';
export { screen } from './screen/index.js';

/* alone(f): what f draws shows nothing but the place, nothing but the vehicle, or all there is. f gets { place(cam, lamps), vehicle(cam), all(cam) }. The lamps of the place are only in it if lamps is given: otherwise they are worked out (lights/rows.js) */
export function lighting(R, alone) {
  paintNoise();
  paintStones();
  const world = worldShadows(R),
    car = vehicleShadows(R),
    ground = shades(R),
    cabin = cabinMeter(R),
    eye = new SixCamera(R, Around.SIZE),
    small = new SixCamera(R, Row.SIZE),
    back = new RearCamera(R),
    floor = new Ground(R),
    sets = [0, 1].map(() => ({ around: new Around(eye), rear: new Rear(back), row: new Row(small) }));
  let V = null,
    mirrors = sets[0],
    light = null;
  const use = set => {
    mirrors = set;
    set.around.use();
    set.rear.use();
    set.row.use();
  };
  use(sets[0]);
  return {
    /* the place is G now, in the light p */
    place(p, G) {
      light = p;
      lightTable(p);
      world.place(G);
    },
    /* the vehicle in the picture is v now */
    vehicle(v) {
      V = v;
      car.fit(v);
      if (v) ground.fit(v);
    },
    /* Before every picture (cam: its camera, on: what it is made on, picture/frames.js): draws the shadow maps that are out of date and all that is mirrored, and measures the light in the cabin.  there: the vehicle is in the picture.  seat: it is taken from where the driver sits.  every: also the looking glasses that are out of sight, to make everything ready.  ground: 'wet', 'painted' or nothing: how the ground mirrors.  key: something that changes when the lamps stand elsewhere, nothing: draw the shade on the ground in any case */
    before({ cam, on, there, seat, every, ground: how, key }) {
      U.blob.value = there ? 1 : 0;
      world.draw();
      car.draw(there, V ? V.stands() : '');
      ground.cast(there && U.lampE.value > 0 && Q.shadows.value > 0, key);
      alone(draw => {
        const lit = [U.head.value, U.tail.value].join();
        mirrors.row.update(R, draw.place, light, mirrors !== sets[0]);
        mirrors.around.update(R, draw.place, light, lit);
        if (seat && there && Q.rear.value) mirrors.rear.update(V, cam, U.uS.value, draw, light, lit, every);
        else notBehind();
        if (how && Q.floor.value) floor.take(on, cam, draw.all, how === 'wet');
        else floor.none();
      });
      if (U.inside.value) cabin.measure();
    },
    /* The maps may be wrong from here on: something else has been drawn meanwhile.  all: and so may be what is mirrored, because a picture was only gone through, not drawn (ahead.js). Before that it is called as well: what is still good is not drawn, and its shaders would be missed */
    forget(all) {
      world.forget();
      car.forget();
      if (all) for (const m of Object.values(mirrors)) m.forget();
    },
    /* on: from here on something is drawn beside the picture in use, such as the buttons of the menus: with pictures of its surroundings of its own, so that those of the picture in use stay good. Several in the same place and light share them.  Otherwise: back to the picture in use */
    aside(on) {
      use(sets[on ? 1 : 0]);
    },
    /* what pictures were made on is given back */
    drop() {
      floor.none();
    },
    get debug() {
      return mirrors;
    }
  };
}
