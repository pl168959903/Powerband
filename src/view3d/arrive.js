/* The way in, after the start screen: in a white void the finished picture comes together out of pieces, the vehicle first, all by itself, then the road, what stands beside it, and the sky last.
   The picture is cut into triangles, smaller ones around the vehicle. Each carries its part of the picture; it comes from in front of the lens, turning, and settles where it belongs. scene.js tells how far it is */
import * as T from '../../three.js';
import {
  Fn,
  abs,
  attribute,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  fract,
  fwidth,
  max,
  min,
  mix,
  normalize,
  pow,
  screenUV,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
  vec4
} from '../../three.js';
import { band, drawn, sheet } from './render/tools/nodes.js';

export const TIME = 2.1; // seconds
const FLIGHT = 0.4,
  VOID = [0.953, 0.973, 0.984]; // how much of that one piece is under way; the white of #start .void in start.css
export function arrival(gpu) {
  const pic = drawn(),
    raw = drawn(),
    deep = texture(new T.DepthTexture(1, 1)),
    k = uniform(0),
    wide = uniform(1),
    inv = uniform(new T.Matrix4()),
    eye = uniform(new T.Vector3());

  /* the void: a floor of triangles that loses itself in white */
  const back = sheet(() => {
    const p = inv.mul(vec4(screenUV.x.mul(2).sub(1), screenUV.y.mul(-2).add(1), gpu ? 0.9 : 0.8, 1)).toVar(),
      d = normalize(p.xyz.div(p.w).sub(eye)).toVar(),
      t = eye.y.div(max(d.y.negate(), 0.004)).toVar(),
      at = eye.xz.add(d.xz.mul(t)).div(1.6).toVar(),
      line = x => band(abs(fract(x.add(0.5)).sub(0.5)), float(0), float(0.012));
    const net = max(line(at.x), max(line(at.x.mul(0.5).add(at.y.mul(0.866))), line(at.x.mul(0.5).sub(at.y.mul(0.866)))))
        .mul(smoothstep(0.004, 0.05, d.y.negate()))
        .mul(exp(t.mul(-0.035))),
      c = vec3(...VOID).sub(
        exp(abs(d.y).mul(-9))
          .mul(vec3(0.1, 0.065, 0.045))
          .mul(smoothstep(0, 0.2, k))
      );
    return vec4(mix(c, vec3(0.42, 0.68, 0.8), net.mul(0.75).mul(smoothstep(0, 0.12, k))), 1);
  });

  /* luck: four figures between -1 and 1.  kind: 0 a piece of the picture, 1 a splinter that only flies by */
  const m = new T.NodeMaterial(),
    mid = attribute('mid', 'vec2'),
    luck = attribute('luck', 'vec4'),
    when = attribute('when', 'float'),
    own = attribute('position', 'vec3'),
    kind = own.z,
    corner = varying(attribute('corner', 'vec3')),
    go = varying(clamp(k.sub(when).div(FLIGHT), 0, 1)),
    dust = varying(kind),
    shade = varying(luck.w),
    lit = varying(float(0).toVar('vLit')),
    rest = varying(vec2(mid.x.add(own.x).div(wide).mul(0.5).add(0.5), mid.y.add(own.y).mul(-0.5).add(0.5)));
  Object.assign(m, { transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide });
  m.vertexNode = Fn(() => {
    const q = clamp(k.sub(when).div(FLIGHT), 0, 1).toVar(),
      left = pow(q.oneMinus(), 3).toVar(),
      a = left.mul(luck.w.mul(2.4).add(select(luck.w.greaterThan(0), float(1.6), float(-1.6)))).toVar(),
      axis = normalize(luck.xyz.add(vec3(0, 0, 0.01))).toVar(),
      p = vec3(own.xy, 0).mul(left.mul(-0.6).add(1)).toVar();
    const turn = x =>
        x
          .mul(cos(a))
          .add(cross(axis, x).mul(sin(a)))
          .add(axis.mul(dot(axis, x)).mul(cos(a).oneMinus())),
      r = turn(p).toVar(),
      n = turn(vec3(0, 0, 1)),
      near = left.mul(abs(luck.z).mul(0.62).add(0.16)).add(r.z.mul(0.35)).toVar(); // near: how far in front of the picture it still is
    const fly = vec2(luck.x, luck.y).mul(mix(left.mul(0.34), q.sub(0.4).mul(0.5), kind)),
      at = mid.add(fly).add(r.xy).div(max(0.12, near.oneMinus())).toVar();
    lit.assign(pow(abs(dot(n, vec3(0.3, 0.48, 0.824))), 18));
    return vec4(at.x.div(wide), at.y, 0, 1);
  })();
  m.fragmentNode = Fn(() => {
    const e = min(corner.x, min(corner.y, corner.z)).toVar(),
      edge = smoothstep(0, fwidth(e).mul(1.6), e)
        .oneMinus()
        .mul(smoothstep(0.75, 1, go).oneMinus())
        .toVar(),
      blank = smoothstep(0.12, 0.7, go).oneMinus(),
      glass = mix(vec3(0.8, 0.9, 0.95), vec3(1), lit),
      c = mix(pic.sample(rest).rgb, glass, max(blank.mul(0.92), dust)).toVar();
    c.addAssign(lit.mul(smoothstep(0.95, 0.5, go)).mul(0.35));
    /* what is further away comes out of the white later, but for the vehicle */
    const z = deep.sample(rest).r.toVar(),
      w = inv.mul(vec4(rest.x.mul(2).sub(1), rest.y.mul(-2).add(1), gpu ? z : z.mul(2).sub(1), 1)).w,
      late = exp(max(0, float(1).div(max(w, 1e-5)).sub(4)).mul(-0.03))
        .oneMinus()
        .mul(0.5)
        .add(0.3),
      clear = max(step(0.5, raw.sample(rest).a), smoothstep(late.sub(0.14), late.add(0.12), k)).toVar();
    const o = mix(smoothstep(0, 0.16, go).mul(clear), sin(go.mul(3.1416)).mul(0.75), dust),
      l = edge.mul(shade.mul(0.25).add(0.65)).toVar();
    return vec4(mix(c, vec3(0.1, 0.72, 0.9), l), max(o, l.mul(smoothstep(0, 0.16, go)).mul(0.8)));
  })();
  const mesh = new T.Mesh(new T.BufferGeometry(), m),
    S = new T.Scene(),
    cam = new T.PerspectiveCamera();
  mesh.frustumCulled = false;
  S.add(mesh);

  /* cuts the picture: cam shows it, box is the vehicle, inside: seen from its seat */
  function fit(from, box, inside, W, H) {
    const w = W / H,
      list = [],
      rnd = Math.random,
      v = new T.Vector3(),
      M = new T.Matrix4().multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse),
      E = new T.Vector3().setFromMatrixPosition(from.matrixWorld);
    wide.value = w;
    inv.value.copy(M).invert();
    eye.value.copy(E);
    let x0 = 9,
      x1 = -9,
      y0 = 9,
      y1 = -9;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(from.matrixWorldInverse);
      if (v.z > -0.2) continue;
      v.applyMatrix4(from.projectionMatrix);
      x0 = Math.min(x0, v.x * w);
      x1 = Math.max(x1, v.x * w);
      y0 = Math.min(y0, v.y);
      y1 = Math.max(y1, v.y);
    }
    if (inside || x1 < x0) {
      x0 = -0.35 * w;
      x1 = 0.35 * w;
      y0 = -0.4;
      y1 = 0.1;
    }
    const cx = Math.max(-w, Math.min(w, (x0 + x1) / 2)),
      cy = Math.max(-1, Math.min(1, (y0 + y1) / 2)),
      rx = Math.max(0.12, (x1 - x0) / 2),
      ry = Math.max(0.1, (y1 - y0) / 2);
    const far = (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry); // 0 in the middle of the vehicle, 1 at its edge
    /* 0 to 1: the vehicle, the ground by its distance from it, then what stands above the horizon */
    const turnOf = (x, y) => {
      const f = far(x, y);
      if (f < 1) return 0.16 * f;
      if (inside) return Math.min(1, 0.16 + f * 0.2);
      v.set(x / w, y, 0.5)
        .applyMatrix4(inv.value)
        .sub(E)
        .normalize();
      if (v.y > -0.01) return Math.min(1, 0.62 + Math.max(0, v.y) * 0.9);
      const t = E.y / -v.y;
      return 0.16 + 0.46 * (1 - Math.exp(-Math.max(0, Math.hypot(E.x + v.x * t, E.z + v.z * t) - 2) / 12));
    };
    const put = (a, b, c, kind) => {
      const mx = (a[0] + b[0] + c[0]) / 3,
        my = (a[1] + b[1] + c[1]) / 3;
      list.push({ a, b, c, mx, my, kind, t: kind ? rnd() * 0.55 : Math.min(1, Math.max(0, turnOf(mx, my) + (rnd() - 0.5) * 0.16)) * (1 - FLIGHT) });
    };
    const cut = (a, b, c, deep) => {
      const near = Math.max(0, 1.6 - far((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)),
        more = [0.92, 0.45 + near, near * 0.45][deep] || 0;
      if (rnd() > more) return put(a, b, c, 0);
      const h = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
        ab = h(a, b),
        bc = h(b, c),
        ca = h(c, a);
      cut(a, ab, ca, deep + 1);
      cut(ab, b, bc, deep + 1);
      cut(ca, bc, c, deep + 1);
      cut(ab, bc, ca, deep + 1);
    };
    const nx = Math.max(2, Math.round((w * 2) / 0.44)),
      ny = 5,
      P = [];
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++)
        P.push([((i / nx) * 2 - 1 + (i % nx ? ((rnd() - 0.5) * 1.1) / nx : 0)) * w, (j / ny) * 2 - 1 + (j % ny ? ((rnd() - 0.5) * 1.1) / ny : 0)]);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const o = j * (nx + 1) + i,
          [a, b, c, d] = [P[o], P[o + 1], P[o + nx + 1], P[o + nx + 2]];
        if (rnd() < 0.5) {
          cut(a, b, d, 0);
          cut(a, d, c, 0);
        } else {
          cut(a, b, c, 0);
          cut(b, d, c, 0);
        }
      }
    for (let i = 0; i < 160; i++) {
      const x = cx + (rnd() - 0.5) * 2.2 * w,
        y = cy + (rnd() - 0.5) * 2,
        s = 0.006 + rnd() * rnd() * 0.035,
        p = () => {
          const q = rnd() * 6.283;
          return [x + Math.cos(q) * s, y + Math.sin(q) * s];
        };
      put(p(), p(), p(), 1);
    }
    const most = Math.max(...list.map(q => q.t));
    for (const q of list) q.t *= (1 - FLIGHT) / most;
    list.sort((a, b) => a.t - b.t);
    const n = list.length * 3,
      A = {
        position: new Float32Array(n * 3),
        corner: new Float32Array(n * 3),
        mid: new Float32Array(n * 2),
        luck: new Float32Array(n * 4),
        when: new Float32Array(n)
      },
      grow = 1.2 / H; // what comes later flies in front of what has settled.  grow: the pieces overlap by a pixel, so that no gap shows
    list.forEach((q, i) => {
      const l = [0, 1, 2, 3].map(() => rnd() * 2 - 1);
      [q.a, q.b, q.c].forEach((p, j) => {
        const o = i * 3 + j,
          x = p[0] - q.mx,
          y = p[1] - q.my,
          f = 1 + (q.kind ? 0 : (grow / Math.max(1e-3, Math.hypot(x, y))) * 2);
        A.position.set([x * f, y * f, q.kind], o * 3);
        A.corner[o * 3 + j] = 1;
        A.mid.set([q.mx, q.my], o * 2);
        A.luck.set(l, o * 4);
        A.when[o] = q.t;
      });
    });
    const g = new T.BufferGeometry();
    for (const [name, a] of Object.entries(A)) g.setAttribute(name, new T.BufferAttribute(a, a.length / n));
    mesh.geometry.dispose();
    mesh.geometry = g;
  }
  /* at: how far it is, 0 to 1; from: the finished picture, scene: what it was made from, with the depth and in a the vehicle */
  return {
    fit,
    draw(R, from, scene, at, to) {
      pic.value = from;
      raw.value = scene.texture;
      deep.value = scene.depthTexture;
      k.value = at;
      R.setRenderTarget(to);
      back.render(R);
      R.render(S, cam);
    },
    move(cam) {
      inv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
      eye.value.setFromMatrixPosition(cam.matrixWorld);
    }
  };
}
