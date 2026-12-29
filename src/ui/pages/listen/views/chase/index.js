/* Third person: the camera goes along with the vehicle. */
import close from './close.js';
import drone from './drone.js';
import front from './front.js';
import orbit from './orbit.js';
import side from './side.js';

export default { id: 'chase', name: '第三人稱', shots: [orbit, side, front, drone, close] };
