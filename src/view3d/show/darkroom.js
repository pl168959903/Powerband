/* Where what has been drawn becomes the finished picture */

import * as T from '../../../three.js';
import { RAIN, drops } from '../render/index.js';
import { Q } from '../render/quality.js';
import { step } from '../render/tools/steps.js';

export function darkroom(X) {
  const { R, S, fire, others, photo, seen, shine } = X;
  let lastTime = 0;
  const raining = drops(RAIN);
  const now = new T.Matrix4(),
    inv = new T.Matrix4();
  const STILL = new T.Vector3();
  /* The finished picture: the scene is drawn on the frames `on`, and render/picture/ makes a photograph of it, onto `to` (null: the page).  C, cam: the camera. h: height in page pixels, of which F is the free part. first: nothing to streak from.
     Only the picture in use (mine) gets what takes several pictures: see render/screen/index.js */
  function develop(on, to, C, cam, F, h, o, dt, first) {
    const { A, was } = on,
      live = on === X.mine,
      m = X.V.meta,
      inside = !!C.use.inside && !!m.eye,
      there = X.V.root.visible && !X.gone;
    X.V.mover.there = there;
    shine.before({
      cam,
      on,
      movers: [X.V.mover, ...others.movers],
      first,
      seat: inside,
      every: o.all,
      ground: X.here.mirror ? 'painted' : X.air.wet && 'wet',
      key: live && [X.here.id, X.air.lamps?.street].join()
    });
    now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    inv.copy(now).invert();
    if (first) was.copy(now);
    const moved = first ? STILL : shine.since(X.lastAt);
    shine.view({ now, was, moved, since: first ? 0 : X.time - lastTime });
    lastTime = X.time;
    X.lastAt = shine.at;
    if (live) seen.before(S, cam, { start: !!first, hands: C.use.inside && o.rpm });
    step('深度與螢幕空間');
    R.setRenderTarget(A);
    R.setClearColor(0, 0);
    R.clear();
    R.render(S, cam);
    step('主畫面');
    const scene = live ? seen.after(A, cam) : A.texture;
    if (live) for (const m of shine.movers) m?.moved();
    /* the exhaust gets hot in a second and takes longer to cool down */
    C.hot += ((o.on ? 0.35 + 0.65 * o.thr * Math.min(1, o.rpm / (o.max || 8000)) : 0) - C.hot) * (1 - Math.exp(-dt / (o.on ? 0.8 : 5)));
    /* rain goes on falling while the vehicle stands, but not when the device is set to less motion */
    let rain = null;
    if (X.air.wet && Q.drops.value && (!o.calm || o.still)) {
      const wet = on.other('rain');
      raining.draw(R, wet, A, {
        cam,
        time: o.still ? 3 : X.hand,
        speed: o.v,
        way: X.course,
        rides: C.use.rig !== 'road',
        all: o.all,
        movers: shine.movers
      });
      rain = wet.texture;
    }
    step('合成與雨');
    photo.finish(on, to, {
      scene,
      depth: A.depthTexture,
      width: A.width,
      height: A.height,
      now,
      back: inv,
      was,
      cam,
      lens: { soft: C.soft, blur: C.blur, clear: C.clear, fade: C.fade, edge: C.use.edge },
      tall: F.h / h,
      dt,
      time: X.time,
      first: !!first,
      about: X.V.root.position,
      speed: o.v,
      moved,
      lamps: there ? X.lamps : [],
      pipes: fire.list,
      warm: C.hot,
      hot: X.air.hot,
      exposure: X.air.exposure,
      rain,
      inside,
      calm: o.calm,
      rough: live && Q.edges.value === 1
    });
    was.copy(now);
    step('後處理');
  }

  return { develop };
}
