/* Small helpers that know neither the page nor the engine. */
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), copy = o => JSON.parse(JSON.stringify(o));
export const nf = (x, d = 0) => (Math.abs(x) < .5 * 10 ** -d ? 0 : x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const peak = (a, k) => a.reduce((x, y) => y[k] > x[k] ? y : x);
/* what kind of device this is */
export const asked = matchMedia('(prefers-reduced-motion:reduce)').matches, wideMq = matchMedia('(min-width:900px) and (min-height:501px)'), touch = matchMedia('(pointer:coarse)').matches;
/* calm: next to nothing moves by itself, because the device asks for that (asked) and the user has said in the settings that the page is to follow it (S.look.play false). Otherwise all moves: the page is made of movement, and standing still it looks broken. The style sheets go by the class, which index.html has from the start */
export let calm = false;
export function moves(play = true) { calm = asked && !play; document.documentElement.classList.toggle('moves', !calm); }
