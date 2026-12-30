/* How often the picture is drawn. A phone that draws sixty times a second what nobody sees, or what does not change, gets hot for nothing. So:
   a window that covers all of it: none. The vehicle moves, somebody touches the screen, or anything happens (an event, state.js): all. It stands with the engine idling, or in the rain, or the camera is in somebody's hand: thirty a second; with the engine off that ends when nobody has touched anything for half a minute.
   The engine is off and nothing moves: none, once the heat behind the pipes has gone; the last picture stays. The next touch brings it back at once */
import { S } from '../../../state.js';

const EASY = 1e3 / 30, STAND = 4000, HAND = 1500, WARM = 9000, GONE = 30000; let hand = 0, moved = 0, ran = 0;
for (const e of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown']) addEventListener(e, () => hand = performance.now(), { capture: true, passive: true });
/* milliseconds from one picture to the next. now: the time. on: the engine runs. moves: the vehicle does. busy: something is being changed or got ready. alive: something in the picture moves by itself. covered: nothing of it can be seen */
export function pause(now, { on, moves, busy, alive, covered }) {
  if (on) ran = now; if (moves) moved = now; if (covered) return Infinity;
  const calm = now - Math.max(hand, S.stir); if (moves || busy || now - moved < STAND || calm < HAND) return 0; return on || now - ran < WARM || alive && calm < GONE ? EASY : Infinity;
}
