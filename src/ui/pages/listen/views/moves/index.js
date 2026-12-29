/* 運鏡: the camera moves by itself, each time after the same script. The user sets where it stands or flies and how it behaves (settings.js); what it does with that stays the move's own business. Flyby is one of them. */
import close from './close.js';
import drone from './drone.js';
import flyby from './flyby.js';
import front from './front.js';
import low from './low.js';
import side from './side.js';
import { boot } from './run.js';

export default { id: 'moves', name: '運鏡', shots: [flyby, low, side, front, drone, close], boot };
