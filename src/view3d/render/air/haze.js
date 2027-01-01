/* What is far away takes on the colour of the sky there, or of the dusty air under a roof. This lies on every surface (matter/matter.js) and is the same everywhere; what hangs in the air at a certain place is in mist.js, and light that is seen in it in shafts.js. */
import { cameraPosition, exp, length, max, mix, normalize, vec3 } from '../../../../three.js';
import { Air } from '../inputs/air.js';
import { skyAt } from '../lights/dome.js';

export const haze = (c, P) => {
  const d = P.sub(cameraPosition).toVar();
  return mix(c, skyAt(normalize(vec3(d.x, max(d.y, 0).mul(0.3), d.z))).mul(0.82), exp(length(d).mul(Air.haze).negate()).oneMinus());
};
