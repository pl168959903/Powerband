/* The time from one picture to the next as a running graph: one column for each, the newest at the right. The line is at 1/60 of a second. With every picture the whole moves on by one column, so next to nothing is drawn */
import { make } from '../frame/dom.js';
import { level } from './items.js';

const W = 150, H = 44, FULL = 50;      // thousandths of a second from bottom to top
const INK = ['#3dff7c', '#ffd400', '#ff3b38'], LINE = 'rgba(234,252,255,.4)';

export function wave() {
  const e = make('canvas'), g = (e.width = W, e.height = H, e.getContext('2d')), line = Math.round(H * (1 - 1e3 / 60 / FULL));
  const clear = () => { g.clearRect(0, 0, W, H); g.fillStyle = LINE; g.fillRect(0, line, W, 1); };
  clear();
  return {
    e, clear,
    add(ms, goal) {
      const h = Math.max(1, Math.round(Math.min(1, ms / FULL) * H));
      g.globalCompositeOperation = 'copy';
      g.drawImage(e, -1, 0);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = INK[level(ms, goal)];
      g.fillRect(W - 1, H - h, 1, h);
      g.fillStyle = LINE;
      g.fillRect(W - 1, line, 1, 1);
    }
  };
}
