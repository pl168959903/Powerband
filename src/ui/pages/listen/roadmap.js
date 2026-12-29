/* The road from above, and how the pitch falls as a vehicle goes by. */
import { inSpeed } from '../../../drive.js';
import { Core } from '../../../sim/core.js';
import { S, dist } from '../../../state.js';
import { $ } from '../../frame/dom.js';
import { clamp, nf } from '../../../util.js';

export function roadmap() {
  const roadCv = $('roadCv'), g2 = roadCv.getContext('2d'), CSS = getComputedStyle(document.documentElement), ink = k => CSS.getPropertyValue('--' + k).trim();
  const C1 = { ink: ink('ink'), mut: ink('mut'), line: ink('line'), p2: ink('p2'), s1: ink('s1'), s2: ink('s2'), grid: ink('grid') };
  function vehicle(x, y, len, two, rev) {   // seen from above, pointing right
    g2.save(); g2.translate(x, y); g2.fillStyle = C1.ink; const w = two ? len * .26 : len * .42; g2.beginPath(); g2.roundRect(-len / 2, -w / 2, len, w, two ? [w / 2] : [len * .1, len * .2, len * .2, len * .1]); g2.fill();
    if (two) { g2.fillRect(len * .2, -len * .22, len * .07, len * .44); g2.fillStyle = C1.s1; g2.beginPath(); g2.arc(-len * .05, 0, len * .15, 0, 7); g2.fill(); } else { g2.fillStyle = '#000'; g2.fillRect(len * .1, -w * .38, len * .13, w * .76); g2.fillRect(-len * .34, -w * .34, len * .09, w * .68); }
    g2.restore();
  }
  function drawRoad(s) {
    const far = dist(), W = roadCv.clientWidth, H = roadCv.clientHeight, k = Math.min(3, devicePixelRatio || 1); if (!W || H < 20) return; if (roadCv.width !== Math.round(W * k) || roadCv.height !== Math.round(H * k)) { roadCv.width = Math.round(W * k); roadCv.height = Math.round(H * k); } g2.setTransform(k, 0, 0, k, 0, 0); g2.clearRect(0, 0, W, H);
    const two = S.cfg.mass < 400, num = '600 14px "Barlow Semi Condensed","Noto Sans TC",sans-serif', small = H < 190, bare = H < 100, tiny = H < 56; g2.font = num; g2.textBaseline = 'middle';
    if (!S.road) {                                       // close-up with the listener marked
      const len = Math.min(W * .34, H * .9, 230), cx = W * .56, cy = H * .5; g2.fillStyle = C1.p2; g2.fillRect(0, cy - len * .34, W, len * .68); vehicle(cx, cy, len, two); const lx = S.seat === 'in' ? cx + (two ? -len * .05 : len * .02) : cx - len * 1.05, r = Math.max(7, len * .05);
      g2.fillStyle = C1.s2; g2.beginPath(); g2.arc(Math.max(20, lx), cy - (S.seat === 'in' && !two ? len * .1 : 0), r, 0, 7); g2.fill(); g2.fillStyle = C1.ink; g2.textAlign = 'center'; g2.fillText('你', Math.max(20, lx), Math.min(H - 8, cy + (S.seat === 'in' ? len * (two ? .28 : .21) + 10 : r + 12))); return;
    }
    const span = W < 520 ? 75 : 130, X = x => W / 2 + x / span * W / 2, rw = tiny ? 18 : small ? 30 : 46, ry = tiny ? 10 : small ? 26 : H * .2, dy = tiny ? (far - 2) / 14 : bare ? (far - 2) / 5 : 3 + Math.max(4, H * .5 - ry - rw / 2 - 18) * (far - 2) / 28, ly = ry + rw / 2 + (tiny ? 7 : 8) + dy;
    g2.fillStyle = C1.p2; g2.fillRect(0, ry - rw / 2, W, rw); g2.strokeStyle = C1.line; g2.setLineDash([14, 12]); g2.beginPath(); g2.moveTo(0, ry); g2.lineTo(W, ry); g2.stroke(); g2.setLineDash([]);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 2; i++) { g2.fillStyle = (i + j) % 2 ? '#000' : C1.ink; g2.fillRect(W / 2 - 6 + i * 6, ry - rw / 2 + j * rw / 8, 6, rw / 8); }
    /* pitch heard along the road: the drop gets sharper the closer you stand and the faster it goes */
    const v = S.dash || s.v > 3 ? s.v : inSpeed() / 3.6, y0 = Math.max(ly + 14, H * .5), y1 = H - 5, ym = (y0 + y1) / 2, f = x => Core.Pass.pitch(x, v, Math.hypot(far, 1.3)), top = Math.max(.08, f(-span) - 1) * 1.05, Y = q => ym - (q - 1) / top * (y1 - y0) / 2;
    const pc = q => (q >= 1 ? '+' : '−') + Math.abs((q - 1) * 100).toFixed(0) + '%';
    if (!bare) { g2.strokeStyle = C1.grid; g2.lineWidth = 1; g2.beginPath(); g2.moveTo(0, ym); g2.lineTo(W, ym); g2.stroke(); g2.strokeStyle = C1.s1; g2.lineWidth = 2.5; g2.beginPath(); for (let i = 0; i <= 240; i++) { const x = -span + i / 240 * 2 * span; g2[i ? 'lineTo' : 'moveTo'](X(x), Y(f(x))); } g2.stroke();
    g2.fillStyle = C1.mut; g2.textAlign = 'left'; g2.fillText('聽到的音高 ' + pc(f(-span)), 8, Y(f(-span)) + 13); g2.textAlign = 'right'; g2.fillText(pc(f(span)), W - 8, Y(f(span)) - 11); }
    g2.strokeStyle = C1.line; g2.beginPath(); g2.moveTo(W / 2, ry + rw / 2); g2.lineTo(W / 2, ly - 8); g2.stroke(); g2.fillStyle = C1.s2; g2.beginPath(); g2.arc(W / 2, ly, 7, 0, 7); g2.fill(); g2.fillStyle = C1.ink; g2.textAlign = 'left'; g2.fillText('你', W / 2 + 13, ly);
    if (S.linePass) { g2.textAlign = 'right'; g2.fillText(`衝線 ${nf(S.linePass.v * 3.6)} km/h`, W - 8, ly); }
    const len = tiny ? 20 : small ? 30 : 44, x = X(s.s); if (x > -len && x < W + len) { vehicle(x, ry, len, two); g2.fillStyle = C1.s1; const yy = Y(f(clamp(s.s, -span, span))); if (s.v > 1 && !bare) { g2.beginPath(); g2.arc(clamp(x, 5, W - 5), yy, 5, 0, 7); g2.fill(); } }
    else { g2.fillStyle = C1.ink; g2.textAlign = x < 0 ? 'left' : 'right'; g2.fillText(x < 0 ? `◀ ${nf(-s.s)} m` : `${nf(s.s)} m ▶`, x < 0 ? 10 : W - 10, ry); }
    const t = S.linePass ? `衝線 ${nf(S.linePass.v * 3.6)} km/h，音高 ${pc(S.linePass.up)} → ${pc(S.linePass.dn)}` : ''; if ($('lineOut').textContent !== t) $('lineOut').textContent = t;
  }
  /* how the pitch falls as it goes by, and where it is now */
  function drawStrip(s) {
    const far = dist(), W = roadCv.clientWidth, H = roadCv.clientHeight, k = Math.min(3, devicePixelRatio || 1); if (!W || H < 20) return; if (roadCv.width !== Math.round(W * k) || roadCv.height !== Math.round(H * k)) { roadCv.width = Math.round(W * k); roadCv.height = Math.round(H * k); } g2.setTransform(k, 0, 0, k, 0, 0); g2.clearRect(0, 0, W, H);
    const v = S.dash || s.v > 3 ? s.v : inSpeed() / 3.6, span = W < 520 ? 75 : 130, f = x => Core.Pass.pitch(x, v, Math.hypot(far, 1.3)), top = Math.max(.05, f(-span) - 1) * 1.05, X = x => W / 2 + x / span * W / 2, Y = q => H / 2 - (q - 1) / top * (H / 2 - 7), pc = q => (q >= 1 ? '+' : '−') + Math.abs((q - 1) * 100).toFixed(0) + '%';
    g2.shadowColor = 'rgba(0,0,0,.8)'; g2.shadowBlur = 4; g2.strokeStyle = C1.s1; g2.lineWidth = 2.5; g2.beginPath(); for (let i = 0; i <= 160; i++) { const x = -span + i / 160 * 2 * span; g2[i ? 'lineTo' : 'moveTo'](X(x), Y(f(x))); } g2.stroke();
    g2.font = '600 14px "Barlow Semi Condensed","Noto Sans TC",sans-serif'; g2.textBaseline = 'middle'; g2.fillStyle = C1.ink; g2.textAlign = 'left'; g2.fillText('聽到的音高 ' + pc(f(-span)), 2, Y(f(-span)) + 17); g2.textAlign = 'right'; { const w = g2.measureText('聽到的音高 ' + pc(f(-span))).width, v = S.linePass && '衝線 ' + nf(S.linePass.v * 3.6), t = [v && v + ' km/h　', v && v + '　', ''].find(q => q === '' || q && w + g2.measureText(q + pc(f(span))).width + 14 < W); g2.fillText(t + pc(f(span)), W - 2, Y(f(span)) - 16); }
    g2.beginPath(); g2.arc(clamp(X(s.s), 6, W - 6), Y(f(clamp(s.s, -span, span))), 6, 0, 7); g2.fill(); g2.shadowBlur = 0;
    const t = S.linePass ? `衝線 ${nf(S.linePass.v * 3.6)} km/h，音高 ${pc(S.linePass.up)} → ${pc(S.linePass.dn)}` : ''; if ($('lineOut').textContent !== t) $('lineOut').textContent = t;
  }
  return { drawRoad, drawStrip };
}
