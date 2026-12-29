/* Fetches the 3D models and the picture of the sky. A model file is one of two kinds, told apart by how it begins, not by its name: packed by the tools of the vehicle repository, or a .glb made by check/pack.js from what a modeller handed in. */
import { isGlb, open } from './glb.js';
import { MODELS } from '../version.js';

export const modelUrl = id => 'm/' + id + '.bin?v=' + MODELS;
export async function bytes(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); const b = await r.arrayBuffer(), u = new Uint8Array(b);
  if (u[0] !== 31 || u[1] !== 139) return b;                                     // some servers unpack it on the way
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
/* what a model file (unpacked, as bytes() gives it) says about its vehicle: { meta, look } */
export const about = b => { if (isGlb(b)) return open(b).G.scenes[0].extras.powerband; const { meta, look } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, new DataView(b).getUint32(0, true)))); return { meta, look }; };
