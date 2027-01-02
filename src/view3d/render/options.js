/* Everything in the picture that can be turned up, turned down or left out. One table, in plain figures: it needs nothing of three.js, so the settings of a page can be made from it (ui/settings/fields.js), and quality.js carries it out.
   The names say what an effect is, not what it is used for here: the same table does for another game.

     group    which of GROUPS it belongs to
     name     for the page
     steps    what somebody can choose, and the figure that stands for it. Programs read it as Q.name.value, shaders as Q.name (quality.js).  more is better, 0: nothing of it is worked out.  least: only for a device that is too slow, not for anybody to choose
     levels   which step each level of the whole picture takes, in the order of LEVELS: high, mid, save, and the last one when a device is too slow
     apart    no page offers it by itself: it only goes with the level of the whole picture

   The order of the rows is the order in which a device that is too slow gives things up: what is seen least goes first.
   A new effect is a row here. Nothing else has to be told */
export const LEVELS = ['high', 'mid', 'save', 'least'];

export const GROUPS = {
  output: '畫面輸出',
  detail: '模型與貼圖',
  shadows: '陰影',
  light: '光照',
  mirrors: '反射',
  bits: '特效與粒子',
  photo: '後處理'
};

/* what the steps are called; where there is nothing but there or not: ONLY */
export const STEPS = { off: '關', low: '低', mid: '中', high: '高' },
  ONLY = { off: '關', high: '開' };

const row = (group, name, steps, levels, more) => ({ group, name, steps, levels: levels.split(' '), ...more }),
  ALWAYS = 'high high high high';

export const OPTIONS = {
  /* how many times, at most, a picture on a surface is read where that is seen from the side, so that it stays sharp (detail/crisp.js) */
  maps: row('detail', '貼圖品質', { low: 1, mid: 2, high: 16 }, 'high mid low mid'),
  /* reflections of what is in the picture itself, and shade in corners (screen/) */
  mirrors: row('mirrors', '螢幕空間反射', { off: 0, high: 1 }, 'high off off off'),
  corners: row('shadows', '環境光遮蔽', { off: 0, high: 1 }, 'high high off off'),
  /* how many of the six sides of what lies around the vehicle are taken anew for each picture (mirrors/around.js): below 1 not in every picture. Without them it mirrors a plain sky and a plain ground */
  around: row('mirrors', '環境反射', { off: 0, low: 0.34, mid: 0.5, high: 1 }, 'high high mid low'),
  /* how many of the looking glasses are drawn anew for each picture from the seat (mirrors/rear.js), likewise. Without them they show what the paint does */
  rear: row('mirrors', '鏡子反射', { off: 0, low: 0.34, mid: 0.5, high: 1 }, 'high mid mid low'),
  /* how many sides of the points along the road at which it is measured what things throw back are drawn for each picture (bounce/row.js), likewise. Without them the figures of the light table do */
  bounce: row('light', '全域光照', { off: 0, low: 0.5, high: 1 }, 'high high low low'),
  /* how finely shapes are drawn: 3 as they were made, below that with fewer triangles (detail/fine.js) */
  shape: row('detail', '模型細節', { low: 1, mid: 2, high: 3 }, 'high high mid low'),
  /* how many steps a line of sight is followed between the stones of a road that is near; 0: only the light shows them (matter/relief.js) */
  relief: row('detail', '視差貼圖', { off: 0, low: 6, high: 10 }, 'high low off off'),
  /* how many steps a line of sight is followed through the air, for shafts of light and mist (air/shafts.js) */
  air: row('light', '體積光與霧', { off: 0, least: 6, low: 8, mid: 12, high: 16 }, 'high mid low least'),
  /* how many points of the picture one streak is made of (picture/streaks.js), or a disc that is out of focus (picture/focus.js) */
  streaks: row('photo', '動態模糊', { off: 0, low: 7, high: 11 }, 'high high high low'),
  focus: row('photo', '景深', { off: 0, low: 7, high: 11 }, 'high high high low'),
  /* how many times a second, at most, the shadows of what moves follow it (shadows/movers.js). Without them it only darkens the ground right below it */
  shadows: row('shadows', '動態陰影', { off: 0, low: 20, high: 30 }, 'high high low low'),
  /* how many movers, such as vehicles, throw shadows and light: those next to the camera (movers.js). The one that the picture is about always does, so this is of no use as long as it is alone */
  movers: row('shadows', '車輛光影數量', { least: 2, low: 4, mid: 6, high: 8 }, 'high mid low least', { apart: true }),
  /* the share of all drops, splashes and puffs of spray (moving/drops.js) */
  drops: row('bits', '粒子效果', { off: 0, least: 0.35, low: 0.5, mid: 0.8, high: 1 }, 'high mid low least'),
  /* in how many layers of a surface the lamps are mirrored: 2 also below the clear coat or the water, 1 only on top (lights/rows.js) */
  glint: row('mirrors', '燈光反射', { off: 0, low: 1, high: 2 }, 'high high low low'),
  /* the rings of rain in puddles (moving/water.js), the net of light that water throws up (lights/ripples.js) */
  rings: row('bits', '水面漣漪', { off: 0, high: 1 }, 'high high off off'),
  ripples: row('light', '水面焦散', { off: 0, high: 1 }, 'high high high off'),
  /* from here on nothing is given up by itself. How many looks a soft edge of a shadow takes, 0: nothing throws a shadow (shadows/map.js) */
  shade: row('shadows', '陰影品質', { off: 0, low: 1, high: 4 }, ALWAYS),
  /* the picture that a level floor or a wet road mirrors, and its size (mirrors/road.js). Without it a wet road mirrors a plain sky */
  floor: row('mirrors', '平面反射', { off: 0, low: 0.5, high: 1 }, ALWAYS),
  /* how finely a vehicle is drawn in that picture: 1 with few triangles, it is small and soft there, 2 as it is itself (detail/fine.js) */
  twin: row('mirrors', '反射模型細節', { low: 1, high: 2 }, 'low low low low'),
  /* smooth edges. 2: several pictures are put together (screen/settle.js), 1: the finished picture is smoothed (picture/edges.js) */
  edges: row('output', '抗鋸齒', { off: 0, low: 1, high: 2 }, ALWAYS),
  /* these cost little, or somebody wants them or not (picture/) */
  glow: row('photo', '泛光', { off: 0, high: 1 }, ALWAYS),
  dazzle: row('photo', '鏡頭光暈', { off: 0, high: 1 }, ALWAYS),
  heat: row('photo', '熱浪', { off: 0, high: 1 }, ALWAYS),
  /* the share of the pixels, in each direction. It goes last of all, bit by bit and further down than here (quality.js) */
  pixels: row('output', '解析度', { low: 0.6, mid: 0.8, high: 1 }, 'high mid low low')
};

/* what there is to choose of an effect, from nothing to the best: [[step, what it is called], …] */
export const choices = name => {
  const steps = ['off', 'low', 'mid', 'high'].filter(s => s in OPTIONS[name].steps),
    called = steps.join() === 'off,high' ? ONLY : STEPS;
  return steps.map(s => [s, called[s]]);
};
