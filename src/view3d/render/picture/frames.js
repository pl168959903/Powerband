/* What a picture of a certain size is made on. A: the scene itself, with its depth. other(name): further pictures that whoever needs one asks for; it is made the first time and then kept. was: how the camera stood the time before. */
import * as T from '../../../../three.js';

const LIGHT = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };

export class Frames {
  constructor(x, y) {
    this.size = [x, y];
    this.all = new Map();
    this.was = new T.Matrix4();
    this.A = this.other('scene', 1, { deep: true });
  }
  /* by: so many times smaller. deep: its depth is wanted, too. light: brighter than white can be kept in it, not only what a screen shows. set: anything else a target of three.js can be given */
  other(name, by = 1, { deep = false, light = true, ...set } = {}) {
    let t = this.all.get(name);
    if (!t) {
      const [x, y] = this.size.map(n => Math.max(2, Math.floor(n / by)));
      t = new T.RenderTarget(x, y, { ...(light && LIGHT), depthBuffer: deep, ...set });
      if (deep) t.depthTexture = new T.DepthTexture(x, y);
      this.all.set(name, t);
    }
    return t;
  }
  dispose() {
    for (const t of this.all.values()) {
      t.depthTexture?.dispose();
      t.dispose();
    }
    this.all.clear();
  }
}
