/* The small plate with the number of pictures a second, and by which way they are drawn. Switched on in the settings (畫面 → 顯示幀率) */
import { S, on } from '../state.js';
import { $ } from './frame/dom.js';

export default function () {
  const e = $('meter'); let n = 0, drawn = 0, since = 0, by = '';
  const show = () => { e.hidden = !S.look.show; n = drawn = 0; since = 0; }; for (const w of ['look', 'boot']) on(w, show);
  on('drew', gpu => { drawn++; by = gpu; });
  on('frame', (s, dt, now) => { if (e.hidden) return; n++; if (!since) { since = now; n = drawn = 0; return; } const in3D = by && S.view === 'listen' && $('app').classList.contains('scene'); if (now - since < (in3D && !drawn ? 2000 : 500)) return; const f = Math.round((in3D ? drawn : n) * 1e3 / (now - since)); e.textContent = `${in3D ? by + ' ' : ''}${f} fps`; since = now; n = drawn = 0; });
}
