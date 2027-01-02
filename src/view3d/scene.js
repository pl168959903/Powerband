/* The scene around the vehicle: places, vehicles, cameras, flames, and the finished picture.
   Everything is drawn around an origin that goes through the world with the vehicle (render/inputs/origin.js). s = metres past the listener, at = where that is in the world, turn = which way the vehicle faces there (place.js).
   This file puts the parts together and says what others may do with the scene. The work is done in show/:
     chip       opens the graphics chip and reads back from it
     where      the places
     garage     the vehicles: reading them, putting them in
     dressing   the vehicles where they belong, lamps, light
     darkroom   what has been drawn becomes the finished picture
     changing   from one vehicle, place or light to the next
     ready      shaders made beforehand
     stills     pictures beside the one in use
     frames     one picture after the other
     tell       what is missing, what moves, what it costs
   Each of them is a function of X, the scene, and returns what the others may call, which is put into X as well. What only one of them needs stays a variable of its own. */
import * as T from '../../three.js';
import { ahead } from './ahead.js';
import { arrival } from './arrive.js';
import { camera } from './camera.js';
import { chassis } from './chassis.js';
import { company } from './company.js';
import { flames } from './flame.js';
import { paint } from './kit/patterns.js';
import { fine, lighting, picture, quality, screen } from './render/index.js';
import { changing } from './show/changing.js';
import { open } from './show/chip.js';
import { darkroom } from './show/darkroom.js';
import { dressing } from './show/dressing.js';
import { frames } from './show/frames.js';
import { garage } from './show/garage.js';
import { ready } from './show/ready.js';
import { stills } from './show/stills.js';
import { tell } from './show/tell.js';
import { where } from './show/where.js';
import { turnover } from './turnover.js';
import { watch } from './watch.js';

/* whoever does not listen still finds in the console of the browser what has gone wrong */
const aloud = (level, what, data) => {
  if (level === 'error' || level === 'warn') console.warn('3D', what, data);
};
/* what changes while the scene is in use, as far as more than one part has to know it */
const fresh = () => ({
  /* the vehicle in the picture, the one that has been read and waits to take its place, the id of the one asked for, how far reading it is ({ done, all }) and how that ended: empty, loading, ready, none */
  V: null,
  next: null,
  want: '',
  read: null,
  state: 'empty',
  /* the place and its light, and the settings it was given last */
  here: null,
  air: null,
  last: undefined,
  /* what the picture shows ({ place, air, seat, set }), the frames it is drawn on (render/picture/frames.js), how many device pixels to one of the page, how many pictures there have been, and whether the next one has nothing to go on from */
  shown: null,
  mine: null,
  ratio: 0,
  drawn: 0,
  fresh: 1,
  /* seconds: of what moves in the scene, and of the hand that holds the camera. Where the vehicle was at the last picture */
  time: 0,
  hand: 0,
  lastAt: new T.Vector3(),
  /* headlamps: on or not, and those that the camera may look into */
  lit0: 0,
  lamps: [],
  /* under way: from one picture to the next (changing.js), whether the vehicle is out of sight meanwhile, the way in (arrive.js) */
  tr: null,
  gone: false,
  entry: null,
  /* what is being made ready (ready.js), how many have asked that no picture is drawn meanwhile, and the last in that row */
  job: null,
  full: 0,
  row: Promise.resolve(),
  /* set to less motion; for tests: nothing changes by itself; the chip is gone */
  mild: true,
  fixed: false,
  dead: false
});

/* cv = canvas. o.webgl: draw with WebGL 2 even where there is WebGPU, for tests. o.say(level, what, data): what goes wrong here and what takes a while (levels: src/log.js) */
export async function create(cv, shots, o = {}) {
  const say = o.say || aloud,
    R = await open(cv, o.webgl, say);
  if (!R) return null;
  const X = { ...fresh(), R, shots, say },
    gpu = (X.gpu = R.backend.isWebGPUBackend === true),
    S = (X.S = new T.Scene()),
    cam = (X.cam = new T.PerspectiveCamera(40, 1, 0.06, 3000)),
    cost = (X.cost = watch(R, gpu));
  X.queue = gpu && R.backend.device.queue;
  /* what draws it, and what goes from one picture to the next: render/, turnover.js, arrive.js */
  X.way = arrival(gpu);
  X.over = turnover(gpu);
  X.seen = screen(R);
  X.early = ahead(R);
  X.shine = lighting(R, f => X.alone(f));
  X.photo = picture(R);
  X.shapes = fine(say);
  const grade = (X.grade = quality(
    what => say('warn', '跟不上，自動降低', what),
    name => name === 'movers' && !X.others.roots.length
  ));
  say(gpu || o.webgl ? 'note' : 'warn', gpu ? '用 WebGPU 畫' : '沒有 WebGPU，改用 WebGL 畫', {
    晶片: cost.figures.chip,
    量得到時間: cost.figures.gpu !== undefined
  });
  paint();
  /* what is in it, besides the place and the vehicle */
  X.others = company(S);
  X.fire = flames(S);
  X.springs = chassis();
  const eye = (X.eye = camera(cam, shots));
  X.C = eye.C;
  for (const part of [where, garage, dressing, darkroom, changing, stills, ready, frames, tell]) Object.assign(X, part(X));
  R.onDeviceLost = q => {
    X.dead = true;
    say('error', '繪圖晶片斷線了，3D 畫面停掉', { reason: q?.reason, message: q?.message });
  };

  return {
    /* vehicles: garage.js, company.js */
    load: X.load,
    spare: X.spare,
    invite: X.others.invite,
    wants: () => X.want,
    state: () => (X.dead ? 'none' : X.state),
    ready: () => !X.dead && X.state === 'ready',
    /* whether that vehicle stands there, all of it, and nothing is on its way any more */
    stands: id => !!X.V && X.V.id === id && !X.next && !X.tr && !!X.shown && X.drawn > 0,
    /* pictures: frames.js, stills.js */
    frame: X.shoot,
    room: X.room,
    snap: X.snap,
    get drawn() {
      return X.drawn;
    },
    bang: X.fire.bang,
    /* shaders: ready.js */
    stock: X.stock,
    /* what it is doing: tell.js */
    report: X.report,
    busy: X.busy,
    alive: X.alive,
    stats: X.stats,
    clock: cost.clock,
    gpu,
    /* the camera: camera.js */
    grab: eye.grab,
    turn: eye.turn,
    zoom: eye.zoom,
    home: eye.home,
    ear: eye.ear,
    lens: () => ({
      view: [...cam.matrixWorldInverse.elements],
      proj: [...cam.projectionMatrix.elements],
      eye: cam.matrixWorld.elements.slice(12, 15),
      s: X.lastAt.x
    }),
    /* the page is out of sight: whatever was under way is over */
    pause() {
      grade.pause();
      X.fresh = 1;
      if (X.next && X.tr) X.change();
      X.finish();
    },
    /* the way in: arrive() shows the white void, arrive(true) lets the picture come together in it, and resolves when the vehicle stands. arriving: whether that is still going on */
    arrive(go) {
      if (!go) X.entry = { t: 0, go: false, fit: false };
      else if (X.entry)
        return new Promise(ok => {
          X.entry.go = true;
          X.entry.stands = ok;
        });
    },
    arriving: () => !!X.entry,
    /* how good and how fluent the picture is to be: render/quality.js, set(). cap: for tests, a small share of the pixels and nothing that takes long; fix: the same with everything, and nothing changes by itself */
    tune(o) {
      grade.set(o);
      X.fresh = 1;
    },
    cap: x => grade.cap(x),
    fix(x) {
      grade.fix(x);
      X.fixed = true;
    },
    debug: () => ({
      V: X.V,
      S,
      cam,
      C: X.C,
      at: X.shine.at,
      get A() {
        return X.mine && X.mine.A;
      },
      R,
      gpu,
      seen: X.seen.debug,
      shine: X.shine.debug,
      flames: X.fire.list,
      quality: grade.given,
      info: R.info.render,
      late: X.early.late,
      made: X.early.made
    })
  };
}
