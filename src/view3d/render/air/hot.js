/* Where hot air lies over a road, and the mirages in it. */
import { smoothstep } from '../../../../three.js';

/* 0 around the vehicle and 1 far behind it, for a point so far from the camera, with the vehicle at the distance car. Hot air and mirages belong there: closer by, the vehicle would seem to stand on ground that moves */
export const beyond = (far, car) => smoothstep(car.mul(1.6).add(30), car.mul(3).add(80), far);
