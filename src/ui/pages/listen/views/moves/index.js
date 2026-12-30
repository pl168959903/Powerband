/* 運鏡: the camera moves by itself, each time after the same script. The user sets where it stands or flies and how it behaves (settings.js); what it does with that stays the move's own business. Flyby is one of them. */
import auto from './auto.js';
import board from './board.js';
import close from './close.js';
import crane from './crane.js';
import drone from './drone.js';
import flyby from './flyby.js';
import fpv from './fpv.js';
import front from './front.js';
import low from './low.js';
import reel from './reel.js';
import side from './side.js';
import street from './street.js';
import tail from './tail.js';
import { boot } from './run.js';

export default { id: 'moves', name: '運鏡', shots: [flyby, auto, reel, street, fpv, board, side, front, tail, crane, drone, low, close], boot };
