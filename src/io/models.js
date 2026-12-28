/* Fetches the 3D models and the picture of the sky. */
import { MODELS } from '../version.js';

export const modelUrl = id => 'm/' + id + '.bin?v=' + MODELS;
export async function bytes(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); const b = await r.arrayBuffer(), u = new Uint8Array(b);
  if (u[0] !== 31 || u[1] !== 139) return b;                                     // some servers unpack it on the way
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
