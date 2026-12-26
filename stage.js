/* The cutaway engine. One unit = 100 mm. The crank axis is z, "up" is y.
   A pin at angle a sits at (sin a, cos a), so angles grow clockwise seen from the front. */
function createStage(canvas, labelBox) {
  if (typeof THREE === 'undefined') return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return null; }
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 200), D = Math.PI / 180;

  /* studio light: a few bright panels baked into a reflection map */
  { const env = new THREE.Scene(); env.background = new THREE.Color(0x202226);
    const panel = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panel(1, 9, 2, 9, 4, 0xffffff); panel(9, 3, 4, 2, 9, 0xfffaf2); panel(-9, 2, 5, 1.6, 9, 0xe4ecf4); panel(0, -8, 0, 14, 14, 0x24100f); panel(0, 3, -10, 14, 2, 0xb8bcc2); panel(3, 1, 10, 1.4, 7, 0xaeb2b8);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .03).texture; pm.dispose(); }
  const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(5, 9, 7); scene.add(sun);

  const mat = (c, m, r, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, metalness: m, roughness: r }, o));
  const M = { steel: mat(0x9ea3aa, .95, .3), dark: mat(0x3c3f45, .8, .45), alu: mat(0xd3d6da, .85, .34), pin: mat(0xe6e9ee, 1, .16), brass: mat(0xd9b25a, .9, .3), cam: mat(0x74787f, .9, .3),
    glass: mat(0xffffff, 0, .08, { transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false }),
    head: mat(0xdfe2e5, .6, .4, { transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }), pipe: mat(0xa79a90, .95, .3, { emissive: 0xff4a00, emissiveIntensity: 0 }), intake: mat(0xb9bec5, .9, .3) };
  const cyl = (r1, r2, h, s = 32, open) => new THREE.CylinderGeometry(r1, r2, h, s, 1, !!open);
  let root = null, parts = null, cfg = null, az = 38, el = 17, R = 12, target = new THREE.Vector3(), labels = [], egt = 300;

  function degreeWheel(r) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#fbfaf7'; g.beginPath(); g.arc(256, 256, 256, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#1a1a1a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 38px "Barlow Semi Condensed",Arial,sans-serif';
    for (let a = 0; a < 360; a += 5) { const s = Math.sin(a * D), k = -Math.cos(a * D), L = a % 30 ? (a % 10 ? 14 : 22) : 34; g.lineWidth = a % 30 ? 3 : 6; g.beginPath(); g.moveTo(256 + s * 250, 256 + k * 250); g.lineTo(256 + s * (250 - L), 256 + k * (250 - L)); g.stroke(); }
    for (let a = 0; a < 360; a += 30) { g.save(); g.translate(256 + Math.sin(a * D) * 188, 256 - Math.cos(a * D) * 188); g.rotate(a * D); g.fillStyle = a ? '#1a1a1a' : '#c4161c'; g.fillText(a, 0, 0); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    const w = new THREE.Group(), face = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshStandardMaterial({ map: t, roughness: .55, metalness: 0 })), back = new THREE.Mesh(cyl(r, r, .05, 64), M.alu);
    back.rotation.x = Math.PI / 2; back.position.z = -.03; const nut = new THREE.Mesh(cyl(r * .16, r * .16, .16, 6), M.dark); nut.rotation.x = Math.PI / 2; nut.position.z = .06; w.add(face, back, nut); return w;
  }
  function webShape(r, b) {           // crank web with its counterweight on the far side from the pin
    const s = new THREE.Shape(), p = b * .26, q = Math.max(r * 1.25, b * .5);
    s.moveTo(-p, r); s.absarc(0, r, p, Math.PI, 0, true); s.lineTo(b * .3, 0); s.lineTo(q * .92, -q * .32); s.absarc(0, 0, q, -20 * D, -160 * D, true); s.lineTo(-b * .3, 0); s.lineTo(-p, r); return s;
  }
  function lobeShape(rb, lf) { const s = new THREE.Shape(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 2 * Math.PI, d = Math.abs(a > Math.PI ? a - 2 * Math.PI : a) / (62 * D), rr = rb + (d < 1 ? lf * Math.pow(1 - d ** 2.2, 1.6) : 0); s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * rr, Math.cos(a) * rr); } return s; }

  function build(c) {
    cfg = c; if (root) { scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    root = new THREE.Group(); scene.add(root);
    const b = c.bore / 100, r = c.stroke / 200, l = c.rod / 100, n = c.cyl.length, vee = c.layout !== 'I', pitch = b * 1.24 + (vee ? .12 : 0);
    const cnt = [0, 0], idx = c.cyl.map(k => cnt[vee ? k.b : 0]++), m = Math.max(...cnt), len = m * pitch, z0 = (m - 1) / 2 * pitch, ro = vee ? b * .15 : 0;
    const comp = b * .34, deck = l + r + comp, cr = { deck, b, r, l };
    const crank = new THREE.Group(); root.add(crank);
    const web = new THREE.ExtrudeGeometry(webShape(r, b), { depth: b * .13, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 });
    const addWeb = (z, a) => { const w = new THREE.Mesh(web, M.steel); w.rotation.z = -a * D; w.position.z = z - b * .065; crank.add(w); };
    const addPin = (z, a, h) => { const p = new THREE.Mesh(cyl(b * .2, b * .2, h, 28), M.pin); p.rotation.x = Math.PI / 2; p.position.set(r * Math.sin(a * D), r * Math.cos(a * D), z); crank.add(p); };
    const zOf = i => z0 - idx[i] * pitch + (vee ? (c.cyl[i].b ? -ro : ro) : 0);
    for (let j = 0; j < m; j++) {
      const z = z0 - j * pitch, on = c.cyl.map((k, i) => i).filter(i => idx[i] === j), w = vee ? b * .37 : b * .25;
      if (!on.length) continue; const A = c.cyl[on[0]].pin, B = c.cyl[on[on.length - 1]].pin, fa = c.cyl[on[0]].b === 0 ? A : B, ba = fa === A ? B : A;
      addWeb(z + w, fa); addWeb(z - w, ba); for (const i of on) addPin(zOf(i), c.cyl[i].pin, vee ? b * .36 : b * .4); if (vee && on.length > 1 && fa !== ba) { addWeb(z, fa); addWeb(z, ba); }
    }
    for (let j = 0; j <= m; j++) { const J = new THREE.Mesh(cyl(b * .27, b * .27, pitch * .5, 30), M.pin); J.rotation.x = Math.PI / 2; J.position.z = z0 + pitch / 2 - j * pitch; crank.add(J); }
    const nose = new THREE.Mesh(cyl(b * .17, b * .17, .7, 24), M.dark); nose.rotation.x = Math.PI / 2; nose.position.z = len / 2 + .3; crank.add(nose);
    const wheel = degreeWheel(Math.max(.62, r + b * .42)); wheel.position.z = len / 2 + .62; crank.add(wheel);
    const fly = new THREE.Mesh(cyl(r * 1.35 + b * .62, r * 1.35 + b * .62, .16, 72), M.dark), ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.35 + b * .62, .035, 6, 90), M.steel); fly.rotation.x = Math.PI / 2; fly.position.z = ring.position.z = -len / 2 - .42; crank.add(fly, ring);
    const ptr = new THREE.Mesh(new THREE.ConeGeometry(.07, .24, 4), new THREE.MeshBasicMaterial({ color: 0xffd400 })); ptr.position.set(0, Math.max(.62, r + b * .42) + .15, len / 2 + .66); ptr.rotation.z = Math.PI; root.add(ptr);

    /* one set of shared shapes, one assembly per cylinder */
    const four = c.valves === 4, ph = b * .52, gx = four ? 1 : 0;
    const G = { piston: cyl(b * .488, b * .488, ph * .62, 48), skirt: cyl(b * .485, b * .47, ph * .5, 48, true), ring: new THREE.TorusGeometry(b * .488, b * .011, 6, 56), wrist: cyl(b * .11, b * .11, b * .8, 20),
      liner: cyl(b * .515, b * .515, c.stroke / 100 + ph + .12, 48, true), lip: new THREE.TorusGeometry(b * .53, b * .022, 8, 56), gas: cyl(b * .48, b * .48, 1, 40), big: new THREE.TorusGeometry(b * .25, b * .072, 10, 32), small: new THREE.TorusGeometry(b * .15, b * .05, 10, 28),
      stem: cyl(b * .022, b * .022, b * .8, 10), disc: cyl(b * (four ? .1 : .13), b * (four ? .19 : .24), b * .05, 30), plug: cyl(b * .05, b * .035, b * .5, 14), porcelain: cyl(b * .042, b * .055, b * .3, 14), spring: null };
    { const pts = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2 * 4.5; pts.push(new THREE.Vector3(Math.cos(a) * b * .085, i / 90 * b * .26, Math.sin(a) * b * .085)); } G.spring = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, b * .012, 5); }
    const rs = new THREE.Shape(); rs.moveTo(-b * .13, .2 * b); rs.lineTo(-b * .075, l - .12 * b); rs.lineTo(b * .075, l - .12 * b); rs.lineTo(b * .13, .2 * b); G.rod = new THREE.ExtrudeGeometry(rs, { depth: b * .13, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 1 });
    G.lobe = new THREE.ExtrudeGeometry(lobeShape(b * .1, b * .085), { depth: b * .12, bevelEnabled: false });
    const lean = (four ? 13 : 9) * D, out = []; const exSide = k => vee ? (k.b ? 1 : -1) : -1;
    const W = (k, x, y, z) => { const a = k.bank * D; return new THREE.Vector3(x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a), z); };
    c.cyl.forEach((k, i) => {
      const g = new THREE.Group(), z = zOf(i), sx = exSide(k); g.rotation.z = -k.bank * D; g.position.z = z; root.add(g); const mesh = (geo, ma, p) => { const o = new THREE.Mesh(geo, ma); (p || g).add(o); return o; };
      const lin = mesh(G.liner, M.glass); lin.position.y = deck - (c.stroke / 100 + ph + .12) / 2; lin.renderOrder = 3;
      for (const y of [deck, deck - c.stroke / 100 - ph - .12]) { const t = mesh(G.lip, M.steel); t.rotation.x = Math.PI / 2; t.position.y = y; }
      const pi = new THREE.Group(); g.add(pi); const cw = mesh(G.piston, M.alu, pi); cw.position.y = comp - ph * .31; const sk = mesh(G.skirt, M.alu, pi); sk.position.y = comp - ph * .86;
      for (const q of [.1, .22, .36]) { const t = mesh(G.ring, M.dark, pi); t.rotation.x = Math.PI / 2; t.position.y = comp - ph * q; } const wr = mesh(G.wrist, M.pin, pi); wr.rotation.x = Math.PI / 2;
      const rod = new THREE.Group(); g.add(rod); const bd = mesh(G.rod, M.dark, rod); bd.position.z = -b * .065; mesh(G.big, M.steel, rod); const sm = mesh(G.small, M.steel, rod); sm.position.y = l;
      const gm = new THREE.MeshBasicMaterial({ color: 0x88bbff, transparent: true, opacity: .2, depthWrite: false }), gas = mesh(G.gas, gm); gas.renderOrder = 2;
      const va = [], cams = [];
      for (const [sd, kind] of [[-sx, 'i'], [sx, 'e']]) {
        for (const oz of four ? [-1, 1] : [0]) { const v = new THREE.Group(); v.position.set(sd * b * (four ? .21 : .22), deck + .015, oz * b * .2); v.rotation.z = -sd * lean; g.add(v);
          const mv = new THREE.Group(); v.add(mv); const d = mesh(G.disc, kind === 'i' ? M.steel : M.dark, mv); d.position.y = .02; const st = mesh(G.stem, M.pin, mv); st.position.y = b * .42; const sp = mesh(G.spring, M.steel, v); sp.position.y = b * .52; va.push({ mv, sp, kind }); }
        const cx = sd * (b * (four ? .21 : .22) + Math.sin(lean) * b * .95), cy = deck + b * .97; const lb = mesh(G.lobe, kind === 'i' ? M.brass : M.cam); lb.position.set(cx, cy, -b * .06); cams.push({ lb, kind, dir: sd }); out.push([k.b, cx, cy, k.bank]);
      }
      const pl = mesh(G.plug, M.steel); pl.position.set(0, deck + b * .22, four ? 0 : b * .3); const po = mesh(G.porcelain, mat(0xffffff, 0, .35)); po.position.set(0, deck + b * .58, four ? 0 : b * .3);
      /* intake trumpet */
      const L = b * Math.min(1.25, Math.max(.3, c.runner / 340)), a0 = W(k, -sx * b * .42, deck + b * .28, z), dirIn = vee ? new THREE.Vector3(c.layout === 'H' ? -sx * -.1 : (k.b ? -.12 : .12), 1, 0) : new THREE.Vector3(.75, .75, 0); dirIn.normalize();
      const a1 = W(k, -sx * b * .85, deck + b * .5, z), a2 = a1.clone().addScaledVector(dirIn, L), tr = new THREE.CatmullRomCurve3([a0, a1, a1.clone().addScaledVector(dirIn, L * .45), a2]), rr = b * .17;
      root.add(new THREE.Mesh(new THREE.TubeGeometry(tr, 28, rr, 18), M.intake)); const horn = new THREE.Mesh(cyl(rr * 1.7, rr, rr * 1.1, 26, true), new THREE.MeshStandardMaterial({ color: 0xb9bec5, metalness: .9, roughness: .3, side: THREE.DoubleSide })); horn.position.copy(a2); horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tr.getTangent(1)); root.add(horn);
      cr['c' + i] = { g, pi, rod, gas, gm, va, cams, z, k, top: W(k, 0, deck + b * 1.42, z), sx };
    });
    /* camshafts */
    const seen = {}; for (const [bk, cx, cy, bank] of out) { const q = bk + '|' + cx.toFixed(2); if (seen[q]) continue; seen[q] = 1; const h = new THREE.Group(); h.rotation.z = -bank * D; const s = new THREE.Mesh(cyl(b * .055, b * .055, len + .1, 16), M.pin); s.rotation.x = Math.PI / 2; s.position.set(cx, cy, 0); h.add(s); root.add(h); }
    /* head castings */
    for (const bk of vee ? [0, 1] : [0]) { const k = c.cyl.find(q => !vee || q.b === bk); if (!k) continue; const h = new THREE.Group(); h.rotation.z = -k.bank * D; const q = new THREE.Mesh(new THREE.BoxGeometry(b * 1.16, b * .5, len), M.head); q.position.y = deck + b * .27; q.renderOrder = 4; h.add(q); root.add(h); }
    /* exhaust: primaries fall to a collector per group, then muffler and tail */
    const grp = Core.groups(c), ng = Math.max(...grp) + 1;
    for (let j = 0; j < ng; j++) {
      const me = c.cyl.map((k, i) => i).filter(i => grp[i] === j), k0 = c.cyl[me[0]], sx = exSide(k0), base = W(k0, sx * b * 1.5, deck * .5, 0), cx = vee ? base.x + sx * .15 : -b * 1.55, cy = c.layout === 'H' ? -b * 1.15 : Math.max(-.2, base.y * .35), cz = vee ? -len / 2 - .55 : (ng > 1 ? (j ? -len / 2 - .55 : -.2) : -len / 2 - .55), pr = b * .135;
      me.forEach((i, q) => { const u = cr['c' + i], e0 = W(u.k, sx * b * .42, deck + b * .28, u.z), e1 = W(u.k, sx * b * .95, deck + b * .12, u.z), an = q / me.length * 6.283, C = new THREE.Vector3(cx + Math.cos(an) * pr * 1.1, cy + Math.sin(an) * pr * 1.1, cz);
        const e2 = new THREE.Vector3(C.x * .85 + e1.x * .15, (C.y + e1.y) / 2, u.z - .12), e3 = new THREE.Vector3(C.x, C.y, Math.max(cz + .35, (u.z + cz) / 2));
        root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([e0, e1, e2, e3, C]), 46, pr, 14), M.pipe)); });
      const pipe = (z1, z2, ra, rb) => { const q = new THREE.Mesh(cyl(rb, ra, z1 - z2, 30), M.pipe); q.userData.skip = 1; q.rotation.x = -Math.PI / 2; q.position.set(cx, cy, (z1 + z2) / 2); root.add(q); };
      const mr = b * (.24 + .3 * Math.sqrt(c.muffler)); pipe(cz + .04, cz - .4, pr * 2.3, b * .2); pipe(cz - .4, cz - .8, b * .2, b * .2); pipe(cz - .8, cz - 2.1, mr, mr); pipe(cz - 2.1, cz - 2.7, b * .2, b * .2);
    }
    labels = c.cyl.map((_, i) => { const s = document.createElement('span'); s.textContent = i + 1; return s; }); labelBox.replaceChildren(...labels);
    parts = cr; cr.crank = crank; cr.n = n;
    /* frame everything but the tailpipes */
    root.updateMatrixWorld(true); const bx = new THREE.Box3(), t = new THREE.Box3(); root.traverse(o => { if (o.isMesh && !o.userData.skip) { o.geometry.computeBoundingBox(); t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bx.union(t); } });
    bx.min.y = Math.max(bx.min.y, -(r * 1.35 + b * .62)); bx.getCenter(target); cr.corners = []; for (let q = 0; q < 8; q++) cr.corners.push(new THREE.Vector3(q & 1 ? bx.max.x : bx.min.x, q & 2 ? bx.max.y : bx.min.y, q & 4 ? bx.max.z : bx.min.z).sub(target).multiplyScalar(vee ? .84 : .9));
    az = vee ? 34 : 56; el = c.layout === 'H' ? 32 : 15;
  }

  const v3 = new THREE.Vector3(), cA = new THREE.Color(), cB = new THREE.Color();
  let glow = 0;
  function frame(phi, core, heat) {
    if (!parts) return; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const pr = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const { deck, b, r, l } = parts, ez = 1.25; parts.crank.rotation.z = -phi * D;
    for (let i = 0; i < parts.n; i++) {
      const u = parts['c' + i], th = (((phi + core.off[i]) % 720) + 720) % 720, a = th * D, y = r * Math.cos(a) + Math.sqrt(l * l - (r * Math.sin(a)) ** 2), px = r * Math.sin(a), py = r * Math.cos(a);
      u.pi.position.y = y; u.rod.position.set(px, py, 0); u.rod.rotation.z = Math.atan2(px, y - py);
      const crown = y + b * .34, hh = Math.max(.02, deck - crown); u.gas.scale.y = hh; u.gas.position.y = crown + hh / 2;
      const li = core.tLi[th | 0], le = core.tLe[th | 0], lf = cfg.lift / 100 * ez;
      for (const v of u.va) { const q = (v.kind === 'i' ? li : le) * lf; v.mv.position.y = -q; v.sp.scale.y = 1 - q / (b * .26) * .8; }
      for (const s of u.cams) s.lb.rotation.z = Math.PI - (th - (s.kind === 'i' ? 360 + cfg.inC : 360 - cfg.exC)) / 2 * D;
      /* gas colour tells the stroke: intake pale blue, compression deeper, burn yellow to orange, exhaust smoke */
      let op, st; if (th < 180) { const f = th < 12 ? th / 12 : Math.max(0, 1 - (th - 12) / 150); cA.set(0xffe27a); cB.set(0xff5a12); u.gm.color.copy(cB).lerp(cA, f * f); op = .28 + .68 * f; st = '爆'; }
      else if (th < 360) { u.gm.color.set(0x7b7470); op = .42; st = '排'; } else if (th < 540) { u.gm.color.set(0xa8d4ff); op = .22; st = '進'; } else { const f = (th - 540) / 180; u.gm.color.set(0x7db4ff); op = .22 + .4 * f * f; st = '壓'; if (th > 700) { u.gm.color.set(0xffe9a0); op = .9; } }
      u.gm.opacity = op; if (labels[i].dataset.s !== st) labels[i].dataset.s = st;
    }
    glow += (Math.max(0, Math.min(.5, heat * .5)) - glow) * .04; M.pipe.emissiveIntensity = glow;
    /* keep clear of the title, the tachometer and the controls */
    const wide = w > 760, tall = w <= 600, bxl = wide ? Math.min(210, w * .15) : 6, bxr = wide ? 30 : 6, byt = wide ? 62 : tall ? 196 : 150, byb = wide ? 6 : tall ? 172 : 96, sw = (w - bxl - bxr) / w, sh = (h - byt - byb) / h, ty = Math.tan(14 * D) * sh, tx = Math.tan(14 * D) * cam.aspect * sw, A = az * D, E = el * D;
    const ca = Math.cos(A), sa = Math.sin(A), ce = Math.cos(E), se = Math.sin(E); R = 0; for (const c of parts.corners) { const zc = (c.x * sa + c.z * ca) * ce + c.y * se, xc = c.x * ca - c.z * sa, yc = c.y * ce - (c.x * sa + c.z * ca) * se; R = Math.max(R, zc + Math.abs(xc) / tx, zc + Math.abs(yc) / ty); }
    cam.position.set(target.x + R * ce * sa, target.y + R * se, target.z + R * ce * ca); cam.lookAt(target);
    cam.setViewOffset(w, h, (bxr - bxl) / 2, (byb - byt) / 2, w, h); renderer.render(scene, cam);
    for (let i = 0; i < parts.n; i++) { v3.copy(parts['c' + i].top).project(cam); labels[i].style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(1)}px,${((1 - v3.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`; }
  }
  let drag = null; canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, az, el]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; az = drag[2] - (e.clientX - drag[0]) * .4; el = Math.max(-12, Math.min(80, drag[3] + (e.clientY - drag[1]) * .3)); });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => drag = null);
  return { build, frame };
}
