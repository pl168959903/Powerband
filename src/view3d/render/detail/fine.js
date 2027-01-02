/* How finely a shape is drawn. A model can have millions of triangles, and from a metre away nobody sees what is smaller than a millimetre or two. What is downloaded stays as it is: the device leaves triangles out by itself (coarse.js), in a worker.
   Until it is done the shape is drawn as it was made; then its parts are changed, a few for each picture, so that no picture takes long. Only lists of triangles are made, so to go back is as easy.
   What a wet road or a floor mirrors is small and soft: there the shape is drawn with fewer triangles still (MIRRORED). Both lists lie one behind the other in the memory of the chip, and the range that is drawn says which of them is meant */
import * as T from '../../../../three.js';
import { coarse } from './coarse.js';

/* HOW: by the figure of the table (options.js, shape); what is not here is drawn as it was made.  off: how far the surface may come to lie from where it was, metres, bend, loose: see coarse.js.
   FEW: a part with fewer triangles stays as it is.  MUCH: so does a whole thing with fewer of them: there is nothing to gain.  ONCE: so many triangles are changed for one picture, or one part.  AHEAD: so many parts the worker has before it, so that it need not wait for a page that is busy drawing */
const MIRRORED = 'mirrored',
  HOW = { 1: { off: 0.002, bend: 3 }, 2: { off: 0.0007, bend: 3 }, [MIRRORED]: { off: 0.006, bend: 1, loose: true } },
  FEW = 300,
  MUCH = 300e3,
  ONCE = 100e3,
  AHEAD = 6;

/* without what else lies in the same memory: all of that would be copied for the worker */
const own = a => (a.byteLength < a.buffer.byteLength ? a.slice() : a),
  long = list => (list ? list.count / 3 : 0);
/* the lists of a part: as it was made, and by figure.  now: the one in use, behind: the one for the mirror, if it lies behind that */
const lists = g => (g.userData.lists ||= { made: g.index, now: g.index, behind: null });
/* hands a part its list, and behind it the one for the mirror, if there is one */
function give(g, list, behind) {
  const l = lists(g);
  /* lets the graphics chip forget the old list; the corners are handed to it once more */
  g.dispose();
  if (behind) {
    const n = list.count,
      both = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(n + behind.count);
    both.set(list.array);
    both.set(behind.array, n);
    g.setIndex(new T.BufferAttribute(both, 1));
    /* the same figures need not be kept twice */
    const same = new T.BufferAttribute(both.subarray(0, n), 1);
    for (const k of Object.keys(l)) if (l[k] === list) l[k] = same;
    l.now = same;
    g.setDrawRange(0, n);
  } else {
    g.setIndex(list);
    l.now = list;
    g.setDrawRange(0, Infinity);
  }
  l.behind = behind;
}

/* say: where to tell that something went wrong */
export function fine(say = () => {}) {
  let thing = null,
    figure = 0,
    mirror = false, // it is mirrored, too
    left = [], // the parts that have not been changed yet
    turn = 0, // of whoever makes lists: what an older one still brings is not wanted
    worker = null,
    alone = false; // there are no workers here

  function stop() {
    turn++;
    worker?.terminate();
    worker = null;
  }
  const asks = (g, id) => ({ pos: own(g.attributes.position.array), nor: own(g.attributes.normal.array), ix: own(lists(g).made.array), ...HOW[id] });
  /* makes these lists, [part, figure], one after the other. The worker goes away when there is nothing left to do */
  function make(todo) {
    const mine = turn;
    let sent = 0,
      done = 0;
    const here = async () => {
        alone = true;
        for (; done < todo.length && mine === turn; done++) {
          const [g, id] = todo[done];
          await new Promise(ok => setTimeout(ok, 30));
          lists(g)[id] = new T.BufferAttribute(await coarse(asks(g, id)), 1);
        }
      },
      fail = why => {
        say('warn', '不能用背景執行緒，改由網頁自己簡化模型', { at: why });
        worker?.terminate();
        worker = null;
        here().catch(e => {
          left = [];
          say('error', '模型簡化失敗，照原本的樣子畫', { at: e.message });
        });
      };
    if (alone) return void here();
    try {
      const w = (worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })),
        next = () => {
          if (done === todo.length) return stop();
          const q = todo[sent++];
          if (q) w.postMessage(asks(...q));
        };
      w.onmessage = ({ data: few }) => {
        const [g, id] = todo[done++];
        lists(g)[id] = new T.BufferAttribute(few, 1);
        next();
      };
      w.onerror = e => {
        e.preventDefault?.();
        fail(e.message);
      };
      for (let i = 0; i < AHEAD; i++) next();
    } catch (e) {
      fail(e.message);
    }
  }
  function begin() {
    stop();
    const parts = new Set();
    thing.traverse(m => {
      if (m.isMesh && m.geometry.userData.rigid && lists(m.geometry).made) parts.add(m.geometry);
    });
    const all = [...parts].reduce((sum, g) => sum + long(lists(g).made), 0);
    left = all < MUCH ? [] : [...parts].filter(g => long(lists(g).made) >= FEW);
    const todo = [HOW[figure] && figure, mirror && MIRRORED].filter(Boolean).flatMap(id => left.filter(g => !lists(g)[id]).map(g => [g, id]));
    if (todo.length) make(todo);
  }

  return {
    /* Before every picture. root: what is to be drawn so, to: how finely, see options.js, also: it is mirrored, and may be simpler there. Once it was, the list for that stays. Only parts that never bend (userData.rigid) are changed */
    use(root, to, also) {
      const both = !!also || (root === thing && mirror);
      if (root !== thing || to !== figure || both !== mirror) {
        thing = root;
        figure = to;
        mirror = both;
        begin();
      }
      for (let n = 0; left.length && n < ONCE;) {
        const g = left[0],
          l = lists(g),
          list = HOW[figure] ? l[figure] : l.made,
          behind = mirror ? l[MIRRORED] : l.behind;
        if (!list || (mirror && !behind)) return;
        left.shift();
        if (l.now === list && l.behind === behind) continue;
        give(g, list, behind);
        n += long(l.made);
      }
    },
    /* f draws what is mirrored: with the simpler lists, as far as they are there */
    mirrored(f) {
      const parts = [];
      thing?.traverse(m => {
        const l = m.isMesh && m.geometry.userData.lists;
        if (l?.behind) parts.push([m.geometry, l]);
      });
      for (const [g, l] of parts) g.setDrawRange(l.now.count, l.behind.count);
      try {
        return f();
      } finally {
        for (const [g, l] of parts) g.setDrawRange(0, l.now.count);
      }
    },
    /* how many triangles there are now, and how many parts are still to be changed */
    get now() {
      let n = 0;
      thing?.traverse(m => {
        if (m.isMesh && m.geometry.userData.rigid) n += long(m.geometry.userData.lists?.now || m.geometry.index);
      });
      return { triangles: n, left: left.length };
    }
  };
}
