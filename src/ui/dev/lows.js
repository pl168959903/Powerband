/* How bad the worst pictures are, as every tool for testing devices says it: of the last KEEP pictures the slowest hundredth (1% low) or thousandth (0.1% low) is taken, and the mean of them given as pictures a second. The mean rate hides a stutter, this does not */
const KEEP = 2000;      // half a minute at 60 a second

export function lows() {
  const all = new Float32Array(KEEP);
  let n = 0, at = 0;
  return {
    clear() { n = at = 0; },
    /* ms: from one picture to the next */
    add(ms) { all[at] = ms; at = (at + 1) % KEEP; n = Math.min(KEEP, n + 1); },
    /* for each share pictures a second; null: there are too few yet for even one of them to be in that share */
    of(shares) {
      const slow = all.slice(0, n).sort().reverse();
      return shares.map(s => { const k = Math.floor(n * s + 1e-6); return k ? 1e3 * k / slow.subarray(0, k).reduce((a, b) => a + b, 0) : null; });
    }
  };
}
