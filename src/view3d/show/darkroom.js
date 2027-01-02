/* Where what has been drawn becomes the finished picture: what the vehicle and the weather add to the steps that every picture takes (render/studio.js) */

import { drops, Q, RAIN, spray, wades } from '../../render/index.js';
import { ruts } from '../kit/standing.js';
import { wheels } from '../wading.js';

export function darkroom(X) {
  const { R, fire, others, studio } = X;
  /* what flies through the air when it rains, for each way in which water lies on the road (deep, of the place) */
  const kinds = new Map(),
    raining = () => {
      const deep = X.here.deep || ruts;
      if (!kinds.has(deep)) kinds.set(deep, drops([...RAIN, ...spray(deep)]));
      return kinds.get(deep);
    };
  /* The finished picture: the scene is drawn on the frames `on`, and render/picture/ makes a photograph of it, onto `to` (null: the page).  C, cam: the camera. h: height in page pixels, of which F is the free part. first: nothing to streak from.
     Only the picture in use (mine) gets what takes several pictures: see render/screen/index.js */
  function develop(on, to, C, cam, F, h, o, dt, first) {
    const live = on === X.mine,
      inside = !!C.use.inside && !!X.V.meta.eye,
      there = X.V.root.visible && !X.gone;
    X.V.mover.there = there;
    /* the exhaust gets hot in a second and takes longer to cool down */
    C.hot += ((o.on ? 0.35 + 0.65 * o.thr * Math.min(1, o.rpm / (o.max || 8000)) : 0) - C.hot) * (1 - Math.exp(-dt / (o.on ? 0.8 : 5)));
    studio.draw({
      on,
      to,
      cam,
      movers: [X.V.mover, ...others.movers],
      dt,
      time: X.time,
      first,
      seat: inside,
      every: o.all,
      ground: X.here.mirror ? 'painted' : X.air.wet && 'wet',
      key: live && [X.here.id, X.air.lamps?.street].join(),
      alone: !live,
      hands: C.use.inside && o.rpm,
      over: A => rain(on, A, C, cam, o),
      shot: {
        lens: { soft: C.soft, blur: C.blur, clear: C.clear, fade: C.fade, edge: C.use.edge },
        tall: F.h / h,
        about: X.V.root.position,
        speed: o.v,
        lamps: there ? X.lamps : [],
        pipes: fire.list,
        warm: C.hot,
        hot: X.air.hot,
        exposure: X.air.exposure,
        inside,
        calm: o.calm,
        rough: live && Q.edges.value === 1
      }
    });
  }
  /* rain goes on falling while the vehicle stands, but not when the device is set to less motion */
  function rain(on, A, C, cam, o) {
    if (!X.air.wet || !Q.drops.value || (o.calm && !o.still)) return null;
    const wet = on.other('rain');
    const time = o.still ? 3 : X.hand;
    wades(wheels([X.V, ...others.all], time));
    raining().draw(R, wet, A, {
      cam,
      time,
      small: on.other('mist', 2),
      speed: o.v,
      way: X.course,
      rides: C.use.rig !== 'road',
      all: o.all
    });
    return wet.texture;
  }

  return { develop };
}
