/* An explosion: fire that turns to smoke, with a flash, sparks, burning lumps that draw smoke behind them, and dust along the ground. Entries for drops.js, as in rain.js. Only what is seen: what it throws about is the matter of physics.
   The cloud is not worked out here. make/burst.py did that once, as air, heat and soot in a box, and put FRAMES moments of it into pictures; they are shown one after the other on sheets that face the camera. So that this is not seen as a row of pictures, each point goes on in the direction it moved (way) until the next one takes over. The pictures say how dense the cloud is, how hot, and how much light gets into it from five sides, so the sun of the place falls on it and a hot spot shines by itself.
   Everything else flies as a stone does, from a few random figures and the time since it began: nothing is kept from one picture to the next.
     const b = burst(pictures, told);  pictures: a, b, c, way: what drawImage() takes, from burst-*.webp; told: burst.json
     drops([...b.rows])     with of: row => b.on || !b.rows.includes(row) where there are others
     b.set({ at, since, bright, turn })   before each picture: where it is now in the picture, seconds since it began, how bright its fire is, and a figure by which one differs from the other
     b.past(eye, lamp)      how much of a lamp is seen past the cloud
     b.shine(since)         { much, high }: how much light the fire gives, 0 .. 1, and from how many metres up: for the flame of a mover (inputs/movers.js), so that all around is lit by it */
import * as T from '../../../three.js';
import { Fn, If, cameraPosition, cameraProjectionMatrix, clamp, cross, exp, float, floor, fract, length, log2, max, mix, normalize, positionGeometry, renderGroup, select, sign, smoothstep, step, texture, uniformArray, vec2, vec3, vec4 } from '../../../three.js';
import { Sky } from '../inputs/sky.js';
import { Q } from '../quality.js';
import { noise, noiseAt } from '../tools/noise.js';
import { shared, sq } from '../tools/nodes.js';
import { project, px, streak, upright } from './drops.js';

const LASTS = 6, // seconds, all of it
  GRID = 8,
  FOOT = 0.02, // so much of a picture lies below the ground
  /* the sheets of the cloud: [metres to the right, towards the camera, how large, seconds later, which way round].  Those behind give it depth when somebody walks past */
  CLOUDS = [
    [1.1, -1.5, 0.74, 0.05, -1],
    [-0.9, -0.5, 0.62, 0.03, -1],
    [0, 0.5, 1, 0, 1]
  ],
  SUNK = 0.34; // how far the cloud reaches towards the camera, in parts of its width

/* how fire of the heat h, 0 .. 1, shines: dark red, orange, yellow, nearly white */
const glowing = h => {
  const s = clamp(h.sub(0.2).div(0.72), 0, 1.2).toVar();
  return vec3(s.pow(1.7).mul(1.05), s.pow(2.9).mul(0.5), s.pow(5).mul(0.17));
};

/* grey pictures below each other in files, put together into ones of four colours */
function bound(files, tile) {
  const n = tile * GRID;
  const grey = (file, k, w = n) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: w }),
      g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(file, 0, k * w, w, w, 0, 0, w, w);
    return g.getImageData(0, 0, w, w).data;
  };
  const book = (parts, w, small) => {
    const d = new Uint8Array(w * w * 4).fill(255);
    parts.forEach(([file, k], q) => {
      const from = grey(file, k, w);
      for (let i = 0; i < w * w; i++) d[i * 4 + q] = from[i * 4];
    });
    const t = new T.DataTexture(d, w, w, T.RGBAFormat);
    t.magFilter = T.LinearFilter;
    t.minFilter = small ? T.LinearMipmapLinearFilter : T.LinearFilter;
    t.generateMipmaps = small;
    t.needsUpdate = true;
    return t;
  };
  const { a, b, c, way } = files;
  return [book([[a, 0], [a, 1], [a, 2], [b, 0]], n, true), book([[b, 1], [b, 2], [c, 0]], n, true), book([[way, 0], [way, 1]], way.width, false)];
}

export function burst(files, { frames, tile, last, bend, way: most, wide, shine, high }) {
  const [A, B, WAY] = bound(files, tile).map(t => texture(t)),
    place = shared(new T.Vector3()),
    since = shared(LASTS),
    bright = shared(1),
    turn = shared(0),
    moments = CLOUDS.map(() => new T.Vector4()), // which moment, how far it is to the next, metres wide
    moment = uniformArray(moments, 'vec4').setGroup(renderGroup),
    sheets = uniformArray(CLOUDS.map(c => new T.Vector4(c[0], c[1], c[4], c[3])), 'vec4').setGroup(renderGroup);
  let now = LASTS;
  const moved = t => Math.min(frames - 1.001, (frames - 1) * Math.max(0, t / last) ** (1 / bend)),
    read = (list, t) => {
      const f = moved(t),
        i = Math.floor(f);
      return list[i] + (list[i + 1] - list[i]) * (f - i);
    };
  const during = s => () => (now < s ? 1 : 0),
    /* thrown out at p with the speed v, held back by the air: where it is after t seconds, and how fast it goes there. DRAG: a second */
    thrown = (v, t, drag, falls) => {
      const k = exp(t.mul(-drag)).toVar(),
        end = vec3(0, falls.div(-drag), 0);
      return { p: v.sub(end).mul(k.oneMinus().div(drag)).add(end.mul(t)).toVar(), v: v.sub(end).mul(k).add(end).toVar() };
    },
    /* a direction from two random figures; up: how much of it goes upwards at least */
    way = (a, b, up) => {
      const y = mix(up, 1, b).toVar(),
        r = y.mul(y).oneMinus().max(0).sqrt(),
        w = a.add(turn).mul(6.2832).toVar();
      return vec3(w.cos().mul(r), y, w.sin().mul(r));
    };

  /* the point v, 0 .. 1, of the moment q */
  const cell = (q, v) => vec2(q.mod(GRID), floor(q.div(GRID))).add(clamp(v, 0.004, 0.996)).div(GRID);
  const cloud = {
    coarse: true,
    count: CLOUDS.length,
    always: true,
    whole: true,
    much: during(last + 0.1),
    put({ number }) {
      const m = moment.element(number.toInt()).toVar(),
        s = sheets.element(number.toInt()).toVar(),
        to = cameraPosition.sub(place).mul(vec3(1, 0, 1)).toVar(),
        ahead = to.div(max(length(to), 0.01)).toVar(),
        right = cross(vec3(0, 1, 0), ahead).toVar(),
        foot = place.mul(vec3(1, 0, 1)).add(right.mul(s.x)).add(ahead.mul(s.y)).toVar(),
        c = positionGeometry.xy,
        p = foot.add(right.mul(c.x.mul(0.5).mul(m.z))).add(vec3(0, c.y.mul(0.5).add(0.5 - FOOT).mul(m.z), 0)),
        clip = project(p).toVar(),
        /* whoever stands in the middle of it sees through it */
        near = smoothstep(0.6, 2.2, length(to).sub(s.y)),
        /* which of the smaller copies of the pictures fits: most points of a sheet are left out, and there a shader cannot tell by itself */
        less = log2(max(px.y.mul(clip.w).mul(tile).div(m.z.max(0.1).mul(cameraProjectionMatrix.element(1).y)), 1)).min(4);
      return {
        at: foot.add(vec3(0, m.z.mul(0.4), 0)),
        clip,
        near: clip.w.sub(m.z.mul(SUNK)),
        cover: near.mul(step(0, m.x)).mul(m.w),
        keep: vec4(m.xy, m.z, s.z.mul(less.add(1)))
      };
    },
    /* most of a sheet is empty: there only how dense it is gets read */
    paint: f => Fn(() => {
      const o = vec4(0).toVar(),
        u = vec2(f.corner.x.mul(sign(f.keep.w)), f.corner.y.negate()).mul(0.5).add(0.5),
        i = floor(f.keep.x.add(0.5));
      If(A.sample(cell(i, u)).level(3).r.greaterThan(0.004).and(f.gap.greaterThan(0)), () => {
        o.assign(cloud.inside(f));
      });
      return o;
    })(),
    inside({ corner, keep, light, gap }) {
      const i = floor(keep.x.add(0.5)).toVar(),
        k = keep.y,
        side = sign(keep.w),
        less = keep.w.abs().sub(1).toVar(),
        u = vec2(corner.x.mul(side), corner.y.negate()).mul(0.5).add(0.5).toVar(),
        /* finer than the pictures are: a little to and fro */
        n = noiseAt(vec2(u.x, u.y).mul(0.62).add(vec2(i.mul(0.0011), i.add(k).mul(0.0042))), less.sub(1).max(0)).toVar(),
        uv = u.add(n.gb.sub(0.5).mul(0.016)).toVar(),
        go = WAY.sample(cell(i, uv)).level(0).rg.sub(0.5).mul(2 * most).toVar(),
        u0 = uv.sub(go.mul(k)).toVar(),
        u1 = uv.add(go.mul(k.oneMinus())).toVar(),
        a = mix(A.sample(cell(i, u0)).level(less), A.sample(cell(i.add(1), u1)).level(less), k).toVar(),
        b = mix(B.sample(cell(i, u0)).level(less), B.sample(cell(i.add(1), u1)).level(less), k).toVar(),
        /* thin edges fray */
        thick = clamp(a.r.sub(n.g.mul(0.3).mul(a.r.oneMinus())).sub(0.015).mul(1.016), 0, 1).toVar(),
        /* the sun, from the side it comes from */
        ahead = normalize(cameraPosition.sub(place).mul(vec3(1, 0, 1)).add(vec3(1e-4, 0, 0))).toVar(),
        d = vec3(Sky.sun.dot(cross(vec3(0, 1, 0), ahead)).mul(side), Sky.sun.y, Sky.sun.dot(ahead)).toVar(),
        q = d.mul(d).toVar(),
        sun = q.x.mul(select(d.x.greaterThan(0), b.r, b.g)).add(q.y.mul(a.b)).add(q.z.mul(select(d.z.greaterThan(0), b.b, a.a))),
        all = a.b.mul(0.45).add(b.r.add(b.g).add(b.b).mul(0.16)),
        /* fire deeper in shines through the smoke beside it */
        inner = A.sample(cell(i, uv)).level(4).toVar(),
        h = a.g.mul(n.b.mul(0.24).add(0.9)).toVar(),
        fire = glowing(h).add(glowing(inner.g).mul(inner.r).mul(0.1)).mul(bright).mul(19),
        smoke = vec3(0.1, 0.092, 0.085).mul(light.mul(all).add(Sky.sunlight.mul(sun).mul(0.4)));
      return vec4(fire.add(smoke), 1)
        .mul(thick)
        .mul(smoothstep(0, keep.z.mul(SUNK * 1.6), gap));
    }
  };
  /* for a moment all is white; then the glow of the fire in the air around it */
  const halo = shared(0),
    flash = shared(0),
    lights = shared(0);
  const shines = {
    coarse: true,
    count: 1,
    always: true,
    whole: true,
    much: during(1.6),
    put() {
      const p = place.mul(vec3(1, 0, 1)).add(vec3(0, lights.max(0.7), 0)).toVar(),
        r = mix(4.2, 6.5, flash);
      return { at: p, clip: upright(p, r, r), cover: smoothstep(0.0005, 0.002, halo.add(flash)), near: length(cameraPosition.sub(p)).sub(1.5) };
    },
    paint({ corner, gap }) {
      const r = length(corner).toVar(),
        round = smoothstep(1, 0, r).toVar();
      return vec4(
        vec3(1, 0.42, 0.13).mul(round.pow(2.2)).mul(halo).mul(1.5).add(vec3(1, 0.82, 0.55).mul(exp(r.mul(r).mul(-26)).mul(55).add(round.pow(5).mul(7))).mul(flash)).mul(bright).mul(smoothstep(0, 1.5, gap)),
        0
      );
    }
  };
  const gravity = float(9.81);
  /* glowing bits. Each dies at its own time; on the ground it lies still */
  const sparks = {
    count: 320,
    much: during(2.6),
    put({ seed, open }) {
      const t = since,
        u = seed.w.mul(seed.w),
        { p, v } = thrown(way(seed.x, seed.y, 0.02).mul(u.mul(23).add(5)), t, 1.5, gravity),
        lives = seed.z.mul(1.7).add(0.35),
        q = place.mul(vec3(1, 0, 1)).add(p).add(vec3(0, 0.5, 0)).toVar(),
        lies = step(q.y, 0.02),
        hot = t.div(lives).oneMinus().max(0).toVar(),
        { clip, near, thin } = streak(vec3(q.x, q.y.max(0.02), q.z), v.mul(open).mul(lies.oneMinus()).add(vec3(0, 0.012, 0)), seed.y.mul(0.008).add(0.006));
      return { at: q, clip, near, cover: thin.mul(0.7).add(0.3).mul(step(0.01, hot)).mul(smoothstep(0.5, 1.2, near)), keep: vec4(hot, 0, 0, 0) };
    },
    paint: ({ corner, keep, gap }) =>
      vec4(
        glowing(keep.x.pow(0.6).mul(0.45).add(0.5))
          .mul(smoothstep(1, 0.1, corner.x.abs()).mul(smoothstep(1, 0.5, corner.y.abs())))
          .mul(bright)
          .mul(13)
          .mul(smoothstep(0, 0.12, keep.x))
          .mul(step(-0.05, gap)),
        0
      )
  };
  /* torn sheet metal and earth: dark against the sky */
  const bits = {
    count: 90,
    much: during(2.2),
    put({ seed, open }) {
      const { p, v } = thrown(way(seed.x, seed.y, 0.12).mul(seed.w.mul(13).add(5)), since, 0.7, gravity),
        q = place.mul(vec3(1, 0, 1)).add(p).add(vec3(0, 0.4, 0)).toVar(),
        r = seed.z.pow(4).mul(0.03).add(0.006).toVar(),
        spin = since.mul(seed.y.mul(26).add(9)).cos().abs().mul(0.8).add(0.2),
        { clip, near, thin } = streak(q, v.mul(open).add(vec3(r, r, 0)), r.mul(spin));
      return { at: q, clip, near, cover: thin.mul(step(0.01, q.y)).mul(smoothstep(1, 3, near)), keep: vec4(exp(since.mul(-4)), seed.x.sub(0.5), 0, 0) };
    },
    paint: ({ corner, keep, light, gap }) =>
      vec4(light.mul(0.05).add(glowing(keep.x.mul(0.75)).mul(bright).mul(6)), 1)
        .mul(smoothstep(1, 0.75, corner.x.add(corner.y.mul(keep.y)).abs().add(corner.y.abs().mul(0.5))))
        .mul(step(-0.05, gap))
  };
  /* LUMPS burning lumps of fuel fly off in a bow, and each leaves PUFFS of fire and smoke behind */
  const LUMPS = 8,
    PUFFS = 40,
    EVERY = 0.021;
  const trails = {
    coarse: true,
    count: LUMPS * PUFFS,
    always: true,
    much: during(3),
    put({ number, seed }) {
      const lump = floor(number.div(PUFFS)).toVar(),
        nth = number.mod(PUFFS).toVar(),
        a = fract(lump.mul(0.618034).add(0.13)),
        b = fract(lump.mul(0.754878).add(0.4)),
        c = fract(lump.mul(0.569840).add(0.7)),
        born = nth.mul(EVERY).add(0.03).toVar(),
        old = since.sub(born).toVar(),
        { p } = thrown(way(a, b, 0.28).mul(c.mul(6.5).add(9)), born, 0.9, gravity),
        life = seed.z.mul(0.7).add(1).mul(nth.div(PUFFS).mul(-0.45).add(1)).toVar(),
        k = clamp(old.div(life), 0, 1).toVar(),
        r = k.sqrt().mul(0.38).add(0.19).mul(nth.div(PUFFS).mul(-0.5).add(1)).toVar(),
        q = place
          .mul(vec3(1, 0, 1))
          .add(p)
          .add(vec3(seed.x.sub(0.5).mul(k).mul(0.5), old.max(0).mul(0.3).add(0.5), seed.y.sub(0.5).mul(k).mul(0.5)))
          .toVar(),
        clip = upright(q, r, r).toVar();
      return {
        at: q,
        clip,
        cover: step(0, old).mul(step(k, 0.999)).mul(step(0, q.y)).mul(smoothstep(0.5, 1.6, clip.w)),
        keep: vec4(k, seed.x.mul(7), seed.y.mul(5), exp(old.mul(-6.5)))
      };
    },
    paint({ corner, keep, light, gap }) {
      const n = noise(corner.mul(0.07).add(keep.yz)).toVar(),
        thick = smoothstep(1, 0.15, length(corner).add(n.g.sub(0.5).mul(0.9)))
          .mul(keep.x.oneMinus())
          .mul(keep.w.mul(0.3).add(0.6))
          .toVar(),
        up = corner.y.mul(0.3).add(0.6);
      return vec4(glowing(keep.w.mul(0.72).add(n.b.mul(0.3)).mul(keep.w.pow(0.3))).mul(bright).mul(17).add(vec3(0.1, 0.092, 0.085).mul(light.add(Sky.sunlight.mul(0.25)).mul(up))), 1)
        .mul(thick)
        .mul(smoothstep(0, 0.4, gap));
    }
  };
  /* what the blast sweeps off the ground: a ring that runs outwards and hangs there for a while */
  const dust = {
    coarse: true,
    count: 54,
    always: true,
    much: during(3.2),
    put({ seed, number }) {
      const t = since,
        w = number.div(54).add(seed.x.mul(0.05)).mul(6.2832),
        far = exp(t.mul(-2.6)).oneMinus().mul(seed.y.mul(2.6).add(2.6)).add(0.3).toVar(),
        r = t.mul(0.35).min(0.8).add(t.mul(9).min(1).mul(0.45)).mul(seed.z.mul(0.5).add(0.7)).toVar(),
        q = place.mul(vec3(1, 0, 1)).add(vec3(w.cos().mul(far), r.mul(0.45), w.sin().mul(far))).toVar(),
        clip = upright(q, r.mul(1.5), r).toVar(),
        k = clamp(t.div(seed.w.mul(1.2).add(1.9)), 0, 1);
      return { at: q.add(vec3(0, 0.3, 0)), clip, cover: sq(k.oneMinus()).mul(smoothstep(0, 0.05, t)).mul(smoothstep(0.6, 2.4, clip.w)), keep: vec4(seed.x.mul(9), seed.y.mul(7), 0, 0) };
    },
    paint({ corner, keep, light, gap }) {
      const n = noise(corner.mul(0.08).add(keep.xy)),
        thick = smoothstep(1, 0.1, length(corner).add(n.g.sub(0.5).mul(0.8))).mul(0.42);
      return vec4(vec3(0.36, 0.31, 0.24).mul(light.add(Sky.sunlight.mul(0.32))), 1)
        .mul(thick)
        .mul(smoothstep(0, 0.5, gap));
    }
  };
  /* in the order in which they are drawn: what lies further back first */
  const rows = [dust, shines, cloud, trails, bits, sparks];
  const gives = t => (t < 0 || t >= last ? { much: 0, high: 1 } : { much: read(shine, t), high: read(high, t) });
  return {
    rows,
    lasts: LASTS,
    get on() {
      return now < LASTS;
    },
    shine: gives,
    /* how much of a lamp at p is seen from the eye past the cloud, 0 .. 1, for what is laid over the picture (picture/dazzle.js) */
    past(eye, p) {
      if (now >= last) return 1;
      const way = p.clone().sub(eye),
        far = way.length(),
        w = read(wide, now),
        mid = place.value.clone().setY(w * 0.4).sub(eye),
        along = mid.dot(way) / far;
      if (along < 0 || along > far) return 1;
      const off = Math.sqrt(Math.max(0, mid.lengthSq() - along * along)) / w,
        ends = Math.min(1, Math.max(0, (now - 1.6) / (last - 1.6)));
      return Math.max(ends, Math.min(1, Math.max(0, (off - 0.22) / 0.2)));
    },
    set({ at, since: t, bright: b = 1, turn: w = 0 }) {
      now = t;
      since.value = t;
      if (at) place.value.set(...at);
      bright.value = b;
      turn.value = w;
      CLOUDS.forEach((c, i) => {
        const f = moved(t - c[3]),
          ends = Math.min(1, Math.max(0, (last - (t - c[3])) / 1.6));
        const left = c[2] < 1 && Q.drops.value < 0.6; // a slow device draws only the large one
        moments[i].set(t < c[3] || left || (c[2] < 1 && t > 2) ? -1 : Math.floor(f), f % 1, read(wide, Math.max(0, t - c[3])) * c[2], ends * (c[2] < 1 ? Math.min(1, Math.max(0, (2 - t) / 0.9)) : 1));
      });
      const g = gives(t);
      halo.value = g.much;
      lights.value = g.high;
      flash.value = t < 0.12 ? (1 - t / 0.12) ** 2 : 0;
    }
  };
}
