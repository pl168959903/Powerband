/* 觀賞: the vehicle in motion. What can be chosen, set and done here comes from the view and the place in use: views/ and places.js. */
import picture from './picture.js';
import places from './places.js';
import views from './views/index.js';

export default {
  id: 'listen', name: '觀賞', below: [views, places], boot: picture,
  html: `<canvas id="sceneCv" role="img" aria-label="車輛的 3D 畫面，拖曳可以轉動視角"></canvas><p id="sceneMsg" class="glass" role="status" hidden><span></span><i></i></p><div id="sceneGap"></div><canvas id="roadCv" role="img" aria-label="俯視圖：車在路上的位置、你站的地方，以及聽到的音高變化"></canvas><p id="lineOut" role="status"></p><div class="kit"></div>`
};
