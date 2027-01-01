/* Takes the pictures on the buttons of the menus (ui/frame/thumbs.js) with the 3D scene, the vehicle parked, everything in the picture as it is in the large one. Only what the menus show at present is taken: every view in this place and light, and the other places; the rest follows when the place, the time or the weather is changed. They are kept on the device (io/pictures.js), so each is taken once. */
import { album, albums, keepAlbum } from '../../../io/pictures.js';
import { S } from '../../../state.js';
import { every, hang, nameOf, needed } from '../../frame/thumbs.js';
import { make } from '../../frame/dom.js';

/* in pixels. Drawn twice as large (view3d/show/stills.js, snap): on a phone no difference can be seen to one of 240 */
const W = 200, H = 126, LOOK = 300, DRIVING = 90; let kind = 'image/webp';
/* a view that cuts between others (cast) shows four of them; they are needed first */
const castOf = shot => S.cams.find(c => c.id === shot).shot.cast?.slice(0, 4).map(c => c.id), parts = q => castOf(q.shot)?.map(shot => ({ place: q.place, air: q.air, shot })) || [];
const file = c => new Promise(ok => c.toBlob(ok, kind, .8)), pool = [], sheet = () => { const c = pool.pop() || make('canvas'); c.width = W; c.height = H; return c; };      // the same few canvases over and over: an iPhone allows only so much memory for them

export function previews() {
  let a = null, wait = null, done = 0, left = 0, rest = 0, air = 0; const bad = new Set(), flying = new Set();      // a: the album in use, { id, map, fresh: there are some that have not been kept yet }. flying: being taken. bad: could not be taken; their buttons do without. air: how many the scene is busy with, of whichever vehicle
  const lacks = (a, l) => [...new Map(l.flatMap(q => [...parts(q), q]).map(q => [nameOf(q), q])).values()].filter(q => !a.map.has(nameOf(q)) && !bad.has(a.id + nameOf(q)));
  const save = async a => { if (!a?.fresh) return true; a.fresh = false; return keepAlbum(a.id, a.map); };
  /* one picture.  false: not now */
  async function take(scene, a, q) {
    const four = parts(q); if (four.some(p => !a.map.has(nameOf(p)) && !bad.has(a.id + nameOf(p)))) return false; const c = sheet(), g = c.getContext('2d');
    try {
      if (four.length) for (const [i, p] of four.entries()) { const b = a.map.get(nameOf(p)); if (!b) continue; const m = await createImageBitmap(b); g.drawImage(m, i % 2 * (W / 2 + .5), (i >> 1) * (H / 2 + .5), W / 2 - .5, H / 2 - .5); m.close(); }
      else { air++; const bits = await scene.snap(q.shot, q.place, W, H, q.air, a.id).finally(() => air--); if (!bits) return false; g.putImageData(new ImageData(bits, W, H), 0, 0); }
      let b = await file(c); if (b && kind !== 'image/jpeg' && b.type !== kind) { kind = 'image/jpeg'; b = await file(c); }      // Safari cannot write WebP and gives PNG, ten times the size
      if (!b) throw Error('no picture of ' + nameOf(q)); a.map.set(nameOf(q), b); a.fresh = true; return true;
    } finally { pool.push(c); }
  }
  const fail = (e, id, q) => { console.warn('3D', e); bad.add(id + nameOf(q)); /* it would fail again, over and over */ };
  /* called after every picture of the scene. ready: whether the vehicle stands there and nothing is changing: then one of what is missing is taken; with a pause in between while the vehicle moves */
  function work(scene, now, ready, moves) {
    const id = S.preset.id; if (a?.id !== id) { if (wait === id) return; wait = id; done = left = 0; flying.clear(); save(a); a = null; album(id).then(map => { if (S.preset.id !== id) return wait = null; a = { id, map }; wait = null; rest = 0; hang(id, map); }); return; }
    if (!ready || now < rest) return; const mine = a, l = lacks(a, needed()).filter(q => !flying.has(nameOf(q))), [q] = l; left = l.length + flying.size; if (!left) { rest = now + LOOK; done = 0; save(a); return; } if (!q) return;
    if (moves) rest = now + DRIVING; flying.add(nameOf(q)); take(scene, mine, q).then(ok => { if (ok && a === mine) { done++; hang(id, mine.map); } }).catch(e => fail(e, id, q)).finally(() => { if (a === mine) flying.delete(nameOf(q)); });
  }
  /* GIVEUP: so many times in a row it was told to wait, while the scene was not busy with any picture at all: then that vehicle is not at hand any more. As long as one is being taken, its own or another vehicle's, it waits however long that lasts: on a slow device it once gave up, and the vehicle went in without its pictures */
  const GIVEUP = 60;
  /* all of a list at once, for a vehicle that the scene has at hand; without a list what the menus need. tell(done, all) answers false when it is to end, or a promise when it is to wait.  Gives whether they are kept on the device */
  async function ahead(scene, id, tell = () => { }, list = needed()) {
    const mine = a?.id === id ? a : { id, map: await album(id) }, l = lacks(mine, list), all = l.length; let i = 0, no = 0, go = await tell(0, all) !== false;
    await Promise.all([1, 2, 3].map(async () => { while (go && l.length && no < GIVEUP) { const q = l.shift(); let ok = true; try { ok = await take(scene, mine, q); } catch (e) { fail(e, id, q); } if (ok) { no = 0; if (await tell(++i, all) === false) go = false; } else { if (!air) no++; l.push(q); await new Promise(ok => setTimeout(ok, 20)); } } }));
    if (a === mine) hang(id, mine.map); return save(mine);
  }
  /* all pictures of all vehicles, one vehicle after the other. at: what the scene is to have them ready for first, { place, air, seat }. tell({ n, of: vehicles, id, i, all: pictures of it, part: of everything }) answers false when it is to end; what is done by then stays.  Gives whether they are kept on the device */
  async function everything(scene, at, tell) {
    const l = S.cars.map(p => p.id), list = every(S.places, S.cams), { counts } = await albums(); let kept = true, n = 0;
    for (const id of l) {
      const say = (i, all) => tell({ n, of: l.length, id, i, all, part: (n + (all ? i / all : 0)) / l.length }) !== false; if (!say(0, 1)) break;
      if ((counts.get(id) || 0) < list.length && await scene.spare(id, at)) { let go = true; kept = await ahead(scene, id, (i, all) => go = say(i, all), list) && kept; if (!go) break; } n++;
    }
    scene.spare(); return kept;
  }
  return { work, ahead, everything, /* how far it is, 0 to 1, or null when nothing is missing */ part: () => left && done ? done / (done + left) : null, busy: () => !!wait || left > 0 };
}
