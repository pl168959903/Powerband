/* The camera in use: asks one of SHOTS (the shots of the views, src/ui/pages/listen/views/) where to stand and how to look, and sets the lens of three.js by it. */
import { clamp } from '../util.js';

const T = THREE;
export function camera(cam, SHOTS) {
  /* p, t: where it stands and what it looks at. fov: angle of the lens, up and down. soft: out of focus all over. blur: out of focus at the horizon (both as a share of the height). clear: up to this distance everything is sharp. fade: so many metres further on the blur is complete.
     own: what the camera in use wants to remember. orbit: how far the user has turned (a sideways, b up) and zoomed.  ax, pit: how the vehicle squats, from scene.js */
  const C = { hot: 0, p: new T.Vector3(), t: new T.Vector3(), fov: .7, near: .06, roll: 0, soft: 0, blur: 0, clear: 1e4, fade: 40, own: {}, orbit: { a: 0, b: 0, zoom: 1 }, held: null, use: SHOTS[0].shot, pit: 0, pv: 0, ax: 0, lv: 0 }, ray = new T.Raycaster();
  /* set: the settings of the view, by name. What the caller leaves out has its default; one that depends on the vehicle must come from the caller */
  const plain = c => Object.fromEntries(c.settings.filter(q => typeof q.value === 'number').map(q => [q.id, q.value]));
  let k = null, F = null, set = plain(SHOTS[0]); const E = { p: new T.Vector3(), t: new T.Vector3() };
  /* on: { V, here, time, fresh, W, H }.  free = the free part of the picture {x, y, w, h} in page pixels, so that nothing important hides behind the controls */
  function aim(o, dt, free, on) {
    F = free; k = { o, dt, asp: F.w / F.h, set: { ...set, ...o.set }, ...on }; Object.assign(C, { near: .06, roll: 0, soft: 0, blur: 0 }); C.use.aim(C, k);
    cam.position.copy(C.p); cam.up.set(0, 1, 0); cam.lookAt(C.t); if (C.roll) cam.rotateZ(C.roll);
    /* the angle is meant for the free window; the picture itself covers the whole canvas */
    cam.near = C.near; cam.fov = C.fov * 180 / Math.PI; cam.aspect = k.asp; cam.setViewOffset(F.w, F.h, -F.x, -F.y, on.W, on.H); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  return {
    C, aim,
    /* another camera; true when it is not the one already in use */
    pick(id) { const c = SHOTS.find(c => c.id === id) || SHOTS[0]; if (c.shot === C.use) return false; C.use = c.shot; C.own = {}; set = plain(c); this.home(); return true; },
    /* where the ear is and where its right side points (audio/host.js, listen), as the shot in use has it. Nothing as long as nothing was drawn */
    ears() { if (!k) return null; C.use.ears(C, k, E); const x = E.t.x - E.p.x, z = E.t.z - E.p.z, n = Math.hypot(x, z) || 1; return { x: E.p.x, y: E.p.y, z: E.p.z, rx: -z / n, rz: x / n }; },
    home() { Object.assign(C.orbit, { a: 0, b: 0, zoom: 1 }); C.held = null; },
    /* the finger touches the picture at x, y; then it moves by dx, dy; two fingers move apart by a factor */
    grab(x, y) { if (!k || !C.use.grab) return; ray.setFromCamera({ x: x / k.W * 2 - 1, y: 1 - y / k.H * 2 }, cam); C.use.grab(C, k, ray.ray); },
    turn(dx, dy) { if (k && C.use.turn) C.use.turn(C, k, dx, dy, F.h / 2 / Math.tan(C.fov / 2)); },
    zoom(by) { if (C.use.zoom) C.orbit.zoom = clamp(C.orbit.zoom * by, ...C.use.zoom); }
  };
}
