/* How much rain stands on a road, for whoever draws the road (places/) and for the wheels that run through it (wading.js): the two have to agree. Both are functions for shaders. */
import { exp, float, max, mix, mod, smoothstep } from '../../../three.js';
import { sq, spots } from '../../render/parts.js';

/* at w, metres along the road and across: 0 a wet film .. 1 a puddle a few millimetres deep. lane: metres from the middle of the lane, far off: there are no ruts.
   Where it lies is left to chance: some stretches hold more than others (slow), with puddles of a few metres in them (quick), most of all in the ruts. Half of a rut has no more than a film on it, a quarter a shallow puddle, and about one metre in twenty a deep one */
export const water = (w, lane) => {
  const slow = spots(w, 0.013, 0.06),
    quick = spots(w, 0.07, 0.29, 0.21).b,
    rut = exp(sq(max(lane, lane.negate()).sub(0.82).mul(3.2)).negate());
  return smoothstep(0.42, 0.57, slow.g.mul(0.55).add(quick.mul(0.45)).add(rut.mul(0.1))).mul(mix(0.4, 1, smoothstep(0.34, 0.56, slow.b)));
};
/* The ways in which that lies on a place, w alone: what a place gives as `deep`, if it is not the first one.  ruts: lanes of 3.65 m, the one in use has its middle at 0; plain: nobody keeps to a lane */
export const ruts = w => water(w, mod(w.y.add(1.825), 3.65).sub(1.825)),
  plain = w => water(w, float(9));
