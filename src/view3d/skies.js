/* The light under the open sky, by time of day and weather, in figures. The place (places/) says what stands there; this file says what falls on it. A place takes both: settings: AIR, light: outdoors({ … }).
   Colours are linear. What the figures mean is in src/README.md, "加一個場景". */
export const AIR = [
  { id: 'time', name: '時間', kind: 'pick', options: [['day', '白天'], ['dusk', '黃昏'], ['night', '夜晚']], value: 'dusk' },
  { id: 'weather', name: '天氣', kind: 'pick', options: [['clear', '晴'], ['cloudy', '陰'], ['rain', '雨']], value: 'clear' }
];
/* the same settings for another place, which keeps its own values of them. first: what they are until somebody changes them, { time: 'night' } */
export const airs = first => AIR.map(q => ({ ...q, value: first[q.id] ?? q.value }));

/* behind clouds there is no sun to be seen: a little light from high up, and hardly a shadow */
const VEIL = { at: [.18, .95, .26], glow: [[0, 0, 0], [0, 0, 0]] }, RAIN = { wet: 1 }, LAMPS = { dark: true, beam: 2.4 };
const LIGHT = {
  day: {
    clear: { sun: { at: [.42, .78, .46], light: [4.5, 4.25, 3.8], sky: [.66, .82, 1.08], horizon: [1.10, 1.20, 1.30], ground: [.36, .33, .24], above: [[.54, .80, 1.20], [.21, .43, .92], [.08, .21, .58]], glow: [[.42, .38, .28], [3, 2.8, 2.4]] },
      cloud: [.50, .84, .74, .1], clouds: [[.92, .96, 1.04], [1.55, 1.5, 1.42]], fog: .0007, hot: 1, exposure: 1.06 },
    cloudy: { sun: { ...VEIL, light: [.24, .24, .24], sky: [1.04, 1.08, 1.14], horizon: [1.02, 1.06, 1.11], ground: [.24, .23, .19], above: [[.92, .96, 1.02], [.84, .89, .96], [1.0, 1.05, 1.12]] },
      cloud: [0, 1, 0, .95], fog: .0017, mist: [.004, 1.2, .8], exposure: 1.22 },
    rain: { ...RAIN, sun: { ...VEIL, light: [.08, .08, .08], sky: [.70, .75, .82], horizon: [.66, .71, .77], ground: [.13, .13, .12], above: [[.56, .61, .67], [.50, .55, .62], [.62, .67, .75]] },
      cloud: [0, 1, 0, .7], fog: .0042, mist: [.012, 1.5, .7], exposure: 1.4, beam: .35 }
  },
  dusk: {
    clear: { sun: { at: [.60, .24, .76], light: [3.1, 2.0, 1.05], sky: [.30, .40, .60], horizon: [.92, .72, .50], ground: [.10, .085, .06], above: [[.42, .52, .66], [.19, .29, .50], [.095, .145, .26]], glow: [[1.5, .82, .34], [3, 2, 1]] },
      cloud: [.52, .86, .62, 0], clouds: [[.62, .60, .62], [1.5, 1.05, .72]], fog: .0011, dust: .003, mist: [.004, 1, .9], hot: 1, exposure: 1.42 },
    cloudy: { ...LAMPS, sun: { ...VEIL, at: [.60, .24, .76], light: [.05, .035, .03], sky: [.20, .21, .28], horizon: [.40, .30, .27], ground: [.05, .045, .04], above: [[.25, .23, .28], [.16, .17, .24], [.13, .145, .21]], glow: [[.30, .13, .06], [0, 0, 0]] },
      cloud: [0, 1, 0, 1.1], lamps: 85, fog: .0019, dust: .003, mist: [.010, 1.2, .8], exposure: 1.95, beam: .7 },
    rain: { ...LAMPS, ...RAIN, sun: { ...VEIL, light: [.02, .02, .025], sky: [.125, .145, .20], horizon: [.20, .20, .235], ground: [.03, .03, .032], above: [[.165, .17, .21], [.115, .13, .18], [.10, .115, .165]] },
      cloud: [0, 1, 0, .8], lamps: 100, fog: .0040, dust: .005, mist: [.016, 1.5, .7], exposure: 2.5, beam: .8 }
  },
  night: {
    clear: { ...LAMPS, sun: { ...VEIL, light: [0, 0, 0], sky: [.018, .023, .040], horizon: [.070, .056, .050], ground: [.012, .011, .010], above: [[.027, .028, .040], [.010, .013, .025], [.005, .008, .018]] },
      cloud: [.55, .92, .5, 0], clouds: [[.030, .028, .034], [.030, .028, .034]], lamps: 270, town: 1, fog: .0013, dust: .003, mist: [.009, 1, .8], exposure: 2.4 },
    cloudy: { ...LAMPS, sun: { ...VEIL, light: [0, 0, 0], sky: [.036, .034, .042], horizon: [.082, .066, .058], ground: [.014, .012, .011], above: [[.054, .046, .046], [.034, .031, .036], [.026, .025, .032]] },
      cloud: [0, 1, 0, 1.2], lamps: 270, town: .8, fog: .0021, dust: .003, mist: [.010, 1.2, .8], exposure: 2.4 },
    rain: { ...LAMPS, ...RAIN, sun: { ...VEIL, light: [0, 0, 0], sky: [.032, .031, .038], horizon: [.062, .057, .057], ground: [.010, .010, .010], above: [[.043, .041, .045], [.028, .029, .037], [.022, .024, .033]] },
      cloud: [0, 1, 0, .8], lamps: 270, town: .35, fog: .0044, dust: .005, mist: [.012, 1.5, .7], exposure: 2.4 }
  }
};
/* own: what the place adds. sun: { bridge }; lamps: where its street lamps stand; how bright they are is said above, and where nothing is said they are off. strong: by how much brighter or darker these are, as lower ones stand nearer to the road.  more: what else is different there, more[time][weather].  misty: how much of the mist there is: 1 between fields, less high above a city.  water: water below the road, { high, strong, reach, wide, along }: see render/lights/ripples.js.  first: as for airs().  Gives light(air), where air holds the values of the settings above; the same air always gives the same object */
export function outdoors({ sun, lamps: { strong = 1, ...lamps }, more = {}, first = {}, misty = 1, water }) {
  const all = Object.fromEntries(Object.entries(LIGHT).map(([t, l]) => [t, Object.fromEntries(Object.entries(l).map(([w, q]) => [w, { ...q, ...more[t]?.[w] }]).map(([w, q]) => [w, { back: [.13, .14, .145], ...q, ...(water && { water }), sun: { ...LIGHT[t][w].sun, ...q.sun, ...sun }, lamps: q.lamps && { ...lamps, street: q.lamps * strong }, mist: q.mist && [q.mist[0] * misty, ...q.mist.slice(1)] }]))])), usual = i => first[AIR[i].id] ?? AIR[i].value;
  return ({ time, weather } = {}) => (all[time] || all[usual(0)])[weather] || all[usual(0)][usual(1)];
}
