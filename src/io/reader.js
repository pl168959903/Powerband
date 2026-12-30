/* A worker that fetches a model and lays it out (models.js, model), so that the page goes on meanwhile. Then it draws the vehicle as lines, for the start screen */
import { bytes } from './models.js';
import { trace } from './lines.js';
import { goods, layout } from './unpack.js';

onmessage = async ({ data: { id, url } }) => {
  try {
    const raw = await layout(await bytes(url, (done, all) => postMessage({ id, done, all }))), copy = { meta: raw.meta, parts: raw.parts.map(({ n, m, once, side, rider, box, pos, ix }) => ({ n, m, once, side, rider, box, pos: pos.slice(), ix: ix.slice() })) };
    postMessage({ id, raw }, goods(raw)); let q = new Int16Array(0); try { q = trace(copy); } catch (e) { } postMessage({ id, lines: q }, [q.buffer]);
  } catch (e) { postMessage({ id, error: e.message }); }
};
