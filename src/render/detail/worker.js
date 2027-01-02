/* A worker that does what coarse.js does, for one part after the other, so that the page goes on meanwhile (fine.js) */
import { coarse } from './coarse.js';

onmessage = async ({ data }) => {
  const few = await coarse(data);
  postMessage(few, [few.buffer]);
};
