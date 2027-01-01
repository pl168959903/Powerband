/* The light table: which lights there are at this moment, in figures. Place and vehicle read the same ones, so they cannot disagree. Changing the time or the weather only changes figures here; no shader is made anew.
   A place gives its light as in src/README.md (加一個場景): sun, sky, lamps, fog. This is the only file that knows how these are written down */
import { U } from '../kit/state.js';
import { LOOP } from '../math.js';

const NO_LAMPS = { color: [1, 0.96, 0.88], high: 2.6, side: 1.9, every: 5, long: 1.2, middle: 0, share: 1, street: 0 },
  NO_CLOUDS = [
    [0, 0, 0],
    [0, 0, 0]
  ],
  NO_MIST = [0, 1, 0],
  NO_WATER = { high: 0, strong: 0, reach: 1, wide: 1, along: [0, LOOP] },
  BLACK = [0, 0, 0];
/* LAMP: how strong a lamp under a roof is.  WIDE: how wide lamps are, metres.  DAZZLE: no brighter than that in a mirror: a true one would burn out the picture.
   SPILL: how much of its light a lamp also throws to the side, under a roof and on a street, if the place does not say so itself (spill): where it is seen from there it shines, too.  BACK: under a roof the walls throw light back: how much of the lamps comes from the sides and from above */
const LAMP = 17,
  WIDE = 0.3,
  DAZZLE = 26,
  SPILL = [0.25, 0.4],
  BACK = { sides: 0.32, above: 0.46, below: 0.24 };
const set = (u, c, k = 1) => u.value.setRGB(c[0] * k, c[1] * k, c[2] * k);

/* airy: the place has shadow maps, without which there are no shafts of light */
export function lightTable(p, airy) {
  const { sun, lamps } = p,
    l = { ...NO_LAMPS, ...lamps },
    [cloud1, cloud2] = p.clouds || NO_CLOUDS;
  U.expo.value = p.exposure;
  U.fogD.value = p.fog;
  U.dust.value = (airy && p.dust) || 0;
  U.mist.value.set(...((airy && p.mist) || NO_MIST), 0);
  U.town.value = p.town || 0;
  U.wet.value = p.wet || 0;
  const { high, strong: shines, reach, wide, along } = { ...NO_WATER, ...p.water };
  U.water.value.set(high, shines, reach, wide);
  U.waterX.value.set(...along);
  U.hot.value = p.hot || 0;
  if (p.haze) set(U.hazeC, p.haze);
  U.cloud.value.set(...(p.cloud || [0, 1, 0, 0]));
  set(U.cloud1, cloud1);
  set(U.cloud2, cloud2);
  /* the lamps. Those of a street only shine down, and are weaker the flatter their light falls */
  const strong = !lamps ? 0 : l.street || (sun ? 0 : LAMP * l.share);
  U.lampX.value = l.first ?? l.every / 2;
  U.lampA.value.set(l.high, l.side, l.every, l.long);
  U.lampO.value = l.middle;
  set(U.lampC, l.color);
  U.lampE.value = strong;
  U.lampS.value = l.spill ?? SPILL[l.street ? 1 : 0];
  U.lampL.value = (strong * Math.PI) / (l.long * WIDE);
  U.lampM.value = strong ? DAZZLE * Math.min(1, l.street ? 1 : l.share) : 0;
  U.street.value = l.street;
  U.lampK.value = l.share;
  /* the sky, or the walls and the roof in its place */
  U.sky.value = sun ? 1 : 0;
  if (sun) {
    U.uSun.value.set(...sun.at).normalize();
    set(U.sunC, sun.light);
    set(U.skyC, sun.sky);
    set(U.horC, sun.horizon);
    set(U.groC, sun.ground);
    [U.sky1, U.sky2, U.sky3].forEach((u, i) => set(u, sun.above[i]));
    [U.glow1, U.glow2].forEach((u, i) => set(u, sun.glow[i]));
    if (!sun.bridge) U.brX.value = 1e5;
  } else {
    set(U.sunC, BLACK);
    set(U.glow1, BLACK);
    set(U.glow2, BLACK);
    set(U.skyC, l.color, BACK.above * l.share);
    set(U.groC, l.color, BACK.below * l.share);
    for (const u of [U.horC, U.sky1, U.sky2, U.sky3]) set(u, l.color, BACK.sides * l.share);
    U.brX.value = 1e5;
  }
}
