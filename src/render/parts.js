/* The second way into the renderer (the first is index.js): what places and movers are made of. Who builds a place or something that moves takes all of it from here; who draws it needs index.js.
   Nothing outside this folder uses any other file of it than index.js, parts.js and options.js: dev/files.mjs watches over that. So everything behind them can change without a place or a vehicle being touched.
     surfaces     mat, Skin, KINDS, and for the look of a place: asphalt, water, paint, noise, pictures that stay sharp
     things       many, solid, slender; Mover for what goes by itself, slim for its shadow
     the moment   Sky, Air, Lamps, Clock: figures for shaders, to be read only
     where        world(P), mover(i), under(P), shadeAt(x), beyond: what a point of a surface can ask
     shader tools band, sq, chance … and passes over a whole picture: sheet, drawn */
export { beyond } from './air/hot.js';
export { crisp } from './detail/crisp.js';
export { Air } from './inputs/air.js';
export { Clock } from './inputs/clock.js';
export { Lamps } from './inputs/lamps.js';
export { mover } from './inputs/movers.js';
export { PERIOD, world } from './inputs/origin.js';
export { Sky } from './inputs/sky.js';
export { skyAt } from './lights/dome.js';
export { paved } from './matter/asphalt.js';
export { coat } from './matter/coat.js';
export { mat } from './matter/index.js';
export { KINDS } from './matter/kinds.js';
export { paintLine, spots, water } from './matter/patterns.js';
export { many, slender, solid } from './matter/placing.js';
export { relief } from './matter/relief.js';
export { Skin } from './matter/skin.js';
export { pool } from './matter/wet.js';
export { Mover } from './movers.js';
export { flying, sheet as cloth } from './moving/cloth.js';
export { wideWater } from './moving/water.js';
export { curve, shown } from './picture/film.js';
export { BODIES, occ } from './screen/index.js';
export { shadeAt } from './shadows/bridge.js';
export { under } from './shadows/ground.js';
export { ready, slim } from './shadows/slim.js';
export { hash, mix, round, smooth } from './tools/math.js';
export { C, band, black, chance, dither, drawn, empty, luma, own, shared, sheet, sq, tint } from './tools/nodes.js';
export { noise, noiseAt } from './tools/noise.js';
