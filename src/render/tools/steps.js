/* How long the program takes for each step of a picture, for whoever looks for what holds it up (ui/pages/listen/trial.js). Nobody asks: nothing is done.
   begin(): a picture begins.  step(name): all since the last call was this step; what comes again is added up.  steps.of: { name: ms } of the last picture */
export const steps = { on: false, of: {} };
let last = 0;
export function begin() {
  if (!steps.on) return;
  steps.of = {};
  last = performance.now();
}
export function step(name) {
  if (!steps.on) return;
  const now = performance.now();
  steps.of[name] = (steps.of[name] || 0) + now - last;
  last = now;
}
