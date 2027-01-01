/* Streaks and depth of field in one go. Both look at several points around the one in question and take the mean; something that moves and is out of focus does both at once, and it costs only as much as one of them. */
import { Break, If, Loop, float, max, min, mix, select, step, vec3 } from '../../../../three.js';
import { Q } from '../quality.js';
import { see } from './view.js';

/* MOST: the loops end here at the latest; how many points are really looked at is said by Q.streaks and Q.focus, whichever asks for more, and twice as many for wide discs. BRIGHT: no light counts for more */
const MOST = 14,
  BRIGHT = 24;

/* p: the point (view.look), streak and soft: what streaks.js and focus.js say about it, j: a figure scattered from pixel to pixel */
export function gather(view, streaks, p, streak, soft, j) {
  const sum = p.colour.rgb.toVar(),
    n = float(1).toVar(),
    moving = streak.long.greaterThan(1),
    all = max(select(moving, Q.streaks, float(0)), select(soft.size.greaterThan(0.5), Q.focus.mul(soft.more), float(0))).toVar();
  const loop = (most, many, f) =>
    Loop(most, ({ i }) => {
      const k = float(i).toVar();
      If(k.greaterThanEqual(many), () => {
        Break();
      });
      f(k, k.add(j).div(many).sub(0.5).toVar());
    });
  /* on a wheel only what belongs to the vehicle counts */
  If(streak.turns, () => {
    const around = streak.around();
    loop(MOST, Q.streaks, (i, k) => {
      const t = see(view.scene, around(k).add(soft.disc(i, Q.streaks.mul(soft.more), j))).toVar();
      sum.addAssign(t.rgb.mul(t.a.max(0)));
      n.addAssign(t.a.max(0));
    });
  }).ElseIf(all.greaterThan(0), () => {
    If(soft.size.greaterThan(1), () => {
      n.assign(mix(0.3, 0.01, soft.wide));
      sum.mulAssign(n);
    });
    loop(2 * MOST, all, (i, k) => {
      const at = streaks.inside(p.q.add(streak.way.mul(k)).add(soft.disc(i, all, j))).toVar();
      /* what lies behind the vehicle takes nothing from it */
      If(soft.wide.lessThan(1), () => {
        const t = see(view.scene, at).toVar(),
          ok = select(p.behind.greaterThan(0.5), step(t.a, 0.5), float(1)).mul(soft.wide.oneMinus()).toVar();
        sum.addAssign(min(t.rgb, vec3(BRIGHT)).mul(ok));
        n.addAssign(ok);
      });
      If(soft.wide.greaterThan(0), () => {
        const t = see(soft.far, at).mul(soft.wide).toVar();
        sum.addAssign(t.rgb);
        n.addAssign(t.a);
      });
    });
  });
  return sum.div(n).toVar();
}
