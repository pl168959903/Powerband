/* Flyby: standing beside the road while the vehicle rushes past the line. */
import { clamp } from '../../../../../util.js';
import fixed from './fixed.js';
import low from './low.js';
import pan from './pan.js';
import { boot, dash } from './run.js';

export default {
  id: 'flyby', name: 'Flyby', shots: [pan, fixed, low], boot,
  settings: [
    { id: 'v0', name: '進場車速', kind: 'slide', unit: 'km/h', min: 20, max: car => Math.round(clamp(car.top * .85, 60, 300) / 5) * 5, step: 5, value: car => car.brisk, perCar: true }
  ],
  actions: [dash]
};
