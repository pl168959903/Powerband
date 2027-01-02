/* Which lights there are, and what each of them falls on. */
import { lights } from '../../../three.js';
import { around } from './around.js';
import { beams } from './beams.js';
import { bulbs } from './bulbs.js';
import { ripples } from './ripples.js';
import { rows } from './rows.js';
import { sky } from './sky.js';
import { sparks } from './sparks.js';
import { sun } from './sun.js';

export const ON_PLACE = lights([sun, sky, rows, beams, sparks, ripples, bulbs]),
  ON_MOVERS = lights([sun, around, rows, beams, sparks, bulbs]);
