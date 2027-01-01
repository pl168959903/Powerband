/* How finely a shape is drawn. A model can have millions of triangles, and from a metre away nobody sees what is smaller than a millimetre or two. What is downloaded stays as it is: the device leaves triangles out by itself (coarse.js), in a worker.
   Until it is done the shape is drawn as it was made; then its parts are changed, a few for each picture, so that no picture takes long. Only lists of triangles are made, so to go back is as easy */
import * as T from '../../../../three.js';
import { coarse } from './coarse.js';

/* OFF: how far the surface may come to lie from where it was, metres, by the figure of the table (options.js, shape); what is not here is drawn as it was made.
   FEW: a part with fewer triangles stays as it is.  MUCH: so does a whole thing with fewer of them: there is nothing to gain.  ONCE: so many triangles are changed for one picture, or one part.  AHEAD: so many parts the worker has before it, so that it need not wait for a page that is busy drawing */
const OFF = { 1: 0.002, 2: 0.0007 },
  FEW = 300,
  MUCH = 300e3,
  ONCE = 100e3,
  AHEAD = 6;

/* without what else lies in the same memory: all of that would be copied for the worker */
const own = a => (a.byteLength < a.buffer.byteLength ? a.slice() : a),
  long = list => (list ? list.count / 3 : 0);
/* the lists of a part: as it was made, and by figure */
const lists = g => (g.userData.lists ||= { made: g.index });

/* say: where to tell that something went wrong */
export function fine(say = () => { }) {
  let thing = null,
    figure = 0,
    left = [], // the parts that have not been changed yet
    turn = 0, // of whoever makes lists: what an older one still brings is not wanted
    worker = null,
    alone = false; // there are no workers here

  function stop() {
    turn++;
    worker?.terminate();
    worker = null;
  }
  const asks = (g, off) => ({ pos: own(g.attributes.position.array), nor: own(g.attributes.normal.array), ix: own(lists(g).made.array), off });
  /* makes the lists of these parts, one after the other. The worker goes away when there is nothing left to do */
  function make(parts) {
    const id = figure,
      mine = turn;
    let sent = 0,
      done = 0;
    const here = async () => {
        alone = true;
        for (; done < parts.length && mine === turn; done++) {
          await new Promise(ok => setTimeout(ok, 30));
          lists(parts[done])[id] = new T.BufferAttribute(await coarse(asks(parts[done], OFF[id])), 1);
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
          if (done === parts.length) return stop();
          const g = parts[sent++];
          if (g) w.postMessage(asks(g, OFF[id]));
        };
      w.onmessage = ({ data: few }) => {
        lists(parts[done++])[id] = new T.BufferAttribute(few, 1);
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
    const todo = OFF[figure] ? left.filter(g => !lists(g)[figure]) : [];
    if (todo.length) make(todo);
  }

  return {
    /* Before every picture. root: what is to be drawn so, to: how finely, see options.js. Only parts that never bend (userData.rigid) are changed */
    use(root, to) {
      if (root !== thing || to !== figure) {
        thing = root;
        figure = to;
        begin();
      }
      for (let n = 0; left.length && n < ONCE;) {
        const g = left[0],
          l = lists(g),
          list = OFF[figure] ? l[figure] : l.made;
        if (!list) return;
        left.shift();
        if (g.index === list) continue;
        /* lets the graphics chip forget the old list; the corners are handed to it once more */
        g.dispose();
        g.setIndex(list);
        n += long(l.made);
      }
    },
    /* how many triangles there are now, and how many parts are still to be changed */
    get now() {
      let n = 0;
      thing?.traverse(m => {
        if (m.isMesh && m.geometry.userData.rigid) n += long(m.geometry.index);
      });
      return { triangles: n, left: left.length };
    }
  };
}
