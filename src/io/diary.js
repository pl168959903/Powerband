/* Where the log is kept on the device: in IndexedDB, one session for every time the page was opened. It knows neither what the entries say nor who wrote them; it gets bytes and gives them back (diary/keep.js, diary/report.js).
     heads   by session { id: when it began, from, to: the numbers of its parts, bytes: of these parts together, sounds: [{ n, bytes }], end, ...whatever the session says about itself }
     parts   by [session, number]: a piece of text, as bytes
     sounds  by [session, number]: { name, info, data }, what was marked by hand, see diary/mark.js
   Where there is no IndexedDB (or the browser does not let us), all of it is only held until the page is closed.
   How a session ended cannot be written there, as a page that is closed has no time left for it. That goes into localStorage, which is written at once: see stand() */

const NAME = 'powerband-log', OPEN = 'powerband-log-open', STORES = ['heads', 'parts', 'sounds'];
let db = null, kept = true;
/* what could not be written there: by store and key */
const loose = new Map(), at = (store, key) => `${store} ${key.join()}`;

const open = () => db ||= new Promise((ok, no) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => { for (const s of STORES) r.result.createObjectStore(s); };
  r.onsuccess = () => ok(r.result);
  r.onerror = r.onblocked = () => no(r.error || Error('blocked'));
});
/* f({ heads, parts, sounds }) asks for something; resolves to its result once all of it is done */
async function ask(mode, f, again) {
  try {
    const d = await open();
    return await new Promise((ok, no) => {
      const t = d.transaction(STORES, mode), q = f(Object.fromEntries(STORES.map(s => [s, t.objectStore(s)])));
      t.oncomplete = () => ok(q?.result);
      t.onabort = t.onerror = () => no(t.error);
      /* at once, not when the page hears that it was written: it may be closing */
      if (mode === 'readwrite') t.commit?.();
    });
  } catch (e) {
    db = null;
    if (again || e?.name === 'QuotaExceededError') throw e;
    return ask(mode, f, true);
  }
}
const span = (id, from, to) => IDBKeyRange.bound([id, from], [id, to]);

/* ---------- writing ---------- */
const heads = new Map();
export const sessions = () => [...heads.values()].sort((a, b) => a.id - b.id);
const weight = h => h.bytes + h.sounds.reduce((a, s) => a + s.bytes, 0);
export const total = () => sessions().reduce((a, h) => a + weight(h), 0);
/* whether it will still be there the next time */
export const lasting = () => kept;

/* begins a session, with what is known about the others. Gives its id */
export async function begin(info) {
  const id = Date.now();
  try { for (const h of await ask('readonly', s => s.heads.getAll())) heads.set(h.id, h); } catch (e) { kept = false; }
  heads.set(id, { from: 0, to: 0, bytes: 0, sounds: [], ...info, id });
  return id;
}
let last = Promise.resolve();
/* one after the other: the numbers of the parts depend on it */
const inTurn = f => last = last.catch(() => { }).then(f);

/* most: bytes that may be kept altogether. What is oldest goes */
export const add = (id, bytes, most) => inTurn(async () => {
  const h = heads.get(id), n = h.to++;
  h.bytes += bytes.length;
  await put('parts', [id, n], bytes, h);
  await trim(id, most);
});
export const addSound = (id, { name, info, data }, most) => inTurn(async () => {
  const h = heads.get(id), n = (h.sounds.at(-1)?.n ?? 0) + 1;
  h.sounds.push({ n, bytes: data.byteLength + info.length });
  await put('sounds', [id, n], { name, info, data }, h);
  await trim(id, most);
});
/* changes what the head of a session says */
export const note = (id, more) => inTurn(async () => {
  const h = Object.assign(heads.get(id), more);
  if (kept) await ask('readwrite', s => s.heads.put(h, id));
});
async function put(store, key, value, head) {
  if (kept) try {
    return await ask('readwrite', s => { s[store].put(value, key); s.heads.put(head, head.id); });
  } catch (e) {
    /* no room left on the device: half of it goes */
    if (e?.name === 'QuotaExceededError') return shrink(head.id, total() / 2);
    kept = false;
  }
  loose.set(at(store, key), value);
}
const trim = (id, most) => total() > most ? shrink(id, most * .9) : null;
/* The oldest session goes first, its text before what was marked in it; of the present one (id) only the older half of the sounds and then the oldest text */
async function shrink(id, most) {
  for (const h of sessions()) {
    const over = () => total() - most, mine = h.id === id;
    if (over() <= 0) return;
    if (mine) while (over() > 0 && h.sounds.length > 1 && weight(h) - h.bytes > most / 2) await drop(h, 'sounds', h.sounds[0].n, h.sounds.shift().n);
    const count = h.to - h.from, k = Math.min(mine ? count - 1 : count, Math.ceil(over() / (h.bytes / count || 1)));
    if (over() > 0 && k > 0) {
      h.bytes = Math.round(h.bytes * (1 - k / count));
      h.from += k;
      await drop(h, 'parts', h.from - k, h.from - 1);
    }
    if (mine || over() <= 0) return;
    await remove(h);
  }
}
async function drop(h, store, from, to) {
  for (const k of loose.keys()) { const [s, id, n] = k.split(/[ ,]/); if (s === store && +id === h.id && n >= from && n <= to) loose.delete(k); }
  if (kept) await ask('readwrite', s => { s[store].delete(span(h.id, from, to)); s.heads.put(h, h.id); });
}
async function remove(h) {
  heads.delete(h.id);
  if (kept) await ask('readwrite', s => { s.heads.delete(h.id); for (const k of ['parts', 'sounds']) s[k].delete(span(h.id, 0, Infinity)); });
}
/* everything goes; the present session (id) goes on empty */
export const clear = id => inTurn(async () => {
  const mine = heads.get(id);
  for (const h of sessions()) if (h !== mine) await remove(h);
  const { from, to } = mine;
  Object.assign(mine, { from: to, bytes: 0, sounds: [] });
  await drop(mine, 'parts', from, to);
  await drop(mine, 'sounds', 0, Infinity);
});

/* ---------- reading ---------- */
async function read(store, h, from, to) {
  let l = [];
  try { l = await ask('readonly', s => s[store].getAll(span(h.id, from, to))); } catch (e) { }
  for (let n = from; loose.size && n <= to; n++) { const q = loose.get(at(store, [h.id, n])); if (q) l.push(q); }
  return l;
}
/* what was written in a session, as a list of pieces; and what was marked in it */
export const text = h => inTurn(() => read('parts', h, h.from, h.to));
export const sounds = h => inTurn(() => h.sounds.length ? read('sounds', h, h.sounds[0].n, h.sounds.at(-1).n) : []);

/* ---------- how a session ended ----------
   state: front (it is being looked at), back (something else is in front of it), closed. A session that was left at front did not end by itself: the page crashed, or the device ended it */
const states = () => { try { return JSON.parse(localStorage.getItem(OPEN)) || {}; } catch (e) { return {}; } };
const keep = o => { try { localStorage.setItem(OPEN, JSON.stringify(o)); } catch (e) { } };
export const stand = (id, state) => keep({ ...states(), [id]: state });
/* As long as the page is open it holds a lock with the name of its session: so another window can tell that it has not ended */
export async function ended(id) {
  const all = states(), name = k => `${NAME}-${k}`;
  let held = [];
  try { navigator.locks.request(name(id), () => new Promise(() => { })).catch(() => { }); held = (await navigator.locks.query()).held.map(l => l.name); } catch (e) { }
  const over = Object.entries(all).filter(([k]) => +k !== id && !held.includes(name(k)));
  const now = states();
  for (const [k] of over) delete now[k];
  keep(now);
  return over.map(([k, state]) => ({ id: +k, state }));
}
