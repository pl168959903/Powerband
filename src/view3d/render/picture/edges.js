/* Smooth edges in the finished picture, by looking at it alone (FXAA of three.js): it costs one look over the picture. The better way puts several pictures together (screen/settle.js), but for that everything is drawn twice. */
import { fxaa } from '../../../../three.js';
import { drawn, sheet } from '../tools/nodes.js';

export function edges() {
  const from = drawn(),
    smooth = fxaa(from),
    pass = sheet(() => smooth);
  return {
    /* from the picture `plain` onto `to` */
    draw(plain, run, to) {
      from.value = plain.texture;
      smooth.updateBefore(); // three.js asks for the size of the picture only once in a turn of its own clock, which does not run here
      run(pass, to);
    },
    /* the same for nothing, onto the page and onto a picture, so that ahead.js sees what it needs */
    rehearse: (run, out) => [null, out].forEach(to => run(pass, to))
  };
}
