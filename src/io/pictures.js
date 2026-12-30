/* The small pictures on the buttons of the menus, by vehicle (pics/<id>.bin, made by dev/pics.mjs): a head in JSON with the name and size of each, then the pictures one after the other, as WebP */
import { bytes, picturesUrl } from './models.js';

export async function pictures(id) {
  try {
    const b = await bytes(picturesUrl(id)), n = new DataView(b).getUint32(0, true), { list } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n;
    return new Map(list.map(([k, size]) => { const q = new Blob([new Uint8Array(b, o, size)]); o += size; return [k, q]; }));
  } catch (e) { return new Map(); }
}
