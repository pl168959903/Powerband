/* Flyby: standing beside the road while the vehicle rushes past the line. */
import { clamp } from '../../../util.js';
import pan from './pan.js';

export default {
  id: 'flyby', name: 'Flyby', shots: [pan],
  settings: [
    { id: 'v0', name: '進場車速', kind: 'slide', unit: 'km/h', min: 20, max: car => Math.round(clamp(car.top * .85, 60, 300) / 5) * 5, step: 5, value: car => car.brisk, perCar: true },
    { id: 'd', name: '離路邊', kind: 'slide', unit: 'm', min: 2, max: 30, step: 1, value: 5 },
    { id: 'dash', name: '衝線', kind: 'button', does: 'dash', stop: '停止' }
  ]
};
