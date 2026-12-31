/* The rider that all vehicles share: data/rider.bin, written by tools/rider/make.py in the vehicle repository, where the layout is described.
   Gives { joints: where each joint is, axis: which way the grip in the right hand points, bones: their names, groups: [material, first index, how many], pos, nor, ao, bone: four per point, part: how much each of the four counts (they make 1), ix }. Metres, +x ahead, +y up, +z to the right, the middle between the hips is 0 */
import { bytes } from './models.js';

let held;
export const rider = () => held ||= bytes('data/rider.bin').then(read).catch(e => { held = null; throw e; });
export function read(b) {
  const d = new DataView(b), h = d.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, h))), n = H.n, at = 4 + h, q = { ...H, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), ao: new Float32Array(n), bone: new Uint8Array(n * 4), part: new Float32Array(n * 4), ix: new Uint16Array(H.f) };
  for (let i = 0, o = at; i < n; i++, o += 20) { for (let k = 0; k < 3; k++) { q.pos[i * 3 + k] = d.getInt16(o + k * 2, true) / H.scale; q.nor[i * 3 + k] = d.getInt8(o + 6 + k) / 127; } q.ao[i] = d.getUint8(o + 9) / 255; for (let k = 0; k < 4; k++) { q.bone[i * 4 + k] = d.getUint8(o + 10 + k); q.part[i * 4 + k] = d.getUint8(o + 14 + k) / 255; } }
  for (let i = 0, o = at + n * 20; i < H.f; i++, o += 2) q.ix[i] = d.getUint16(o, true); return q;
}
