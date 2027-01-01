/* How much the graphics chip is given to do. What there is to turn up and down stands in options.js; here it is decided which step of it is in use, and the figures are handed out: Q.name.value in a program, Q.name in a shader. Changing one never makes a shader anew.
   Three have a say, in this order:
     the user, for one effect (own): that stays as it is, whatever else happens
     the level of the whole picture (level)
     the automatic level: it begins like the best one. When the pictures come too slowly it goes down the table, row after row is set to its last figure (least), and when nothing is left there are fewer pixels */
import { LEVELS, OPTIONS } from './options.js';
import { shared } from './tools/nodes.js';

/* the automatic level takes the pixels down by STEP each time, to LEAST of them */
const STEP = 0.82,
  LEAST = 0.4;
/* only the best level stays as it is, however slow it gets */
const FIRM = ['high'];

/* the pixels are not read by anybody here: whoever makes the picture asks for them */
const NAMES = Object.keys(OPTIONS).filter(name => name !== 'pixels'),
  figure = (name, level) => OPTIONS[name].steps[OPTIONS[name].levels[LEVELS.indexOf(level)]];
/* the figures in use */
export const Q = Object.fromEntries(NAMES.map(name => [name, shared(figure(name, 'high'))]));

/* tell({ down: a row, pixels: the share of them }): what has just been given up, and how much is left of the picture.  idle(row): it makes no difference now, so nothing is gained by giving it up */
export function quality(tell = () => { }, idle = () => false) {
  /* own: the steps that the user has chosen, by effect. down: the rows that were given up. share: of the pixels, likewise. goal: so many pictures a second are wanted.  exact: a share of the pixels for tests */
  let level = 'high',
    firm = false,
    own = {},
    goal = () => 60,
    exact = 0;
  const down = new Set();
  let share = 1,
    slow = 0,
    last = 0,
    fixed = false;
  const chosen = name => OPTIONS[name].steps[own[name]], // undefined: nothing
    pixels = () => exact || chosen('pixels') || figure('pixels', level) * share;
  const apply = () => {
    for (const name of NAMES) Q[name].value = chosen(name) ?? figure(name, down.has(name) ? 'least' : level);
  };
  /* gives up the next thing that still makes a difference */
  function lower() {
    const name = NAMES.find(n => !idle(n) && chosen(n) === undefined && Q[n].value > figure(n, 'least'));
    if (name) {
      down.add(name);
      apply();
    } else if (share > LEAST && chosen('pixels') === undefined) share = Math.max(LEAST, share * STEP);
    else return;
    tell({ down: name || 'pixels', pixels: pixels() });
  }
  return {
    /* level: one of LEVELS, or auto. own: { effect: step }. What was given up before stays so, unless nothing may be given up any more */
    set(o) {
      const to = LEVELS.includes(o.level) ? o.level : 'high';
      firm = FIRM.includes(o.level);
      if (firm) down.clear();
      if (firm || figure('pixels', to) !== figure('pixels', level)) share = 1;
      level = to;
      own = Object.fromEntries(Object.entries(o.own || {}).filter(([name, step]) => OPTIONS[name]?.steps[step] !== undefined));
      goal = o.goal || goal;
      exact = slow = 0;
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
    /* f draws a still: as good as it gets, however slow the device is, but without what the user has left out altogether. all: also with that, for making shaders ready.
       How finely things are drawn (detail/) stays as it is: that is changed bit by bit over many pictures, and in a small still hardly a point looks different */
    best(f, all) {
      for (const name of NAMES) Q[name].value = own[name] === 'off' && !all ? 0 : figure(name, 'high');
      try {
        return f();
      } finally {
        apply();
      }
    },
    /* the share of the pixels, in each direction */
    get pixels() {
      return pixels();
    },
    /* For tests. cap: this share of the pixels, and nothing that takes long. fix: this share of them with everything else, and nothing changes by itself */
    cap(x) {
      this.set({ level: 'save' });
      exact = x;
    },
    fix(x) {
      this.set({ level: 'high' });
      exact = x;
      fixed = true;
    },
    /* what is in use at the moment */
    get given() {
      return { level, pixels: pixels(), down: [...down], own: { ...own } };
    }
  };
}
