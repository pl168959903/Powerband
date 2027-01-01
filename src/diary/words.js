/* An entry of the log as text: one line, what belongs to it (where an error was made) indented below.
     seconds since the page was opened, level, [part] what {data} */
const LEVEL = { error: '錯誤', warn: '警告', note: '經過', begin: '開始', fine: '細節' }, LONG = 6000;

/* the address of the page says where it was opened and nothing else of use; what stands behind a ? neither */
const HOME = new URL('../../', import.meta.url).href;
const clean = s => s.replaceAll(HOME, '').replace(/(https?:\/\/[^\s?)'"]*)\?[^\s)'":]*/g, '$1').replace(/(\.\w{2,4})\?v=[\w.]+/g, '$1').slice(0, LONG);

/* figures are rounded: nobody needs sixteen digits. An error keeps where it was made */
const plain = (k, v) => v instanceof Error ? about(v) : typeof v === 'number' ? isFinite(v) ? +v.toFixed(Math.abs(v) < 10 ? 3 : 1) : String(v) : typeof v === 'function' ? undefined : v;
export const about = e => e instanceof Error ? clean(e.stack?.includes(e.message) ? e.stack : `${e.name}: ${e.message}\n${e.stack || ''}`) : clean(typeof e === 'string' ? e : tell(e));
function tell(data) {
  try { return JSON.stringify(data, plain) ?? String(data); } catch (e) { return String(data); }
}
export function line({ t, level, part, what, data }) {
  let more = '', below = '';
  if (data && typeof data === 'object' && !(data instanceof Error)) {
    const { at, ...rest } = data;      // at: where in the program, on lines of its own
    if (Object.keys(rest).length) more = ' ' + tell(rest);
    if (at) below = '\n' + clean(String(at));
  } else if (data !== undefined) below = '\n' + about(data);
  return `${(t / 1000).toFixed(3).padStart(9)} ${LEVEL[level]} [${part}] ${clean(what + more) + below}`.replace(/\n+(?=.)/g, '\n            ') + '\n';
}
