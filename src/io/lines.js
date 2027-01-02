/* A vehicle as lines (lines/, some vehicles to a file: made.js says which), for the start screen and the list of vehicles. dev/lines.mjs makes them from the model and stores them small: curves, in whole millimetres, column by column.
   Gives whole numbers, nine for each line: two points in tenths of a millimetre, and the direction in which that spot faces, ten thousand long. The first nine say how many lines the body, the front and the rear wheel have, then x of the axle and radius of both wheels */
import { bytes, linesUrl } from './models.js';

/* those of one vehicle out of what such a file holds: how long its list is, the list { id: [where it begins after the list, how long] }, and then all of them */
const out = (b, id) => { const n = new DataView(b).getUint32(0, true), [o, long] = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))[id]; return b.slice(4 + n + o, 4 + n + o + long); };

const had = new Map();
export function unpack(buf) {
  const head = new Int16Array(buf, 0, 9), n = head[0] + head[1] + head[2], b = new Uint8Array(buf, 18), out = new Int16Array(n * 9 + 9); out.set(head); let free = 0; for (let i = 0; i < n; i++) if (!b[i]) free++;
  let o = n; const column = k => { const c = new Int32Array(k); for (let i = 0; i < k; i++) { const z = b[o + i] << 8 | b[o + k + i]; c[i] = z >>> 1 ^ -(z & 1); } o += 2 * k; return c; }, A = [free, free, free].map(column), B = [n, n, n].map(column), N = [n, n, n].map(column);
  for (let c = 0; c < 3; c++) { let p = 0, m = 0, f = 0; for (let i = 0; i < n; i++) { const k = i * 9 + 9 + c, a = b[i] ? p : p + A[c][f++]; p = a + B[c][i]; m += N[c][i]; out[k] = a * 10; out[k + 3] = p * 10; out[k + 6] = m * 312.5; } }
  return out;
}
/* the lines of a vehicle; from the device when they have been fetched before */
export function lines(id) { if (!had.has(id)) { had.set(id, bytes(linesUrl(id)).then(b => unpack(out(b, id)))); had.get(id).catch(() => had.delete(id)); if (had.size > 100) had.delete(had.keys().next().value); } return had.get(id); }
