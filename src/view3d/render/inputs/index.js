/* What the world is like at this moment, in figures that every shader can read. Each file here holds the figures of one matter, and the only functions that change them: whoever reads Sky.sun need not ask who else may have touched it.
     way       where the vehicle is, how fast          clock    the time
     view      what the camera shows                   sky      the sun and the sky, or a roof
     lamps     the rows of lamps above the road        air      haze, dust, mist, rain
     water     water below the place                   vehicle  its size and its lights
   From outside they are changed through render/index.js, in three steps: another place or another light, another vehicle, another moment. Changing the time of day or the weather only changes figures; no shader is made anew. */
import { throughBridge } from '../shadows/bridge.js';
import { setAir } from './air.js';
import { setClock } from './clock.js';
import { complete, setLamps } from './lamps.js';
import { setSky } from './sky.js';
import { setLit } from './vehicle.js';
import { setExposure, setInside } from './view.js';
import { setWater } from './water.js';
import { setWay } from './way.js';

/* p: the light of a place, as in src/README.md (加一個場景) */
export function setLight(p) {
  const lamps = complete(p.lamps);
  setSky(p.sun, lamps);
  setLamps(lamps, !!p.lamps, p.sun);
  setAir(p);
  setWater(p.water);
  setExposure(p.exposure);
}
/* at: metres along the way, speed: metres a second, time: seconds.  head, tail: how strong the lamps of the vehicle are.  inside: seen from inside a closed vehicle.  bridge: where the nearest bridge across the road is, if there is one */
export function setMoment({ at, speed, time, head, tail, inside, bridge }) {
  setWay(at, speed);
  setClock(time);
  setLit(head, tail);
  setInside(inside);
  throughBridge(bridge);
}
