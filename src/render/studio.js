/* One picture from beginning to end. Whatever the picture is for, a vehicle on a road or a walk through a room, the steps and their order are the same, so they stand here once:
     1 shadow maps, mirrors, light that is thrown back      index.js, before()
     2 what the surfaces are like, and what follows from it  screen/, before()
     3 the scene itself                                      three.js
     4 put together with the pictures before it              screen/, after()
     5 what is drawn by itself and laid over it, rain        whoever calls
     6 the finished picture                                  picture/ */
import * as T from '../../three.js';
import { step } from './tools/steps.js';

const STILL = new T.Vector3(),
  SHARP = { soft: 0, blur: 0, clear: 1e4, fade: 40, edge: 0 };

/* S: all that is drawn (T.Scene).  light, seen, photo: lighting(R), screen(R), picture(R) */
export function studio(R, S, { light, seen, photo }) {
  const now = new T.Matrix4(),
    back = new T.Matrix4();
  let at = new T.Vector3(),
    lastTime = 0;
  return {
    /* where the origin was in the last picture; whoever draws something beside the picture in use puts it back afterwards */
    get at() {
      return at;
    },
    set at(p) {
      at = p;
    },
    /* on: what it is drawn on (Frames), to: where it goes, null: the page.  cam: the camera, in place.  dt, time: seconds since the picture before, and altogether.  first: there was none before, nothing to streak from
       movers: as for before() in index.js, as are seat, glass, every, ground, key
       alone: it is not one of a row of pictures, so it goes without what takes several of them (screen/index.js).  hands: see there
       over(A): draws what is to be laid over it and gives a texture, or nothing
       shot: what else picture/index.js is told, as far as it is not plain: a sharp picture of a place in which nothing has lamps or pipes */
    draw({ on, to = null, cam, movers = [], dt, time, first, seat, glass, every, ground, key, alone, hands, over, shot }) {
      const { A, was } = on;
      light.before({ cam, on, movers, first, seat, glass, every, ground, key });
      now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      back.copy(now).invert();
      if (first) was.copy(now);
      const moved = first ? STILL : light.since(at);
      light.view({ now, was, moved, since: first ? 0 : time - lastTime });
      lastTime = time;
      at = light.at;
      if (!alone) seen.before(S, cam, { start: !!first, hands });
      step('深度與螢幕空間');
      R.setRenderTarget(A);
      R.setClearColor(0, 0);
      R.clear();
      R.render(S, cam);
      step('主畫面');
      const scene = alone ? A.texture : seen.after(A, cam);
      if (!alone) for (const m of light.movers) m?.moved();
      const rain = over?.(A) || null;
      step('合成與雨');
      photo.finish(on, to, {
        scene,
        depth: A.depthTexture,
        width: A.width,
        height: A.height,
        now,
        back,
        was,
        cam,
        lens: SHARP,
        tall: 1,
        dt,
        time,
        first: !!first,
        about: STILL,
        speed: 0,
        moved,
        lamps: [],
        pipes: [],
        warm: 0,
        exposure: light.exposure,
        rain,
        ...shot
      });
      was.copy(now);
      step('後處理');
    }
  };
}
/* The parts of a scene by themselves, for pictures that are taken from elsewhere, as lighting() in index.js asks for them. This will do where everything hangs directly in S.
   place(): what stands still, as a list; what of it only shines says so (userData.lamp) and is left out unless it is asked for.  main(): what the picture is about, or nothing; others(): what else moves.  Anything that is none of these, such as sparks, shows only where all there is does */
export function apart(R, S, { place, main = () => null, others = () => [] }) {
  return f => {
    const fixed = new Set(place()),
      moving = new Set(others()),
      about = main(),
      list = S.children.filter(q => q.visible),
      lit = [...fixed].flatMap(G => G.children.filter(q => q.userData.lamp && q.visible));
    const draw = (cam, show, lamps) => {
      for (const q of list) q.visible = show(q);
      for (const q of lit) q.visible = !!lamps;
      R.render(S, cam);
    };
    try {
      f({
        place: (cam, lamps) => draw(cam, q => fixed.has(q), lamps),
        others: (cam, lamps) => draw(cam, q => fixed.has(q) || moving.has(q), lamps),
        mover: cam => draw(cam, q => q === about),
        all: (cam, lamps) => draw(cam, () => true, lamps)
      });
    } finally {
      for (const q of [...list, ...lit]) q.visible = true;
    }
  };
}
