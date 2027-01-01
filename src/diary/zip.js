/* Several files in one: as a .zip, which every phone and computer can open. files: [[name, Blob], …]; they are packed where the browser can do that */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 8; k--;) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n; });
async function crc(blob) {
  let c = -1;
  const from = blob.stream().getReader();
  for (; ;) { const { done, value } = await from.read(); if (done) return ~c >>> 0; for (let i = 0; i < value.length; i++) c = TABLE[(c ^ value[i]) & 255] ^ c >>> 8; }
}
async function pack(blob) {
  try { return [8, await new Response(blob.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob()]; } catch (e) { return [0, blob]; }
}
/* numbers as they stand in such a file: [how many bytes, value], … */
function bytes(l) {
  const b = new Uint8Array(l.reduce((a, [n]) => a + n, 0));
  let o = 0;
  for (let [n, v] of l) while (n--) { b[o++] = v & 255; v = Math.floor(v / 256); }
  return b;
}
export async function zip(files) {
  const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, day = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  const out = [], list = [];
  let at = 0;
  for (const [title, blob] of files) {
    /* the names are written in UTF-8: flag 0x800 */
    const name = new TextEncoder().encode(title), sum = await crc(blob), [how, data] = await pack(blob);
    const head = [[2, 20], [2, 0x800], [2, how], [2, time], [2, day], [4, sum], [4, data.size], [4, blob.size], [2, name.length], [2, 0]];
    list.push(bytes([[4, 0x02014b50], [2, 20], ...head, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), name);
    out.push(bytes([[4, 0x04034b50], ...head]), name, data);
    at += 30 + name.length + data.size;
  }
  const size = list.reduce((a, b) => a + b.length, 0);
  return new Blob([...out, ...list, bytes([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], { type: 'application/zip' });
}
