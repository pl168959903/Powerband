/* The sun and the sky; under a roof, the walls and the roof in their place. */
import * as T from '../../../../three.js';
import { black, tint, shared } from '../tools/nodes.js';

export const Sky = {
  /* the way to the sun, and how much of its light arrives: black, there is none */
  sun: shared(new T.Vector3(0, 1, 0)),
  sunlight: black(),
  /* 1: there is a sky, 0: a roof */
  open: shared(1),
  /* the light that falls on things from above, from the sides and from below */
  above: black(),
  horizon: black(),
  ground: black(),
  /* what the sky looks like, from the horizon to the top, and its glow around the sun: wide, and close by */
  low: black(),
  middle: black(),
  high: black(),
  glow: black(),
  glare: black()
};

/* BACK: under a roof the walls throw light back: how much of the lamps comes from the sides, from above and from below */
const BACK = { sides: 0.32, above: 0.46, below: 0.24 },
  NONE = [0, 0, 0];

/* sun: as a place gives it, nothing: there is a roof.  lamps: what the walls throw back then */
export function setSky(sun, lamps) {
  Sky.open.value = sun ? 1 : 0;
  if (sun) {
    Sky.sun.value.set(...sun.at).normalize();
    tint(Sky.sunlight, sun.light);
    tint(Sky.above, sun.sky);
    tint(Sky.horizon, sun.horizon);
    tint(Sky.ground, sun.ground);
    [Sky.low, Sky.middle, Sky.high].forEach((u, i) => tint(u, sun.above[i]));
    [Sky.glow, Sky.glare].forEach((u, i) => tint(u, sun.glow[i]));
  } else {
    for (const u of [Sky.sunlight, Sky.glow, Sky.glare]) tint(u, NONE);
    tint(Sky.above, lamps.color, BACK.above * lamps.share);
    tint(Sky.ground, lamps.color, BACK.below * lamps.share);
    for (const u of [Sky.horizon, Sky.low, Sky.middle, Sky.high]) tint(u, lamps.color, BACK.sides * lamps.share);
  }
}
