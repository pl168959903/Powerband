/* What others may ask the scene: what is still missing, whether anything moves, what a picture costs */

export function tell(X) {
  const { C, cam, cost, early, eye, grade, shapes, springs } = X;
  /* what is still missing, or nothing */
  const lacks = () => {
    if (X.state === 'loading') return { step: 'read', ...X.read };
    if (X.job && X.job.main) return { step: 'make', part: X.job.part, done: X.job.done, all: X.job.all, what: X.job.what, place: X.job.p.name };
    return X.drawn && !X.next ? null : { step: 'wait' };
  };
  const report = () => (X.tr ? { step: 'make', part: 1, ...lacks(), quiet: true } : lacks());
  /* busy: something is changing or being made ready. alive: something in the picture moves though the vehicle stands: rain, the hand that holds the camera beside the road, or the rider and the springs that have not come to rest yet */
  const busy = () => !!(X.tr || X.entry || X.job || X.next || X.full || !X.drawn || eye.gliding || X.state === 'loading');
  const alive = () => !X.mild && (!!X.air?.wet || C.use?.rig === 'road' || springs.moves || !!X.V?.rider?.moves);
  const stats = () => {
    const { level, pixels, down, own } = grade.given;
    return {
      ...cost.figures,
      shaders: early.made,
      size: X.mine ? `${X.mine.A.width}×${X.mine.A.height}` : '',
      level,
      share: pixels,
      down,
      own,
      shapes: shapes.now,
      eye: cam.matrixWorld.elements.slice(12, 15)
    };
  };

  return { report, busy, alive, stats };
}
