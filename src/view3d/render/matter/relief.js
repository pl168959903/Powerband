/* Relief: a road that is not flat. Near the camera the line of sight is followed down between the stones, a few steps, until it meets one: so stones hide each other and the edge of a hole hides its wall, as they do in truth. What the surface looks like is then taken from there, and all that lies on it, paint, tar, dirt, goes along. Further away only the light still shows that there are stones.
   The tops of the stones are the plane that is drawn, and all else lies deeper. So the road stays where it is, under the tyres as well. */
import { Break, If, Loop, cameraPosition, dFdx, dFdy, float, length, log2, max, mix, normalize, select, smoothstep, vec2, vec3 } from '../../../../three.js';
import { Q } from '../quality.js';
import { STONES, stones } from './stones.js';

/* DEEP: metres from the top of the highest stones to the tar between them.  UNTIL: where the line of sight is not followed any more, metres from the camera.  FLAT: looking flatter than this (the sine of the angle) it is taken as no flatter: it would go past too many stones to see them.  WALLS: steps down into a hole, CLOSER: and then so many times half a step back or forth */
const DEEP = 0.0024,
  UNTIL = 6.5,
  FLAT = 0.14,
  WALLS = 6,
  CLOSER = 3;
/* metres up for one to the side, where the picture of the stones says 1 */
const STEEP = (DEEP * 512) / STONES;
/* w: the point, metres along the road and across; P, V: see matter.js.
   much: how much the stones stand out, 0 .. 1: not at all in concrete.  holes: { deep(o), most }: how deep a hole is, metres, o metres (a vec2) beside w, and how deep the deepest one: joints, gratings, cracks
   Gives: w: the point that is seen there, o: how far beside the other one, stone: stones() there, down: how far down into a hole, metres, and normal(flat): which way it faces; flat: how much lies over the stones, from asphalt().  low: 1 in the hollows, 0 on top: less light from all around gets there */
export function relief(w, P, V, { much = float(1), holes } = {}) {
  const dx = dFdx(w).toVar(),
    dy = dFdy(w).toVar(),
    o = vec2(0).toVar(),
    down = float(0).toVar(),
    near = smoothstep(UNTIL, UNTIL * 0.6, length(P.sub(cameraPosition)));
  const k = near.mul(DEEP).mul(much).toVar();
  If(near.greaterThan(0).and(Q.relief.greaterThan(0)), () => {
    /* metres to the side for one down */
    const way = V.xz.negate().div(max(V.y, FLAT)).toVar(),
      level = max(
        log2(
          length(dx)
            .mul(length(dy))
            .sqrt()
            .mul(512 / STONES)
        ),
        0
      ).toVar(),
      /* of the last step: how far down, and by how much the surface still lay deeper */
      t0 = float(0).toVar(),
      gap0 = float(1).toVar();
    Loop(Q.relief.toInt(), ({ i }) => {
      const t = float(i).add(1).div(Q.relief).toVar(),
        gap = stones(w.add(way.mul(t.mul(k))))
          .level(level)
          .r.oneMinus()
          .sub(t)
          .toVar();
      If(gap.lessThanEqual(0), () => {
        t0.assign(mix(t0, t, gap0.div(gap0.sub(gap).max(1e-4))));
        Break();
      });
      t0.assign(t);
      gap0.assign(gap);
    });
    o.assign(way.mul(t0.mul(k)));
    if (holes)
      If(holes.deep(o).greaterThan(0.004), () => {
        const by = float(holes.most / WALLS).toVar(),
          t = float(0).toVar();
        Loop(WALLS, () => {
          t.addAssign(by);
          If(holes.deep(way.mul(t)).lessThanEqual(t), () => {
            Break();
          });
        });
        Loop(CLOSER, () => {
          by.mulAssign(0.5);
          t.addAssign(by.mul(select(holes.deep(way.mul(t)).greaterThan(t), float(1), float(-1))));
        });
        t.addAssign(by); // so that it lies in the wall, not before it
        o.assign(way.mul(t));
        down.assign(t.mul(near));
      });
  });
  const at = w.add(o).toVar(),
    stone = stones(at).grad(dx.div(STONES), dy.div(STONES)).toVar(),
    steep = stone.ba.sub(0.5).mul(STEEP).mul(much).toVar();
  return {
    w: at,
    o,
    stone,
    down,
    normal: (flat = float(0)) => normalize(vec3(steep.x.mul(flat.oneMinus()).negate(), 1, steep.y.mul(flat.oneMinus()).negate())),
    low: stone.r.oneMinus().mul(much)
  };
}
