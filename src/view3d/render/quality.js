/* How much the graphics chip is given to do. All of it stands in one table: a row for every effect that has a cheaper form or can be left out, a column for every level of the settings (3D 畫質).
   The automatic level begins like the best one. When the pictures come too slowly it goes down the table: row after row is set to its last figure (least), and when nothing is left there are fewer pixels. So the order of the rows is the order in which things are given up. What is seen least goes first.
   A new effect gets a row here, and reads its figure from Q: Q.name.value in a program, Q.name in a shader. Changing one never makes a shader anew */
import { shared } from '../nodes.js';

const COLUMNS = ['high', 'mid', 'save', 'least'];
export const TABLE = {
  /* reflections of what is in the picture itself (screen.js), and shade in corners (screen.js) */
  mirrors: [1, 0, 0, 0],
  corners: [1, 1, 0, 0],
  /* how many of the six sides of what lies around the vehicle are taken anew for each picture (mirrors/around.js): below 1 not in every picture */
  around: [1, 1, 0.5, 0.34],
  /* how many of the looking glasses are drawn anew for each picture from the seat (mirrors/rear.js), likewise */
  rear: [1, 0.5, 0.5, 0.34],
  /* how many sides of the points along the road at which it is measured what things throw back are drawn for each picture (bounce/row.js), likewise */
  bounce: [1, 1, 0.5, 0.5],
  /* how many steps a line of sight is followed between the stones of a road that is near; 0: only the light shows them (matter/relief.js) */
  relief: [10, 6, 0, 0],
  /* how many steps a line of sight is followed through the air, for shafts of light and mist (air/shafts.js) */
  air: [16, 12, 8, 6],
  /* how many points of the picture one streak is made of, or a disc that is out of focus (picture/gather.js) */
  points: [11, 11, 11, 7],
  /* how many times a second, at most, the shadows of the lamps follow a vehicle that drives (shadows/vehicle.js) */
  shadows: [30, 30, 20, 20],
  /* the share of all drops, splashes and puffs of spray (moving/drops.js) */
  drops: [1, 0.8, 0.5, 0.35],
  /* in how many layers of a surface the lamps are mirrored: 2 also below the clear coat or the water, 1 only on top (lights/rows.js) */
  glint: [2, 2, 1, 1],
  /* 1 or 0: the rings of rain in puddles (moving/water.js), the net of light that water throws up (lights/ripples.js) */
  rings: [1, 1, 0, 0],
  ripples: [1, 1, 1, 0],
  /* 1 or 0: these cost little, or somebody wants them or not (picture/) */
  streaks: [1, 1, 1, 1],
  focus: [1, 1, 1, 1],
  glow: [1, 1, 1, 1],
  dazzle: [1, 1, 1, 1],
  heat: [1, 1, 1, 1]
};
/* the share of the pixels in each direction. The automatic level takes them down by STEP each time, to LEAST of that */
const PIXELS = { high: 1, mid: 0.8, save: 0.6 },
  STEP = 0.82,
  LEAST = 0.4;
/* only the best level stays as it is, however slow it gets */
const FIRM = ['high'];

const NAMES = Object.keys(TABLE),
  figure = (name, column) => TABLE[name][COLUMNS.indexOf(column)];
/* the figures in use */
export const Q = Object.fromEntries(NAMES.map(name => [name, shared(figure(name, 'high'))]));

/* tell({ down: a row, pixels: the share of them }): what has just been given up, and how much is left of the picture */
export function quality(tell = () => { }) {
  /* off: what the user does not want at all. down: the rows that were given up. share: of the pixels, likewise. goal: so many pictures a second are wanted */
  let level = 'high',
    firm = false,
    pixels = 1,
    off = [],
    goal = () => 60;
  const down = new Set();
  let share = 1,
    slow = 0,
    last = 0,
    fixed = false;
  const use = (column, less) => {
    for (const name of NAMES) Q[name].value = off.includes(name) ? 0 : figure(name, less.has(name) ? 'least' : column);
  };
  const apply = () => use(level, down);
  /* gives up the next thing that still makes a difference */
  function lower() {
    const name = NAMES.find(n => Q[n].value > figure(n, 'least'));
    if (name) {
      down.add(name);
      apply();
    } else if (share > LEAST) share = Math.max(LEAST, share * STEP);
    else return;
    tell({ down: name || 'pixels', pixels: pixels * share });
  }
  return {
    /* level: a column, or auto. without: the names of rows. What was given up before stays so, unless nothing may be given up any more */
    set(o) {
      const to = COLUMNS.includes(o.level) ? o.level : 'high';
      firm = FIRM.includes(o.level);
      if (firm) down.clear();
      if (firm || PIXELS[to] !== pixels) share = 1;
      level = to;
      pixels = PIXELS[to];
      off = o.without || [];
      goal = o.goal || goal;
      slow = 0;
      apply();
    },
    /* A picture was finished at this time, in thousandths of a second. busy: there was another one to finish first, so that a long time is no pause.
       slow counts late pictures and slowly forgets them. What is given up is not taken back by itself: a phone that had to do so is warm */
    pace(at, busy) {
      const took = at - last,
        wanted = 1e3 / goal();
      if (last && !firm && !fixed && (busy || took < 200)) {
        slow += (took > wanted * 1.44 ? 1 : took < wanted * 1.11 ? -0.35 : 0) - slow * 0.02;
        if (slow > 14) {
          lower();
          slow = 0;
        }
      }
      last = at;
    },
    /* the next picture says nothing about how fast the device is */
    pause() {
      last = 0;
    },
    /* f draws a still: as good as it gets, however slow the device is. all: also with what the user does not want, for making shaders ready */
    best(f, all) {
      const was = off;
      if (all) off = [];
      use('high', new Set());
      off = was;
      try {
        return f();
      } finally {
        apply();
      }
    },
    /* the share of the pixels, in each direction */
    get pixels() {
      return pixels * share;
    },
    /* For tests. cap: this share of the pixels, and nothing that takes long. fix: this share of them with everything else, and nothing changes by itself */
    cap(x) {
      this.set({ level: 'save' });
      pixels = x;
    },
    fix(x) {
      this.set({ level: 'high' });
      pixels = x;
      fixed = true;
    },
    /* what is in use at the moment */
    get given() {
      return { level, pixels: pixels * share, down: [...down], off };
    }
  };
}
