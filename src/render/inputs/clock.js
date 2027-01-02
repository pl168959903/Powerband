/* The time, in seconds, for all that moves by itself: water, clouds, rain, cloth. */
import { shared } from '../tools/nodes.js';

export const Clock = { now: shared(0) };

export function setClock(seconds) {
  Clock.now.value = seconds;
}
