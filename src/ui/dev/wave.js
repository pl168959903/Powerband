/* How many pictures a second there are, as a running line: time goes to the right, the newest at the right end, and the height is the rate, from 0 at the bottom to what is wanted at the top line. Level while all goes smoothly, a dip where it stutters. The other line is half of what is wanted.
   A picture that comes soon after a late one makes good for it: that is no higher rate than was wanted, so the line never goes above. With every picture the whole moves on by one step, so next to nothing is drawn */
import { make } from '../frame/dom.js';
import { level } from './items.js';

const W = 164, H = 52, STEP = 2, THICK = 2, TOP = 6;      // twice as many points as the style sheet gives it room.  TOP: where the line for what is wanted lies
const INK = ['#3dff7c', '#ffd400', '#ff3b38'], LINE = 'rgba(234,252,255,.3)';

export function wave() {
  const e = make('div', 'wave', '<span><i></i><i>0</i></span><canvas></canvas>'), most = e.querySelector('i'), c = e.lastChild, g = (c.width = W, c.height = H, c.getContext('2d'));
  const up = share => H - THICK - Math.min(1, share) * (H - THICK - TOP), lines = [1, .5].map(x => Math.round(up(x)));
  let was = null, aim = 0;      // the height of the last one, and how many a second there should have been
  g.lineWidth = THICK;
  g.lineCap = 'round';
  return {
    e,
    clear() { g.clearRect(0, 0, W, H); was = null; },
    add(ms, goal) {
      const y = up(1e3 / ms / goal);
      if (goal !== aim) { was = null; most.textContent = Math.round(goal); }
      aim = goal;
      g.globalCompositeOperation = 'copy';
      g.drawImage(c, -STEP, 0);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = LINE;
      for (const l of lines) g.fillRect(W - STEP, l, STEP, 1);
      g.strokeStyle = INK[level(ms, goal)];
      g.beginPath();
      g.moveTo(W - THICK - STEP, was ?? y);
      g.lineTo(W - THICK, y);
      g.stroke();
      was = y;
    }
  };
}
