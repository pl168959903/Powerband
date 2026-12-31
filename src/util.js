/* Small helpers that know neither the page nor the engine. */
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), copy = o => JSON.parse(JSON.stringify(o));
export const nf = (x, d = 0) => (Math.abs(x) < .5 * 10 ** -d ? 0 : x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const peak = (a, k) => a.reduce((x, y) => y[k] > x[k] ? y : x);
/* what kind of device this is */
export const asked = matchMedia('(prefers-reduced-motion:reduce)').matches, wideMq = matchMedia('(min-width:900px) and (min-height:501px)'), touch = matchMedia('(pointer:coarse)').matches;
/* calm: next to nothing moves by itself, because the device asks for that (asked), unless the user wants to see it all the same (S.look.move). The style sheets go by the class */
export let calm = asked;
export function moves(always) { calm = asked && !always; document.documentElement.classList.toggle('moves', !!always); }
