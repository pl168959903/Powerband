/* The way from one picture to the next: another vehicle, another place, another time of day or weather.
   While it lasts there are two finished pictures, before and after, and for each of them where in the scene every pixel lies (note). A pass over the whole picture (blend) chooses between the two pixel by pixel, by where that spot is: so a beam can run along the vehicle, a ring over the ground, rain can draw near from far ahead.
   Between two vehicles there are only their lines (wires), the same ones as on the start screen and in the list, flying apart and together.  show/changing.js says when what happens */
import * as T from '../../three.js';
import {
  Fn,
  If,
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  fract,
  length,
  max,
  min,
  mix,
  normalize,
  positionGeometry,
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
import { band, drawn, luma, sheet } from './render/tools/nodes.js';
import { noise } from './render/tools/noise.js';

const CY = vec3(0.1, 0.89, 1),
  PK = vec3(1, 0.22, 0.68),
  FAR = 2000; // the neon of style.css (--cy, --pk); FAR: metres, whatever is further away and the sky
export const KIND = { car: 0, place: 1, time: 2, rain: 3, clear: 4, dip: 5 };
export function turnover(gpu) {
  const HALF = { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false },
    nearest = () => {
      const t = new T.RenderTarget(1, 1, HALF);
      return texture(t.texture);
    };

  /* where each pixel lies in the scene, and in a whether it is the vehicle */
  const deep = texture(new T.DepthTexture(1, 1)),
    raw = drawn(),
    inv = uniform(new T.Matrix4()),
    eye = uniform(new T.Vector3());
  const spots = sheet(() => {
    const z = deep.sample(screenUV).r.toVar(),
      p = inv.mul(vec4(screenUV.x.mul(2).sub(1), screenUV.y.mul(-2).add(1), gpu ? z : z.mul(2).sub(1), 1)).toVar(),
      d = p.xyz.div(p.w).sub(eye).toVar(),
      l = length(d).toVar();
    return vec4(eye.add(d.mul(select(z.greaterThanEqual(1), float(FAR), min(l, FAR)).div(max(l, 1e-4)))), step(0.5, raw.sample(screenUV).a));
  });

  /* kind: one of KIND. k: how far it is, for the vehicle where the beam is (x). from: 1 while the old vehicle is taken away, -1 while the new one is put there. dim: how much darker the picture is while there are only lines */
  const A = drawn(),
    B = drawn(),
    a = nearest(),
    b = nearest(),
    kind = uniform(0),
    k = uniform(0),
    from = uniform(1),
    dim = uniform(0),
    half = uniform(1),
    at = uniform(new T.Vector3());
  const blend = sheet(() => {
    const u = screenUV,
      old = A.sample(u).rgb.toVar(),
      now = B.sample(u).rgb.toVar(),
      p = a.sample(u).toVar(),
      q = b.sample(u).toVar(),
      c = old.toVar(),
      is = n => kind.greaterThan(n - 0.5).and(kind.lessThan(n + 0.5));
    /* a beam runs from the nose to the tail; ahead of it stands what was, behind it what comes. What hangs together with the vehicle, such as its shadow, goes with it */
    If(is(KIND.car), () => {
      const v = select(from.greaterThan(0), p, q).toVar(),
        o = select(v.a.greaterThan(0.5), v, q).toVar(),
        d = o.x.sub(k).toVar(),
        side = smoothstep(2.2, 0.2, abs(o.z).sub(half))
          .mul(mix(0.35, 1, o.a))
          .mul(step(k.abs(), 50))
          .toVar();
      c.assign(select(d.greaterThan(0), now, old));
      c.mulAssign(dim.oneMinus());
      c.addAssign(
        CY.mul(
          band(d, float(0), float(0.022))
            .mul(0.95)
            .add(exp(abs(d).mul(-9)).mul(0.42))
            .add(exp(abs(d).mul(-2.2)).mul(0.1))
        ).mul(side)
      );
    });
    /* a ring spreads from under the vehicle; inside it is the new place. Where the old one is gone and the new one is further off than the ring has come, the new one shimmers through as a grid of light */
    If(is(KIND.place), () => {
      /* the ring goes up into the sky like a dome, from the horizon to overhead */
      const high = d =>
          max(0, d.y.div(length(d)))
            .pow(0.7)
            .mul(420)
            .add(110),
        out = d => length(d).greaterThan(FAR * 0.98),
        pa = p.xyz.sub(eye).toVar(),
        pb = q.xyz.sub(eye).toVar(),
        open = out(pb).toVar(),
        da = select(out(pa), high(pa), length(p.xyz.sub(at))).toVar(),
        db = select(open, high(pb), length(q.xyz.sub(at))).toVar(),
        za = length(pa),
        zb = length(pb),
        there = db.lessThan(k),
        still = da.greaterThan(k),
        wide = k.mul(0.022).add(0.03).toVar();
      const net = max(
          band(fract(q.x.mul(0.5)), float(0.5), float(0.02)),
          max(band(fract(q.y.mul(0.5)), float(0.5), float(0.02)), band(fract(q.z.mul(0.5)), float(0.5), float(0.02)))
        ),
        ghost = CY.mul(
          luma(now)
            .mul(0.3)
            .add(select(open, float(0), net.mul(0.35)))
            .add(0.02)
        ).mul(smoothstep(FAR * 0.6, FAR * 0.2, db)),
        new_ = there.and(still.not().or(zb.lessThanEqual(za.add(0.05)))).toVar();
      c.assign(select(new_, now, select(still, old, ghost)));
      const d = select(new_, db, select(still, da, db))
          .sub(k)
          .toVar(),
        low = smoothstep(700, 90, k).toVar();
      c.addAssign(
        CY.mul(
          exp(d.div(wide).mul(d.div(wide)).negate())
            .mul(0.85)
            .add(
              exp(min(0, d.div(wide.mul(7))))
                .mul(step(d, 0))
                .mul(0.24)
            )
            .add(
              exp(max(0, d.div(wide.mul(3))).negate())
                .mul(step(0, d))
                .mul(0.16)
            )
        ).mul(low)
      );
    });
    /* the other light rises at the horizon, goes up into the sky and comes over the ground towards us */
    If(is(KIND.time), () => {
      const d = q.xyz.sub(eye).toVar(),
        l = length(d).toVar(),
        up = max(0, d.y.div(l)),
        key = select(l.greaterThan(FAR * 0.98), pow(up, 0.55).mul(0.8), exp(l.div(-38)).mul(0.62).add(0.12))
          .add(noise(d.xz.div(l).mul(0.7)).g.sub(0.5).mul(0.1))
          .toVar(),
        m = smoothstep(key, key.add(0.3), k.mul(1.22)).toVar();
      c.assign(mix(old, now, m));
      c.addAssign(mix(old, now, 0.5).mul(m.mul(m.oneMinus())).mul(0.9));
    });
    /* rain draws near from far ahead, over the vehicle and on; when it clears up, that comes from behind. Distances count by how large they look: s is -1 far behind, 0 at the vehicle, 1 far ahead */
    If(is(KIND.rain).or(is(KIND.clear)), () => {
      const s = q.x
          .div(abs(q.x).add(40))
          .add(
            noise(vec2(q.z.mul(0.02), q.y.mul(0.03)))
              .g.sub(0.5)
              .mul(0.12)
          )
          .toVar(),
        f = k.mul(2.7).sub(1.35).toVar(),
        m = select(is(KIND.rain), smoothstep(f.negate().sub(0.02), f.negate().add(0.24), s), smoothstep(f.add(0.02), f.sub(0.24), s)).toVar();
      c.assign(mix(old, now, m));
      c.assign(mix(c, vec3(luma(c).mul(0.7).add(0.16)), m.mul(m.oneMinus()).mul(1.5)));
    });
    /* from the driver's seat: a blink */
    If(is(KIND.dip), () => {
      const w = abs(k.mul(2).sub(1));
      c.assign(select(k.lessThan(0.5), old, now).mul(w.mul(w).mul(3).sub(w.mul(w).mul(w).mul(2))));
    });
    return vec4(c, 1);
  });

  /* The lines. go: 0 to 1, how far they have flown: apart (the old ones: fly = 1) or together (fly = -1).  They go in a gust that comes from ahead.  In the sheet p: where the solid vehicle stands (note), whatever of it is not yet taken away or already there hides them */
  const px = uniform(new T.Vector2()),
    solid = nearest(),
    beam = uniform(-99),
    part = uniform(1),
    glow = uniform(1),
    VOID = vec4(0, 0, 2, 1);
  function wires(way) {
    const go = uniform(0),
      m = new T.NodeMaterial(),
      p0 = attribute('p0', 'vec3'),
      p1 = attribute('p1', 'vec3'),
      nor = attribute('nor', 'vec3'),
      luck = attribute('luck', 'vec4'),
      cover = varying(float(0)),
      off = varying(float(0)),
      x = varying(vec3(0)),
      hue = varying(vec3(0)),
      PI2 = 6.2832;
    Object.assign(m, {
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendEquation: T.AddEquation,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor
    });
    m.vertexNode = Fn(() => {
      const t = clamp(go.sub(luck.w.mul(0.5)).div(0.5), 0, 1).toVar(),
        e = (way > 0 ? t.mul(t) : pow(t.oneMinus(), 2.4)).toVar(),
        mid = p0.add(p1).mul(0.5).toVar(),
        axis = normalize(luck.xyz.sub(0.5).add(vec3(0, 0, 0.001))).toVar(),
        turn = e
          .mul(luck.x.sub(0.5))
          .mul(PI2 * 1.6)
          .toVar(),
        h = p1.sub(p0).mul(0.5).toVar(),
        r = h
          .mul(cos(turn))
          .add(cross(axis, h).mul(sin(turn)))
          .add(axis.mul(dot(axis, h)).mul(cos(turn).oneMinus()))
          .toVar();
      const gust = vec3(luck.x.mul(-2.6).sub(0.9).mul(way), luck.y.mul(1.5).add(mid.y.mul(0.35)), luck.z.sub(0.5).mul(2.2).add(mid.z.mul(0.9))),
        swirl = vec3(0, sin(e.mul(3).add(luck.y.mul(PI2))).mul(0.16), cos(e.mul(3).add(luck.z.mul(PI2))).mul(0.16)),
        c = mid.add(gust.mul(e)).add(swirl.mul(e)).toVar();
      const cl = q => cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(q, 1))),
        a = cl(c.sub(r)).toVar(),
        b = cl(c.add(r)).toVar(),
        near = min(a.w, b.w).toVar(),
        d = b.xy
          .div(b.w)
          .sub(a.xy.div(a.w))
          .mul(vec2(px.y.div(px.x), 1))
          .toVar(),
        n = vec2(d.y.negate(), d.x)
          .div(max(length(d), 1e-6))
          .mul(vec2(px.x.div(px.y), 1))
          .toVar(),
        q = mix(a, b, positionGeometry.x).toVar();
      const front = smoothstep(-0.15, 0.12, dot(nor, normalize(cameraPosition.sub(mid))))
        .mul(0.8)
        .add(0.2);
      cover.assign(
        mix(front, 0.75, min(1, e.mul(4)))
          .mul(way > 0 ? smoothstep(1, 0.35, t) : smoothstep(0, 0.3, t))
          .mul(smoothstep(0.15, 0.5, near))
      );
      off.assign(positionGeometry.y);
      x.assign(mix(c.sub(r), c.add(r), positionGeometry.x));
      hue.assign(mix(CY, mix(CY, PK, step(0.8, luck.x)), smoothstep(0, 0.12, e)));
      return select(near.lessThan(0.12).or(cover.lessThan(0.004)), VOID, vec4(q.xy.add(n.mul(positionGeometry.y).mul(px.y).mul(glow).mul(7).mul(q.w)), q.zw));
    })();
    m.fragmentNode = Fn(() => {
      const o = abs(off).mul(3.5).toVar(),
        core = smoothstep(1.05, 0.35, o),
        halo = exp(o.mul(o).mul(-0.42)).mul(0.17),
        s = solid.sample(screenUV).toVar(),
        hid = s.a.mul(step(0, beam.sub(s.x).mul(part))).mul(step(length(s.xyz.sub(cameraPosition)), length(x.sub(cameraPosition)).add(0.04))),
        d = x.x.sub(beam).mul(part).toVar(),
        on = step(0, d).mul(hid.oneMinus()),
        hot = exp(max(0, d).mul(-7)).mul(step(beam.abs(), 50)),
        w = cover.mul(on).toVar();
      return vec4(
        mix(hue, vec3(1), core.mul(0.25).add(hot.mul(0.6)).min(0.9))
          .mul(core.mul(0.9).add(halo.mul(hot.mul(2).add(1))))
          .mul(w),
        core.mul(0.75).add(halo.mul(0.3)).mul(w)
      );
    })();
    const g = new T.InstancedBufferGeometry(),
      mesh = new T.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.visible = false;
    g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    fit(mesh, null);
    S.add(mesh);
    return { mesh, go };
  }
  /* D: the lines as io/lines.js gives them. Without any: a single one of no length, so that its shader can be made */
  function fit(mesh, D) {
    const n = D ? D[0] + D[1] + D[2] : 1,
      g = new T.InstancedBufferGeometry(),
      P = [3, 3, 3, 4].map(k => new Float32Array(n * k));
    g.setAttribute('position', mesh.geometry.getAttribute('position'));
    g.setIndex(mesh.geometry.getIndex());
    if (D)
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < 9; j++) P[(j / 3) | 0][i * 3 + (j % 3)] = D[9 + i * 9 + j] / 1e4;
        for (let j = 0; j < 4; j++) P[3][i * 4 + j] = Math.random();
        P[3][i * 4 + 3] = Math.min(1, Math.max(0, 0.5 - P[0][i * 3] / 6 + (Math.random() - 0.5) * 0.5));
      } // those at the front go first
    ['p0', 'p1', 'nor', 'luck'].forEach((name, i) => g.setAttribute(name, new T.InstancedBufferAttribute(P[i], i < 3 ? 3 : 4)));
    g.instanceCount = n;
    mesh.geometry.dispose();
    mesh.geometry = g;
  }
  const S = new T.Scene(),
    out = wires(1),
    come = wires(-1),
    run = (R, q, to) => {
      R.setRenderTarget(to);
      q.render(R);
    };
  return {
    /* two pictures of x by y pixels, with their places */
    sheets: (x, y) => [0, 1].map(() => ({ pic: new T.RenderTarget(x, y, { depthBuffer: false }), spot: new T.RenderTarget(x, y, HALF) })),
    /* on: what the picture was made from (render/picture/frames.js), cam: by which camera, to: one of the sheets */
    note(R, on, cam, to) {
      deep.value = on.depthTexture;
      raw.value = on.texture;
      inv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
      eye.value.setFromMatrixPosition(cam.matrixWorld);
      run(R, spots, to.spot);
    },
    /* o: { kind, k, from, dim, half }, before and after: the sheets, mid: the middle of the vehicle */
    blend(R, before, after, o, cam, to) {
      A.value = before.pic.texture;
      B.value = after.pic.texture;
      a.value = before.spot.texture;
      b.value = after.spot.texture;
      kind.value = KIND[o.kind];
      k.value = o.k;
      from.value = o.from ?? 1;
      dim.value = o.dim || 0;
      half.value = o.half || 1;
      at.value.set(0, 0.5, 0);
      eye.value.setFromMatrixPosition(cam.matrixWorld);
      run(R, blend, to);
    },
    out: D => fit(out.mesh, D),
    come: D => fit(come.mesh, D),
    /* a, b: how far the old lines have flown apart and the new ones together (undefined: there are none). beam: where the beam is, part: 1 it takes the vehicle away, -1 it puts it there, on: the sheet with the vehicle on it. h: height of the page in points, by which the lines get their width */
    lines(R, cam, o, to) {
      out.mesh.visible = o.a !== undefined;
      come.mesh.visible = o.b !== undefined;
      if (!out.mesh.visible && !come.mesh.visible) return;
      out.go.value = o.a || 0;
      come.go.value = o.b || 0;
      beam.value = o.beam;
      part.value = o.part;
      solid.value = o.on.spot.texture;
      px.value.set(1 / o.W, 1 / o.H);
      glow.value = o.fine;
      R.setRenderTarget(to);
      R.render(S, cam);
    }
  };
}
