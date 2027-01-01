/* 3D vehicles: puts the parts of a finished model together, with their materials, and says what such a vehicle can do: drive, go down on its springs, light its lamps, show its instruments.
   veh/: model (reads it), materials, parts (each in its place), plates, dials, driver (what is different from the seat), springs, scraps (for the start screen) */
import * as T from '../../three.js';
import { texture } from '../../three.js';
import { glasses } from './glasses.js';
import { LAMP, needles } from './packed.js';
import { lowest, panels } from './panel.js';
import { KINDS } from './render/matter/kinds.js';
import { Mover } from './render/movers.js';
import { BODIES } from './render/screen/index.js';
import { clocks, dials } from './veh/dials.js';
import { lined, ownHead, seat } from './veh/driver.js';
import { M, TREAD, materials, open } from './veh/materials.js';
import { assemble, space } from './veh/parts.js';
import { plates } from './veh/plates.js';
import { springs } from './veh/springs.js';

export { load } from './veh/model.js';
const RED = /^(ledr|tail|stop)$/; // the lamps with coloured glass
/* returns the vehicle with +x ahead, +y up, +z to the right: body (moves on its springs) and wheels are separate */
export function make(head, col) {
  const own = (head.own || []).map(d => {
      if (!d) return null;
      const m = M({ ...d.o, ...(RED.test(d.role) && KINDS.lens) });
      m.name = d.name;
      if (d.o.aoMap) m.aoNode = open.mul(texture(d.o.aoMap).r);
      return m;
    }),
    role = k => own.filter((m, i) => m && head.own[i].role === k);
  const root = new T.Group(),
    body = new T.Group(),
    M0 = head.meta,
    R = M0.R || [0.33],
    mats = materials({ ...col, R: R[0] }),
    hub = [0, 1].map(i => {
      const p = new T.Group();
      p.position.set(M0.ax[i], R[i], 0);
      root.add(p);
      return p;
    }),
    bb = new T.Box3(),
    lampB = { f: [], r: [] };
  own.forEach((m, i) => {
    if (m) mats['own' + i] = m;
  });
  mats.tyre2 = M({ color: 0x0b0b0c, roughness: 0.82 }, TREAD, R[1] || R[0]);
  root.add(body);
  /* what goes up and down with a wheel but does not turn: the lower half of the fork, mudguard, brake calipers; the swing arm (parts with arm: 0 front, 1 rear) */
  const arms = head.parts.some(p => p.arm !== undefined)
    ? [0, 1].map(() => {
        const g = new T.Group();
        root.add(g);
        return g;
      })
    : null;
  const spin = [[], []];
  /* parts that move on the body: pop-up headlamps (up with the lights) and a wing that rises with speed.  meta = [pivot x, pivot y, degrees, lift, from m/s] */
  const mv = {};
  for (const k of ['pop', 'wing'])
    if (M0[k]) {
      const g = new T.Group();
      g.name = k;
      g.position.set(M0[k][0], M0[k][1], 0);
      g.userData = { u: 0, a: (M0[k][2] * Math.PI) / 180, dy: M0[k][3] || 0, v: M0[k][4] || 0, y: M0[k][1] };
      body.add(g);
      mv[k] = g;
    }
  const hands = needles(body, M0.needles),
    shiny = []; // shiny: its looking glasses, see glasses.js

  assemble({ head, own, body, M0, mats, hub, bb, lampB, arms, spin, mv, hands, shiny });

  plates({ head, col, mats });

  const { inner } = lined({ role, body, mats });
  const pick = l => (l.length ? l.sort((a, b) => b[0] - a[0])[0][1] : null);
  let was = false;

  const { eye, face } = seat({ head, M0 });
  const seen = glasses(shiny, eye);
  if (seen.geometry) {
    const q = new T.Mesh(seen.geometry, mats.mirror);
    q.name = 'mirror';
    q.receiveShadow = true;
    body.add(q);
  }

  const { heads } = ownHead({ body, M0, eye });

  const { wide, box, man } = space({ head, body, M0, R, mats, hub, bb });
  const drawn = M0.panels ? panels(body, M0.panels, M) : M0.clk ? clocks(body, M0.clk) : null,
    glow = Object.fromEntries(Object.keys(LAMP).map(k => [k, role(k)])),
    panes = [mats.glass, ...role('glass')].map(m => ({ m, opacity: m.opacity, mirrors: m.envMapIntensity, side: m.side }));

  const { set, ride } = springs({ body, M0, R, hub, arms });
  let steps = 0;
  const V = {
    root,
    body,
    hub,
    spin,
    eye,
    arms,
    ride,
    stand: set,
    glasses: seen.list,
    /* where a point of the body is now */
    at(p, out) {
      const c = Math.cos(body.rotation.z),
        s = Math.sin(body.rotation.z);
      return out.set(body.position.x + c * p.x - s * p.y, body.position.y + s * p.x + c * p.y, p.z);
    },
    meta: M0,
    mats,
    half: Math.max(0.2, M0.bike ? 0.36 : wide * 0.93),
    top: man ? box.max.y : M0.top || bb.max.y,
    box,
    lamp: M0.lamp ? new T.Vector3(...M0.lamp) : pick(lampB.f),
    rearLamp: M0.lampR ? new T.Vector3(...M0.lampR) : pick(lampB.r),
    /* blurs: the wheel turns so fast that the picture before is of no use for smoothing this one */
    turn(a) {
      for (const k of [0, 1])
        for (const h of spin[k]) {
          const z = -a / R[k];
          h.userData.blurs = Math.abs(z - h.rotation.z) > 0.1;
          h.rotation.z = z;
        }
    },
    /* the rider, if the vehicle has one that moves: see rider.js */
    rider: man,
    /* on: headlamps and tail lamps, brake: on the brakes, key: ignition on (daytime running lights) */
    lights(on, brake, key) {
      const set = (k, x) => {
        for (const m of [mats[k], ...glow[k]]) m.emissiveIntensity = x || 1e-6;
      };
      set('led', on ? 9 : key ? 3 : 0);
      set('bulb', on ? 9 : 0);
      set('tail', on ? 2.5 : 0);
      set('stop', brake ? 7.5 : 0);
      set('ledr', brake ? 7.5 : on ? 2.5 : 0);
    },
    move(dt, on, v) {
      for (const k in mv) {
        const g = mv[k],
          u = g.userData,
          to = k === 'pop' ? +!!on : v > u.v ? 1 : v < u.v * 0.75 ? 0 : u.to || 0,
          d = dt / (k === 'pop' ? 0.7 : 1.6);
        u.to = to;
        u.u = dt ? u.u + Math.max(-d, Math.min(d, to - u.u)) : to;
        const s = u.u * u.u * (3 - 2 * u.u);
        g.rotation.z = u.a * s;
        g.position.y = u.y + u.dy * s;
      }
    },
    dials: M0.panels ? null : dials(body, M0, face, eye),
    low: M0.panels && eye ? lowest(M0.panels[0], eye) : M0.low || 0,
    clocks:
      drawn && hands.move
        ? (o, dt) => {
            drawn(o, dt);
            hands.move(o, dt);
          }
        : drawn || hands.move,
    driver(inside) {
      if (inside === was) return;
      was = inside;
      for (const q of inner) q.visible = inside && !M0.bike;
      for (const g of heads) g.setIndex(inside ? g.userData.own : g.userData.all);
      for (const { m: g, opacity, mirrors, side } of panes) {
        g.opacity = inside ? Math.min(0.1, opacity) : opacity;
        g.envMapIntensity = inside ? 0.35 : mirrors;
        g.side = inside ? T.FrontSide : side;
        g.needsUpdate = true;
        g.userData.surface = inside ? null : BODIES[2];
      }
    },
    /* how it stands on its springs, roughly: its shadows are drawn anew when this changes */
    stands() {
      const { position: p, rotation: r } = body,
        k = (x, n) => Math.round(x * n);
      return [k(p.x, 300), k(p.y, 300), k(r.z, 600), ...Object.values(mv).map(g => k(g.rotation.z, 60)), man?.moves ? ++steps >> 1 : 0].join();
    },
    /* gives back what the graphics chip holds for it */
    free() {
      this.mover.free();
      for (const m of Object.values(mats)) m.dispose();
      for (const t of head.pictures || []) t.dispose();
      seen.geometry?.dispose();
    }
  };
  /* as the lights see it: render/movers.js */
  V.mover = new Mover({
    root,
    body,
    box,
    glasses: V.glasses,
    stands: () => V.stands(),
    size: {
      half: [M0.L / 2, V.top, V.half],
      track: M0.bike ? 0 : M0.z?.[1] || V.half * 0.82,
      between: M0.bike ? [0, 0.11] : [V.half * 0.62, V.half * 1.02],
      wheels: [0, 1].map(i => ({ x: M0.ax[i], r: R[i] ?? R[0] })),
      head: V.lamp || new T.Vector3(M0.L / 2, 0.65, M0.bike ? 0 : 0.6),
      tail: V.rearLamp || new T.Vector3(-M0.L / 2, 0.8, M0.bike ? 0 : 0.6)
    }
  });
  return V;
}
