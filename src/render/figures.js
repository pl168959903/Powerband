/* How fluent it is, in figures and as a line, for the plate that an app shows in a corner. Like options.js this needs nothing of three.js, so a page can have it before there is a picture.
   What the plate looks like, and which figures are on it, is the matter of the app. */

/* How bad it is that one picture takes ms where there should be `goal` in a second: 1 slow, 2 a stutter. LATE: also what a part of it, such as the program, may take at most */
export const LATE = 1.25;
const STUTTER = 2.2;
export const level = (ms, goal) => (ms > (1e3 / goal) * STUTTER ? 2 : ms > (1e3 / goal) * LATE ? 1 : 0);

/* How bad the worst pictures are, as every tool for testing devices says it: of the last KEEP pictures the slowest hundredth (1% low) or thousandth (0.1% low) is taken, and the mean of them given as pictures a second. The mean rate hides a stutter, this does not */
const KEEP = 2000; // half a minute at 60 a second
export function lows() {
  const all = new Float32Array(KEEP);
  let n = 0,
    at = 0;
  return {
    clear() {
      n = at = 0;
    },
    /* ms: from one picture to the next */
    add(ms) {
      all[at] = ms;
      at = (at + 1) % KEEP;
      n = Math.min(KEEP, n + 1);
    },
    /* for each share pictures a second; null: there are too few yet for even one of them to be in that share */
    of(shares) {
      const slow = all.slice(0, n).sort().reverse();
      return shares.map(s => {
        const k = Math.floor(n * s + 1e-6);
        return k ? (1e3 * k) / slow.subarray(0, k).reduce((a, b) => a + b, 0) : null;
      });
    }
  };
}

/* How many pictures a second there are, as a running line on a canvas: the newest at the right end, the height is the rate, from 0 at the bottom to what is wanted at the top line; the other line is half of that. The colour is level().
   A picture that comes soon after a late one makes good for it: that is no higher rate than was wanted, so the line never goes above. With every picture the whole moves on by one step, so next to nothing is drawn */
const W = 164,
  H = 52,
  STEP = 2,
  TOP = 6; // W, H: twice as many points as the page should give it room.  TOP: where the line for what is wanted lies
const INK = ['#3dff7c', '#ffd400', '#ff3b38'],
  LINE = 'rgba(234,252,255,.3)';
export function line(canvas) {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d'),
    up = share => H - STEP - Math.min(1, share) * (H - STEP - TOP),
    lines = [1, 0.5].map(x => Math.round(up(x)));
  let was = null, // the height of the last one
    aim = 0; // how many a second there should have been
  g.lineWidth = STEP;
  g.lineCap = 'round';
  return {
    clear() {
      g.clearRect(0, 0, W, H);
      was = null;
    },
    /* ms: from one picture to the next */
    add(ms, goal) {
      const y = up(1e3 / ms / goal);
      if (goal !== aim) was = null;
      aim = goal;
      g.globalCompositeOperation = 'copy';
      g.drawImage(canvas, -STEP, 0);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = LINE;
      for (const l of lines) g.fillRect(W - STEP, l, STEP, 1);
      g.strokeStyle = INK[level(ms, goal)];
      g.beginPath();
      g.moveTo(W - 2 * STEP, was ?? y);
      g.lineTo(W - STEP, y);
      g.stroke();
      was = y;
    }
  };
}
