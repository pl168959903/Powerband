/* The renderer's light, as the scene (scene.js) sees it. The rest of this folder is not its business:
     table.js     which lights there are, in figures
     lights/      how each kind of light falls on a surface
     shadows/     what stands in its way: place on vehicle, vehicle on place, both on themselves
     matter/      what surfaces are made of
     cabin.js     light inside a closed car
     air/         haze, mist, light that is seen in the air
     picture/     what the camera and the film make of the finished scene
     quality.js   how much of all this the device is given to do
   None of these files knows a certain place or vehicle. */
import { U } from '../kit/state.js';
import { cabinMeter } from './cabin.js';
import { shades } from './shadows/ground.js';
import { vehicleShadows } from './shadows/vehicle.js';
import { worldShadows } from './shadows/world.js';
import { lightTable } from './table.js';

export { Frames, picture } from './picture/index.js';
export { Q, quality } from './quality.js';

export function lighting(R) {
  const world = worldShadows(R),
    car = vehicleShadows(R),
    ground = shades(R),
    cabin = cabinMeter(R);
  let V = null;
  return {
    /* the place is G now, in the light p. Nothing for G: one that still has the old light (surface.js) */
    place(p, G) {
      lightTable(p, !!G);
      world.place(G);
    },
    /* the vehicle in the picture is v now */
    vehicle(v) {
      V = v;
      car.fit(v);
      if (v) ground.fit(v);
    },
    /* Before every picture: draws the shadow maps that are out of date, and measures the light in the cabin.  there: the vehicle is in the picture.  key: something that changes when the lamps stand elsewhere, nothing: draw the shade on the ground in any case */
    before(there, key) {
      U.blob.value = there ? 1 : 0;
      world.draw();
      car.draw(there, V ? V.stands() : '');
      ground.cast(there && U.lampE.value > 0, key);
      if (U.inside.value) cabin.measure();
    },
    /* The maps may be wrong from here on: something else has been drawn meanwhile, or only gone through (ahead.js) */
    forget() {
      world.forget();
      car.forget();
    }
  };
}
