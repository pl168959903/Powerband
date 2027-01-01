/* Steady-state curves, worked out in two workers at a time. */
import { curveSource } from './threads.js';
import { Core } from '../sim/core.js';
import { log } from '../log.js';
import { S, emit } from '../state.js';

let jobs = [], jobId = 0, useWorker = true;
export function runCurve() {
  const id = ++jobId, rp = Core.curveRpms(S.cfg), out = Array(rp.length); let left = rp.length; emit('calc', 0, rp.length);
  for (const w of jobs) w.terminate(); jobs = [];
  const done = (i, p) => { if (id !== jobId) return; out[i] = p; left--; emit('calc', rp.length - left, rp.length); if (!left) { S.curve = out; for (const w of jobs) w.terminate(); jobs = []; emit('curve'); } };
  const inPage = async () => { for (let i = 0; i < rp.length && id === jobId; i++) { if (!out[i]) done(i, Core.point(S.cfg, rp[i])); await new Promise(r => setTimeout(r, 8)); } };
  if (!useWorker) return inPage();
  try {
    const url = URL.createObjectURL(new Blob([curveSource()], { type: 'text/javascript' }));
    for (let k = 0; k < 2; k++) { const w = new Worker(url); jobs.push(w); w.onmessage = e => done(...e.data); w.onerror = e => { if (useWorker) { log.warn('曲線', '背景執行緒壞了，改由網頁自己算', { message: e.message }); useWorker = false; runCurve(); } }; w.postMessage({ cfg: S.cfg, list: rp.map((r, i) => [i, r]).filter((_, i) => i % 2 === k) }); }
  } catch (e) { useWorker = false; inPage(); }
}
