/* A worker that fetches a model and lays it out (models.js, model), so that the page goes on meanwhile */
import { bytes } from './models.js';
import { goods, layout } from './unpack.js';

onmessage = async ({ data: { id, url } }) => {
  try { const raw = await layout(await bytes(url, (done, all) => postMessage({ id, done, all }))); postMessage({ id, raw }, goods(raw)); } catch (e) { postMessage({ id, error: e.message }); }
};
