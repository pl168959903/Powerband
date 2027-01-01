/* What the world is like at this moment, in figures that every shader can read. Each file here holds the figures of one matter, and the only functions that change them: whoever reads Sky.sun need not ask who else may have touched it.
     origin    where in the world the picture is        clock    the time
     view      what the camera shows                   sky      the sun and the sky, or a roof
     lamps     the rows of lamps above the road        air      haze, dust, mist, rain
     water     water below the place                   vehicle  its size, its speed and its lights
   From outside they are changed through render/index.js, in three steps: another place or another light, another vehicle, another moment. Changing the time of day or the weather only changes figures; no shader is made anew. */
import { throughBridge } from '../shadows/bridge.js';
import { setAir } from './air.js';
import { setClock } from './clock.js';
import { complete, setLamps } from './lamps.js';
import { setLoop, setOrigin } from './origin.js';
import { setSky } from './sky.js';
import { setLit, setSpeed } from './vehicle.js';
import { setExposure, setInside } from './view.js';
import { setWater } from './water.js';

/* p: the light of a place, as in src/README.md (加一個場景).  loop: after how many metres along x the place comes again, 0: it does not */
export function setLight(p, loop) {
  const lamps = complete(p.lamps);
  setLoop(loop);
  setSky(p.sun, lamps);
  setLamps(lamps, !!p.lamps, p.sun);
  setAir(p);
  setWater(p.water);
  setExposure(p.exposure);
}
/* at: where the vehicle is in the world, [x, y, z], speed: metres a second, time: seconds.  head, tail: how strong the lamps of the vehicle are.  inside: seen from inside a closed vehicle.  bridge: where the nearest bridge across the road is, if there is one */
export function setMoment({ at, speed, time, head, tail, inside, bridge }) {
  setOrigin(at);
  setSpeed(speed);
  setClock(time);
  setLit(head, tail);
  setInside(inside);
  throughBridge(bridge);
}
