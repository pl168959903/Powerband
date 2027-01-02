/* The way into the renderer for whoever draws a picture (who builds a place or something that moves: parts.js). In short: engine(canvas, { alone }) puts all parts together, and its picture() is called for every picture. demo/scene.js of the repository render-engine is the shortest example.
   What lies behind it is nobody's business outside this folder:
     engine.js    all parts put together, and what every app has to see to from one picture to the next
     studio.js    the steps of one picture, in their order
     chip.js, flow.js, ahead.js, cost.js, trial.js  the graphics chip: opening it, not giving it too much at once, shaders made before they are needed, what a picture costs, and what each effect does
     movers.js    what moves through the world by itself, such as vehicles: where each is, its lamps, and who of them shaders know
     inputs/      what the world is like at this moment, in figures: where the picture is, the movers, the sky, lamps, air
     lights/      how each kind of light falls on a surface
     shadows/     what stands in its way: place on movers, movers on the place and on each other, both on themselves
     matter/      what surfaces are made of
     mirrors/     pictures of the place, taken from elsewhere: all around the mover that it is about, behind that for the looking glasses, and from below a road or a floor that mirrors
     bounce/      what the ground, the walls and all else throw back onto each other
     cabin.js     light inside a closed car
     air/         haze, mist, light that is seen in the air
     moving/      small things that fall and fly: rain, splashes, water that is thrown up; and an explosion
     screen/      what is worked out from the picture itself: shade in corners, reflections, smooth edges
     picture/     what the camera and the film make of the finished scene
     detail/      how finely shapes are drawn, how sharp the pictures on them are
     tools/       small helpers for figures and for shaders, and the noise that all take what is irregular from
     figures.js   how fluent it is, for the plate of an app
     options.js   all that can be turned up, turned down or left out, as one table
     quality.js   how much of it the device is given to do
   None of these files knows a certain place or vehicle. */
import { Row } from './bounce/row.js';
import { cabinMeter } from './cabin.js';
import { setLight, setMoment } from './inputs/index.js';
import { Lamps } from './inputs/lamps.js';
import { lit, stirs, withoutFlash } from './inputs/movers.js';
import { View, setView } from './inputs/view.js';
import { origin, since } from './inputs/origin.js';
import { paintStones } from './matter/stones.js';
import { Around } from './mirrors/around.js';
import { Rear, RearCamera, notBehind } from './mirrors/rear.js';
import { Ground } from './mirrors/road.js';
import { SixCamera } from './mirrors/six.js';
import { slots } from './movers.js';
import { Q } from './quality.js';
import { shades } from './shadows/ground.js';
import { moverShadows } from './shadows/movers.js';
import { worldShadows } from './shadows/world.js';
import { paintNoise } from './tools/noise.js';
import { step } from './tools/steps.js';

export { ahead } from './ahead.js';
export { idle, open, pixels } from './chip.js';
export { watch } from './cost.js';
export { engine } from './engine.js';
export { sharpen } from './detail/crisp.js';
export { fine } from './detail/fine.js';
export { flow } from './flow.js';
export { burst } from './moving/burst.js';
export { drops } from './moving/drops.js';
export { RAIN } from './moving/rain.js';
export { spray } from './moving/spray.js';
export { wades } from './inputs/wades.js';
export { Frames, picture } from './picture/index.js';
export { Q, quality } from './quality.js';
export { screen } from './screen/index.js';
export { apart, studio } from './studio.js';
export { climb, trial } from './trial.js';
export { begin, step, steps } from './tools/steps.js';
export { VERSION } from './version.js';

/* What is drawn for a mirror does not mirror in its turn, and a flame lights it only where all there is stands in it. Lamps that shine are left out unless they are asked for: their light is worked out (lights/rows.js) */
const plainly = (draw, floor) => {
  const dark = () => !Lamps.strength.value;
  return {
    place: (cam, lamps) => floor.without(() => withoutFlash(() => draw.place(cam, lamps || dark()))),
    others: (cam, lamps) => floor.without(() => withoutFlash(() => draw.others(cam, lamps || dark()))),
    mover: cam => floor.without(() => withoutFlash(() => draw.mover(cam))),
    all: cam => floor.without(() => draw.all(cam, dark()))
  };
};

/* alone(f): what f draws shows only a part of all there is. f gets place(cam, lamps): nothing but the place, others(cam, lamps): the place and all movers but the one that the picture is about, mover(cam): nothing but that one, all(cam, lamps).  lamps: also those of the place */
export function lighting(R, alone) {
  paintNoise();
  paintStones();
  const world = worldShadows(R),
    who = slots(),
    cast = moverShadows(R),
    ground = shades(R),
    cabin = cabinMeter(R),
    eye = new SixCamera(R, Around.SIZE),
    small = new SixCamera(R, Row.SIZE),
    back = new RearCamera(R),
    floor = new Ground(R),
    sets = [0, 1].map(() => ({ around: new Around(eye), rear: new Rear(back), row: new Row(small) }));
  let mirrors = sets[0],
    light = null;
  const use = set => {
    mirrors = set;
    set.around.use();
    set.rear.use();
    set.row.use();
  };
  use(sets[0]);
  return {
    /* the place is G now, in the light p (the table in src/README.md, 加一個場景).  What kind of world it is, all of it may be left out:
       loop: after how many metres along x it comes again, nothing: it does not.  reach: how far around the picture its shadows are drawn (shadows/world.js).  row: where it is measured what things throw back (bounce/row.js) */
    place(p, G, { loop, reach, row } = {}) {
      light = p;
      setLight(p, loop);
      for (const s of sets) s.row.lie(row);
      world.place(G, reach);
    },
    /* another moment: where the origin is, the time: inputs/index.js */
    moment: setMoment,
    /* what the camera shows and has shown, for what comes after before(): inputs/view.js */
    view: setView,
    /* where the origin is in the world, and how far it has come from another place there, by the shorter way where the world comes again (inputs/origin.js) */
    get at() {
      return origin();
    },
    since,
    /* how long to expose, as the light of the place has it */
    get exposure() {
      return light.exposure;
    },
    /* who has the slots: see pick() in movers.js */
    get movers() {
      return who.taken;
    },
    /* Before every picture (cam: its camera, on: what it is made on, picture/frames.js): draws the shadow maps that are out of date and all that is mirrored, and measures the light in the cabin.
       movers: all of them (movers.js), the one that the picture is about first; nothing there: it is about none of them.  first: there was no picture before.  seat: it is taken from where the driver of the first one sits.  glass: another of the movers whose looking glasses are to show what is in front of them.  every: also the looking glasses that are out of sight, to make everything ready.  ground: 'wet', 'painted' or nothing: how the ground mirrors.  key: something that changes when the lamps stand elsewhere, nothing: draw the shade on the ground in any case */
    before({ cam, on, movers, first, seat, glass = null, every, ground: how, key }) {
      const taken = who.pick(movers, cam, first),
        [main] = taken,
        /* whoever has the looking glasses: the vehicle one sits in, or something else, such as a mirror on a wall. That one is not seen in its own glass */
        owner = seat ? main : glass,
        slot = taken.indexOf(owner);
      world.draw();
      step('場景陰影');
      cast.draw(taken);
      step('車的陰影');
      ground.cast(taken, Lamps.strength.value > 0 && Q.shadows.value > 0, key);
      alone(f => {
        const draw = plainly(f, floor),
          now = [light, lit(), stirs()];
        mirrors.row.update(R, draw.place, light, mirrors !== sets[0]);
        step('全域光照');
        mirrors.around.update(R, draw.others, now, main);
        step('環境反射');
        if (owner?.there && slot >= 0 && Q.rear.value) mirrors.rear.update(owner, slot, cam, slot ? { ...draw, mover() {} } : draw, now, every);
        else notBehind();
        if (how && Q.floor.value) floor.take(on, cam, draw.all, how === 'wet');
        else floor.none();
        step('平面反射');
      });
      if (View.inside.value) cabin.measure();
    },
    /* The maps may be wrong from here on: something else has been drawn meanwhile.  all: and so may be what is mirrored, because a picture was only gone through, not drawn (ahead.js). Before that it is called as well: what is still good is not drawn, and its shaders would be missed */
    forget(all) {
      world.forget();
      cast.forget();
      if (all) for (const m of Object.values(mirrors)) m.forget();
    },
    /* on: from here on something is drawn beside the picture in use, such as the buttons of the menus: with pictures of its surroundings of its own, so that those of the picture in use stay good. Several in the same place and light share them.  Otherwise: back to the picture in use */
    aside(on) {
      use(sets[on ? 1 : 0]);
    },
    /* what pictures were made on is given back */
    drop() {
      floor.none();
    },
    get debug() {
      return mirrors;
    }
  };
}
