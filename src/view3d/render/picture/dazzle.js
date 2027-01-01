/* A lamp that shines into the camera dazzles: its light spreads in the lens, as a bright spot with rays around it. That happens in front of all there is to see, so nothing may cut a piece out of it. What counts is how much of the lamp itself can be seen: when something hides the lamp, all of the spot gets weaker.
   Nothing is known here of vehicles. shot.lamps says where there are lamps, each { at: where, way: the direction it shines in, bright } */
import * as T from '../../../../three.js';
import {
  Break,
  If,
  Loop,
  atan,
  clamp,
  cos,
  exp,
  float,
  length,
  screenCoordinate,
  sin,
  sqrt,
  step,
  uniform,
  uniformArray,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { Q } from '../quality.js';
import { drawn, sheet } from '../tools/nodes.js';
import { see } from './view.js';

/* MOST: no more lamps than that. SIDE: from further aside than this it does not dazzle, the cosine of the angle to where the lamp shines. SIZE: how large the spot is, a share of half the height of the view, but between SMALL and LARGE metres at the lamp */
const MOST = 4,
  SIDE = 0.25,
  SIZE = 0.34,
  SMALL = 0.1,
  LARGE = 1.1,
  COLOUR = vec3(1, 0.95, 0.86);
/* LAMP: how large the lamp itself is taken to be, its radius in metres. GLASS: what is no more than that in front of it is its own glass and does not hide it. LOOKS: at so many points of it */
const LAMP = 0.06,
  GLASS = 0.3,
  LOOKS = 12;

export function dazzle(view) {
  const spots = [...Array(MOST)].map(() => new T.Vector4()), // x, y: where in the picture. z: how large, of its height. w: how strong
    lamps = [...Array(MOST)].map(() => new T.Vector4()), // x: how far away, y: how large the lamp is in the picture
    spot = uniformArray(spots),
    lamp = uniformArray(lamps),
    count = uniform(0),
    wide = uniform(1),
    seen = drawn(),
    small = new T.RenderTarget(MOST, 1, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }),
    q = new T.Vector4(),
    to = new T.Vector3();
  /* a picture of a few points, one for each lamp: how much of it can be seen */
  const open = sheet(() => {
    const i = screenCoordinate.x.toInt().toVar(),
      s = spot.element(i).toVar(),
      l = lamp.element(i).toVar(),
      n = float(0).toVar();
    Loop(LOOKS, ({ i: k }) => {
      /* spread evenly over a disc */
      const a = float(k).mul(2.4).toVar(),
        r = sqrt(float(k).add(0.5).div(LOOKS)).mul(l.y).toVar(),
        p = clamp(s.xy.add(vec2(cos(a).div(wide), sin(a)).mul(r)), 0.001, 0.999).toVar();
      n.addAssign(step(l.x.sub(GLASS), view.look(p).far));
    });
    return vec4(n.div(LOOKS).mul(s.w));
  });
  return {
    draw(on, run, { lamps: list, cam, now, width, height }) {
      const up = cam.projectionMatrix.elements[5],
        tan = Math.tan((cam.fov * Math.PI) / 360);
      let n = 0;
      wide.value = width / height;
      for (const { at, way, bright } of Q.dazzle.value ? list : []) {
        const d = to.copy(cam.position).sub(at).length(),
          c = to.dot(way) / d;
        q.set(at.x, at.y, at.z, 1).applyMatrix4(now);
        if (n === MOST || c < SIDE || q.w < 0.05) continue;
        const x = q.x / q.w / 2 + 0.5,
          y = q.y / q.w / 2 + 0.5,
          high = up / q.w / 2, // a metre at the lamp, in the picture
          size = Math.min(LARGE, Math.max(SMALL, d * tan * SIZE)) * high,
          /* a lamp that leaves the picture takes its rays along */
          past = Math.max(0, -y, y - 1, -x * wide.value, (x - 1) * wide.value) / size;
        if (past >= 1) continue;
        spots[n].set(x, y, size, bright * ((c - SIDE) / (1 - SIDE)) ** 3 * (1 - past));
        lamps[n++].set(q.w, LAMP * high, 0, 0);
      }
      count.value = n;
      if (!n) return;
      run(open, small);
      seen.value = small.texture;
    },
    /* so that ahead.js sees what it needs */
    rehearse: run => run(open, small),
    /* laid over the colour c, at the place u of the picture */
    over(c, u) {
      Loop(MOST, ({ i }) => {
        If(float(i).greaterThanEqual(count), () => {
          Break();
        });
        const s = spot.element(i).toVar(),
          p = u.sub(s.xy).mul(vec2(wide, 1)).div(s.z).toVar(),
          r = length(p).toVar();
        If(r.lessThan(1), () => {
          const g = r.oneMinus().toVar(),
            r2 = r.mul(r).toVar(),
            rays = sin(atan(p.y, p.x).mul(9).add(1)).mul(0.2).add(0.8),
            much = see(seen, vec2(float(i).add(0.5).div(MOST), 0.5)).r;
          c.addAssign(
            COLOUR.mul(
              g
                .mul(g)
                .mul(float(0.1).div(r2.mul(9).add(0.02)).add(0.1))
                .mul(rays)
                .add(exp(r2.mul(-160)).mul(0.5))
            ).mul(much)
          );
        });
      });
    }
  };
}
