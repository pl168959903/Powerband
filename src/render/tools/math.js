/* Small functions for figures, without three.js */
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  mix = (a, b, t) => a + (b - a) * t,
  /* x on a ring of n: from -n/2 to n/2 */
  round = n => x => ((((x + n / 2) % n) + n) % n) - n / 2;
/* room for n things: 1, 2, 4, 8, … */
export const rooms = n => 2 ** Math.ceil(Math.log2(Math.max(1, n)));
/* a scattered figure between 0 and 1, the same one for the same i */
export const hash = i => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
