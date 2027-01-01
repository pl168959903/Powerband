/* The time from one picture to the next as a running line, the newest at the right: level while all goes smoothly, a peak where it stutters. The thin line is where it should be. With every picture the whole moves on by one step, so next to nothing is drawn */
import { make } from '../frame/dom.js';
import { level } from './items.js';

const W = 192, H = 44, STEP = 2, THICK = 2, LOW = .5, FULL = 3;      // twice as many points as the style sheet gives it room.  LOW, FULL: at the bottom and at the top a picture takes so many times as long as it should
const INK = ['#3dff7c', '#ffd400', '#ff3b38'], LINE = 'rgba(234,252,255,.3)';

export function wave() {
  const e = make('canvas'), g = (e.width = W, e.height = H, e.getContext('2d')), up = times => H - THICK - Math.min(1, Math.max(0, (times - LOW) / (FULL - LOW))) * (H - 2 * THICK), line = Math.round(up(1));
  let was = null, aim = 0;      // the height of the last one, and how many a second there should have been
  g.lineWidth = THICK;
  g.lineCap = 'round';
  return {
    e,
    clear() { g.clearRect(0, 0, W, H); was = null; },
    add(ms, goal) {
      const y = up(ms * goal / 1e3);
      if (goal !== aim) was = null;
      aim = goal;
      g.globalCompositeOperation = 'copy';
      g.drawImage(e, -STEP, 0);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = LINE;
      g.fillRect(W - STEP, line, STEP, 1);
      g.strokeStyle = INK[level(ms, goal)];
      g.beginPath();
      g.moveTo(W - THICK - STEP, was ?? y);
      g.lineTo(W - THICK, y);
      g.stroke();
      was = y;
    }
  };
}
