/* The rider: one figure for all vehicles (io/rider.js), who sits on whatever has a place to sit (meta.sit) and rides it. Nothing in here knows a vehicle by name.
   What a vehicle says, in metres on its right side: hand: where the grip is held; sit.hip: [x, y] of the hip joints, about .09 above the seat; sit.foot: the middle of the sole on the peg; sit.bar: which way the grip points; sit.lean: degrees the trunk leans ahead at the least, sit.tuck: at full speed; sit.knee: degrees the knees point outwards; sit.tall: height in metres.
   What the rider does follows from what the vehicle does: throttle, brakes, speed, gear, and the push of the acceleration.
   The trunk, the neck and the seat are springs that hold themselves up (physics/spring.js), pushed by the acceleration; the hands and the feet hold on to the vehicle, and arms and legs are as long as they are (limb): elbows and knees go where that leaves them. So a rider that is pushed back straightens the arms, and one that lies down bends them.
   The figure is bent here and not on the graphics chip: that needs no shaders of its own, and its shadow and its mirror image take the same points */
import * as T from '../../three.js';
import { clamp } from '../util.js';
import { wander } from './lens.js';
import { springs } from '../physics/spring.js';
import { mix, smooth } from './math.js';

const RAD = Math.PI / 180,
  G = 9.81,
  REST = 38,
  TALL = 1.76; // REST: how far the figure in the file leans ahead, TALL: how tall it is
/* How loose the rider is: swings a second, and how soon that comes to rest (physics/spring.js). lie: the trunk, nod: the neck, slide and bump: on the seat, to and fro and up and down, wrist, toe, foot: to the ground and back, sitUp: the hands off the bar */
const BODY = { lie: [1.5, 0.62], nod: [2.6, 0.5], slide: [1.9, 0.6], bump: [3.2, 0.4], wrist: [5, 0.9], toe: [7, 0.8], footR: [1.1, 1], footL: [1.1, 1], sitUp: [0.75, 1] };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => add(a, b, -1),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = a => Math.hypot(a[0], a[1], a[2]),
  unit = a => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
  across = (p, d) => unit(add(p, d, -dot(p, d))),
  other = p => [p[0], p[1], -p[2]];
/* rotations, as nine figures row by row */
const by = (R, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
const about = (d, a) => {
  const [x, y, z] = d,
    c = Math.cos(a),
    s = Math.sin(a),
    k = 1 - c;
  return [
    c + x * x * k,
    x * y * k - z * s,
    x * z * k + y * s,
    y * x * k + z * s,
    c + y * y * k,
    y * z * k - x * s,
    z * x * k - y * s,
    z * y * k + x * s,
    c + z * z * k
  ];
};
/* the rotation that takes the direction d0 to d, and what lies on the side p0 of it to the side p */
const turned = (d0, p0, d, p) => {
  const F = (d, p) => {
      const a = unit(d),
        c = unit(cross(a, p));
      return [a, cross(c, a), c];
    },
    A = F(d0, p0),
    B = F(d, p),
    R = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R.push(A[0][j] * B[0][i] + A[1][j] * B[1][i] + A[2][j] * B[2][i]);
  return R;
};
/* two bones from a to c, the joint between them on the side of pole. When c is too far away they are straight and end before it */
const limb = (a, c, l1, l2, pole) => {
  const v = sub(c, a),
    D = Math.min(len(v), (l1 + l2) * 0.9985),
    e = unit(v),
    k = (l1 * l1 - l2 * l2 + D * D) / (2 * D),
    q = across(pole, e);
  return { mid: add(add(a, e, k), q, Math.sqrt(Math.max(0, l1 * l1 - k * k))), end: add(a, e, D), q };
};

/* F: the figure, meta: what the vehicle says, mats: its materials by name.  group: to be put on the body. pose(o, dt, ax, { fresh, inside, felt }): moves; ax: acceleration, m/s², fresh: at once, inside: seen with the rider's own eyes, felt: what the springs of the vehicle let through from the road, m/s² upwards. weight: how far ahead the rider's weight is, metres. along(inside): at once as when riding along, for a still; gives what puts the rider back as it was */
export function sit(F, meta, mats) {
  const J = F.joints,
    N = F.bones,
    id = Object.fromEntries(N.map((n, i) => [n, i])),
    at = meta.sit,
    size = (at.tall || TALL) / TALL,
    n = F.ao.length,
    grip = meta.hand,
    bar = unit(at.bar || F.axis),
    hip = [at.hip[0], at.hip[1], 0],
    legs = at.knee ?? 14;
  const pos = new Float32Array(n * 3),
    nor = new Int16Array(n * 4),
    group = new T.Group(),
    M = new Float32Array(N.length * 12),
    was = new Float32Array(N.length * 12);
  group.name = 'rider';
  const P = new T.BufferAttribute(pos, 3),
    Q = new T.BufferAttribute(nor, 4, true),
    ao = new T.BufferAttribute(F.ao, 1),
    ball = new T.Sphere(new T.Vector3(hip[0] + 0.15, 0.95, 0), 1.25),
    box = new T.Box3(new T.Vector3(hip[0] - 0.35, 0, -0.6), new T.Vector3(hip[0] + 1, 1.8, 0.6));
  P.setUsage(T.DynamicDrawUsage);
  Q.setUsage(T.DynamicDrawUsage);
  /* its head and neck do not stand in its own view */
  const face = i => {
      const b = N[F.bone[F.ix[i] * 4]];
      return b === 'head' || b === 'neck';
    },
    heads = [];
  for (const [m, from, many] of F.groups)
    for (const own of [0, 1]) {
      const ix = [];
      for (let i = from; i < from + many; i += 3) if (face(i) === !!own) ix.push(F.ix[i], F.ix[i + 1], F.ix[i + 2]);
      if (!ix.length) continue;
      const g = new T.BufferGeometry();
      g.setAttribute('position', P);
      g.setAttribute('normal', Q);
      g.setAttribute('ao', ao);
      g.setIndex(new T.BufferAttribute(new Uint16Array(ix), 1));
      g.boundingSphere = ball;
      g.boundingBox = box;
      const q = new T.Mesh(g, mats[m] || mats.black);
      q.name = m;
      q.castShadow = m !== 'gap';
      q.receiveShadow = true;
      if (own) heads.push(q);
      group.add(q);
    }

  /* the figure as it stands in the file: which way its limbs go */
  const L = (a, b) => len(sub(J[a], J[b])) * size,
    up1 = L('arm', 'fore'),
    up2 = L('fore', 'hand'),
    leg1 = L('thigh', 'shin'),
    leg2 = L('shin', 'foot'),
    side = (a, b, c) => {
      const e = unit(sub(J[c], J[a]));
      return across(sub(J[b], J[a]), e);
    },
    elbow0 = side('arm', 'fore', 'hand'),
    knee0 = side('thigh', 'shin', 'foot'),
    hold0 = sub(J.grip, J.hand),
    sole0 = sub(J.foot, J.sole);
  const { of: body, keep } = springs(BODY),
    { lie, nod, slide, bump, wrist, toe, sitUp } = body,
    foot = [body.footR, body.footL];
  let gear = 0,
    tap = 0,
    still = 0,
    off = 1,
    eager = 0,
    first = true,
    t = 0;
  const out = { group, pose, along, pos, weight: 0, moves: false };
  let own = false;

  /* one bone: turned by R about the joint j of the file, which comes to lie at p. right: 1, left: -1, for which the file has the mirror image */
  const joint = (name, right) => (right < 0 ? other(J[name]) : J[name]),
    set = (name, R, j, p) => {
      const o = id[name] * 12,
        q = by(R, j);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) M[o + r * 4 + c] = R[r * 3 + c] * size;
        M[o + r * 4 + 3] = p[r] - q[r] * size;
      }
    };

  function pose(o, dt, ax, { fresh, inside, felt = 0 } = {}) {
    const v = Math.abs(o.v),
      on = !!o.on,
      brake = o.brk || 0;
    if (first) fresh = true;
    first = false;
    t += dt;
    own = !!inside;
    heads.forEach(q => (q.visible = !inside));
    /* what the rider wants.  stop: a foot is needed on the ground. It goes down while the last bit of speed goes, and up as soon as the vehicle pulls away. The engine off for a moment: sits up, both feet on the ground, the hands on the thighs */
    if (v > 1.2 || (v > 0.12 && ax > 0.25)) still = 0;
    else if (v < 0.05 || (v < 1.7 && ax < -0.4)) still = 1;
    off = on || v > 0.05 ? 0 : off + dt;
    if (fresh && !on && v < 0.05) off = 9;
    const relax = off > 0.9 ? 1 : 0,
      go = (s, to, push) => {
        if (fresh) {
          s.at(to);
          return to;
        }
        return s.go(dt, to, push);
      };
    if (o.gear !== gear) {
      if (gear && o.gear && v > 1 && !o.cvt && !fresh) tap = o.gear > gear ? 1 : -1;
      gear = o.gear;
    }
    tap *= Math.exp(-dt / 0.09);
    if (Math.abs(tap) < 0.01) tap = 0;
    eager += ((fresh ? 0 : clamp(ax / G, -1, 1)) - eager) * (1 - Math.exp(-dt / 0.35));
    if (Math.abs(eager) < 1e-4) eager = 0;
    const least = at.lean ?? 30,
      most = at.tuck ?? least + 8,
      fast = smooth(24, 62, v) * (1 - 0.75 * clamp(brake * 2, 0, 1)) * (0.45 + 0.55 * clamp((o.thr || 0) * 1.6, 0, 1)) * (inside ? 0.3 : 1),
      up = go(sitUp, relax),
      rough = Math.min(1, v / 45),
      wind = smooth(25, 75, v);
    const wish = mix(mix(least, most, fast) + Math.max(0, eager) * 9 - Math.max(0, -eager) * 4, 13, up),
      force = (-clamp(ax, -12, 12) / 0.42) * 0.34,
      lean0 = go(lie, wish * RAD, v > 0.02 || Math.abs(ax) > 0.05 ? force : 0),
      back = go(slide, -0.03 * fast - 0.018 * Math.max(0, eager) + 0.022 * Math.max(0, -eager)),
      hop = go(bump, 0, rough * wander(t * 13, 2) * 1.5 - felt),
      tip = go(nod, 0, clamp(ax, -12, 12) * -1.4 + rough * wander(t * 9, 5) * 3 + wind * wander(t * 23, 1) * 5 - felt * 1.2);
    const feet = foot.map((s, i) => clamp(go(s, i ? still : still && relax, 0), 0, 1)),
      turn = go(wrist, (o.thr || 0) * 42 * RAD),
      press = go(toe, 0, 0) + tap * 0.16;
    /* the trunk: from the hips up every part leans a little more than the one below it. When the arms cannot reach the grips it leans further */
    const down = feet[1] * (1 - feet[0]),
      seat = [hip[0] + back, hip[1] + hop - 0.008 * Math.abs(down), -0.022 * down],
      roll = about([1, 0, 0], -0.05 * down),
      chain = lean => {
        const d = lean - REST * RAD,
          spin = (k, r) => {
            const a = about([0, 0, 1], -d * k);
            return r ? mul(r, a) : a;
          },
          low = spin(0.62, roll),
          mid = spin(0.88),
          top = spin(1.16),
          a = add(seat, by(low, J.waist), size),
          b = add(a, by(mid, sub(J.chest, J.waist)), size),
          c = add(b, by(top, sub(J.neck, J.chest)), size);
        return { low, mid, top, a, b, c, d };
      };
    let lean = Math.max(-5 * RAD, lean0),
      S,
      arms;
    const hands = [1, -1].map(s => ({ s, at: [grip[0], grip[1], grip[2] * s] }));
    for (let i = 0; i < 7; i++) {
      S = chain(lean);
      let gap = 0;
      arms = hands.map(({ s }) => {
        const far = add(S.b, by(S.top, sub(joint('arm', s), J.chest)), size);
        return { far };
      });
      for (const [k, { s, at: g }] of hands.entries()) {
        const d = len(sub(g, arms[k].far)) - (up1 + up2) - 0.03 * size;
        if (d > gap) gap = d;
      }
      if (gap <= 0 || up > 0.02) break;
      lean += Math.min(0.12, gap * 1.6);
    }
    set('pelvis', S.low, J.pelvis, seat);
    set('waist', S.mid, J.waist, S.a);
    set('chest', S.top, J.chest, S.b);
    /* the head stays level, whatever the trunk does, and looks a little further down when the rider lies on the tank */
    const calm = clamp(-tip, -0.22, 0.22),
      h = about([0, 0, 1], calm - 0.1 * fast + 0.02),
      n0 = about([0, 0, 1], calm * 0.5 - S.d * (S.d > 0 ? mix(0.52, 0.3, fast) : 0.95)),
      skull = add(S.c, by(n0, sub(J.head, J.neck)), size);
    set('neck', n0, J.neck, S.c);
    set('head', h, J.head, skull);
    /* legs: from the peg out and down to the ground, and back. A foot that hangs in the air trails behind */
    const spots = { knee: [], sole: [] };
    [1, -1].forEach((s, i) => {
      const u = feet[i],
        air = Math.sin(Math.PI * u),
        n = s > 0 ? 'R' : 'L',
        from = add(seat, by(S.low, joint('thigh', s)), size),
        peg = [at.foot[0], at.foot[1], at.foot[2] * s],
        floor = [hip[0] + 0.05, 0.004, s * (0.27 + 0.03 * relax)],
        p = [
          mix(peg[0], floor[0], smooth(0.05, 0.95, u)) - 0.05 * air * rough * 3,
          mix(peg[1], floor[1], smooth(0.18, 1, u)),
          mix(peg[2], floor[2], smooth(0, 0.6, u)) + s * 0.05 * air
        ];
      let a = mix(s < 0 ? press - 0.02 : -0.05 * brake, -0.155, smooth(0.3, 1, u)),
        end,
        k;
      const reach = (leg1 + leg2) * 0.985;
      for (let j = 0; ; j++) {
        const R = about([0, 0, 1], a);
        end = add(
          p,
          by(
            R,
            joint('sole', s).map((x, q) => joint('foot', s)[q] - x)
          ),
          size
        );
        if (len(sub(end, from)) <= reach || u < 0.5 || j > 7) {
          k = R;
          break;
        }
        a -= 0.07;
      } // too far to the ground for the whole foot: on the toes
      const wide = (legs + 10 * u) * RAD,
        l = limb(from, end, leg1, leg2, [Math.cos(wide), 0.35, s * Math.sin(wide)]),
        j0 = joint('thigh', s),
        j1 = joint('shin', s),
        j2 = joint('foot', s),
        q0 = s > 0 ? knee0 : other(knee0);
      set('thigh' + n, turned(sub(j1, j0), q0, sub(l.mid, from), l.q), j0, from);
      set('shin' + n, turned(sub(j2, j1), q0, sub(l.end, l.mid), l.q), j1, l.mid);
      set('foot' + n, k, j2, l.end);
      spots.knee.push(l.mid);
      spots.sole.push(from);
    });
    /* arms.  The hand turns about the grip: as far as the throttle is open, and so that the wrist is not bent more than it must be */
    for (const [i, { s, at: g }] of hands.entries()) {
      const n = s > 0 ? 'R' : 'L',
        ax0 = s > 0 ? F.axis : other(F.axis),
        a1 = s > 0 ? bar : other(bar),
        h0 = s > 0 ? hold0 : other(hold0),
        pole = unit([-0.45, -0.72, s * (0.62 - 0.1 * fast)]),
        jA = joint('arm', s),
        jF = joint('fore', s),
        jH = joint('hand', s),
        f0 = unit(sub(jH, jF)),
        q0 = s > 0 ? elbow0 : other(elbow0);
      const lay = turned(ax0, h0, a1, h0),
        flat = d => across(d, a1);
      let far = arms[i].far,
        bend = s > 0 ? turn : 0,
        R,
        w,
        l;
      for (let j = 0; j < 3; j++) {
        R = mul(about(a1, bend), lay);
        w = add(g, by(R, h0), -size);
        l = limb(far, w, up1, up2, pole);
        if (j > 1) break;
        const a = flat(by(lay, f0)),
          b = flat(sub(l.end, l.mid)),
          k = Math.atan2(dot(cross(a, b), a1), dot(a, b));
        bend = (s > 0 ? turn : 0) + clamp(k * 0.7, -0.9, 0.9);
      }
      if (up > 0.001) {
        /* on the way from the grip to the thigh, a little above both */
        const e = smooth(0, 1, up),
          hipJ = spots.sole[i],
          th = unit(sub(spots.knee[i], hipJ)),
          top = across([0.9, 1, -s * 0.15], th),
          rest = add(add(hipJ, th, leg1 * 0.66), top, 0.105 * size),
          hd = unit(blend(by(R, h0), add(th, top, -0.1), e)),
          ha = across(blend(a1, across([0.25, 0, s], th), e), hd);
        w = add(blend(w, add(rest, th, -0.06), e), [0, 1, 0], 0.1 * Math.sin(Math.PI * e));
        R = turned(h0, ax0, hd, ha);
        l = limb(far, w, up1, up2, blend(pole, [-0.75, -0.45, s * 0.75], e));
      }
      const miss = sub(w, l.end);
      if (len(miss) > 1e-4) {
        const k = Math.min(1, (0.035 * size) / len(miss));
        far = add(far, miss, k);
        l = limb(far, w, up1, up2, pole);
      } // the shoulder gives a little
      set('collar' + n, S.top, joint('collar', s), add(add(S.b, by(S.top, sub(joint('collar', s), J.chest)), size), sub(far, arms[i].far), 0.6));
      set('arm' + n, turned(sub(jF, jA), q0, sub(l.mid, far), l.q), jA, far);
      set('fore' + n, turned(sub(jH, jF), q0, sub(l.end, l.mid), l.q), jF, l.mid);
      set('hand' + n, R, jH, l.end);
    }
    out.weight = S.c[0] * 0.55 + seat[0] * 0.45 - hip[0];
    bendAll(fresh);
  }
  function along(inside) {
    const back = keep(),
      had = [gear, tap, still, off, eager, first, t],
      see = own,
      before = M.slice(),
      { weight } = out;
    still = off = tap = eager = 0;
    pose({ v: 14, thr: 0.12, on: true, gear }, 0, 0, { fresh: true, inside });
    return () => {
      back();
      [gear, tap, still, off, eager, first, t] = had;
      own = see;
      heads.forEach(q => (q.visible = !own));
      out.weight = weight;
      if (!first) {
        M.set(before);
        bendAll(true);
      }
    };
  }
  /* takes every point along with the bones it hangs on */
  function bendAll(fresh) {
    let far = 0;
    for (let i = 0; i < M.length; i++) {
      const d = Math.abs(M[i] - was[i]) * (i % 4 === 3 ? 1 : 0.15);
      if (d > far) far = d;
    }
    out.moves = far > 2e-5;
    group.userData.blurs = !fresh && far > 0.006;
    if (!out.moves) return;
    was.set(M);
    const { pos: p, nor: q, bone: b, part: w } = F;
    for (let i = 0, a = 0, k = 0; i < n; i++, a += 3, k += 4) {
      let o = b[k] * 12,
        c = w[k];
      const x = p[a],
        y = p[a + 1],
        z = p[a + 2],
        u = q[a],
        v = q[a + 1],
        s = q[a + 2];
      let X,
        Y,
        Z,
        l = 32767 / size;
      if (c > 0.995) {
        // more than half of the points hang on one bone
        pos[a] = M[o] * x + M[o + 1] * y + M[o + 2] * z + M[o + 3];
        pos[a + 1] = M[o + 4] * x + M[o + 5] * y + M[o + 6] * z + M[o + 7];
        pos[a + 2] = M[o + 8] * x + M[o + 9] * y + M[o + 10] * z + M[o + 11];
        X = M[o] * u + M[o + 1] * v + M[o + 2] * s;
        Y = M[o + 4] * u + M[o + 5] * v + M[o + 6] * s;
        Z = M[o + 8] * u + M[o + 9] * v + M[o + 10] * s;
      } else {
        let m0 = 0,
          m1 = 0,
          m2 = 0,
          m3 = 0,
          m4 = 0,
          m5 = 0,
          m6 = 0,
          m7 = 0,
          m8 = 0,
          m9 = 0,
          mA = 0,
          mB = 0;
        for (let e = k; e < k + 4; e++) {
          c = w[e];
          if (!c) break;
          o = b[e] * 12;
          m0 += M[o] * c;
          m1 += M[o + 1] * c;
          m2 += M[o + 2] * c;
          m3 += M[o + 3] * c;
          m4 += M[o + 4] * c;
          m5 += M[o + 5] * c;
          m6 += M[o + 6] * c;
          m7 += M[o + 7] * c;
          m8 += M[o + 8] * c;
          m9 += M[o + 9] * c;
          mA += M[o + 10] * c;
          mB += M[o + 11] * c;
        }
        pos[a] = m0 * x + m1 * y + m2 * z + m3;
        pos[a + 1] = m4 * x + m5 * y + m6 * z + m7;
        pos[a + 2] = m8 * x + m9 * y + mA * z + mB;
        X = m0 * u + m1 * v + m2 * s;
        Y = m4 * u + m5 * v + m6 * s;
        Z = m8 * u + m9 * v + mA * s;
        l = 32767 / Math.sqrt(X * X + Y * Y + Z * Z || 1);
      }
      nor[k] = X * l;
      nor[k + 1] = Y * l;
      nor[k + 2] = Z * l;
    }
    P.needsUpdate = Q.needsUpdate = true;
  }
  return out;
}
const mul = (A, B) => {
  const R = [];
  for (let i = 0; i < 9; i += 3) for (let j = 0; j < 3; j++) R.push(A[i] * B[j] + A[i + 1] * B[j + 3] + A[i + 2] * B[j + 6]);
  return R;
};
