/* The tunnel in figures, metres: C the middle of the vault, H half as wide as it is, DOOR, CALL: the ways out and the cabinets, how often and where */
import { mod } from '../../../../three.js';

/* C: the middle, H: half as wide as the tube.  DOOR: where the ways out are (every so many metres, the first one), CALL: the same for the emergency telephones */
export const C = -1.65,
  H = 5.55,
  DOOR = [200, 60],
  CALL = [100, 32],
  away = (wx, [d, x]) => mod(wx.sub(x).add(d / 2), d).sub(d / 2);
