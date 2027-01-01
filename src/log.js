/* The one way to write something into the log. Whoever has something to say calls log.…; where it is kept (diary/keep.js) is nobody else's business. What is said before somebody listens is held back, so nothing of the start is lost.
   sim/ and view3d/ do not use this: they are given a function (say) by whoever calls them, because they are to work without this page.
     part    who says so, in a word or two
     what    what has happened, in one line
     data    figures and names, as plain data. Never anything about the person who uses the page */

const HELD = 400;
/* the same complaint again and again, sixty times a second: so many are let through within so many milliseconds, then only their number is given */
const SAME = 4, WITHIN = 10000;

const held = [], ears = [], seen = new Map();
let deep = false;

function put(level, part, what, data) {
  const e = { t: performance.now(), level, part, what: String(what), data };
  if (level === 'error' || level === 'warn') {
    const key = part + e.what.slice(0, 120), q = seen.get(key) || { n: 0, since: e.t, left: 0 };
    if (e.t - q.since > WITHIN) Object.assign(q, { n: 0, since: e.t });
    if (seen.size > 200) seen.clear();
    seen.set(key, q);
    if (++q.n > SAME) return void q.left++;
    if (q.left) e.data = { ...(typeof data === 'object' ? data : { data }), 省略相同的: q.left };
    q.left = 0;
  }
  if (ears.length) for (const f of ears) f(e);
  else if (held.length < HELD) held.push(e);
}

export const log = {
  /* something does not work */
  error: (part, what, data) => put('error', part, what, data),
  /* it works, but not as it should */
  warn: (part, what, data) => put('warn', part, what, data),
  /* what is going on */
  note: (part, what, data) => put('note', part, what, data),
  /* so much that it is only kept when the user has asked for it (詳細記錄). Ask `deep` first where it takes time to put the data together */
  fine: (part, what, data) => { if (deep) put('fine', part, what, data); },
  get deep() { return deep; },
  set deep(on) { deep = on; },
  /* something that takes a while begins. It is kept at once, so that a page that dies in between has said what it was doing. span() does both ends of it */
  begin: (part, what, data) => put('begin', part, what, data),
  /* Something that takes a while: says that it begins, and gives a function to be called at its end with what came of it. A page that dies in between has then said what it was doing */
  span(part, what, data) {
    const t = performance.now();
    put('begin', part, what, data);
    return (more, level = 'note') => put(level, part, `${what}：${level === 'note' ? '好了' : '失敗'}`, { ms: Math.round(performance.now() - t), ...more });
  }
};
/* f gets every entry: { t: milliseconds since the page was opened, level: error | warn | note | begin | fine, part, what, data } */
export function hear(f) {
  ears.push(f);
  for (const e of held.splice(0)) f(e);
}
/* for those who are given a function instead: say(level, what, data) */
export const sayer = part => (level, what, data) => log[level](part, what, data);
