/* The light under the open sky, by time of day and weather, in figures. The place (places/) says what stands there; this file says what falls on it. A place takes both: settings: AIR, light: outdoors({ … }).
   Colours are linear. What the figures mean is in src/README.md, "加一個場景". */
export const AIR = [
  {
    id: 'time',
    name: '時間',
    kind: 'pick',
    options: [
      ['day', '白天'],
      ['dusk', '黃昏'],
      ['night', '夜晚']
    ],
    value: 'dusk'
  },
  {
    id: 'weather',
    name: '天氣',
    kind: 'pick',
    options: [
      ['clear', '晴'],
      ['cloudy', '陰'],
      ['rain', '雨']
    ],
    value: 'clear'
  }
];
/* the same settings for another place, which keeps its own values of them. first: what they are until somebody changes them, { time: 'night' } */
export const airs = first => AIR.map(q => ({ ...q, value: first[q.id] ?? q.value }));

/* behind clouds there is no sun to be seen: a little light from high up, and hardly a shadow */
const VEIL = {
    at: [0.18, 0.95, 0.26],
    glow: [
      [0, 0, 0],
      [0, 0, 0]
    ]
  },
  RAIN = { wet: 1 },
  LAMPS = { dark: true, beam: 2.4 };
const LIGHT = {
  day: {
    clear: {
      sun: {
        at: [0.42, 0.78, 0.46],
        light: [4.5, 4.25, 3.8],
        sky: [0.66, 0.82, 1.08],
        horizon: [1.1, 1.2, 1.3],
        ground: [0.36, 0.33, 0.24],
        above: [
          [0.54, 0.8, 1.2],
          [0.21, 0.43, 0.92],
          [0.08, 0.21, 0.58]
        ],
        glow: [
          [0.42, 0.38, 0.28],
          [3, 2.8, 2.4]
        ]
      },
      cloud: [0.5, 0.84, 0.74, 0.1],
      clouds: [
        [0.92, 0.96, 1.04],
        [1.55, 1.5, 1.42]
      ],
      fog: 0.0007,
      hot: 1,
      exposure: 1.06
    },
    cloudy: {
      sun: {
        ...VEIL,
        light: [0.24, 0.24, 0.24],
        sky: [1.04, 1.08, 1.14],
        horizon: [1.02, 1.06, 1.11],
        ground: [0.24, 0.23, 0.19],
        above: [
          [0.92, 0.96, 1.02],
          [0.84, 0.89, 0.96],
          [1.0, 1.05, 1.12]
        ]
      },
      cloud: [0, 1, 0, 0.95],
      fog: 0.0017,
      mist: [0.004, 1.2, 0.8],
      exposure: 1.22
    },
    rain: {
      ...RAIN,
      sun: {
        ...VEIL,
        light: [0.08, 0.08, 0.08],
        sky: [0.7, 0.75, 0.82],
        horizon: [0.66, 0.71, 0.77],
        ground: [0.13, 0.13, 0.12],
        above: [
          [0.56, 0.61, 0.67],
          [0.5, 0.55, 0.62],
          [0.62, 0.67, 0.75]
        ]
      },
      cloud: [0, 1, 0, 0.7],
      fog: 0.0042,
      mist: [0.012, 1.5, 0.7],
      exposure: 1.4,
      beam: 0.35
    }
  },
  dusk: {
    clear: {
      sun: {
        at: [0.6, 0.24, 0.76],
        light: [3.1, 2.0, 1.05],
        sky: [0.3, 0.4, 0.6],
        horizon: [0.92, 0.72, 0.5],
        ground: [0.1, 0.085, 0.06],
        above: [
          [0.42, 0.52, 0.66],
          [0.19, 0.29, 0.5],
          [0.095, 0.145, 0.26]
        ],
        glow: [
          [1.5, 0.82, 0.34],
          [3, 2, 1]
        ]
      },
      cloud: [0.52, 0.86, 0.62, 0],
      clouds: [
        [0.62, 0.6, 0.62],
        [1.5, 1.05, 0.72]
      ],
      fog: 0.0011,
      dust: 0.003,
      mist: [0.004, 1, 0.9],
      hot: 1,
      exposure: 1.42
    },
    cloudy: {
      ...LAMPS,
      sun: {
        ...VEIL,
        at: [0.6, 0.24, 0.76],
        light: [0.05, 0.035, 0.03],
        sky: [0.2, 0.21, 0.28],
        horizon: [0.4, 0.3, 0.27],
        ground: [0.05, 0.045, 0.04],
        above: [
          [0.25, 0.23, 0.28],
          [0.16, 0.17, 0.24],
          [0.13, 0.145, 0.21]
        ],
        glow: [
          [0.3, 0.13, 0.06],
          [0, 0, 0]
        ]
      },
      cloud: [0, 1, 0, 1.1],
      lamps: 85,
      fog: 0.0019,
      dust: 0.003,
      mist: [0.01, 1.2, 0.8],
      exposure: 1.95,
      beam: 0.7
    },
    rain: {
      ...LAMPS,
      ...RAIN,
      sun: {
        ...VEIL,
        light: [0.02, 0.02, 0.025],
        sky: [0.125, 0.145, 0.2],
        horizon: [0.2, 0.2, 0.235],
        ground: [0.03, 0.03, 0.032],
        above: [
          [0.165, 0.17, 0.21],
          [0.115, 0.13, 0.18],
          [0.1, 0.115, 0.165]
        ]
      },
      cloud: [0, 1, 0, 0.8],
      lamps: 100,
      fog: 0.004,
      dust: 0.005,
      mist: [0.016, 1.5, 0.7],
      exposure: 2.5,
      beam: 0.8
    }
  },
  night: {
    clear: {
      ...LAMPS,
      sun: {
        ...VEIL,
        light: [0, 0, 0],
        sky: [0.018, 0.023, 0.04],
        horizon: [0.07, 0.056, 0.05],
        ground: [0.012, 0.011, 0.01],
        above: [
          [0.027, 0.028, 0.04],
          [0.01, 0.013, 0.025],
          [0.005, 0.008, 0.018]
        ]
      },
      cloud: [0.55, 0.92, 0.5, 0],
      clouds: [
        [0.03, 0.028, 0.034],
        [0.03, 0.028, 0.034]
      ],
      lamps: 270,
      town: 1,
      fog: 0.0013,
      dust: 0.003,
      mist: [0.009, 1, 0.8],
      exposure: 2.4
    },
    cloudy: {
      ...LAMPS,
      sun: {
        ...VEIL,
        light: [0, 0, 0],
        sky: [0.036, 0.034, 0.042],
        horizon: [0.082, 0.066, 0.058],
        ground: [0.014, 0.012, 0.011],
        above: [
          [0.054, 0.046, 0.046],
          [0.034, 0.031, 0.036],
          [0.026, 0.025, 0.032]
        ]
      },
      cloud: [0, 1, 0, 1.2],
      lamps: 270,
      town: 0.8,
      fog: 0.0021,
      dust: 0.003,
      mist: [0.01, 1.2, 0.8],
      exposure: 2.4
    },
    rain: {
      ...LAMPS,
      ...RAIN,
      sun: {
        ...VEIL,
        light: [0, 0, 0],
        sky: [0.032, 0.031, 0.038],
        horizon: [0.062, 0.057, 0.057],
        ground: [0.01, 0.01, 0.01],
        above: [
          [0.043, 0.041, 0.045],
          [0.028, 0.029, 0.037],
          [0.022, 0.024, 0.033]
        ]
      },
      cloud: [0, 1, 0, 0.8],
      lamps: 270,
      town: 0.35,
      fog: 0.0044,
      dust: 0.005,
      mist: [0.012, 1.5, 0.7],
      exposure: 2.4
    }
  }
};
/* own: what the place adds. sun: { bridge }; lamps: where its street lamps stand; how bright they are is said above, and where nothing is said they are off. strong: by how much brighter or darker these are, as lower ones stand nearer to the road.  more: what else is different there, more[time][weather].  misty: how much of the mist there is: 1 between fields, less high above a city.  water: water below the road, { high, strong, reach, wide, along }: see render/lights/ripples.js.  first: as for airs().  Gives light(air), where air holds the values of the settings above; the same air always gives the same object */
export function outdoors({ sun, lamps: { strong = 1, ...lamps }, more = {}, first = {}, misty = 1, water }) {
  const all = Object.fromEntries(
      Object.entries(LIGHT).map(([t, l]) => [
        t,
        Object.fromEntries(
          Object.entries(l)
            .map(([w, q]) => [w, { ...q, ...more[t]?.[w] }])
            .map(([w, q]) => [
              w,
              {
                back: [0.13, 0.14, 0.145],
                ...q,
                ...(water && { water }),
                sun: { ...LIGHT[t][w].sun, ...q.sun, ...sun },
                lamps: q.lamps && { ...lamps, street: q.lamps * strong },
                mist: q.mist && [q.mist[0] * misty, ...q.mist.slice(1)]
              }
            ])
        )
      ])
    ),
    usual = i => first[AIR[i].id] ?? AIR[i].value;
  return ({ time, weather } = {}) => (all[time] || all[usual(0)])[weather] || all[usual(0)][usual(1)];
}
