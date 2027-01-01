/* The camera in use: asks one of SHOTS (the shots of the views, src/ui/pages/listen/views/) where to stand and how to look, and sets the lens of three.js by it. */
import * as T from '../../three.js';
import { clamp } from '../util.js';
import { wrap } from './math.js';

export function camera(cam, SHOTS) {
  /* p, t: where it stands and what it looks at. fov: angle of the lens, up and down. soft: out of focus all over. blur: out of focus at the horizon (both as a share of the height). clear: up to this distance everything is sharp. fade: so many metres further on the blur is complete. cut: 1 in the picture in which a shot has jumped to somewhere else by itself, so that nothing is drawn out from the one before; not while k.busy: the camera glides, or the picture is on its way to another place or vehicle.
     own: what the camera in use wants to remember. orbit: how far the user has turned (a sideways, b up) and zoomed.  ax, pit: how the vehicle squats, from show/frames.js */
  const C = {
      hot: 0,
      p: new T.Vector3(),
      t: new T.Vector3(),
      fov: 0.7,
      near: 0.06,
      roll: 0,
      soft: 0,
      blur: 0,
      cut: 0,
      clear: 1e4,
      fade: 40,
      own: {},
      orbit: { a: 0, b: 0, zoom: 1 },
      held: null,
      use: SHOTS[0].shot,
      pit: 0,
      ax: 0,
      lv: 0
    },
    ray = new T.Raycaster(),
    MID = new T.Vector3(0, 0.6, 0);
  /* set: the settings of the shot, by name. What the caller leaves out has its default; where that is a function it stays undefined, and the shot does as it thinks best */
  const plain = c => Object.fromEntries(c.settings.filter(q => typeof q.value === 'number').map(q => [q.id, q.value]));
  let k = null,
    F = null,
    set = plain(SHOTS[0]),
    hand = false,
    held = '',
    way = null;
  /* The camera glides from where it stood (leap) to where it should be: long seconds. The vehicle keeps its size on the way, or grows evenly */
  function glide(dt) {
    way.at = Math.min(1, way.at + dt / way.long);
    const e = way.at * way.at * (3 - 2 * way.at),
      size = (p, t, fov) => p.distanceTo(MID) * Math.tan(fov / 2),
      a = size(way.p, way.t, way.fov),
      b = size(C.p, C.t, C.fov);
    C.p.lerpVectors(way.p, C.p, e);
    C.t.lerpVectors(way.t, C.t, e);
    C.fov = clamp(2 * Math.atan((a ** (1 - e) * b ** e) / C.p.distanceTo(MID)), 0.01, 2.4);
    for (const n of ['near', 'roll', 'blur']) C[n] = way[n] + (C[n] - way[n]) * e;
    if (way.at >= 1) way = null;
  }
  /* A shot counts from the vehicle: x ahead, z to its right. So its camera turns with the vehicle, but for one beside the road, which counts along that.
     on: { V, here, time, fresh, busy, W, H }.  free = the free part of the picture {x, y, w, h} in page pixels, so that nothing important hides behind the controls */
  function aim(o, dt, free, on) {
    F = free;
    k = { o, dt, asp: F.w / F.h, set: { ...set, ...o.set }, ...on, busy: !!(way || on.busy) };
    Object.assign(C, { near: 0.06, roll: 0, soft: 0, blur: 0, cut: 0 });
    C.use.aim(C, k);
    if (C.cut) way = null;
    if (way) glide(dt);
    {
      const now = `${C.orbit.a} ${C.orbit.b} ${Object.values(k.set)}`;
      hand = now !== held;
      held = now;
    }
    cam.position.copy(C.p);
    cam.up.set(0, 1, 0);
    cam.lookAt(C.t);
    if (C.roll) cam.rotateZ(C.roll);
    if (C.use.rig !== 'road') {
      const { position, quaternion } = on.V.root;
      cam.position.applyQuaternion(quaternion).add(position);
      cam.quaternion.premultiply(quaternion);
    }
    /* the angle is meant for the free window; the picture itself covers the whole canvas */
    cam.near = C.near;
    cam.fov = (C.fov * 180) / Math.PI;
    cam.aspect = k.asp;
    cam.setViewOffset(F.w, F.h, -F.x, -F.y, on.W, on.H);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
  }
  return {
    C,
    aim,
    /* another camera; true when it is not the one already in use */
    pick(id) {
      const c = SHOTS.find(c => c.id === id) || SHOTS[0];
      if (c.shot === C.use) return false;
      C.use = c.shot;
      C.own = {};
      way = null;
      set = plain(c);
      this.home();
      return true;
    },
    /* Where one listens (audio/host.js, listen): where the camera really is. No shot says anything about sound. A camera beside the road (rig: 'road') hears like whoever stands there and faces the road, so that a vehicle passes from one side to the other, however fast the lens follows it; x counts along the road from the line.
       One that goes along hears the way it looks; x counts from the vehicle's middle. cabin: inside a closed car. hand: the user is moving it just now.  Nothing as long as nothing was drawn */
    ear() {
      if (!k) return null;
      const { V, o } = k,
        p = C.p,
        road = C.use.rig === 'road',
        x = C.t.x - p.x,
        z = C.t.z - p.z,
        n = Math.hypot(x, z) || 1,
        e = V.eye;
      return {
        x: road ? wrap(p.x + o.s) : p.x,
        y: p.y,
        z: p.z,
        rx: road ? Math.sign(p.z) || 1 : -z / n,
        rz: road ? 0 : x / n,
        road,
        cabin: !V.meta.bike && !!e && Math.abs(p.x - e[0]) < 1.1 && Math.abs(p.z) < V.half - 0.1 && p.y > 0.4 && p.y < V.top,
        hand
      };
    },
    /* from now on, for so many seconds, the camera glides to where the shot wants it instead of being there at once. gliding: whether it still does. */
    leap(long) {
      way = { p: C.p.clone(), t: C.t.clone(), fov: C.fov, near: C.near, roll: C.roll, blur: C.blur, at: 0, long };
    },
    get gliding() {
      return !!way;
    },
    home() {
      Object.assign(C.orbit, { a: 0, b: 0, zoom: 1 });
      C.held = null;
    },
    /* the finger touches the picture at x, y; then it moves by dx, dy; two fingers move apart by a factor */
    grab(x, y) {
      if (!k || !C.use.grab) return;
      ray.setFromCamera({ x: (x / k.W) * 2 - 1, y: 1 - (y / k.H) * 2 }, cam);
      if (C.use.rig !== 'road') ray.ray.applyMatrix4(k.V.mover.into);
      C.use.grab(C, k, ray.ray);
    },
    turn(dx, dy) {
      if (k && C.use.turn) C.use.turn(C, k, dx, dy, F.h / 2 / Math.tan(C.fov / 2));
    },
    zoom(by) {
      if (C.use.zoom) C.orbit.zoom = clamp(C.orbit.zoom * by, ...C.use.zoom);
    }
  };
}
