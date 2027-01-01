/* Leaves and lettering, from the pictures in textures.js. They give colour, and know nothing of light. What a road is made of belongs to the renderer: render/matter/patterns.js */
import { floor, mod, vec2 } from '../../../three.js';
import { empty, sq } from '../render/tools/nodes.js';
import { TREES, signTex, treeTex } from '../textures.js';

const trees = empty(),
  signs = empty();
/* has to be called once before anything is drawn */
export function paint() {
  trees.value = treeTex();
  signs.value = signTex();
}

export const leaves = (uv, k) => trees.sample(vec2(uv.x.add(k).div(TREES), uv.y)).toConst();
/* The lettering, whose colours are stored as they look.  k: the number of a sign, from cell() in textures.js; from: another picture divided in the same way */
export const sign = (k, uv, from = signs) => {
  const n = floor(k.add(0.5)).toVar(),
    x = mod(n, 32),
    y = mod(floor(n.div(32)), 16),
    w = mod(floor(n.div(512)), 32),
    h = floor(n.div(16384));
  return sq(from.sample(vec2(x.add(uv.x.mul(w)).div(32), y.add(uv.y.oneMinus().mul(h)).div(16).oneMinus())).rgb).toConst();
};
