/* Makes a picture soft: first along its width, then along its height. For glow and for what is far out of focus. */
import * as T from '../../../../three.js';
import { screenUV, uniform } from '../../../../three.js';
import { drawn, sheet } from '../tools/nodes.js';

export function softener() {
  const from = drawn(),
    way = uniform(new T.Vector2());
  const pass = sheet(() => {
    const at = k => from.sample(screenUV.add(way.mul(k)));
    return at(0)
      .mul(0.204)
      .add(at(1.41).add(at(-1.41)).mul(0.304))
      .add(at(3.29).add(at(-3.29)).mul(0.094));
  });
  /* t: the picture, spare: another one of its size, by: how far, in pixels */
  return (run, t, spare, by) => {
    from.value = t.texture;
    way.value.set(by / t.width, 0);
    run(pass, spare);
    from.value = spare.texture;
    way.value.set(0, by / t.height);
    run(pass, t);
  };
}
