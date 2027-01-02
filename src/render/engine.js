/* All parts of the renderer put together, for an app that draws one picture after the other. Most apps need nothing else of index.js but engine(), Frames and apart().
   What every such app has to do the same way stands here: opening the chip, another size, no more pictures than the device can draw, lowering the quality when it is too slow, what a picture costs. What is in the picture, and where from it is seen, is the matter of the app. */
import * as T from '../../three.js';
import { ahead } from './ahead.js';
import { open } from './chip.js';
import { watch } from './cost.js';
import { flow } from './flow.js';
import { lighting } from './index.js';
import { Frames, picture } from './picture/index.js';
import { quality } from './quality.js';
import { screen } from './screen/index.js';
import { studio } from './studio.js';
import { begin } from './tools/steps.js';

/* null: this device cannot draw it.
     canvas
     webgl    draw with WebGL 2 even where there is WebGPU
     say      say(level, what, data): what goes wrong, and what the device is. level: error, warn, note
     alone    alone(R, S) gives what lighting() asks for: how to draw only a part of S. apart() in studio.js does for most
     idle     idle(row of options.js): that effect makes no difference now, so it is not given up when the device is too slow
     easy     easy(): how long the next picture takes says nothing about the device, because something else is done meanwhile
     where    where(): what is to be said besides when a shader was missing, such as the name of the place */
export async function engine(canvas, { webgl = false, say = () => {}, alone, idle, easy = () => false, where = () => ({}) }) {
  const R = await open(canvas, webgl, say);
  if (!R) return null;
  const gpu = R.backend.isWebGPUBackend === true,
    S = new T.Scene(),
    cost = watch(R, gpu),
    seen = screen(R),
    early = ahead(R),
    light = lighting(R, alone(R, S)),
    photo = picture(R),
    shots = studio(R, S, { light, seen, photo }),
    grade = quality(what => (what.up ? say('note', '有餘裕，自動升回', what) : say('warn', '跟不上，自動降低', what)), idle),
    line = flow(R);
  say(gpu || webgl ? 'note' : 'warn', gpu ? '用 WebGPU 畫' : webgl ? '用 WebGL 畫' : '沒有 WebGPU，改用 WebGL 畫', { 晶片: cost.figures.chip, 量得到時間: cost.figures.gpu !== undefined });
  let on = null,
    W = 0,
    H = 0,
    ratio = 0,
    fresh = true,
    drawn = 0,
    owed = 0,
    told = 0,
    whole = null;
  /* the page is w by h now. Gives whether the pictures have another size than before */
  function size(w, h) {
    const r = Math.min(2, Math.max(0.5, Math.min(globalThis.devicePixelRatio || 1, 2) * grade.pixels));
    if (w === W && h === H && r === ratio) return false;
    W = w;
    H = h;
    ratio = r;
    fresh = true;
    R.setPixelRatio(r);
    R.setSize(w, h, false);
    if (on) {
      on.dispose();
      light.drop();
    }
    const x = Math.max(2, Math.floor(w * r)),
      y = Math.max(2, Math.floor(h * r));
    on = new Frames(x, y);
    seen.size(x, y);
    return true;
  }
  return {
    R,
    S,
    gpu,
    /* the parts, each as its own file says: lighting() in index.js, studio.js, quality.js, cost.js, ahead.js, screen/, picture/ */
    light,
    shots,
    grade,
    cost,
    early,
    seen,
    photo,
    /* what the pictures in use are drawn on (Frames), the size of the page, how many device pixels to one of the page, how many pictures there have been */
    get on() {
      return on;
    },
    get W() {
      return W;
    },
    get H() {
      return H;
    },
    get ratio() {
      return ratio;
    },
    get drawn() {
      return drawn;
    },
    /* whether the next picture has nothing to go on from: the first one, another size, another place, a cut. What is drawn has to be told so: first, in shots.draw() */
    get fresh() {
      return fresh;
    },
    set fresh(yes) {
      fresh = !!yes;
    },
    size,
    /* The next picture.  dt: seconds since the last call.  w, h: the size of the page.  sure: even when the chip has not finished the ones before.
       make(dt) draws it, with shots.draw({ on: engine.on, first: engine.fresh, dt … }), and gives false when there was none to draw. Its dt is longer where pictures had to be left out.
       What it gives: whether one was drawn */
    picture({ dt, w, h, sure = false }, make) {
      if (line.full && !sure) {
        owed += dt;
        return false;
      }
      dt += owed;
      owed = 0;
      begin();
      const t0 = performance.now();
      size(w, h);
      let done = false;
      cost.need(grade.waiting);
      cost.picture(() => (done = make(dt) !== false));
      const { late } = early;
      if (late.length > told) {
        say('warn', '畫到一半才發現少了著色器', { 缺的: late.slice(told, told + 8).join('、'), 共: late.length - told, ...where() });
        told = late.length;
      }
      if (!done) return false;
      fresh = false;
      drawn++;
      const spent = performance.now() - t0;
      line.sent(t0, (at, busy, took, work) => {
        whole = took ?? null;
        if (easy()) grade.pause();
        else {
          /* the chip's own clock, where there is one, knows better than the page when it was done */
          const { gpu } = cost.figures;
          grade.pace(at, busy, gpu ? Math.max(spent, gpu) : work);
        }
      });
      return true;
    },
    /* resolves when the chip has room, for whoever draws one right after the other */
    room: line.room,
    /* what the picture costs and how good it is: what the plate and the log of an app show (figures.js), and what trial() reads */
    stats() {
      const { level, pixels, down, own } = grade.given;
      /* whole: from the beginning of the last picture to the chip having finished it, null where that is not known */
      return { ...cost.figures, whole, shaders: early.made, size: on ? on.size.join('×') : '', level, share: pixels, down, own };
    }
  };
}
