/* The bridge across the road that is nearest, for what has no shadow map of it. */
import { smoothstep } from '../../../../three.js';
import { shared } from '../tools/nodes.js';

/* FAR: metres; there is none */
const FAR = 1e5,
  middle = shared(0);

/* x: metres along the road */
export function throughBridge(x = FAR) {
  middle.value = x;
}
/* 1 in the open, 0 below it. wx: metres along the road */
export const shadeAt = wx => {
  const x = wx.sub(middle);
  return smoothstep(-6, -4.6, x)
    .mul(smoothstep(6, 4.6, x))
    .oneMinus();
};
