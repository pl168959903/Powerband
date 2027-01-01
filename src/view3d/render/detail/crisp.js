/* How sharp a picture on a surface stays when the surface is seen from the side, like a road that runs away from the eye. The chip reads it several times along the line of sight for that, which costs a good part of a frame (README.md).
   The renderer only asks a texture for this when it hands it to the chip. So a change hands it over again: one for each picture on the screen, so that none takes long */

/* all there are, and how many readings each was made for at most. Those of a vehicle come and go, and are not held on to */
const all = [];
let now = 16,
  left = [];

/* t: a texture that lies on something seen from the side; gives it back */
export function crisp(t, most = 4) {
  all.push({ ref: new WeakRef(t), most });
  t.anisotropy = Math.min(most, now);
  return t;
}
/* Before every picture. to: how many readings there may be, see options.js, maps */
export function sharpen(to) {
  if (to !== now) {
    now = to;
    for (let i = all.length; i--;) if (!all[i].ref.deref()) all.splice(i, 1);
    left = [...all];
  }
  while (left.length) {
    const { ref, most } = left.shift(),
      t = ref.deref(),
      n = Math.min(most, now);
    if (!t || t.anisotropy === n) continue;
    t.anisotropy = n;
    t.dispose();
    t.needsUpdate = true;
    return;
  }
}
