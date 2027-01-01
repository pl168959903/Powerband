/* The cutaway engine. One unit = 100 mm. The crank axis is z, "up" is y.
   A pin at angle a sits at (sin a, cos a), so angles grow clockwise seen from the front. */
import * as T from '../../three.js';
import { Fn, output, screenUV, uniform, vec4 } from '../../three.js';
import { Core } from '../sim/core.js';
import { ahead } from './ahead.js';
import { curve, shown } from './render/picture/film.js';
import { drawn, sheet } from './render/tools/nodes.js';

export const QUIET = 2160;      // degrees a second: above this every cylinder fires more than three times a second, too fast to read stroke by stroke
/* o.webgl: draw with WebGL 2 even where there is WebGPU, for tests */
export async function createStage(canvas, labelBox, o = {}) {
  let renderer; try { renderer = new T.WebGPURenderer({ canvas, antialias: false, alpha: true, forceWebGL: !!o.webgl }); await renderer.init(); } catch (e) { return null; }
  renderer.autoClear = false; renderer.setClearColor(0, 0); renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.toneMapping = T.NoToneMapping;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 200), D = Math.PI / 180, early = ahead(renderer);

  /* studio light: a pale blue room with a few bright panels, baked into a reflection map */
  { const env = new T.Scene(); env.background = new T.Color(.548, .622, .786);
    const panel = (x, y, z, w, h, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicNodeMaterial({ color: c, side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panel(1, 9, 2, 9, 4, 0xffffff); panel(9, 3, 4, 2, 9, 0xfffaf2); panel(-9, 2, 5, 1.6, 9, 0xe9ecef); panel(0, -8, 0, 14, 14, 0x121417); panel(0, 3, -10, 14, 2, 0xb8bcc2); panel(3, 1, 10, 1.4, 7, 0xaeb2b8);
    const pm = new T.PMREMGenerator(renderer), bake = () => pm.fromScene(env, .03); await early.all(() => bake().dispose()); scene.environment = bake().texture; pm.dispose(); }
  const sun = new T.DirectionalLight(0xffffff, 1.4 * Math.PI); sun.position.set(5, 9, 7); scene.add(sun);

  /* every material gives its colour as the screen wants it, so what is see-through mixes as it always has */
  const look = Fn(() => vec4(shown(curve(output.rgb.mul(2))), output.a))(), solid = o => Object.assign(new T.MeshStandardNodeMaterial(o), { outputNode: look }), flat = o => Object.assign(new T.MeshBasicNodeMaterial(o), { outputNode: look });
  const mat = (c, m, r, o) => solid({ color: c, metalness: m, roughness: r, ...o });
  const M = { steel: mat(0x94989d, .95, .3), dark: mat(0x3c3f45, .8, .45), alu: mat(0xd3d6da, .85, .34), pin: mat(0xe6e9ee, 1, .16), brass: mat(0xd9b25a, .9, .3), cam: mat(0x74787f, .9, .3),
    glass: mat(0xffffff, 0, .08, { transparent: true, opacity: .13, side: T.DoubleSide, depthWrite: false }),
    head: mat(0xdfe2e5, .6, .4, { transparent: true, opacity: .2, side: T.DoubleSide, depthWrite: false }), pipe: mat(0xa79a90, .95, .3, { emissive: 0xff4a00, emissiveIntensity: 0 }), intake: mat(0xb9bec5, .9, .3) };
  const cyl = (r1, r2, h, s = 32, open) => new T.CylinderGeometry(r1, r2, h, s, 1, !!open);
  const cA = new T.Color(), cB = new T.Color();
  let root = null, parts = null, cfg = null, az = 38, el = 17, R = 12, target = new T.Vector3(), labels = [], egt = 300;

  function degreeWheel(r) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#17191c'; g.beginPath(); g.arc(256, 256, 256, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#f3f4f5'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 38px "Chakra Petch",Arial,sans-serif';
    for (let a = 0; a < 360; a += 5) { const s = Math.sin(a * D), k = -Math.cos(a * D), L = a % 30 ? (a % 10 ? 14 : 22) : 34; g.lineWidth = a % 30 ? 3 : 6; g.beginPath(); g.moveTo(256 + s * 250, 256 + k * 250); g.lineTo(256 + s * (250 - L), 256 + k * (250 - L)); g.stroke(); }
    for (let a = 0; a < 360; a += 30) { g.save(); g.translate(256 + Math.sin(a * D) * 188, 256 - Math.cos(a * D) * 188); g.rotate(a * D); g.fillStyle = a ? '#f3f4f5' : '#ff5a4f'; g.fillText(a, 0, 0); g.restore(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const w = new T.Group(), face = new T.Mesh(new T.CircleGeometry(r, 64), solid({ map: t, roughness: .55, metalness: 0 })), back = new T.Mesh(cyl(r, r, .05, 64), M.alu);
    back.rotation.x = Math.PI / 2; back.position.z = -.03; const nut = new T.Mesh(cyl(r * .16, r * .16, .16, 6), M.dark); nut.rotation.x = Math.PI / 2; nut.position.z = .06; w.add(face, back, nut); return w;
  }
  function webShape(r, b) {           // crank web with its counterweight on the far side from the pin
    const s = new T.Shape(), p = b * .26, q = Math.max(r * 1.25, b * .5);
    s.moveTo(-p, r); s.absarc(0, r, p, Math.PI, 0, true); s.lineTo(b * .3, 0); s.lineTo(q * .92, -q * .32); s.absarc(0, 0, q, -20 * D, -160 * D, true); s.lineTo(-b * .3, 0); s.lineTo(-p, r); return s;
  }
  function lobeShape(rb, lf) { const s = new T.Shape(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 2 * Math.PI, d = Math.abs(a > Math.PI ? a - 2 * Math.PI : a) / (62 * D), rr = rb + (d < 1 ? lf * Math.pow(1 - d ** 2.2, 1.6) : 0); s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * rr, Math.cos(a) * rr); } return s; }

  /* frame everything but the tailpipes */
  function fit(cr, low, tight) {
    root.updateMatrixWorld(true); const bx = new T.Box3(), t = new T.Box3(); root.traverse(o => { if (o.isMesh && !o.userData.skip) { o.geometry.computeBoundingBox(); t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bx.union(t); } });
    bx.min.y = Math.max(bx.min.y, low); bx.getCenter(target); cr.corners = []; for (let q = 0; q < 8; q++) cr.corners.push(new T.Vector3(q & 1 ? bx.max.x : bx.min.x, q & 2 ? bx.max.y : bx.min.y, q & 4 ? bx.max.z : bx.min.z).sub(target).multiplyScalar(tight));
  }
  const setLabels = n => { labels = Array.from({ length: n }, (_, i) => { const s = document.createElement('span'); s.textContent = i + 1; return s; }); labelBox.replaceChildren(...labels); };
  /* gas colour tells the stroke: intake pale blue, compression deeper, burn yellow to orange, exhaust smoke */
  const cM = new T.Color(0xb08a70); let soft = 0;      // soft: 0 = full colours, up to .7 when the strokes follow each other too fast to read, so nothing flashes
  function tint(m, th, label) {
    let op, st; if (th < 180) { const f = th < 12 ? th / 12 : Math.max(0, 1 - (th - 12) / 150); cA.set(0xffe27a); cB.set(0xff5a12); m.color.copy(cB).lerp(cA, f * f); op = .28 + .68 * f; st = '爆'; }
    else if (th < 360) { m.color.set(0x7b7470); op = .42; st = '排'; } else if (th < 540) { m.color.set(0xa8d4ff); op = .22; st = '進'; } else { const f = (th - 540) / 180; m.color.set(0x7db4ff); op = .22 + .4 * f * f; st = '壓'; if (th > 700) { m.color.set(0xffe9a0); op = .9; } }
    if (soft) { m.color.lerp(cM, soft); op += (.4 - op) * soft; st = ''; } m.opacity = op; if (label.dataset.s !== st) label.dataset.s = st;
  }

  /* Rotary engine. The housing is the curve the three tips draw; a tip at angle a (clockwise from the top) touches it at R u(a) + e u(3a).
     The rotor turns at a third of the shaft speed around the shaft's eccentric. Spark plugs on the right, ports on the left. */
  const SEG = 20;
  function buildRotary(c) {
    const R = c.rr / 100, e = c.ecc / 100, b = c.wid / 100, k = c.rotors, side = k < 3 ? .62 : .42, plate = .1, pitch = b + side, z0 = (k - 1) / 2 * pitch, len = k * pitch + side, P = Core.PHASE[k - 1], shaft = new T.Group(); root.add(shaft);
    const wall = (a, grow = 0) => { const s = a * D, x = R * Math.sin(s) + e * Math.sin(3 * s), y = R * Math.cos(s) + e * Math.cos(3 * s), q = 1 + grow / Math.hypot(x, y); return [x * q, y * q]; }, loop = (f, S) => { const s = new S(); for (let a = 0; a < 360; a += 3) { const [x, y] = f(a); s[a ? 'lineTo' : 'moveTo'](x, y); } s.closePath(); return s; };
    const mesh = (g, m, p = root) => { const o = new T.Mesh(g, m); p.add(o); return o; }, rod = (r1, h, m, p, z, x = 0, y = 0) => { const o = mesh(cyl(r1, r1, h, 36), m, p); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); return o; };
    /* shapes shared by all rotors */
    const hs = loop(a => wall(a, .24), T.Shape); hs.holes.push(loop(a => wall(a), T.Path)); const gh = new T.ExtrudeGeometry(hs, { depth: b, bevelEnabled: false });
    const lin = loop(a => wall(a, .018), T.Shape); lin.holes.push(loop(a => wall(a), T.Path)); const gl = new T.ExtrudeGeometry(lin, { depth: b, bevelEnabled: false });
    const ps = loop(a => wall(a, .24), T.Shape), hole = new T.Path(); hole.absarc(0, 0, R * .47, 0, Math.PI * 2, true); ps.holes.push(hole); const gp = new T.ExtrudeGeometry(ps, { depth: plate, bevelEnabled: false }), edge = new T.EdgesGeometry(gh, 40), casting = mat(0x4d535b, .75, .42), bore = mat(0x6b7179, .8, .4, { side: T.DoubleSide });
    const rs = loop(a => { const d = ((a % 120) + 120) % 120 - 60, q = Core.flank(R, e, d) - .012; return [Math.sin(a * D) * q, Math.cos(a * D) * q]; }, T.Shape), rh = new T.Path(); rh.absarc(0, 0, 3 * e + .02, 0, Math.PI * 2, true); rs.holes.push(rh);
    const gr = new T.ExtrudeGeometry(rs, { depth: b - .05, bevelEnabled: true, bevelSize: .008, bevelThickness: .01, bevelSegments: 1 });
    const teeth = (r, n, h, inner) => { const s = new T.Shape(), q = inner ? new T.Path() : s; for (let i = 0; i < n * 4; i++) { const a = i / n / 4 * 2 * Math.PI, w = r + (i % 4 < 2 ? h : -h); q[i ? 'lineTo' : 'moveTo'](Math.sin(a) * w, Math.cos(a) * w); } q.closePath(); if (inner) { s.absarc(0, 0, r + .075, 0, Math.PI * 2, false); s.holes.push(q); } else { const o = new T.Path(); o.absarc(0, 0, r * .74, 0, Math.PI * 2, true); s.holes.push(o); } return new T.ExtrudeGeometry(s, { depth: b * .2, bevelEnabled: false }); };
    const gRing = teeth(3 * e, 51, .014, true), gSun = teeth(2 * e, 34, .014, false), seal = new T.BoxGeometry(.03, .1, b - .03), pocket = new T.SphereGeometry(1, 20, 12);
    const cr = { rot: k, n: 3 * k, R, e, b, crank: shaft, wall };
    const line = new T.LineBasicMaterial({ color: 0xaab2bc, transparent: true, opacity: .7 });      // the front of each rotor housing is left open so the rotor can be seen
    for (let j = 0; j < k; j++) {
      const z = z0 - j * pitch, a = (90 + P[j]) * D, h = mesh(gh, M.head), li = mesh(gl, bore); h.position.z = li.position.z = z - b / 2; h.renderOrder = 5; const l = new T.LineSegments(edge, line); l.position.copy(h.position); root.add(l); const back = mesh(gp, M.dark); back.position.z = z - b / 2 - plate;
      rod(3 * e - .06, b * .86, M.pin, shaft, z, e * Math.sin(a), e * Math.cos(a));                                  // the eccentric the rotor rides on
      const g = new T.Group(); g.position.z = z; root.add(g); const body = mesh(gr, casting, g); body.position.z = -b / 2 + .025; const rg = mesh(gRing, M.brass, g); rg.position.z = b / 2 - b * .2 + .012;
      for (let f = 0; f < 3; f++) { const s = mesh(seal, M.brass, g), q = f * 120 * D; s.position.set(Math.sin(q) * (R - .045), Math.cos(q) * (R - .045), 0); s.rotation.z = -q; const o = mesh(pocket, M.dark, g), m = q + 60 * D; o.scale.set(R * .3, .035, b * .26); o.position.set(Math.sin(m) * (R - 2 * e - .012), Math.cos(m) * (R - 2 * e - .012), 0); o.rotation.z = -m; }
      const sun = mesh(gSun, M.dark); sun.position.z = z + b / 2 - b * .2 + .012;
      cr['r' + j] = { g, ph: P[j] };
      for (const da of [-13, 13]) { const [x, y] = wall(90 + da), q = Math.atan2(x, y), u = new T.Vector3(Math.sin(q), Math.cos(q), 0), up = new T.Vector3(0, 1, 0); for (const [d, geo, ma] of [[.18, cyl(.05, .05, .36, 14), M.steel], [.46, cyl(.036, .05, .26, 14), mat(0xffffff, 0, .35)]]) { const s = mesh(geo, ma); s.position.set(x + u.x * d, y + u.y * d, z); s.quaternion.setFromUnitVectors(up, u); } }
      /* one intake and one exhaust per rotor: its three faces share them */
      const L = Math.min(1.15, Math.max(.4, c.runner / 380)), rr = Math.sqrt(c.portI / 100 / Math.PI) * .82, i0 = new T.Vector3(...wall(312, .02), z), i1 = new T.Vector3(...wall(312, .42), z), i2 = i1.clone().add(new T.Vector3(-.22 * L, .55 * L, 0)), i3 = i1.clone().add(new T.Vector3(-.1 * L, 1.15 * L, 0)), t = new T.CatmullRomCurve3([i0, i1, i2, i3]);
      mesh(new T.TubeGeometry(t, 28, rr, 20), M.intake); const horn = mesh(cyl(rr * 1.6, rr, rr, 28, true), solid({ color: 0xb9bec5, metalness: .9, roughness: .3, side: T.DoubleSide })); horn.position.copy(i3); horn.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), t.getTangent(1));
    }
    /* gas: a ribbon between rotor and housing for each chamber, reshaped every frame */
    const idx = []; for (let s = 0; s < 2; s++) for (let i = 0; i < SEG; i++) { const q = (s * (SEG + 1) + i) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    for (let i = 0; i < 3 * k; i++) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array((SEG + 1) * 12), 3)); g.setIndex(idx); const gm = flat({ color: 0x88bbff, transparent: true, opacity: .3, side: T.DoubleSide, depthWrite: false }), o = mesh(g, gm); o.frustumCulled = false; o.renderOrder = 2; o.userData.skip = 1; cr['c' + i] = { gm, pos: g.attributes.position, z: z0 - Math.floor(i / 3) * pitch, j: Math.floor(i / 3), f: i % 3, top: new T.Vector3() }; }
    rod(.21, len - side + .3, M.pin, shaft, 0); const mark = mesh(new T.BoxGeometry(.05, .17, .02), flat({ color: 0xffd400 }), shaft); mark.position.set(0, .11, (len - side) / 2 + .16);      // mark = where the shaft points
    const fly = rod(1.28, .16, M.dark, shaft, -len / 2 - .42), ring = mesh(new T.TorusGeometry(1.28, .035, 6, 90), M.steel, shaft); ring.position.z = fly.position.z;
    /* exhaust: one pipe per rotor to a collector, then muffler and tail */
    const pr = Math.sqrt(c.portE / 100 / Math.PI) * .9, cx = -R - .85, cy = -R * .75, cz = -len / 2 - .55;
    for (let j = 0; j < k; j++) { const z = z0 - j * pitch, an = j / k * 6.283, C = new T.Vector3(cx + Math.cos(an) * pr * (k > 1 ? .9 : 0), cy + Math.sin(an) * pr * (k > 1 ? .9 : 0), cz); mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(...wall(232, .02), z), new T.Vector3(...wall(232, .4), z), new T.Vector3(C.x + .06, C.y + .1, z - .2), new T.Vector3(C.x, C.y, Math.max(cz + .35, (z + cz) / 2)), C]), 46, pr, 16), M.pipe); }
    const pipe = (z1, z2, ra, rb) => { const q = mesh(cyl(rb, ra, z1 - z2, 30), M.pipe); q.userData.skip = 1; q.rotation.x = -Math.PI / 2; q.position.set(cx, cy, (z1 + z2) / 2); }, mr = .22 + .27 * Math.sqrt(c.muffler);
    pipe(cz + .04, cz - .4, pr * 1.9, .2); pipe(cz - .4, cz - .8, .2, .2); pipe(cz - .8, cz - 2.1, mr, mr); pipe(cz - 2.1, cz - 2.7, .2, .2);
    setLabels(3 * k); parts = cr; fit(cr, -1.45, .9); az = 33; el = 12;
  }
  function frameRotary(phi, core) {
    const { R, e, b, wall } = parts; parts.crank.rotation.z = -phi / core.q * D;
    for (let j = 0; j < parts.rot; j++) { const r = parts['r' + j], th = phi * 1.5 + 90 + r.ph; r.g.position.x = e * Math.sin(th * D); r.g.position.y = e * Math.cos(th * D); r.g.rotation.z = -th / 3 * D; }
    for (let i = 0; i < parts.n; i++) {
      const u = parts['c' + i], th = (((phi + core.off[i]) % 720) + 720) % 720, r = parts['r' + u.j], m = 90 + th / 2, t = (phi * 1.5 + 90 + r.ph) * D, cx = e * Math.sin(t), cy = e * Math.cos(t), p = u.pos.array;   // m = direction in which the middle of this face points
      for (let q = 0; q <= SEG; q++) { const d = (q / SEG - .5) * 119.4, a = (m + d) * D, f = Core.flank(R, e, d), [ox, oy] = wall(m + d), ix = cx + f * Math.sin(a), iy = cy + f * Math.cos(a); for (let s = 0; s < 2; s++) { const o = (s * (SEG + 1) + q) * 6, z = u.z + (s ? -1 : 1) * b * .47; p[o] = ox; p[o + 1] = oy; p[o + 2] = z; p[o + 3] = ix; p[o + 4] = iy; p[o + 5] = z; } }
      u.pos.needsUpdate = true; tint(u.gm, th, labels[i]); u.gm.opacity = .35 + .65 * u.gm.opacity; const [x, y] = wall(m, .1); u.top.set(x, y, u.z + b / 2);
    }
  }

  function build(c) {
    cfg = c; if (root) { scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    root = new T.Group(); scene.add(root); if (c.rotors) return buildRotary(c);
    const b = c.bore / 100, r = c.stroke / 200, l = c.rod / 100, n = c.cyl.length, vee = c.layout !== 'I', pitch = b * 1.24 + (vee ? .12 : 0);
    const cnt = [0, 0], idx = c.cyl.map(k => cnt[vee ? k.b : 0]++), m = Math.max(...cnt), len = m * pitch, z0 = (m - 1) / 2 * pitch, ro = vee ? b * .15 : 0;
    const comp = b * .34, deck = l + r + comp, cr = { deck, b, r, l };
    const crank = new T.Group(); root.add(crank);
    const web = new T.ExtrudeGeometry(webShape(r, b), { depth: b * .13, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 });
    const addWeb = (z, a) => { const w = new T.Mesh(web, M.steel); w.rotation.z = -a * D; w.position.z = z - b * .065; crank.add(w); };
    const addPin = (z, a, h) => { const p = new T.Mesh(cyl(b * .2, b * .2, h, 28), M.pin); p.rotation.x = Math.PI / 2; p.position.set(r * Math.sin(a * D), r * Math.cos(a * D), z); crank.add(p); };
    const zOf = i => z0 - idx[i] * pitch + (vee ? (c.cyl[i].b ? -ro : ro) : 0);
    for (let j = 0; j < m; j++) {
      const z = z0 - j * pitch, on = c.cyl.map((k, i) => i).filter(i => idx[i] === j), w = vee ? b * .37 : b * .25;
      if (!on.length) continue; const A = c.cyl[on[0]].pin, B = c.cyl[on[on.length - 1]].pin, fa = c.cyl[on[0]].b === 0 ? A : B, ba = fa === A ? B : A;
      addWeb(z + w, fa); addWeb(z - w, ba); for (const i of on) addPin(zOf(i), c.cyl[i].pin, vee ? b * .36 : b * .4); if (vee && on.length > 1 && fa !== ba) { addWeb(z, fa); addWeb(z, ba); }
    }
    for (let j = 0; j <= m; j++) { const J = new T.Mesh(cyl(b * .27, b * .27, pitch * .5, 30), M.pin); J.rotation.x = Math.PI / 2; J.position.z = z0 + pitch / 2 - j * pitch; crank.add(J); }
    const nose = new T.Mesh(cyl(b * .17, b * .17, .7, 24), M.dark); nose.rotation.x = Math.PI / 2; nose.position.z = len / 2 + .3; crank.add(nose);
    const wheel = degreeWheel(Math.max(.62, r + b * .42)); wheel.position.z = len / 2 + .62; crank.add(wheel);
    const fly = new T.Mesh(cyl(r * 1.35 + b * .62, r * 1.35 + b * .62, .16, 72), M.dark), ring = new T.Mesh(new T.TorusGeometry(r * 1.35 + b * .62, .035, 6, 90), M.steel); fly.rotation.x = Math.PI / 2; fly.position.z = ring.position.z = -len / 2 - .42; crank.add(fly, ring);
    const ptr = new T.Mesh(new T.ConeGeometry(.07, .24, 4), flat({ color: 0xffd400 })); ptr.position.set(0, Math.max(.62, r + b * .42) + .15, len / 2 + .66); ptr.rotation.z = Math.PI; root.add(ptr);

    /* one set of shared shapes, one assembly per cylinder */
    const four = c.valves === 4, ph = b * .52, gx = four ? 1 : 0;
    const G = { piston: cyl(b * .488, b * .488, ph * .62, 48), skirt: cyl(b * .485, b * .47, ph * .5, 48, true), ring: new T.TorusGeometry(b * .488, b * .011, 6, 56), wrist: cyl(b * .11, b * .11, b * .8, 20),
      liner: cyl(b * .515, b * .515, c.stroke / 100 + ph + .12, 48, true), lip: new T.TorusGeometry(b * .53, b * .022, 8, 56), gas: cyl(b * .48, b * .48, 1, 40), big: new T.TorusGeometry(b * .25, b * .072, 10, 32), small: new T.TorusGeometry(b * .15, b * .05, 10, 28),
      stem: cyl(b * .022, b * .022, b * .8, 10), disc: cyl(b * (four ? .1 : .13), b * (four ? .19 : .24), b * .05, 30), plug: cyl(b * .05, b * .035, b * .5, 14), porcelain: cyl(b * .042, b * .055, b * .3, 14), spring: null };
    { const pts = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2 * 4.5; pts.push(new T.Vector3(Math.cos(a) * b * .085, i / 90 * b * .26, Math.sin(a) * b * .085)); } G.spring = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 90, b * .012, 5); }
    const rs = new T.Shape(); rs.moveTo(-b * .13, .2 * b); rs.lineTo(-b * .075, l - .12 * b); rs.lineTo(b * .075, l - .12 * b); rs.lineTo(b * .13, .2 * b); G.rod = new T.ExtrudeGeometry(rs, { depth: b * .13, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 1 });
    G.lobe = new T.ExtrudeGeometry(lobeShape(b * .1, b * .085), { depth: b * .12, bevelEnabled: false });
    const lean = (four ? 13 : 9) * D, out = []; const exSide = k => vee ? (k.b ? 1 : -1) : -1;
    const W = (k, x, y, z) => { const a = k.bank * D; return new T.Vector3(x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a), z); };
    c.cyl.forEach((k, i) => {
      const g = new T.Group(), z = zOf(i), sx = exSide(k); g.rotation.z = -k.bank * D; g.position.z = z; root.add(g); const mesh = (geo, ma, p) => { const o = new T.Mesh(geo, ma); (p || g).add(o); return o; };
      const lin = mesh(G.liner, M.glass); lin.position.y = deck - (c.stroke / 100 + ph + .12) / 2; lin.renderOrder = 3;
      for (const y of [deck, deck - c.stroke / 100 - ph - .12]) { const t = mesh(G.lip, M.steel); t.rotation.x = Math.PI / 2; t.position.y = y; }
      const pi = new T.Group(); g.add(pi); const cw = mesh(G.piston, M.alu, pi); cw.position.y = comp - ph * .31; const sk = mesh(G.skirt, M.alu, pi); sk.position.y = comp - ph * .86;
      for (const q of [.1, .22, .36]) { const t = mesh(G.ring, M.dark, pi); t.rotation.x = Math.PI / 2; t.position.y = comp - ph * q; } const wr = mesh(G.wrist, M.pin, pi); wr.rotation.x = Math.PI / 2;
      const rod = new T.Group(); g.add(rod); const bd = mesh(G.rod, M.dark, rod); bd.position.z = -b * .065; mesh(G.big, M.steel, rod); const sm = mesh(G.small, M.steel, rod); sm.position.y = l;
      const gm = flat({ color: 0x88bbff, transparent: true, opacity: .2, depthWrite: false }), gas = mesh(G.gas, gm); gas.renderOrder = 2;
      const va = [], cams = [];
      for (const [sd, kind] of [[-sx, 'i'], [sx, 'e']]) {
        for (const oz of four ? [-1, 1] : [0]) { const v = new T.Group(); v.position.set(sd * b * (four ? .21 : .22), deck + .015, oz * b * .2); v.rotation.z = -sd * lean; g.add(v);
          const mv = new T.Group(); v.add(mv); const d = mesh(G.disc, kind === 'i' ? M.steel : M.dark, mv); d.position.y = .02; const st = mesh(G.stem, M.pin, mv); st.position.y = b * .42; const sp = mesh(G.spring, M.steel, v); sp.position.y = b * .52; va.push({ mv, sp, kind }); }
        const cx = sd * (b * (four ? .21 : .22) + Math.sin(lean) * b * .95), cy = deck + b * .97; const lb = mesh(G.lobe, kind === 'i' ? M.brass : M.cam); lb.position.set(cx, cy, -b * .06); cams.push({ lb, kind, dir: sd }); out.push([k.b, cx, cy, k.bank]);
      }
      const pl = mesh(G.plug, M.steel); pl.position.set(0, deck + b * .22, four ? 0 : b * .3); const po = mesh(G.porcelain, mat(0xffffff, 0, .35)); po.position.set(0, deck + b * .58, four ? 0 : b * .3);
      /* intake trumpet */
      const L = b * Math.min(1.25, Math.max(.3, c.runner / 340)), a0 = W(k, -sx * b * .42, deck + b * .28, z), dirIn = vee ? new T.Vector3(c.layout === 'H' ? -sx * -.1 : (k.b ? -.12 : .12), 1, 0) : new T.Vector3(.75, .75, 0); dirIn.normalize();
      const a1 = W(k, -sx * b * .85, deck + b * .5, z), a2 = a1.clone().addScaledVector(dirIn, L), tr = new T.CatmullRomCurve3([a0, a1, a1.clone().addScaledVector(dirIn, L * .45), a2]), rr = b * .17;
      root.add(new T.Mesh(new T.TubeGeometry(tr, 28, rr, 18), M.intake)); const horn = new T.Mesh(cyl(rr * 1.7, rr, rr * 1.1, 26, true), solid({ color: 0xb9bec5, metalness: .9, roughness: .3, side: T.DoubleSide })); horn.position.copy(a2); horn.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), tr.getTangent(1)); root.add(horn);
      cr['c' + i] = { g, pi, rod, gas, gm, va, cams, z, k, top: W(k, 0, deck + b * 1.42, z), sx };
    });
    /* camshafts */
    const seen = {}; for (const [bk, cx, cy, bank] of out) { const q = bk + '|' + cx.toFixed(2); if (seen[q]) continue; seen[q] = 1; const h = new T.Group(); h.rotation.z = -bank * D; const s = new T.Mesh(cyl(b * .055, b * .055, len + .1, 16), M.pin); s.rotation.x = Math.PI / 2; s.position.set(cx, cy, 0); h.add(s); root.add(h); }
    /* head castings */
    for (const bk of vee ? [0, 1] : [0]) { const k = c.cyl.find(q => !vee || q.b === bk); if (!k) continue; const h = new T.Group(); h.rotation.z = -k.bank * D; const q = new T.Mesh(new T.BoxGeometry(b * 1.16, b * .5, len), M.head); q.position.y = deck + b * .27; q.renderOrder = 4; h.add(q); root.add(h); }
    /* exhaust: primaries fall to a collector per group, then muffler and tail */
    const grp = Core.groups(c), ng = Math.max(...grp) + 1;
    for (let j = 0; j < ng; j++) {
      const me = c.cyl.map((k, i) => i).filter(i => grp[i] === j), k0 = c.cyl[me[0]], sx = exSide(k0), base = W(k0, sx * b * 1.5, deck * .5, 0), cx = vee ? base.x + sx * .15 : -b * 1.55, cy = c.layout === 'H' ? -b * 1.15 : Math.max(-.2, base.y * .35), cz = vee ? -len / 2 - .55 : (ng > 1 ? (j ? -len / 2 - .55 : -.2) : -len / 2 - .55), pr = b * .135;
      me.forEach((i, q) => { const u = cr['c' + i], e0 = W(u.k, sx * b * .42, deck + b * .28, u.z), e1 = W(u.k, sx * b * .95, deck + b * .12, u.z), an = q / me.length * 6.283, C = new T.Vector3(cx + Math.cos(an) * pr * 1.1, cy + Math.sin(an) * pr * 1.1, cz);
        const e2 = new T.Vector3(C.x * .85 + e1.x * .15, (C.y + e1.y) / 2, u.z - .12), e3 = new T.Vector3(C.x, C.y, Math.max(cz + .35, (u.z + cz) / 2));
        root.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([e0, e1, e2, e3, C]), 46, pr, 14), M.pipe)); });
      const pipe = (z1, z2, ra, rb) => { const q = new T.Mesh(cyl(rb, ra, z1 - z2, 30), M.pipe); q.userData.skip = 1; q.rotation.x = -Math.PI / 2; q.position.set(cx, cy, (z1 + z2) / 2); root.add(q); };
      const mr = b * (.24 + .3 * Math.sqrt(c.muffler)); pipe(cz + .04, cz - .4, pr * 2.3, b * .2); pipe(cz - .4, cz - .8, b * .2, b * .2); pipe(cz - .8, cz - 2.1, mr, mr); pipe(cz - 2.1, cz - 2.7, b * .2, b * .2);
    }
    setLabels(n); parts = cr; cr.crank = crank; cr.n = n; fit(cr, -(r * 1.35 + b * .62), vee ? .84 : .9);
    az = vee ? 34 : 56; el = c.layout === 'H' ? 32 : 15;
  }

  /* Fast motion. A screen shows some 60 pictures a second, a crank at 6000 rpm turns 100 times in that second: single pictures would jump about and even seem to run backwards.
     So the picture is exposed like film, over the whole angle turned since the last one: several positions within that angle are drawn and added up, and a little of the last picture stays. */
  let acc = null, shot = null, budget = 6, beat = 16, seen = 0, trail = false;
  const add = (t, k) => sheet(() => t.sample(screenUV).mul(k), { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor }), one = drawn(), all = drawn(), part = uniform(1), stays = uniform(0), more = add(one, part), whole = add(all, uniform(1)), fade = sheet(() => vec4(0, 0, 0, stays), { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcAlphaFactor });
  const lay = (q, to) => { renderer.setRenderTarget(to); q.render(renderer); };
  function film() {
    const W = canvas.width, H = canvas.height; if (acc && acc.width === W && acc.height === H) return; if (acc) { acc.dispose(); shot.dispose(); }
    acc = new T.RenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: false }); shot = new T.RenderTarget(W, H, { samples: 4 }); one.value = shot.texture; all.value = acc.texture; trail = false;
  }
  const take = () => { renderer.setRenderTarget(shot); renderer.clear(); renderer.render(scene, cam); }, show = q => { renderer.setRenderTarget(null); renderer.autoClear = true; q.render(renderer); renderer.autoClear = false; };      // not renderer.clear(): without a target, on WebGL 2, it wipes the picture drawn last (three.js 0.188)

  /* a slow phone gets fewer positions, not fewer pictures. now: when a picture was finished; WebGPU has to be asked for that */
  const queue = renderer.backend.isWebGPUBackend === true && renderer.backend.device.queue;
  function kept(now) { const gap = now - seen; seen = now; if (gap < 200) beat += (gap - beat) * .08; if (beat > 24 && budget > 2) { budget--; beat = 16; } }

  const v3 = new T.Vector3();
  let glow = 0;
  function pose(phi, core) {
    const { deck, b, r, l } = parts, ez = 1.25; if (parts.rot) return frameRotary(phi, core); parts.crank.rotation.z = -phi * D;
    for (let i = 0; i < parts.n; i++) {
      const u = parts['c' + i], th = (((phi + core.off[i]) % 720) + 720) % 720, a = th * D, y = r * Math.cos(a) + Math.sqrt(l * l - (r * Math.sin(a)) ** 2), px = r * Math.sin(a), py = r * Math.cos(a);
      u.pi.position.y = y; u.rod.position.set(px, py, 0); u.rod.rotation.z = Math.atan2(px, y - py);
      const crown = y + b * .34, hh = Math.max(.02, deck - crown); u.gas.scale.y = hh; u.gas.position.y = crown + hh / 2;
      const li = core.tLi[th | 0], le = core.tLe[th | 0], lf = cfg.lift / 100 * ez;
      for (const v of u.va) { const q = (v.kind === 'i' ? li : le) * lf; v.mv.position.y = -q; v.sp.scale.y = 1 - q / (b * .26) * .8; }
      for (const s of u.cams) s.lb.rotation.z = Math.PI - (th - (s.kind === 'i' ? 360 + cfg.inC : 360 - cfg.exC)) / 2 * D;
      tint(u.gm, th, labels[i]);
    }
  }
  /* span: degrees turned since the last picture; rate: degrees a second */
  function frame(phi, core, heat, span = 0, rate = 0, side = 0) {
    if (!parts) return; const w = side || canvas.clientWidth, h = side || canvas.clientHeight; if (!w || !h) return;
    const pr = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    soft = Math.max(0, Math.min(.7, (rate - QUIET) / 4000 + .15 * (rate > QUIET))); const hide = parts.rot && rate > QUIET ? '0' : ''; if (labelBox.style.opacity !== hide) labelBox.style.opacity = hide;
    glow += (Math.max(0, Math.min(.5, heat * .5)) - glow) * .04; M.pipe.emissiveIntensity = glow;
    /* leave room for the labels on top and the animation controls below */
    const bxl = 10, bxr = 10, byt = h > 420 ? 34 : 22, byb = h > 420 ? 66 : 50, sw = (w - bxl - bxr) / w, sh = (h - byt - byb) / h, ty = Math.tan(14 * D) * sh, tx = Math.tan(14 * D) * cam.aspect * sw, A = az * D, E = el * D;
    const ca = Math.cos(A), sa = Math.sin(A), ce = Math.cos(E), se = Math.sin(E); R = 0; for (const c of parts.corners) { const zc = (c.x * sa + c.z * ca) * ce + c.y * se, xc = c.x * ca - c.z * sa, yc = c.y * ce - (c.x * sa + c.z * ca) * se; R = Math.max(R, zc + Math.abs(xc) / tx, zc + Math.abs(yc) / ty); }
    cam.position.set(target.x + R * ce * sa, target.y + R * se, target.z + R * ce * ca); cam.lookAt(target);
    cam.setViewOffset(w, h, (bxr - bxl) / 2, (byb - byt) / 2, w, h);
    film(); if (span < 10) { trail = false; pose(phi, core); take(); part.value = 1; show(more); }
    else {
            const n = Math.max(2, Math.min(budget, Math.ceil(span / 8))), stay = trail && !drag ? Math.min(.6, span / 200) : 0;
      if (!trail) { renderer.setRenderTarget(acc); renderer.clear(); } stays.value = stay; lay(fade, acc); part.value = (1 - stay) / n;
      for (let i = 0; i < n; i++) { pose(phi - span * (i + Math.random()) / n, core); take(); lay(more, acc); } show(whole); trail = true; if (queue) queue.onSubmittedWorkDone().then(() => kept(performance.now()), () => { }); else kept(performance.now());
    }
    for (let i = 0; i < parts.n; i++) { v3.copy(parts['c' + i].top).project(cam); labels[i].style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(1)}px,${((1 - v3.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`; }
  }
  let drag = null; canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, az, el]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; az = drag[2] - (e.clientX - drag[0]) * .4; el = Math.max(-12, Math.min(80, drag[3] + (e.clientY - drag[1]) * .3)); });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => drag = null);
  return { build, frame, moving: () => !!drag, positions: () => budget,
    /* behind the start screen, while the canvas has no size yet: small pictures at rest and in fast motion, so that every shader is there when the page is opened */
    async warm(phi, core) { if (canvas.clientWidth) return; const mine = root, all = () => { for (const [span, rate] of [[0, 0], [90, 5400], [90, 5400]]) frame(phi, core, 0, span, rate, 64); }; await early.all(all, () => root === mine && !canvas.clientWidth); if (!canvas.clientWidth) all(); } };
}
