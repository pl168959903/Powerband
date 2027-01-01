/* The light from all around, for the vehicle: everything that stands around it at this moment, the sky and the walls of a tunnel alike (mirrors/around.js). The place itself takes the sky and what the ground throws back (sky.js, bounce.js). */
import { lightFrom, mirroredAt } from '../mirrors/around.js';
import { lamp } from './lamp.js';

export const around = lamp('Around', s => {
  s.ambient(lightFrom(s.N), (way, rough) => mirroredAt(s.P, way, rough));
});
