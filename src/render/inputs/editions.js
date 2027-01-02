/* Shaders of surfaces come in editions. What only some worlds have, such as more than one mover or lamps that stand anywhere, would make every shader longer and slower to make, also where there is none of it. So a surface is written without it, and when the world gets it all of them are made anew, once. That belongs where things are being read or changed, not where somebody is moving about.
     edition(name, on)   the world has that from now on, or no more
     surface(material)   a material whose shader asks for any of it: three.js makes it anew when its version is another, and keeps those with another name apart */
const has = new Set();
const turns = new Map(), // how often that has changed, by name
  turned = only => [...turns].reduce((sum, [name, n]) => sum + (!only || only.includes(name) ? n : 0), 0);

export function edition(name, on) {
  if (has.has(name) === !!on) return;
  turns.set(name, (turns.get(name) || 0) + 1);
  if (on) has.add(name);
  else has.delete(name);
}
/* only: the names of what it asks for, if that is not everything */
export function surface(material, only) {
  let own = 0;
  const name = material.customProgramCacheKey;
  Object.defineProperties(material, {
    version: { get: () => own + turned(only), set: v => (own = v - turned(only)) },
    customProgramCacheKey: {
      value() {
        return [name.call(this), ...[...has].filter(n => !only || only.includes(n)).sort()].join(' ');
      }
    }
  });
}
