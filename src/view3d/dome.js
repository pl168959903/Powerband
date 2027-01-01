/* The sky with thin clouds, and what stands on the horizon: a city, and hills with the lights of a town at their foot. The colours come from the light of the place (skies.js). */
import * as T from '../../three.js';
import { If, atan, cameraPosition, dot, exp, floor, fract, fwidth, length, max, mix, normalize, pow, smoothstep, step, vec2, vec3 } from '../../three.js';
import { skyline } from './city.js';
import { Mood } from './kit/mood.js';
import { Air } from './render/inputs/air.js';
import { Clock } from './render/inputs/clock.js';
import { Sky } from './render/inputs/sky.js';
import { skyAt } from './render/lights/dome.js';
import { mat } from './render/matter/index.js';
import { solid } from './render/matter/placing.js';
import { chance } from './render/tools/nodes.js';
import { noise } from './render/tools/noise.js';

const c3 = (...a) => vec3(...a);
/* hills: true, or else the city goes all the way round.  shore: f({ c, d, az, hz, clear }) puts something else there: c: the colour so far, to be changed, d: the direction, az: its angle along the horizon, hz: the colour of the air down there, clear: how far one can see, 0 .. 1 */
export function dome({ hills, shore }) {
  const sky = solid(new T.SphereGeometry(1400, 32, 24), mat(({ P }) => {
    const d = normalize(P.sub(cameraPosition)).toVar(), c = skyAt(d).toVar(), q = d.xz.div(max(d.y, 0).add(.16)).toVar(), a = noise(q.mul(.05).add(Clock.now.mul(.0002))), b = noise(q.mul(vec2(.21, .13)).add(.4)), n = a.g.mul(.72).add(b.b.mul(.34)).toVar(), up = smoothstep(.015, .16, d.y).toVar(), cl = mix(Mood.shaded, Mood.lit, pow(max(0, dot(d, Sky.sun)).mul(.5).add(.5), 3)); c.mulAssign(n.sub(.5).mul(Mood.clouds.w).mul(up).add(1)); c.assign(mix(c, cl, smoothstep(Mood.clouds.x, Mood.clouds.y, n).mul(up).mul(Mood.clouds.z)));
    const az = atan(d.z, d.x).toVar(), hz = skyAt(normalize(vec3(d.x, .02, d.z))).toVar(), clear = exp(max(0, Air.haze.sub(.0012)).mul(-1100)).toVar(); if (shore) { shore({ c, d, az, hz, clear }); return { glow: c }; } if (!hills) { If(d.y.lessThan(.13), () => { skyline(c, d, az, hz, clear.mul(.85).add(.15), true); }); return { glow: c }; }
    const h1 = noise(vec2(az.mul(.32), .13)).g.mul(.030).add(.010).add(noise(vec2(az.mul(2.1), .7)).b.mul(.006)), h2 = noise(vec2(az.mul(.53).add(.4), .43)).b.mul(.018).add(.004).add(noise(vec2(az.mul(3.3), .2)).g.mul(.004)), e = max(fwidth(d.y), 2e-4).toVar(); c.assign(mix(c, hz.mul(c3(.50, .56, .68)), smoothstep(h1.add(e), h1.sub(e), d.y).mul(clear))); If(d.y.lessThan(.08), () => { skyline(c, d, az, hz, clear.mul(.85)); }); c.assign(mix(c, hz.mul(c3(.27, .31, .33)), smoothstep(h2.add(e), h2.sub(e), d.y).mul(clear)));
    /* the lights of a town at the foot of the hills */
    If(Mood.town.greaterThan(0).and(d.y.greaterThan(-.002)).and(d.y.lessThan(.03)), () => { const q = vec2(az.mul(230), d.y.mul(420)).toVar(), i = floor(q).toVar(), r = chance(i).toVar(), s = chance(i.add(.37)); c.addAssign(mix(c3(1, .62, .28), c3(.8, .9, 1), step(.7, s)).mul(step(.90, r)).mul(smoothstep(.34, .08, length(fract(q).sub(.5)))).mul(smoothstep(h2.add(.004), h2.mul(.3), d.y)).mul(Mood.town).mul(s.mul(.5).add(.2))); });
    return { glow: c };
  }, { kind: 'light', side: T.BackSide, nohaze: 1, far: 1, set: { depthWrite: false } })); sky.renderOrder = -5; sky.userData.sky = true; return sky;
}
