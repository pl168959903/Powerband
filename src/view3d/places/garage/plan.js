/* Where things stand in the garage, metres */
import { mod, smoothstep, vec2, vec3 } from '../../../../three.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { band } from '../../render/tools/nodes.js';

/* Pillars stand every 8 m, the first at 4; between two of them are three bays. WALL: every so often a wall with a gate for the cars divides the building, as the fire brigade wants it. In the gates hang shutters: open for the vehicle and for whoever looks at it, down further away, so that nobody looks down an endless aisle.  LIFT: where the doors to the stairs are */
export const WALL = [120, 32],
  LIFT = [120, 80],
  beside = (wx, [d, x]) => mod(wx.sub(x).add(d / 2), d).sub(d / 2);
export const beamAlong = () =>
  mat(({ W, wx }) => ({
    color: vec3(0.36, 0.355, 0.34)
      .mul(
        spots(vec2(wx, W.y.add(W.z)), 0.2, 0.5)
          .g.mul(0.3)
          .add(0.75)
      )
      .mul(band(mod(wx, 2.4), 1.2, 0.014).mul(0.5).oneMinus()),
    gloss: 0.1,
    open: smoothstep(2.95, 2.7, W.y).mul(0.3).add(0.7)
  }));
