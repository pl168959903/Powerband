/* The bridge across the road that is nearest, for what has no shadow map of it: 1 in the open, 0 below. wx: metres along the road */
import { smoothstep } from '../../../../three.js';
import { U } from '../state.js';

export const shadeAt = wx => {
  const x = wx.sub(U.brX);
  return smoothstep(-6, -4.6, x)
    .mul(smoothstep(6, 4.6, x))
    .oneMinus();
};
