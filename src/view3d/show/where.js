/* The places: each is built once. One of them (X.here), with its light (X.air), is where the vehicle goes */

import * as T from '../../../three.js';
import { positionGeometry, vec4 } from '../../../three.js';
import { setMood } from '../kit/mood.js';
import { PLACES } from '../places/index.js';
import { Q } from '../render/quality.js';
import { round } from '../render/tools/math.js';
import { shared } from '../render/tools/nodes.js';

/* what is beyond everything: the end of a tunnel */
const back = shared(new T.Color()),
  end = (() => {
    const m = new T.NodeMaterial();
    Object.assign(m, { depthTest: false, depthWrite: false, side: T.DoubleSide });
    m.userData.surface = null;
    m.vertexNode = vec4(positionGeometry.xy, 1, 1);
    m.fragmentNode = vec4(back, 0);
    return m;
  })();

export function where(X) {
  const { R, S, others, shine } = X;
  const built = {},
    beyond = new T.Mesh(new T.PlaneGeometry(2, 2), end);
  beyond.frustumCulled = false;
  beyond.renderOrder = -9;
  S.add(beyond);

  const lampsOf = G => (G.userData.lamps ||= G.children.filter(q => q.userData.lamp));

  /* place: build once. set: its settings, by name; air: the light that follows from them */
  const lightOf = (p, set) => (p.light ? p.light(set) : p);
  function enter(p, set) {
    const l = lightOf(p, set);
    if (X.here === p && X.air === l) return;
    if (X.here && X.here !== p) S.remove(built[X.here.id]);
    X.here = p;
    X.air = l;
    const G = (built[p.id] ||= p.build());
    if (G.parent !== S) S.add(G);
    setMood(l);
    shine.place(l, G, p.loop);
    back.value.setRGB(...l.back);
    X.fresh = 1;
  }
  /* The place by itself, that with the other vehicles, the vehicle, or all there is, for pictures that are taken from elsewhere (render/mirrors/). f gets { place(cam, lamps), others(cam, lamps), mover(cam), all(cam, lamps) }. Without `lamps` those of the place are left out. Things move between two pictures, not while these are drawn: so they are put in their places once */
  function alone(f) {
    const G = built[X.here.id],
      roots = new Set(others.roots),
      around = q => q === G || q === beyond,
      list = S.children.filter(q => q.visible),
      lit = lampsOf(G).filter(q => q.visible);
    let begun = false;
    const draw = (cam, show, lamps) => {
      if (!begun) {
        begun = true;
        S.updateMatrixWorld();
        S.matrixWorldAutoUpdate = false;
      }
      list.forEach(q => {
        q.visible = show(q);
      });
      lit.forEach(q => {
        q.visible = !!lamps;
      });
      R.render(S, cam);
    };
    try {
      f({
        place: (cam, lamps) => draw(cam, around, lamps),
        others: (cam, lamps) => draw(cam, q => around(q) || roots.has(q), lamps),
        mover: cam => draw(cam, q => q === X.V.root),
        all: (cam, lamps) => (Q.twin.value < 2 ? X.shapes.mirrored : f => f())(() => draw(cam, () => true, lamps))
      });
    } finally {
      if (begun) {
        S.matrixWorldAutoUpdate = true;
        for (const q of [...list, ...lit]) q.visible = true;
      }
    }
  }

  /* x metres along the road of the place p, by the shorter way where it comes again */
  const along = (p, x) => (p.loop ? round(p.loop)(x) : x);
  /* the one of these places along x that is nearest to `at` */
  const nearest = (at, places) => at - places.map(x => along(X.here, at - x)).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  const placeOf = id => PLACES.find(p => p.id === id) || PLACES[0];

  return { lightOf, enter, alone, along, nearest, placeOf };
}
