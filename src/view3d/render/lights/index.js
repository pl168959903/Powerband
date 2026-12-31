/* Which lights there are, and what each of them falls on. */
import { lights } from '../../../../three.js';
import { beams } from './beams.js';
import { rows } from './rows.js';
import { sky } from './sky.js';
import { sparks } from './sparks.js';
import { sun } from './sun.js';

export const ON_PLACE = lights([sun, sky, rows, beams, sparks]),
  ON_VEHICLE = lights([sun, rows, sparks]);
