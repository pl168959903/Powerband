/* Pictures on their way to the chip. WebGPU does not wait for those it was given, so whoever draws asks first: no third one while two are not done. WebGL has nothing to ask, there the screen sets the pace */
const MOST = 2;
export function flow(R) {
  const queue = R.backend.isWebGPUBackend ? R.backend.device.queue : null;
  let given = 0,
    last = 0,
    waiting = [];
  return {
    /* there is no room for another */
    get full() {
      return given >= MOST;
    },
    /* A picture was handed over, begun at t0. done(at, busy, took): when it was finished, and how long after t0, undefined where that cannot be told; busy: the chip had another to finish first, so a long time is not a pause.
       work: how long the slower one of the two, program and chip, was busy with it. They work side by side, so that says how many pictures a second there could be, and took does not: a picture may take longer than there is time from one to the next, and still every one is on time. It is rather too much, as the page hears of the end late while it is busy. What quality() wants to know: pace */
    sent(t0, done = () => {}) {
      if (!queue) return done(t0, false);
      const busy = given++,
        handed = performance.now();
      queue
        .onSubmittedWorkDone()
        .catch(() => {})
        .then(() => {
          given--;
          for (const f of waiting.splice(0)) f();
          const at = performance.now();
          done(at, busy, at - t0, Math.max(handed - t0, at - Math.max(handed, last)));
          last = at;
        });
    },
    /* resolves when there is room, for whoever draws one right after the other */
    room: () => (queue ? (given >= MOST ? new Promise(ok => waiting.push(ok)) : Promise.resolve()) : new Promise(requestAnimationFrame))
  };
}
