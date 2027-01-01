/* From the finished scene to the picture on the page. Each effect is a file that knows nothing of the others, of places or of vehicles; this one says in which order they come:
     heat     hot air bends the view
     gather   streaks of what moves (streaks), and depth of field (focus)
     shafts   light and mist in the air (air/shafts.js)
     rain     is drawn by itself (moving/) and laid over all that
     glow     around what is very bright
     dazzle   lamps that shine into the camera
     film     exposure, the curve of film, grain
     edges    smooths them, where the picture was not put together from several (screen/settle.js): in a shader of its own, as it needs the finished picture
   All of the others are one shader (last), because a phone pays for every picture that is drawn in between. Some effects need smaller pictures of their own before that.
   An effect is made of: set(shot) or draw(on, run, shot), before each picture, for its figures and its own small pictures; and a part of the shader, under any name.
   shot, from whoever draws the scene: what the picture shows, in plain figures. Its list stands above finish() */
import * as T from '../../../../three.js';
import { If, max, screenCoordinate, screenUV, uniform, vec4 } from '../../../../three.js';
import { shafts } from '../air/shafts.js';
import { dither, drawn, sheet } from '../tools/nodes.js';
import { dazzle } from './dazzle.js';
import { edges } from './edges.js';
import { film } from './film.js';
import { focus } from './focus.js';
import { gather } from './gather.js';
import { glow } from './glow.js';
import { heat } from './heat.js';
import { streaks } from './streaks.js';
import { see, turned, view } from './view.js';

export { Frames } from './frames.js';

export function picture(R) {
  const seen = view(R.coordinateSystem === T.WebGPUCoordinateSystem),
    hot = heat(seen),
    air = shafts(seen),
    moves = streaks(seen),
    lens = focus(seen),
    shine = glow(),
    stars = dazzle(seen),
    print = film(),
    even = edges(),
    rain = drawn(),
    rains = uniform(0);

  const last = sheet(() => {
    const u = turned(screenUV).toVar(),
      j = dither(screenCoordinate.xy).toVar(),
      p = seen.look(hot.bend(u));
    const streak = moves.at(p),
      soft = lens.at(p),
      c = gather(seen, moves, p, streak, soft, j);
    air.over(c, u, p.far, max(streak.long, soft.size));
    If(rains.greaterThan(0), () => {
      const r = see(rain, u).toVar();
      c.assign(c.mul(r.a.oneMinus()).add(r.rgb));
    });
    shine.over(c, u);
    stars.over(c, u);
    return vec4(print.print(c, u), 1);
  });

  const run = (pass, to) => {
    R.setRenderTarget(to);
    pass.render(R);
  };
  return {
    /* on: what the scene was drawn on (Frames). to: where the picture goes, null: the page.
       shot: scene, depth, width, height   the finished scene (its alpha 1 where a mover is)
             now, back, was                from the world to the picture, back again, and the first as it was in the picture before
             cam, lens                     the camera, and what it is set to: soft, blur, clear, fade (focus.js), edge: how dark the corners are
             tall                          how much of the height of the picture is not covered by the page
             dt, time, first               seconds since the picture before, and altogether; first: there was none before
             about, speed                  where what the picture is about stands, and how fast it goes, metres a second
             moved                         how far the origin has come since the picture before, metres along x, y and z (inputs/origin.js)
             lamps                         that may shine into the camera, each { at, way, bright } (dazzle.js)
             pipes, warm                   where the exhaust comes out and which way, each { at, way }, and how hot it is, 0 to 1
             hot, exposure, rain           whether the air above the road is hot, how long to expose, and the picture of the rain, if it rains
             inside, calm                  seen from inside the vehicle; nothing is to move by itself
             rough                         its edges have not been smoothed yet, and are to be */
    finish(on, to, shot) {
      seen.set(shot);
      hot.set(shot);
      moves.set(shot);
      print.set(shot);
      air.draw(on, run, shot);
      lens.draw(on, run, shot);
      shine.draw(on, run, shot);
      stars.draw(on, run, shot);
      rains.value = shot.rain ? 1 : 0;
      if (shot.rain) rain.value = shot.rain;
      if (!shot.rough) return run(last, to);
      const plain = on.other('print', 1, { light: false });
      run(last, plain);
      even.draw(plain, run, to);
    },
    /* the last step once more, straight onto the page, and what is not always drawn, so that ahead.js sees what they need. out: a picture like those that are made on the way to the page */
    rehearse(out) {
      stars.rehearse(run);
      even.rehearse(run, out);
      run(last, null);
    }
  };
}
