/* Small helpers for shaders written in TSL, the shading language of three.js: JavaScript that becomes WGSL (WebGPU) or GLSL (WebGL 2).
   In TSL a picture coordinate runs from the top left corner, as screenUV does. */
import * as T from '../../three.js';
import { Fn, abs, clamp, dot, float, fract, fwidth, max, min, mix, normalize, pow, renderGroup, select, sin, step, texture, uniform, vec2, vec3, vec4 } from '../../three.js';

T.ColorManagement.enabled = false;      // a colour given in figures is meant as it stands: linear. C() is for what is written as on the web
export const C = h => new T.Color(h).convertSRGBToLinear();
/* a value that is the same for everything drawn, and one that each object has for itself: f({ object, material, … }) */
export const shared = v => uniform(v).setGroup(renderGroup), own = (v, f) => uniform(v).onObjectUpdate(f);
/* a picture that is drawn by the program itself: until there is one, a black dot */
export const drawn = () => { const t = new T.RenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }); return texture(t.texture); };
export const sq = x => x.mul(x), luma = c => dot(c, vec3(.2126, .7152, .0722));
/* a line as wide as w at c, softened to the size of a pixel */
export const band = Fn(([x, c, w]) => { const f = max(fwidth(x), 1e-4).mul(.75).toVar(); return clamp(w.mul(.5).sub(abs(x.sub(c))).div(f).mul(.5).add(.5), 0, 1).mul(min(1, w.div(f).mul(.7))); }, { x: 'float', c: 'float', w: 'float', return: 'float' });
/* a matrix from its rows, as matrices are written on paper */
export const rows = (x, m) => vec3(...m.map(r => dot(x, vec3(...r))));
/* where a point given in clip space lies in the picture */
export const spot = q => { const p = q.xy.div(q.w); return vec2(p.x.mul(.5).add(.5), p.y.mul(-.5).add(.5)); };
/* scattered figures between 0 and 1: from pixel to pixel with little noise, and from any two figures */
export const dither = p => fract(fract(dot(p, vec2(.06711056, .00583715))).mul(52.9829189)), chance = p => fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453));
/* a direction in two figures */
const sign1 = p => vec2(select(p.x.greaterThanEqual(0), float(1), float(-1)), select(p.y.greaterThanEqual(0), float(1), float(-1)));
export const fold = Fn(([n]) => { const p = n.xy.div(abs(n.x).add(abs(n.y)).add(abs(n.z))).toVar(); return select(n.z.lessThan(0), abs(p.yx).oneMinus().mul(sign1(p)), p); }, { n: 'vec3', return: 'vec2' });
export const unfold = Fn(([p]) => { const z = abs(p.x).add(abs(p.y)).oneMinus().toVar(), q = select(z.lessThan(0), abs(p.yx).oneMinus().mul(sign1(p)), p); return normalize(vec3(q, z)); }, { p: 'vec2', return: 'vec3' });
/* a pass over the whole picture. f() gives the colour of a pixel */
export function sheet(f, o = {}) { const m = new T.NodeMaterial(); Object.assign(m, { depthTest: false, depthWrite: false }, o); m.fragmentNode = Fn(() => vec4(f()))(); return new T.QuadMesh(m); }
/* the curve of film (ACES), and the figures a screen expects */
export const film = Fn(([c]) => { const x = rows(c.mul(.6), [[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]]).toVar(); x.assign(x.mul(x.add(.0245786)).sub(.000090537).div(x.mul(x.mul(.983729).add(.4329510)).add(.238081))); return clamp(rows(x, [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]]), 0, 1); }, { c: 'vec3', return: 'vec3' });
export const shown = Fn(([o]) => mix(o.mul(12.92), pow(max(o, vec3(1e-5)), vec3(1 / 2.4)).mul(1.055).sub(.055), step(.0031308, o)), { o: 'vec3', return: 'vec3' });
