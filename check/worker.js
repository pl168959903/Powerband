/* Does the work of the preview page beside it, so that the picture goes on: puts the files together, checks them, and packs them the way the tools do for the site, first quickly, then with the soft shadows. */
import { examine } from './merge.js';
import { pack } from './pack.js';
import { changes, info, report } from './rules.js';
import { open } from '../src/io/glb.js';

let last = 0;
onmessage = async ({ data: { n, files, base, id, name, draw } }) => {
  last = n; const say = (kind, more, move) => postMessage({ n, kind, ...more }, move || []);
  try {
    const { J, M, r } = examine(files, base), can = !r.part && r.wheels[0] && r.wheels[1] && r.wheels[0].at[0] > r.wheels[1].at[0] && r.wheels[0].R < 1; say('checked', { list: r.list, facts: r.facts, diff: r.diff ? changes(r.diff) : null, info: info(open(J.buf)), text: report(name || J.name, r), can: !!can, buf: J.buf });
    if (draw && can) for (const ao of [false, true]) { await new Promise(ok => setTimeout(ok)); if (last !== n) return; let t = 0; const p = await pack(M, r, base, { id, ao, step: s => { const now = Date.now(); if (now - t > 150) { t = now; say('step', { s }); } } }); say('model', { buf: p.buf, done: ao }, [p.buf]); }
  } catch (e) { say('failed', { text: e.message }); }
};
