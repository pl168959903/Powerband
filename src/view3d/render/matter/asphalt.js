/* A road of asphalt, as every place takes it: what it looks like (kit/patterns.js) and its relief (relief.js) in one. */
import { float, max, vec4 } from '../../../../three.js';
import { CRACK, asphalt, cracks, openCrack } from '../../kit/patterns.js';
import { relief } from './relief.js';

/* w: metres along the road and across; P, V: see matter.js; lane: metres from the middle of the lane, row: which lane.
   much: how much of the road is asphalt there: its stones are left out in gutters and the like, which the place paints over it.  holes: what else is let into it: { deep(o), most }, see relief.js
   Gives: w, lane: the point that is really seen there; all that the place paints on the road has to be taken from it. al, g, flat: to be changed by paintLine() and by the place; then look(): what of this goes into the look of the material. down: how far down in a hole, metres */
export function paved(w, P, V, { lane, row = float(0), much = float(1), holes }) {
  const c = cracks(w, row).toVar(),
    deep = o => (holes ? max(openCrack(c, o), holes.deep(o)) : openCrack(c, o)),
    r = relief(w, P, V, { much, holes: { deep, most: Math.max(CRACK, holes?.most || 0) } }),
    at = lane.add(r.o.y).toVar(),
    top = asphalt(r.w, at, row, r.stone, c.add(vec4(r.o, 0, 0)).toVar());
  return {
    ...top,
    w: r.w,
    lane: at,
    down: r.down,
    look: () => ({ normal: r.normal(top.flat), open: r.low.mul(top.flat.oneMinus()).mul(-0.45).add(1) })
  };
}
