/* What the world is like at this moment, in figures that every shader can read. Each file here holds the figures of one matter, and the only functions that change them: whoever reads Sky.sun need not ask who else may have touched it.
     origin    where in the world the picture is        clock    the time
     view      what the camera shows                   sky      the sun and the sky, or a roof
     lamps     the rows of lamps above the road        air      haze, dust, mist, rain
     bulbs     lamps that stand anywhere             editions what shaders need not know where there is none of it
     water     water below the place                   movers   what moves through the world by itself: where each is, and its lights
   From outside they are changed through render/index.js, in two steps: another place or another light, another moment; and the movers through movers.js one folder up. Changing the time of day or the weather only changes figures; no shader is made anew. */
import { throughBridge } from '../shadows/bridge.js';
import { setAir } from './air.js';
import { setBulbs } from './bulbs.js';
import { setClock } from './clock.js';
import { complete, setLamps } from './lamps.js';
import { setLoop, setOrigin } from './origin.js';
import { setSky } from './sky.js';
import { setExposure, setInside } from './view.js';
import { setWater } from './water.js';

/* p: the light of a place, as in src/README.md (加一個場景).  loop: after how many metres along x the place comes again, 0: it does not */
export function setLight(p, loop) {
  const lamps = complete(p.lamps);
  setLoop(loop);
  setSky(p.sun, lamps);
  setLamps(lamps, !!p.lamps, p.sun);
  setBulbs(p.bulbs);
  setAir(p);
  setWater(p.water);
  setExposure(p.exposure);
}
/* at: where the origin is in the world, [x, y, z] (origin.js), time: seconds.  inside: seen from inside a closed vehicle.  bridge: where the nearest bridge across the road is, if there is one */
export function setMoment({ at, time, inside, bridge }) {
  setOrigin(at);
  setClock(time);
  setInside(inside);
  throughBridge(bridge);
}
