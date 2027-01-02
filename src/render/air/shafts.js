/* Light that is seen in the air: shafts of sun between trees, cones under lamps, the beams of the headlamps; and the mist that it falls on. All of it is added up along the line of sight in one go: sun, headlamps and mist step by step, the lamps along the road by formula (lights/rows.js), because their cones are too narrow for steps.
   The walk is made for a small picture (BY times smaller each way) and with few steps (Q.air). What makes up for that: neighbours begin at different points, all sixteen in every square of four by four, and the mean of such a square is taken (even). Then it is laid over the large picture (over): of the four small points around a large one those count that are as far away as it is, so that nothing bleeds over edges.
   The ready-made parts of three.js do not fit: GodraysNode wants a shadow map that three.js makes itself, VolumeNodeMaterial knows only its own lamps. Our maps and rows of lamps are our own.
   Clear air costs nothing: without dust and mist nothing is drawn */
import * as T from '../../../three.js';
import {
  Break,
  If,
  Loop,
  abs,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  normalize,
  pow,
  screenCoordinate,
  screenUV,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4
} from '../../../three.js';
import { Air } from '../inputs/air.js';
import { Lamps } from '../inputs/lamps.js';
import { Sky } from '../inputs/sky.js';
import { conesAlong } from '../lights/rows.js';
import { see, turned } from '../picture/view.js';
import { Q } from '../quality.js';
import { sunPastMovers } from '../shadows/movers.js';
import { sunPastWorld } from '../shadows/world.js';
import { drawn, sheet } from '../tools/nodes.js';
import { around, fromMovers, fromBulbs, lit as rebuilt } from './lit.js';
import { mistAt, throughMist } from './mist.js';

/* MOST: no more steps than that. REACH: nothing is looked for further away, metres. NEAR: where the walk begins, in the open and from inside a closed car: there is no mist in the cabin. SUNNY: how far away the shafts of the sun fade, metres: what the sun does to all the air behind them is in the colours of sky and haze already */
const BY = 4,
  MOST = 16,
  REACH = 130,
  NEAR = [0.2, 2.1],
  SUNNY = 45;
/* The fans of the headlamps (lights/beams.js) are as bright as the road wants it, which they only graze. What floats in the air is hit squarely: so many times more.
   It goes to all sides alike. Real air sends more of it straight on, but whoever stands in front of the vehicle then looks through many metres of lit air, and the whole front turns white. What dazzles there is in the lens (picture/dazzle.js) */
const BEAM = 1.25;
/* A white surface sends light from one side back over half of all directions, and more of it straight on than aslant. Air sends it everywhere: a quarter as much to each */
const BACK = 0.25;

/* Air throws light on mostly the way it was going: so much goes at the angle whose cosine is c. 1 if it went everywhere alike. g: 0 everywhere, towards 1 only straight on */
const onwards = (c, g) => pow(float(1 + g * g).sub(c.mul(2 * g)), -1.5).mul(1 - g * g);
/* sixteen figures between 0 and 1, all of them in every square of four by four */
const two = p => fract(p.x.mul(0.5).add(p.y.mul(p.y).mul(0.75))),
  sixteen = p =>
    two(floor(p.mul(0.5)))
      .mul(0.25)
      .add(two(floor(p)))
      .add(1 / 32);

/* Are two things as far away as each other? 1 yes, 0 no, and gently from one to the other: anti-aliasing moves the picture by less than a pixel each time, and a sharp limit would make the edges of the light flicker on a road that is seen at a flat angle */
const same = (a, b) => smoothstep(0.35, 0.05, abs(a.sub(b)).div(max(min(a, b), 1))).add(1e-3);

export function shafts(view) {
  const eye = uniform(new T.Vector3()),
    near = uniform(0),
    on = uniform(0),
    small = uniform(new T.Vector2(1, 1)), // the size of the small pictures
    away = drawn(),
    raw = drawn(),
    done = drawn();
  /* The point of the large picture that a point of the small one stands for, and what is seen there. All steps have to ask for the same one */
  const one = q => {
    const p = floor(q.div(view.pixel).add(0.25)).add(0.5).mul(view.pixel).toVar();
    return view.world(p, see(view.depth, p).r).toVar();
  };
  /* how far away that is, along the view, as far as that matters here */
  const distance = sheet(() => vec4(min(float(1).div(one(turned(screenUV)).w), REACH)));
  /* rgb: the light that comes from the air. a: how much of what is behind it still gets through */
  const walk = sheet(() => {
    const w = one(turned(screenUV)),
      to = w.xyz.div(w.w).sub(eye).toVar(),
      way = normalize(to).toVar(),
      far = min(length(to), REACH).sub(near).toVar(),
      light = vec3(0).toVar(),
      left = float(1).toVar(),
      j = sixteen(screenCoordinate.xy).toVar(),
      sun = Sky.sunlight.mul(onwards(dot(way, Sky.sun), 0.5)).toVar(),
      still = around().toVar();
    If(far.greaterThan(0), () => {
      Loop(MOST, ({ i }) => {
        const k = float(i).toVar();
        If(k.greaterThanEqual(Q.air), () => {
          Break();
        });
        /* the steps get longer further away */
        const x = k.add(j).div(Q.air).toVar(),
          t = near.add(far.mul(x).mul(x)).toVar(),
          P = eye.add(way.mul(t)).toVar(),
          step = far.mul(x).mul(2).div(Q.air).toVar(),
          mist = mistAt(P).toVar(),
          lit = fromMovers(P).mul(BEAM).add(fromBulbs(P)).toVar();
        If(Sky.sunlight.r.greaterThan(0), () => {
          lit.addAssign(
            sun
              .mul(exp(t.div(SUNNY).negate()))
              .mul(sunPastWorld(P))
              .mul(sunPastMovers(P))
          );
        });
        /* Dust only shows the light that falls on it; what it takes away, and its own colour, are in the haze already */
        light.addAssign(lit.mul(BACK).mul(mist.add(Air.dust)).add(still.mul(mist)).mul(step).mul(left));
        left.mulAssign(exp(mist.mul(step).negate()));
      });
      If(Lamps.strength.greaterThan(0), () => {
        const lamps = conesAlong(eye, way, near, far.add(near), (P, t) =>
          mistAt(P)
            .add(Air.dust)
            .mul(throughMist(eye, P, t))
        );
        light.addAssign(Lamps.colour.mul(lamps).mul(BACK));
      });
    });
    return vec4(light, left);
  });
  rebuilt(walk.material);
  /* the mean of the sixteen around a point, of those that are as far away as it is */
  const even = sheet(() => {
    const q = turned(screenUV).toVar(),
      far = see(away, q).r.toVar(),
      sum = vec4(0).toVar(),
      n = float(0).toVar();
    Loop(16, ({ i }) => {
      const k = float(i).toVar(),
        row = floor(k.div(4)).toVar(),
        at = q
          .add(
            vec2(k.sub(row.mul(4)), row)
              .sub(2)
              .div(small)
          )
          .toVar(),
        d = see(away, at).r,
        much = same(d, far).toVar();
      sum.addAssign(see(raw, at).mul(much));
      n.addAssign(much);
    });
    return sum.div(n);
  });
  return {
    draw(frames, run, shot) {
      on.value = Q.air.value && (Air.dust.value || Air.mist.value.x) ? 1 : 0;
      if (!on.value) return;
      const [a, b, c] = ['far', 'raw', 'even'].map(name => frames.other(`air, ${name}`, BY));
      eye.value.copy(shot.cam.position);
      near.value = NEAR[shot.inside ? 1 : 0];
      small.value.set(a.width, a.height);
      run(distance, a);
      run(walk, b);
      away.value = a.texture;
      raw.value = b.texture;
      run(even, c);
      done.value = c.texture;
    },
    /* Lays it over the colour c, at the place u of the picture, where what is seen is so far away and has streaks or discs so many pixels wide (blur). Where the small picture holds the same distance all around, one look is enough; the rest is done at edges only, and these are soft where the picture is */
    over(c, u, far, blur) {
      If(on.greaterThan(0), () => {
        const d = min(far, REACH).toVar(),
          air = see(done, u).toVar();
        If(abs(see(away, u).r.sub(d)).greaterThan(d.mul(0.03).add(0.05)), () => {
          const g = u.mul(small).sub(0.5).toVar(),
            f = fract(g).toVar(),
            soft = min(blur.mul(0.1), 2).add(0.02).toVar(),
            sum = vec4(0).toVar(),
            n = float(0).toVar();
          Loop(4, ({ i }) => {
            const y = floor(float(i).div(2)).toVar(),
              o = vec2(float(i).sub(y.mul(2)), y).toVar(),
              at = floor(g).add(o).add(0.5).div(small).toVar(),
              z = see(away, at).r.toVar(),
              side = mix(f.oneMinus(), f, o).toVar(),
              apart = abs(z.sub(d)).div(max(min(z, d), 0.1)),
              much = side.x.mul(side.y).add(1e-3).div(apart.add(soft)).toVar();
            sum.addAssign(see(done, at).mul(much));
            n.addAssign(much);
          });
          air.assign(sum.div(n));
        });
        c.assign(c.mul(air.a).add(air.rgb));
      });
    }
  };
}
