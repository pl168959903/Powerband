/* How much the graphics chip is given to do. What there is to turn up and down stands in options.js; here it is decided which step of it is in use, and the figures are handed out: Q.name.value in a program, Q.name in a shader. Changing one never makes a shader anew.
   Three have a say, in this order:
     the user, for one effect (own): that stays as it is, whatever else happens
     the level of the whole picture (level)
     the automatic level: it begins like the best one. When the pictures come too slowly it goes down the table, row after row is set to its last figure (least), and when nothing is left there are fewer pixels.
       When the device has had time to spare for long enough, the last thing that was given up is taken back, one at a time and on trial. If that was too much it goes again at once, and the next trial is twice as far off, so that the picture does not go up and down */
import { LEVELS, OPTIONS } from './options.js';
import { shared } from './tools/nodes.js';

/* the automatic level takes the pixels down by STEP each time, to LEAST of them */
const STEP = 0.82,
  LEAST = 0.4;
/* A page cannot read how warm a device is, so taking back goes by the time from beginning a picture to the chip having finished it, and only by that: where it is not known (WebGL) nothing is taken back.
   ROOM: it has time to spare when that is less than this share of the time there is.  WAIT, LONGEST: milliseconds of pictures on time, before the next thing is taken back, at first and at most.  TRIAL: so long a thing is on trial.  SLOW: so much lateness is too slow, HINT: on trial already this much */
const ROOM = 0.8,
  WAIT = 20e3,
  LONGEST = 600e3,
  TRIAL = 15e3,
  SLOW = 14,
  HINT = 5;
/* only the best level stays as it is, however slow it gets */
const FIRM = ['high'];

/* the pixels are not read by anybody here: whoever makes the picture asks for them */
const NAMES = Object.keys(OPTIONS).filter(name => name !== 'pixels'),
  figure = (name, level) => OPTIONS[name].steps[OPTIONS[name].levels[LEVELS.indexOf(level)]];
/* the figures in use */
export const Q = Object.fromEntries(NAMES.map(name => [name, shared(figure(name, 'high'))]));

/* tell({ down: a row, pixels: the share of them }): what has just been given up, and how much is left of the picture; { up: a row, … }: what has been taken back.  idle(row): it makes no difference now, so nothing is gained by giving it up */
export function quality(tell = () => {}, idle = () => false) {
  /* own: the steps that the user has chosen, by effect. down: the rows that were given up. share: of the pixels, likewise. goal: so many pictures a second are wanted.  exact: a share of the pixels for tests */
  let level = 'high',
    firm = false,
    own = {},
    goal = () => 60,
    exact = 0;
  const down = new Set();
  /* gone: the rows that were given up, the last one at the end, pixels as often as they were; what has failed its trial goes to the front, so that the others have their turn.  tried: the one that was taken back last.  calm: how long all has gone well.  wait: how long it has to.  trial: how long what was taken back last is still on trial.  risen: something has been taken back.  work: of a picture, smoothed.  least: the shortest time that was wanted for a picture: one that rests shows nothing */
  let gone = [],
    tried = null,
    calm = 0,
    wait = WAIT,
    trial = 0,
    risen = false,
    work = null,
    least = Infinity;
  const anew = () => {
    calm = trial = 0;
    work = null;
  };
  let share = 1,
    slow = 0,
    last = 0,
    fixed = false;
  const chosen = name => OPTIONS[name].steps[own[name]], // undefined: nothing
    pixels = () => exact || chosen('pixels') || figure('pixels', level) * share;
  const apply = () => {
    for (const name of NAMES) Q[name].value = chosen(name) ?? figure(name, down.has(name) ? 'least' : level);
  };
  /* gives up the next thing that still makes a difference; while something is on trial, that */
  function lower() {
    const name = trial ? tried : NAMES.find(n => !idle(n) && chosen(n) === undefined && Q[n].value > figure(n, 'least')) || 'pixels';
    if (name !== 'pixels') {
      down.add(name);
      apply();
    } else if (share > LEAST && chosen('pixels') === undefined) share = Math.max(LEAST, share * STEP);
    else return;
    if (trial) gone.unshift(name);
    else gone.push(name);
    if (risen) wait = Math.min(LONGEST, wait * 2);
    anew();
    tell({ down: name, pixels: pixels() });
  }
  /* takes back what was given up last, if it makes a difference now */
  function raise() {
    const i = gone.findLastIndex(name => chosen(name) === undefined && (name === 'pixels' || !idle(name)));
    anew();
    if (i < 0) return;
    const [name] = gone.splice(i, 1);
    tried = name;
    if (name === 'pixels') share = Math.min(1, share / STEP);
    else down.delete(name);
    apply();
    trial = TRIAL;
    slow = 0;
    risen = true;
    tell({ up: name, pixels: pixels() });
  }
  return {
    /* level: one of LEVELS, or auto. own: { effect: step }. What was given up before stays so, unless nothing may be given up any more */
    set(o) {
      const to = LEVELS.includes(o.level) ? o.level : 'high';
      firm = FIRM.includes(o.level);
      if (firm) down.clear();
      if (firm || figure('pixels', to) !== figure('pixels', level)) share = 1;
      gone = gone.filter(name => (name === 'pixels' ? share < 1 : down.has(name)));
      wait = WAIT;
      risen = false;
      least = Infinity;
      anew();
      level = to;
      own = Object.fromEntries(Object.entries(o.own || {}).filter(([name, step]) => OPTIONS[name]?.steps[step] !== undefined));
      goal = o.goal || goal;
      exact = slow = 0;
      apply();
    },
    /* A picture was finished at this time, in thousandths of a second. busy: there was another one to finish first, so that a long time is no pause.  took: how long the slower one of program and chip was busy with it, if that is known (flow.js).
       slow counts late pictures and slowly forgets them */
    pace(at, busy, took) {
      const since = at - last,
        wanted = 1e3 / goal();
      if (last && !firm && !fixed && (busy || since < 200)) {
        const late = since > wanted * 1.44;
        slow += (late ? 1 : since < wanted * 1.11 ? -0.35 : 0) - slow * 0.02;
        if (trial) slow = Math.max(0, slow);
        trial = Math.max(0, trial - since);
        if (slow > (trial ? HINT : SLOW)) {
          lower();
          slow = 0;
        } else if (gone.length && took !== undefined) {
          least = Math.min(least, wanted);
          work = work === null ? took : work + (took - work) * 0.05;
          if (late) calm = Math.max(0, calm - 2e3);
          else if (work > wanted * ROOM) calm = 0;
          else if (wanted < least * 1.05) calm += since;
          if (calm > wait && !trial) raise();
        }
      }
      last = at;
    },
    /* something was given up and may be taken back: then it matters how long a picture takes */
    get waiting() {
      return !firm && !fixed && gone.length > 0;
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
