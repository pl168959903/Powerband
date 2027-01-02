/* Engine physics core.
   One self-contained function, so the same source runs in three places:
   the page (silent mode), an AudioWorklet (live sound) and a Worker (dyno curves).
   Units are SI inside: Pa, m3, kg, K, rad/s. Angles in the cycle are degrees, 0 = firing TDC. */
export default function EngineCore() {
  const RG = 287, P0 = 101325, PI = Math.PI, R2D = 180 / PI;
  const NT = 1440;              // table resolution: 0.5 degree over a 720 degree cycle
  const CL = 1024, GL = 4096;   // delay line lengths (per cylinder / per exhaust bank)
  const LHV = 44e6, AFR = 14.7;
  const LOOP = 300, C0 = 343;   // roadside listening: the road closes on itself every 2 x LOOP metres; speed of sound in air
  const GRAVEL = .12, HOLE = 2;   // how loud loose stones and a hole are, next to the other sounds of the tyres
  const DRIVER = 75, ETA = .92, ETA_BELT = .82, GRIP = .85;   // kg on board, driveline efficiency, tyre grip in g unless the car sets its own

  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const tipSpeed = b => Math.sqrt((Math.pow(1 + Math.max(0, b), .286) - 1) * 1005 * 298 / .42);   // m/s at the rim of a compressor wheel giving b bar of boost; wheels with swept-back blades turn about .42 of (rim speed)² into pressure

  /* cylinder angle offset: theta = crank + pin - bank + 360*k */
  const cylOffset = c => (((c.pin - c.bank + 360 * c.k) % 720) + 720) % 720;
  /* crank angle (0-720) at which each cylinder fires */
  const fireAngles = cfg => cfg.cyl.map(c => (720 - cylOffset(c)) % 720);

  /* Rotary engine: cfg.rotors rotors, each with three faces. Every face is one chamber going through the four strokes, but the cycle
     takes three turns of the eccentric shaft instead of two. The chambers are therefore listed in cfg.cyl like cylinders, and all
     angles of the cycle (0-720) run at 2/3 of the shaft speed. Speed and torque are always those of the shaft. */
  const ROT = 2 / 3, PHASE = [[0], [0, 180], [0, 120, 240], [0, 90, 270, 180]];
  const chambers = n => PHASE[n - 1].flatMap(p => [0, 240, 480].map(f => { const d = (f + p * ROT) % 720; return { b: 0, bank: 0, pin: +(d % 360).toFixed(4), k: d >= 360 ? 1 : 0 }; }));
  /* distance from the middle of a rotor to its flank, d degrees away from the middle of that flank */
  const flank = (R, e, d) => { const m = R - 2 * e, s = m - R / 2, c = R * .8660254, q = (c * c + s * s) / (2 * s), y = m - q, a = d / R2D; return y * Math.cos(a) + Math.sqrt(q * q - (y * Math.sin(a)) ** 2); };
  /* swept volume of one chamber, cc */
  const swept = cfg => cfg.rotors ? 3 * Math.sqrt(3) * cfg.ecc * cfg.rr * cfg.wid / 1e3 : PI / 4 * cfg.bore ** 2 * cfg.stroke / 1e3;

  /* which exhaust collector a cylinder feeds */
  function groups(cfg) {
    const n = cfg.cyl.length;
    if (cfg.rotors) return cfg.cyl.map(() => 0);
    if (cfg.layout === 'I') return cfg.cyl.map((c, i) => n >= 6 && i >= n / 2 ? 1 : 0);
    return cfg.cyl.map(c => c.b);
  }

  class Sim {
    constructor(fs, cfg) {
      this.fs = fs; this.cfg = null;
      this._sA = new Float64Array(2); this._ex = new Float64Array(16); this._fo = new Float64Array(2); this._hb = new Float64Array(2); this._end = new Float64Array(2); this.pj0 = 0; this.pj1 = 0;
      this.phi = 0; this.w = 95; this.wi = 0; this.rs = 12345;
      this.fixed = false;       // hold crank speed exactly (steady-state dyno points)
      this.ctl = { thr: 0, ign: 1, start: 0, mode: 'free', target: 3000, loadT: 50, grade: 0, gear: 0, brake: 0, auto: 0,
                   vEx: 1, vIn: .5, vMech: .35, vAir: .5, vary: 1, rasp: .8, pops: .4, vol: .7, vTur: 1, bov: 1, vRoll: 1, dyn: 1, bark: 1, vSt: 1, popV: 1, loose: 0, hitF: 0, hitR: 0 };
      this.gear = 0; this.reqGear = 0; this.shiftT = 0; this.clutch = 1; this.v = 0; this.shiftUp = false;
      this.az = this.rz = 1; this.thr = 0; this.idleI = 1; this.idleA = 1; this.trim = 0; this.thrA = 0; this.dN = 0; this.rN = 0; this.pb = 0; this.loadI = 0; this.Tload = 0; this.cut = false;
      this.ppl = P0 * .28; this.Tex = 800; this.t = 0; this.s = 0;
      this.nt = 0; this.pv = 0; this.sq = 0; this.st = 0; this.sa = 9; this.ks = 1; this.vo = 0; this.vent = 0; this.armed = false; this.tp = new Float64Array(3); this.bp = new Float64Array(10);
      this.sweepT = -1; this.avg = { tq: 0, ve: 0, map: P0 * .6, fuel: 0, pmax: 0, egt: 800, xr: 0 };
      this.acc = { W: 0, ang: 0, air: 0, fuel: 0, map: 0, n: 0, pmax: 0, eT: 0, eM: 0, xr: 0, load: 0 };
      this.cycles = 0; this.Tb = 0;
      this.trace = new Float32Array(720); this.pin = new Float32Array(720); this.pex = new Float32Array(720);
      this.env = .1; this.ease = 1; this.bt = 9; this.bw = this.late = this.show = this.bo = this.br = 0; this.hold = 0; this.lit = true; this.tq = 0; this.tqp = 1; this.sw = this.sv = this.mw = this.sL = this.sN = this.sK = 0; this.tS = this.sa1 = 9; this.sp = new Float64Array(24); this.up = 1;
      this.lastEnd = [0, 0]; this.lastIn = 0; this.inLP = 0; this.mlp = 0; this.mbp = 0;
      this.time0 = -1; this.t100 = 0;
      this.aud = false; this._sn = new Float64Array(2); this.wob = new Float64Array(2); this.tb = new Float64Array(2); this.dc = new Float64Array(8); this.lps = new Float64Array(4); this.tl = new Float64Array(8); this.rn = new Float64Array(8); this.gF = new Float64Array(9); this.gR = new Float64Array(9); this.gd = 4711; this.dice = 7; this.gT = 0; this.gW = 0; this.Fw = 0; this.popW = 0; this.popR = 0; this.popA = 0; this.glow = 0; this.left = 0; this.blip = 0; this.bang = 0;
      if (cfg) this.configure(cfg);
    }

    configure(cfg) {
      this.fresh = true;   // flow and cylinder pressure jump when the engine is changed: that jump is not a sound
      this.cfg = cfg = JSON.parse(JSON.stringify(cfg));   // own copy: the page edits its object in place
      const n = this.n = cfg.cyl.length;
      const rot = this.rot = cfg.rotors | 0, qs = this.q = rot ? ROT : 1; this.np = rot || n;   // np = number of ports and pipes: the three faces of a rotor take turns at the same ones
      const B = rot ? cfg.wid / 500 : cfg.bore / 1e3, S = rot ? .07 : cfg.stroke / 1e3, L = cfg.rod / 1e3, r = S / 2;   // rotary: B and S only stand for size in the heat loss and burn rate
      const Ab = this.Ab = rot ? Math.sqrt(3) * cfg.rr * cfg.wid / 1e6 : PI / 4 * B * B; this.B = B; this.S = S;
      const Vd1 = this.Vd1 = rot ? swept(cfg) / 1e6 : Ab * S, Vc = Vd1 / (cfg.cr - 1);
      this.Vd = n * Vd1; this.Ve = this.Vd * qs;     // Ve = the four-stroke piston engine that breathes as much per turn
      this.eB = rot ? .88 : 1; this.dB = rot ? 1.25 : 1;   // the long thin chamber burns slowly and leaves some mixture in its corners
      this.K = this.fixed ? 1 : Math.max(1, Math.ceil(cfg.redline * 6 * qs / this.fs / 1.3));
      this.dt = 1 / (this.fs * this.K);
      const fr = this.fs * this.K;

      /* valves */
      const four = cfg.valves === 4, nv = four ? 2 : 1;
      const Di = B * (four ? .405 : .525), De = B * (four ? .35 : .405), lift = cfg.lift / 1e3;
      const Ati = rot ? cfg.portI / 1e4 : nv * PI / 4 * Di * Di * .82, Ate = rot ? cfg.portE / 1e4 : nv * PI / 4 * De * De * .84;
      const lobe = (th, c, dur) => { const x = Math.abs(th - c) / (dur / 2); return x >= 1 ? 0 : Math.pow(1 - Math.pow(x, 2.3), 1.9); };
      const eff = (lf, D, At) => { const Ac = nv * PI * D * lf * .92; return Ac <= 0 ? 0 : .86 * (cfg.flow || 1) / Math.sqrt(1 / (Ac * Ac) + 1 / (At * At)); };
      const tV = this.tV = new Float64Array(NT + 2), tD = this.tD = new Float64Array(NT + 2);
      const tAi = this.tAi = new Float64Array(NT + 2), tAe = this.tAe = new Float64Array(NT + 2);
      const hAi = this.hAi = new Float64Array(NT + 2), hAe = this.hAe = new Float64Array(NT + 2), lAi = this.lAi = new Float64Array(NT + 2), lAe = this.lAe = new Float64Array(NT + 2);
      /* variable valve timing: a mild cam below cfg.vvt rpm, the full cam above it */
      const lid = Math.min(cfg.inDur, 224), led = Math.min(cfg.exDur, 222), lci = 360 + Math.max(cfg.inC, 112), lce = 360 - Math.max(cfg.exC, 114), ll = lift * .8;
      this.tLi = new Float32Array(720); this.tLe = new Float32Array(720);
      const ci = 360 + cfg.inC, ce = 360 - cfg.exC;
      /* rotary: ports in the housing, uncovered and covered again by the rotor. Timing is given in shaft degrees. With cfg.vvt an extra intake port, closing later, joins in above that speed */
      const slot = (th, a, b, w) => { const x = Math.min(th - a, b - th) / w; return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };
      if (rot) for (let k = 0; k < NT + 2; k++) {
        const th = k * .5, a = th / R2D, io = 360 + cfg.io * ROT, ic = 540 + cfg.ic * ROT, f = .74 * (cfg.flow || 1);
        tV[k] = Vc + Vd1 / 2 * (1 - Math.cos(a)); tD[k] = Vd1 / 2 * Math.sin(a);
        const li = slot(th, io, ic, 44), le = slot(th, 180 - cfg.eo * ROT, 360 + cfg.ec * ROT, 36);
        hAi[k] = f * Ati * li; lAi[k] = f * Ati * .68 * slot(th, io, ic - 18, 44); hAe[k] = lAe[k] = f * Ate * le;
        if (!(k & 1) && k < NT) { this.tLi[k >> 1] = li; this.tLe[k >> 1] = le; }
      } else for (let k = 0; k < NT + 2; k++) {
        const th = k * .5, a = th / R2D, sn = Math.sin(a), q = Math.sqrt(L * L - r * r * sn * sn);
        tV[k] = Vc + Ab * (L + r - r * Math.cos(a) - q);
        tD[k] = Ab * (r * sn + r * r * sn * Math.cos(a) / q);
        const li = lobe(th, ci, cfg.inDur), le = lobe(th, ce, cfg.exDur);
        hAi[k] = eff(li * lift, Di, Ati); hAe[k] = eff(le * lift * .94, De, Ate);
        lAi[k] = eff(lobe(th, lci, lid) * ll, Di, Ati); lAe[k] = eff(lobe(th, lce, led) * ll * .94, De, Ate);
        if (!(k & 1) && k < NT) { this.tLi[k >> 1] = li; this.tLe[k >> 1] = le; }
      }

      this.camF = -1; this.setCam();

      /* pipes: Z is acoustic impedance for mass flow, dp = Z * m */
      this.ci = 346;
      const Ar = Ati * 1.02, Ap = Ate * 1.12;
      this.Ap = Ap; this.Zi = this.ci / Ar; this.Yi = 1 / this.Zi;
      this.dI = Math.max(1.01, (cfg.runner / 1e3 + .3 * Math.sqrt(Ar / PI)) / this.ci * fr);
      this.grp = rot ? Array(rot).fill(0) : groups(cfg); this.ng = Math.max(...this.grp) + 1;
      this.gn = [0, 0]; this.grp.forEach(g => this.gn[g]++);
      const nMax = Math.max(...this.gn);
      this.Ac = Ap * (1 + (nMax - 1) / 3); this.Am = this.Ac * (1 + 7 * cfg.muffler); this.At = this.Ac * .95;
      /* how much longer each primary is than the shortest one: on a cast turbo manifold the outer cylinders are farthest from the turbine, bent tubes differ without a pattern */
      const cast = cfg.boost > 0 && !cfg.blower && !rot && cfg.layout !== 'H', nth = [0, 0], where = this.grp.map(g => nth[g]++), mid = this.grp.map(g => (this.gn[g] - 1) / 2);
      this.lenE = Array.from({ length: this.np }, (_, i) => cfg.primary / 1e3 * (1 + cfg.uneq / 100 * (cast ? mid[i] ? Math.abs(where[i] - mid[i]) / mid[i] : 0 : [0, .9, .35, 1.25, .15, 1.05, .55, .8, .25, 1.15, .45, .95][i % 12])));
      this.jn = !!cfg.join && !rot && this.ng === 1 && n === 4;       // 4-2-1: cylinders firing one turn apart share a second pipe before they all meet
      if (this.jn) { const o = fireAngles(cfg).map((f, i) => [f, i]).sort((x, y) => x[0] - y[0]).map(x => x[1]); this.pr = [[o[0], o[2]], [o[1], o[3]]]; this.As = Ap * 1.3; this.lenS = Math.max(.15, cfg.primary / 1e3 * .8); if (!this.J1) { this.J1 = new Float32Array(2 * CL); this.J2 = new Float32Array(2 * CL); this.js = new Float64Array(4); } }
      this.lenC = cfg.tail * .28; this.lenH = cfg.tail * .24; this.lenT = cfg.tail * .48;
      this.dE = new Float64Array(n);
      const lp = fc => 1 - Math.exp(-2 * PI * fc / fr);
      this.aI = lp(9000); this.aE = lp(8500); this.aH = lp(12000 * Math.pow(.055, cfg.muffler)); this.aR = lp(3600); this.gE = .985;
      this.lt = this.lt || new Float64Array(2); this.aT = lp(900); this.aH2 = lp(9000); this.aB = lp(2600);
      const mref = this.mref = .5 * this.Ve * cfg.redline / 60 * 1.18 * (1 + cfg.boost);
      this.kb = ((2500 + 20000 * cfg.muffler) + cfg.boost * 75000) / Math.pow(mref / this.ng, 2);
      this.Vp = Math.max(.0008, this.Ve * 1.3);
      this.Ath = mref / (P0 / Math.sqrt(RG * 300)) / Math.sqrt(2 * .035) * 1.0;

      this.A0 = .5 * this.Ve * cfg.idle / 60 * 1.18 * .2 / (P0 * .7 / 293.4);

      /* compressor wheels: the tip speed follows from the boost asked for and the size from the air to be moved, so a small turbo spins faster and whistles higher.
         cfg.blower = turns of the impeller per turn of the crank, for a supercharger geared to the engine */
      this.tn = cfg.boost > 0 ? cfg.blower ? 1 : cfg.turbos || 1 : 0; const tN = this.tN;
      if (this.tn) { const U = tipSpeed(cfg.boost), D = clamp(Math.sqrt(4 * mref / this.tn / (PI * 1.18 * .18 * U)), .034, .1); this.tN = cfg.blower ? cfg.spool / 60 * cfg.blower : U / PI / D; this.ks = clamp(Math.sqrt(.056 / D), .8, 1.25); } else { this.tN = 1; this.nt = this.pv = this.vent = 0; }
      if (this.ctl.bov === 2 && this.tN !== tN) this.pv = this.vent = this.vo = this.bp[3] = this.bp[8] = 0;   // another wheel does not inherit a surge
      this.pop0 = cfg.pop === undefined ? .4 : cfg.pop;
      /* starter motor: the speed it turns the crank at, how many turns the motor makes for one of the crank, and the teeth on its pinion */
      const bike = cfg.mass < 400, odd = cfg.rotors ? .5 : (cfg.bore * 7.3 + cfg.stroke * 3.1) % 1;
      this.sC = bike ? clamp(26.5 * Math.pow(.0009 / this.Ve, .2), 22, 38) : 20.5 * Math.pow(.002 / this.Ve, .1); this.sZ = (bike ? 27 * 26.5 / this.sC * .93 : 44) * (.9 + .2 * odd); this.sT = 9 + Math.round(3 * odd); this.sB = bike;
      const o2 = odd * 7.31 % 1, o3 = odd * 17.77 % 1; this.sR = .4 + .1 * o2; this.sF = [1450 + 500 * o3, 2450 + 700 * o2];      // second gear stage against the first; the two bands the cases ring in
      this.bark = clamp(Math.max(this.pop0 * 1.6, cfg.cyl.length >= 8 && !cfg.rotors ? .9 : 0), 0, 1);   // how much of a show it makes of starting
      /* how loud the starter is. In recordings a motorcycle's is as loud as the engine it starts; a car's sits behind the engine bay some 20 dB below the bark, and the louder the exhaust the less of the motor is left to hear */
      this.sG = bike ? .45 * Math.sqrt(clamp(this.Ve * 1e3, .1, 1)) * (.25 + .75 * Math.min(1, this.bark / .4)) : .11;

      /* friction, inertia */
      this.J = cfg.inertia; this.Tcap = this.Ve * 1e3 * 260 * (1 + cfg.boost) + 20;
      this.Gx = 1 / (mref / this.ng) / 3300;

      /* sound only: none of this touches torque. lev = how loud this engine is next to the others, from the air it moves and its silencing, squeezed so a small scooter stays audible */
      this.lev = clamp(1.4 * Math.pow(mref / .55, .36) * (1.18 - .8 * cfg.muffler), .36, 1); this.flap = this.flap === undefined ? 1 : this.flap;
      this.roll = cfg.mass < 400 ? cfg.mass < 200 ? .4 : .55 : 1; this.fT = 64 / (2 * PI * cfg.tyre);        // tyres: a bike has two narrow ones; about 64 tread blocks pass per turn

      this.off = cfg.cyl.map(cylOffset);
      this.uE = cfg.cyl.map((_, i) => .1 * Math.sin(i * 12.9898 + 4.1)); this.uS = cfg.cyl.map((_, i) => 2.4 * Math.sin(i * 78.233 + 1.7));   // no two cylinders breathe quite alike
      if (!this.cp || this.cp.length !== n) this.fill(n);
      else for (let i = 0; i < n; i++) {   // geometry edit on a running engine: keep the gas, adopt the new volume
        const th = (this.phi + this.off[i]) % 720, V = this.vol(th);
        this.cV[i] = V; this.cm[i] = Math.max(1e-7, this.cp[i] * V / (RG * Math.max(300, Math.min(2600, this.cp[i] * this.cV[i] / (this.cm[i] * RG))))); this.cth[i] = th;
      }
      this.setExSpeed();
    }

    /* the engine stands still, and another one comes in its place (configure): what was in the cylinders and pipes of the old one is gone. With as many cylinders it would be kept, as in an edit, and now and then the new engine died of it right after it had caught */
    halt() { this.w = 0; this.fill(this.n); }
    /* n cylinders with air in them, and nothing going on in the pipes */
    fill(n) {
      this.cp = new Float64Array(n).fill(P0); this.cm = new Float64Array(n); this.cx = new Float64Array(n);
      this.cV = new Float64Array(n); this.cg = new Float64Array(n).fill(1.35); this.ch = new Float64Array(n);
      this.cQ = new Float64Array(n); this.cs = new Float64Array(n); this.cd = new Float64Array(n).fill(50); this.cf = new Float64Array(n);
      this.cx0 = new Float64Array(n); this.cth = new Float64Array(n); this.bk = new Float64Array(n); this.burn = new Uint8Array(n);
      this.pop = new Float64Array(n); this.unb = new Float64Array(n);
      this.lI1 = new Float64Array(n); this.lI2 = new Float64Array(n); this.lE1 = new Float64Array(n); this.lE2 = new Float64Array(n);
      this.IA = new Float32Array(n * CL); this.IB = new Float32Array(n * CL); this.EA = new Float32Array(n * CL); this.EB = new Float32Array(n * CL);
      this.G = new Float32Array(12 * GL); this.gl = new Float64Array(12); this.mg = new Float64Array(2);
      for (let i = 0; i < n; i++) {
        const th = (this.phi + this.off[i]) % 720, V = this.vol(th);
        this.cV[i] = V; this.cth[i] = th; this.cx[i] = .1; this.cm[i] = P0 * V / (RG * 400);
      }
    }

    vol(th) { const x = th * 2, k = x | 0; return this.tV[k] + (this.tV[k + 1] - this.tV[k]) * (x - k); }

    setCam() {
      const v = this.cfg.vvt, f = v ? clamp((this.w * 9.5493 / v - .96) / .08, 0, 1) : 1; if (Math.abs(f - this.camF) < .02 && !((f === 0 || f === 1) && f !== this.camF)) return; this.camF = f;
      const { tAi, tAe, hAi, hAe, lAi, lAe } = this; for (let k = 0; k < NT + 2; k++) { tAi[k] = lAi[k] + (hAi[k] - lAi[k]) * f; tAe[k] = lAe[k] + (hAe[k] - lAe[k]) * f; }
    }

    setExSpeed() {  // hot gas carries sound faster: 420 m/s at idle to about 620 m/s flat out
      const fr = this.fs * this.K, T = 300 + .78 * (this.Tex - 300), c = Math.sqrt(1.34 * RG * T), c2 = Math.sqrt(1.36 * RG * (300 + .6 * (this.Tex - 300)));
      this.Ze = c / this.Ap; this.Zc = c / this.Ac; this.Zh = c2 / this.Am; this.Zt = c2 / this.At;
      for (let i = 0; i < this.np; i++) this.dE[i] = clamp(this.lenE[i] / c * fr, 1.01, CL - 3); if (this.jn) { this.Zs = c / this.As; this.dS = clamp(this.lenS / c * fr, 1.01, CL - 3); }
      this.dC = clamp(this.lenC / c * fr, 1.01, GL - 3); this.dH = clamp(this.lenH / c2 * fr, 1.01, GL - 3); this.dT = clamp(this.lenT / c2 * fr, 1.01, GL - 3);
    }

    rd(ln, d) { const q = d | 0, f = d - q, o = ln * GL, G = this.G, a = this.wi - q; return G[o + (a & (GL - 1))] * (1 - f) + G[o + ((a - 1) & (GL - 1))] * f; }

    gauss() { return (this.rnd() + this.rnd() + this.rnd()) * 1.0; }   // roughly normal, unit spread, never beyond 3
    rnd() { this.rs = (Math.imul(this.rs, 1664525) + 1013904223) | 0; return this.rs * 4.6566e-10; }

    /* orifice flow in series with a linear impedance Z, solved in closed form so it stays stable */
    orf(A, pu, Tu, pd, Z) {
      const K = 2 * Math.max(pd, pu * .5) / (RG * Tu) * A * A, b = K * Z;
      const m = .5 * (Math.sqrt(b * b + 4 * K * (pu - pd)) - b), cap = .7 * A * pu / Math.sqrt(RG * Tu);
      return m > cap ? cap : m;
    }

    endCycle() {
      const a = this.acc, o = this.avg, cfg = this.cfg; this.cycles++;
      const rpm = this.w * 9.5493;
      const Sp = 2 * this.S * rpm / 60, kr = rpm / 1e3;
      const fmep = this.rot ? 1e5 * (.35 + .05 * kr + .0055 * kr * kr) + .004 * a.pmax : 1e5 * (.42 + .062 * Sp + .0014 * Sp * Sp) + .006 * a.pmax;   // seals and gears slide steadily: no pistons to stop and start
      this.Tf = fmep * this.Ve / (4 * PI);
      o.tq = a.W / (4 * PI) * this.q - this.Tf; o.imep = a.W / this.Vd;
      o.ve = a.air / (this.Vd * P0 / (RG * 298)); o.map = a.map / Math.max(1, a.n); o.fuel = a.fuel; o.pmax = a.pmax; o.xr = a.xr / this.n;
      if (a.eM > 0) { const fl = a.eM * this.w / (4 * PI) * this.q / this.mref; o.egt = 440 + (a.eT / a.eM - 440) * Math.exp(-.018 / Math.max(.001, fl)); }  // the port wall cools a trickle of gas far more than a full flow
      a.W = a.air = a.fuel = a.map = a.n = a.pmax = a.eT = a.eM = a.xr = 0;
    }

    tick() {
      const { dt, n, cp, cm, cx, cV, cg, ch, IA, IB, EA, EB, G, gl, cfg, tV, tD, tAi, tAe, off, acc } = this;
      const w = this.w, dphi = w * dt * R2D * this.q, wi = this.wi = (this.wi + 1) | 0;
      let phi = this.phi + dphi; if (phi >= 720) { phi -= 720; this.endCycle(); }
      this.phi = phi;
      const cm1 = CL - 1, gm1 = GL - 1, c = this.ctl, Zi = this.Zi, Ze = this.Ze, Tin = 296 + 24 * this.pb / 1e5;

      /* intake runner delay split */
      const dI = this.dI, iI = Math.floor(dI), fI = dI - iI, r0 = (wi - iI) & cm1, r1 = (wi - iI - 1) & cm1, w0 = wi & cm1;
      const pp = this.ppl - P0, rl = .06, k1 = 1 / (1 + rl), k2 = (1 - rl) * k1;
      let Tg = 0, mRun = 0, mechP = 0; const sA = this._sA, ex = this._ex; sA[0] = sA[1] = 0;
      const wRpm = w * 9.5493;

      const rot = this.rot; let j = 0, o = 0, aI = 0, aE = 0, mE = 0, mI = 0, pE = 0;   // j = pipe of this chamber; mE, mI, pE = flow and backfire of all chambers on it
      for (let i = 0; i < n; i++) {
        const last = !rot || i % 3 === 2;
        if (!rot || i % 3 === 0) {
          j = rot ? i / 3 : i; o = j * CL; mE = mI = pE = 0;
          aI = IA[o + r0] * (1 - fI) + IA[o + r1] * fI; const bI = IB[o + r0] * (1 - fI) + IB[o + r1] * fI;
          const wo = pp * k1 - bI * k2;                       // plenum end of the runner
          this.lI1[j] += this.aI * (wo - this.lI1[j]); IA[o + w0] = this.lI1[j];
          mRun += (wo - bI) * this.Yi;
          const dE = this.dE[j], iE = Math.floor(dE), fE = dE - iE, e0 = o + ((wi - iE) & cm1), e1 = o + ((wi - iE - 1) & cm1);
          aE = EB[e0] * (1 - fE) + EB[e1] * fE; ex[j] = EA[e0] * (1 - fE) + EA[e1] * fE; sA[this.grp[j]] += ex[j];
        }

        let th = phi + off[i]; if (th >= 720) th -= 720;
        const x = th * 2, k = x | 0, f = x - k, V = tV[k] + (tV[k + 1] - tV[k]) * f, pth = this.cth[i];
        let p = cp[i], m = cm[i], xb = cx[i]; const g = cg[i];
        const e = cV[i] / V - 1; p *= 1 + g * e * (1 + (g - 1) * .5 * e * (1 + (g - 2) / 3 * e));
        let T = p * V / (m * RG);

        /* wall heat loss (Woschni form, coefficient refreshed every 16 steps) */
        if (((wi + i) & 15) === 0) {
          const Sp = this.S * w / PI, ww = 2.28 * Sp + 2 + (this.burn[i] === 2 ? .9 * Sp + 4 : 0);
          ch[i] = 4.0 * Math.pow(this.B, -.2) * Math.pow(p / 1e3, .8) * Math.pow(T, -.55) * Math.pow(ww, .8);
          cg[i] = clamp(1.392 - 7.6e-5 * T, 1.2, 1.38);
        }
        p -= (g - 1) * ch[i] * (2 * this.Ab + 4 * V / this.B) * (T - 440) * dt / V;

        /* mixture is judged at 120 deg before TDC, then burned along a Wiebe curve */
        if (pth < 600 && th >= 600) {
          const fresh = m * (1 - xb), lam = cfg.lambda, air = fresh * lam * AFR / (1 + lam * AFR);
          acc.air += air; acc.xr += xb;
          const on = c.ign && !this.cut && !this.fcut && wRpm > 60 && xb < .62 && this.hold <= 0;
          if (on) {
            const fuel = air / (lam * AFR); acc.fuel += fuel;
            const oxy = lam < 1 ? lam * (1 - .25 * (1 - lam)) : 1;
            const live = this.aud ? c.vary : 0, rough = Math.max(0, xb - .1), var1 = live ? Math.max(.35, 1 + live * (this.uE[i] + this.gauss() * ((rot ? .13 : .05) + .45 * rough))) : 1 + this.rnd() * (.035 + .16 * Math.max(0, xb - .12));
            this.cQ[i] = fuel * LHV * oxy * .915 * this.eB * var1 * (lam < 1 ? 1 / 1 : 1);
            const pm = p / P0 * Math.pow(V / tV[0], 1.33), knock = clamp((pm - 29) * .34, 0, 22); this.ret = knock;
            const slow = 1 + 3 * Math.pow(Math.abs(lam - .9), 1.6);
            const dur = (36 + .0011 * wRpm * this.q * this.B / .086 + 70 * xb) * slow * this.dB * (live ? 1 + live * this.gauss() * .09 : 1); this.cd[i] = dur;
            this.cs[i] = 8 + knock + this.trim - cfg.spark - .5175 * dur + (live ? live * (this.uS[i] + this.gauss() * ((rot ? 5 : 2) + 12 * rough)) : this.rnd() * 1.2); this.cx0[i] = xb; this.burn[i] = 1; this.unb[i] = 0;
          } else { this.burn[i] = 0; this.unb[i] = (c.ign && wRpm > 1200) ? 1 : 0; }
          this.cf[i] = 0;
        }
        if (this.burn[i]) {
          const ts = th > 360 ? th - 720 : th, z = (ts - this.cs[i]) / this.cd[i];
          if (z > 0) {
            this.burn[i] = 2; this.lit = true;
            const fr = z >= 1.05 ? 1 : 1 - Math.exp(-5 * z * z * z), dQ = this.cQ[i] * (fr - this.cf[i]);
            p += (g - 1) * dQ / V; this.cf[i] = fr; xb = this.cx0[i] + (1 - this.cx0[i]) * fr;
            if (z >= 1.05) this.burn[i] = 3;
          }
          if (th > 180 && th < 360) this.burn[i] = 0;
        }
        T = p * V / (m * RG);

        /* exhaust valve <-> primary pipe */
        let me = 0, mi = 0; const Ae = tAe[k] + (tAe[k + 1] - tAe[k]) * f, Ai = tAi[k] + (tAi[k + 1] - tAi[k]) * f;
        if (Ae > 1e-7) {
          const pd = Math.max(2e4, P0 + 2 * aE), gz = g * RG * dt / V;
          if (p > pd) { me = Math.min(this.orf(Ae, p, T, pd, Ze + gz * T), .25 * m / dt); p -= gz * T * me; m -= me * dt; acc.eT += me * T; acc.eM += me; }
          else { const Tu = this.Tex * .85; me = -this.orf(Ae, pd, Tu, p, Ze + gz * Tu); const d = -me * dt; p += gz * Tu * -me; xb = (xb * m + d) / (m + d); m += d; }
          if (this.unb[i] && th > 150 && th < 260) { const per = 34 * 120 / (wRpm * n * this.q), puff = this.left > 0 && .5 + .5 * this.rnd() < .3 * per && .5 + .5 * this.rnd() < this.left; if (puff) this.left = Math.max(0, this.left - 1); if (puff || this.pop0 > 0 && .5 + .5 * this.rnd() < c.pops * this.popR * per) { const u = this.rnd(), k = (.4 + .96 * u * u) * (puff ? .85 : 1); this.pop[i] = k * this.popA; this.bang = Math.max(this.bang, k * this.popA / (9e4 * Math.max(.2, c.popV))); } this.unb[i] = 0; }
        }
        mE += me; if (this.pop[i] > 100) { pE += this.pop[i] * (1 + .5 * this.rnd()); this.pop[i] *= 1 - 350 * dt; }
        if (last) {
          let wx = aE + Ze * mE;
          if (this.aud && mE > 0) wx += this.rnd() * .05 * c.vAir * this.az * Ze * mE;   // turbulence of the jet through the valve: silent whenever the valve is shut
          if (pE) wx += pE;
          this.lE1[j] += this.aE * (wx * this.gE - this.lE1[j]); EA[o + w0] = this.lE1[j];
        }

        /* intake valve <-> runner; gas pushed back into the port returns first */
        if (Ai > 1e-7) {
          const pu = Math.max(8e3, P0 + 2 * aI), gz = g * RG * dt / V; T = p * V / (m * RG);
          if (pu > p) {
            const back = this.bk[i] > 0, Tu = back ? 520 : Tin; mi = this.orf(Ai, pu, Tu, p, Zi + gz * Tu); const d = mi * dt;
            p += gz * Tu * mi; xb = (xb * m + (back ? d : 0)) / (m + d); m += d; if (back) this.bk[i] -= d;
          } else { mi = -Math.min(this.orf(Ai, p, T, pu, Zi + gz * T), .25 * m / dt); p += gz * T * mi; m += mi * dt; this.bk[i] -= mi * dt * xb; }
        }
        mI += mi; if (last) { const wv = aI - Zi * mI; this.lI2[j] += this.aI * (wv - this.lI2[j]); IB[o + w0] = this.lI2[j]; }

        if (p < 3e3) p = 3e3; if (m < 1e-7) m = 1e-7;
        Tg += (p - P0) * (tD[k] + (tD[k + 1] - tD[k]) * f);
        if (p > acc.pmax) acc.pmax = p;
        mechP += p;
        cp[i] = p; cm[i] = m; cx[i] = xb; cV[i] = V; this.cth[i] = th;
        if (i === 0) { const d = th | 0; this.trace[d] = p; this.pin[d] = P0 + 2 * aI - Zi * mi; this.pex[d] = P0 + 2 * aE + Ze * me; }
      }

      /* exhaust banks: collector -> (X-pipe) -> muffler chamber -> tailpipe */
      const gw = wi & gm1, Yp = 1 / Ze, Yc = 1 / this.Zc, Yh = 1 / this.Zh, ng = this.ng, fo = this._fo, hb = this._hb;
      for (let j = 0; j < ng; j++) {
        const q = j * 6, bc = this.rd(q + 1, this.dC); let pj;
        if (this.jn) {
          const { J1, J2, js, pr, dS } = this, Ys = 1 / this.Zs, iS = Math.floor(dS), fS = dS - iS, a0 = (wi - iS) & cm1, a1 = (wi - iS - 1) & cm1;
          for (let k = 0; k < 2; k++) { const o = k * CL; js[k] = J1[o + a0] * (1 - fS) + J1[o + a1] * fS; js[k + 2] = J2[o + a0] * (1 - fS) + J2[o + a1] * fS; }
          pj = 2 * (Ys * (js[0] + js[1]) + Yc * bc) / (2 * Ys + Yc);
          for (let k = 0; k < 2; k++) { const o = k * CL, [a, b] = pr[k], pn = 2 * (Yp * (ex[a] + ex[b]) + Ys * js[k + 2]) / (2 * Yp + Ys); J1[o + w0] = pn - js[k + 2]; J2[o + w0] = (pj - js[k]) * .97; this.lE2[a] += this.aB * ((pn - ex[a]) * .95 - this.lE2[a]); this.lE2[b] += this.aB * ((pn - ex[b]) * .95 - this.lE2[b]); EB[a * CL + w0] = this.lE2[a]; EB[b * CL + w0] = this.lE2[b]; }
        } else pj = 2 * (Yp * sA[j] + Yc * bc) / (this.gn[j] * Yp + Yc);
        if (j) this.pj1 = pj; else this.pj0 = pj; G[q * GL + gw] = pj - bc; fo[j] = this.rd(q, this.dC); hb[j] = this.rd(q + 3, this.dH);
      }
      if (!this.jn) for (let i = 0; i < this.np; i++) { const pj = this.grp[i] ? this.pj1 : this.pj0; this.lE2[i] += this.aB * ((pj - ex[i]) * .93 - this.lE2[i]); EB[i * CL + w0] = this.lE2[i]; }
      const X = cfg.xpipe && ng === 2, px = X ? (Yc * (fo[0] + fo[1]) + Yh * (hb[0] + hb[1])) / (Yc + Yh) : 0;
      const end = this._end, sn = this._sn, thru = (.9 - .75 * cfg.muffler) / this.Zc, lt = this.lt;   // sound only: treble shoots straight through a perforated silencer core. The low notes spread into the chamber: let through as well, they would cancel the firing note at some speeds
      for (let j = 0; j < ng; j++) {
        const q = j * 6, pj = X ? px : 2 * (Yc * fo[j] + Yh * hb[j]) / (Yc + Yh);
        G[(q + 1) * GL + gw] = pj - fo[j];
        gl[q] += this.aH * (pj - hb[j] - gl[q]); G[(q + 2) * GL + gw] = gl[q];
        const a = this.rd(q + 2, this.dH), b = this.rd(q + 5, this.dT), m = 2 * (a - b) / (this.Zh + this.Zt + this.kb * this.mg[j]);
        gl[q + 1] += this.aH * (a - this.Zh * m - gl[q + 1]); G[(q + 3) * GL + gw] = gl[q + 1];
        G[(q + 4) * GL + gw] = b + this.Zt * m;
        const et = this.rd(q + 4, this.dT); gl[q + 2] += this.aR * (et - gl[q + 2]);
        gl[q + 3] += this.aH2 * (-.96 * gl[q + 2] - gl[q + 3]); G[(q + 5) * GL + gw] = gl[q + 3];
        end[j] = (et + .96 * gl[q + 2]) / this.Zt;
        if (this.aud) { const u = et * 1.7e-5 * c.rasp; sn[j] = (this.rd(q + 4, Math.max(1.01, this.dT * (1 - (u > .4 ? .4 : u < -.4 ? -.4 : u)) + this.wob[j])) + .96 * gl[q + 2]) / this.Zt + thru * (fo[j] - (lt[j] += this.aT * (fo[j] - lt[j]))); } this.mg[j] += dt * 30 * (Math.abs(end[j]) - this.mg[j]);
      }

      /* plenum and throttle */
      const gp = 1.38 * RG * Tin * dt / this.Vp, up = P0 + this.pb, A = this.Ath * this.thrA + this.A0 * this.idleA;
      let mt = 0; if (up > this.ppl) mt = this.orf(A, up, 300, this.ppl, gp); else mt = -this.orf(A, this.ppl, 300, up, gp);
      this.ppl = Math.max(6e3, this.ppl + gp * (mt - mRun)); this.mt = mt; this.mRun = mRun; this.mechP = mechP;
      acc.W += Tg * dphi / R2D; acc.map += this.ppl; acc.n++;

      /* crank */
      if (!this.fixed) {
        const Tf = (this.Tf || this.Ve * 6000) * Math.min(1, w / 6);
        let Ts = 0; if (c.start && wRpm < 420) Ts = clamp((30 - w) * this.Ve * 1e3 * 6, 0, this.Ve * 1e3 * 75 + 25) + Math.max(0, -Tg) * this.q * clamp((24 - w) / 8, 0, 1);   // at crawling speed the starter also carries the compression, as a decompressor would: a small single never sticks
        let nw = w + (Tg * this.q - Tf + Ts - this.Tload) / this.J * dt; if (nw < 0) nw = 0;
        /* until the first cylinder fires the starter turns the engine: steadily, but dipping each time one comes up on compression */
        if (c.start && !this.lit) { this.tq += (-Tg - this.tq) * Math.min(1, dt * 400); this.tqp = Math.max(1e-3, this.tqp * (1 - dt * 1.5), Math.abs(this.tq)); const L = clamp(this.tq / this.tqp, -1, 1); this.sN = Math.max(0, -L); this.sL = .55 + .45 * Math.max(0, L); nw = this.tS < .035 ? 0 : w + (this.sC * (L > 0 ? 1 - .3 * L : 1 - .4 * L) - w) * Math.min(1, dt * 45); }
        /* one-way clutch: past top dead centre the squeezed gas throws the crank ahead and the motor spins free, until the next cylinder slows the crank and the clutch grabs again */
        if (c.start) { if (this.lit) { this.sL = .55; this.sN = 0; } this.mw += (1.5 * this.sC - this.mw) * Math.min(1, dt * (this.sB && !this.spun ? 26 : 9)); if (this.mw >= nw || !this.spun) { if (nw > .75 * this.sC) this.spun = true; if (this.fr > .012) this.sK = 1; this.fr = 0; this.mw = nw; } else { this.fr += dt; this.sL = 0; } }
        this.w = nw;
      }
    }

    /* turn the key: from rest, with nothing left over from the engine that ran before */
    crank() { this.hold = (this.sB ? .5 : .55 - .25 * this.bark) * (1 + .15 * this.rnd()); this.mw = this.sL = this.sN = this.sK = this.fr = 0; this.spun = this.lit = false; this.tq = 0; this.tqp = 2.5e5 * this.Ve / (this.cfg.rotors || this.cfg.cyl.length); this.tS = this.sa1 = 0; this.sw = 0; this.sv = 1; this.bt = -1; this.bw = 0; this.w = 0; this.thr = 0; this.fired = 0; this.shiftT = 0; this.gear = this.reqGear = this.ctl.gear; this.cut = this.fcut = false; this.Tf = 0; this.idleI = 1; this.dN = 0; this.rN = 0; this.ctl.ign = 1; this.ctl.start = 1; }

    /* gearbox ratio of gear g. A scooter has one "gear": the variator slides from gears[0] (short) to cvt[0] (tall) and holds the engine near cvt[1] rpm at full throttle */
    ratio(g) { return this.cfg.cvt ? this.vr || this.cfg.gears[0] : this.cfg.gears[g - 1]; }

    /* everything slower than the gas: throttle, idle valve, limiter, turbo, brake, clutch, car. Runs at about 1.5 kHz. */
    control(h) {
      const c = this.ctl, cfg = this.cfg, rpm = this.w * 9.5493, idle = cfg.idle; this.t += h;
      const ec = this._ec = (this._ec | 0) + 1;
      if (!this.fixed) { this.Tex += (clamp(this.avg.egt, 420, 1500) - this.Tex) * .0015; this.setExSpeed(); }
      if (ec % 8 === 0) { if (this.fixed) { this.Tex += (clamp(this.avg.egt, 420, 1500) - this.Tex) * .2; this.setExSpeed(); } this.setCam(); }
      const show = this.show; this.ease += ((show > .02 ? 1 + show : this.thr < .03 && rpm > idle * 1.7 ? .4 : 1) - this.ease) * h * (show > .5 ? 22 : 9);   // coasting on a shut throttle is far quieter than pulling, more so than the levelling below would leave it, and the bark at start-up is let through at its real strength
      /* Air noise follows the flow: next to nothing at idle, some at full load, more while the start-up bark lasts. Without this every idle lay under a blanket of hiss. cfg.air: a few engines keep more of it than the rest, so it is turned down for them alone: [at idle, from about twice that speed on] */
      const air = cfg.air ? cfg.air[0] + (cfg.air[1] - cfg.air[0]) * clamp(rpm / idle - 1.1, 0, 1) : 1;
      this.az += (Math.max(air * (.1 + .35 * clamp(rpm / cfg.redline, 0, 1) * (.25 + .75 * this.thr)), .5 * Math.min(1, this.show)) - this.az) * Math.min(1, h * 8); this.rz = .3 * air;
      if (cfg.idl) { const to = 1 + clamp(2.2 - 1.2 * rpm / idle, 0, 1) * (cfg.idl - 1); this.up += (to - this.up) * h * (to < this.up ? 8 : 5); } else this.up = 1;   // a few engines came out far too quiet at idle next to their own full throttle; off at once when the throttle opens, or else the first beats after it are too loud
      /* exhaust valve: stays shut at low speed and part throttle, opens above cfg.flap or on a floored throttle */
      const fo = !cfg.flap || this.late > .5 || rpm > cfg.flap * (this.flap > .5 ? .92 : 1) && this.thr > .12 || this.thr > .85 && rpm > cfg.flap * .7 ? 1 : 0; this.flap += (fo - this.flap) * Math.min(1, h * 9);
      /* wind and tyres. Above 100 km/h they gain about 7 dB up to 180, as measured inside fast road cars; the pitch of both rises as well, which the ear counts as louder */
      const vk = this.v / 27.8; this.gT += (.05 * this.roll * Math.pow(vk, vk > 1 ? .7 : 1.6) - this.gT) * Math.min(1, h * 12); this.gW += (.045 * Math.sqrt(cfg.cda / .6) * Math.pow(vk, vk > 1 ? .9 : 2.6) - this.gW) * Math.min(1, h * 12);
      /* Backfire takes three things: petrol that went out unburnt, a pipe hot enough to light it, and air. The air comes when the throttle is shut and the injection cut, or a spark is left out: cylinders that do not fire (unb).
         Petrol is left over from full throttle: the film on the walls of the ports goes on giving off vapour for a second or so (popW). So they come thickest right after the lift; in an upshift and at the rev limiter the spark is cut in the middle of it.
         A downshift opens the throttle for a moment, to bring the revs up, and shuts it again: a small portion of petrol, enough for so many bangs (left), if the pipe is still hot from pulling (glow: 1 after half a second of that, cold again after some ten seconds without) and the revs are up. An engine that is tuned to run clean leaves none.
         One bang burns what several cylinders sent out, so in an engine built to do it each one is worth about three full-throttle exhaust pulses. Engines with a low setting only puff now and then */
      this.popW = c.thr > .3 && this.thr > .3 ? 1 : this.popW * Math.exp(-h * 1.3); this.left *= Math.exp(-h * 1.1); if (c.thr > .3) this.left = 0;
      { const pull = this.thr > .3 && this.clutch > .5 && !this.blip; this.glow += ((pull ? 1 : 0) - this.glow) * Math.min(1, h * (pull ? 4 : .12)); }
      if (this.blip && this.shiftT <= 0) { const a = this.pop0; this.blip = 0; if (a > .12 && c.thr < .1) this.left = c.pops * 2.5 * (.9 + 1.7 * Math.pow(a, .8)) * this.glow * clamp((rpm / cfg.redline - .25) / .15, 0, 1) * (.8 + .4 * (.5 + .5 * this.rnd())); }
      { const a = this.pop0, w = this.popW, z = a * a / (a * a + .03); this.popR = a * w * (c.thr < .1 ? 1 + a * w * w : 1) * (1 + .5 * z); this.popA = 9e4 * c.popV * (.25 + 3.4 * a * a / (a * a + .13)) * (1 + 1.4 * z) * (this.sB && cfg.cyl.length > 2 ? 1 + .9 * z : 1); }      // as loud as full throttle in cars that do it, as in recordings; z leaves the tame ones as they were
      this.dN += ((rpm - this.rN) / idle / h * .1 - this.dN) * Math.min(1, h * 14); this.rN = rpm;
      let want = c.thr;
      if (c.mode === 'sweep') want = 1;
      if (c.start) want = Math.min(want, .1);          // while cranking the throttle stays nearly shut and the clutch open
      /* The bark of a sports car as it catches: the engine computer opens the throttle by itself, fires late so that the mixture still burns on its way out, and holds the exhaust valves open.
         The revs shoot up, then sink back to idle. bt = seconds since it caught (-1: still cranking). Touch the throttle or put it in gear and it is over */
      if (this.bt < 0 && c.start && rpm > idle * .7) { this.bt = 0; this.bw = this.gear || c.gear ? 0 : Math.min(1.5, this.bark * c.bark); }
      if (!c.ign) c.start = 0;                         // key off in the middle of starting
      this.late = this.show = 0; this.tS += h; if (c.start && this.hold > 0) this.hold -= h;
      const lng = this.sB ? 1.6 : .85;
      if (this.bt >= 0 && this.bt < (this.sB ? 7 : 4)) {
        this.bt += h; if (c.thr > .05 || c.gear || c.mode !== 'free' && c.mode !== 'road') this.bw = 0;
        const b = Math.min(1.2, this.bw), t = this.bt, top = this.sB ? (Math.max(2100, idle * 1.6) - idle) * Math.min(1, 2 * b) : (clamp(cfg.redline * .34, idle * 1.6, Math.max(2800, idle * 2.5)) - idle) * b, goal = idle + top * (this.sB ? t < lng ? 1 : Math.exp((lng - t) * .6) : t < .4 ? 1 : Math.exp((.4 - t) * 1.2));
        if (b > .1) {
          /* the air stays on for the better part of a second; the spark, not the throttle, keeps the revs in check. So little of the heat becomes work and most of it goes roaring down the pipe */
          const up = (rpm - this.br) / h, hold = t < lng ? 1 : Math.exp((lng - t) * (this.sB ? .7 : 1.1)); this.bo += (up - this.bo) * Math.min(1, h * 40); const er = clamp((rpm + this.bo * .06 - goal) / 700, -1, 1);
          this.show = Math.min(1, b) * hold; want = clamp(((this.sB ? .1 : .3) * this.show + .02) * (1 - (er > 0 ? .8 : .4) * er), 0, .4); this.late = clamp(30 + 34 * er, 4, 62) * Math.min(1, 2.5 * this.show);
        }
        this.br = rpm;
      } else { this.bo = 0; this.br = rpm; }
      /* gear change: drop the clutch, cut or blip, re-engage */
      if (c.gear !== this.reqGear) { this.shiftUp = c.gear > this.reqGear; this.reqGear = c.gear; this.shiftT = .2; }
      if (this.shiftT > 0) {
        this.shiftT -= h; this.clutch = 0;
        if (this.shiftT < .1) this.gear = this.reqGear;
        if (this.gear) { const wg = this.v / cfg.tyre * this.ratio(this.gear) * cfg.final; if (this.shiftUp) want = 0; else { want = this.w < wg ? .75 : 0; if (want) this.blip = 1; } }
      } else this.clutch = c.start ? 0 : Math.min(1, this.clutch + h * 9);
      this.fcut = this.shiftT > .02 && this.shiftUp && this.gear > 0 && c.thr > .3;
      this.thr += clamp(want - this.thr, -h * 14, h * 11);
      if (this.calm) { const to = idle * 1.2 / 9.5493; if (c.thr > .05 || c.gear || this.w < to) this.calm = 0; else this.w -= (this.w - to * .9) * Math.min(1, h * 9); }      // brought down to idle by hand, while nobody hears it
      if (this.fixed) this.thr = 1;
      this.thrA = Math.pow(this.thr, 1.75);
      if (this.thr < .02 && !this.fixed) {
        const er = (idle - rpm) / idle, low = clamp(er - .2, 0, .5); if (er > -.9 && er < .5) this.idleI = clamp(this.idleI + (er * .7 + low * 5) * h, .35, 3);
        this.idleA = clamp(this.idleI + .9 * er + 7 * low - 3 * this.dN, this.idleI * .6, 3.5 + 7 * low); this.trim = clamp(15 - er * 90 + this.dN * 60, -4, 32);   // 'low': about to stall, so the idle valve opens wide
      } else { this.idleA = this.idleI; this.trim = this.late; }
      if (c.start && rpm > idle * .75) { this.fired = (this.fired || 0) + h; if (this.fired > .4) { c.start = 0; this.fired = 0; } }
      if (rpm > cfg.redline) this.cut = true; else if (rpm < cfg.redline - Math.max(120, cfg.redline * .018)) this.cut = false;
      if (this.fixed) this.cut = false;
      if (!this.fixed && this.thr < .015 && rpm > idle * 1.9 + 500) this.fcut = true;

      /* turbo: full boost from cfg.spool rpm, fading near redline as the turbine chokes. A supercharger has no lag: its boost follows the square of the engine speed */
      if (cfg.boost > 0) {
        const bl = cfg.blower, q = rpm / cfg.spool, sp = clamp((q * Math.min(1, this.ppl / P0) - .3) / .7, 0, 1), fade = 1 - cfg.taper * clamp((rpm / cfg.redline - .6) / .4, 0, 1),
          tgt = cfg.boost * 1e5 * (bl ? Math.min(1, q * q) : sp * sp * (3 - 2 * sp)) * fade * (this.thr > .25 ? 1 : .15);
        const was = this.pb; this.pb += (tgt - this.pb) * h * (this.fixed ? 40 : bl ? 14 : tgt > this.pb ? 2.6 : 7);
        /* the shaft: driven up with the boost, but it coasts down by itself much more slowly than the pressure falls.
           Near redline the boost fades because more air is wanted, not because the wheel slows down: it holds its speed, and moving more air at the same boost takes a little more of it */
        const need = this.tN * Math.min(1, tipSpeed(this.pb / 1e5 / fade) / tipSpeed(cfg.boost)) * (.93 + .07 * Math.min(1, rpm / cfg.redline)), low = this.tN * (.1 + .3 * this.thr * Math.min(1, rpm / cfg.redline)), nw = Math.max(need, low);
        if (bl) this.nt = rpm / 60 * bl; else this.nt += (nw - this.nt) * h * (nw > this.nt ? 9 : .75);
        /* throttle shut on a full charge pipe: the valve opens and lets it out, while the wheel still pushes a little air after it.
           Without a valve the wheel, still at speed, presses the shut pipe up to what it can hold, and every upshift chirps as well */
        const f = this.nt / this.tN, open = c.bov !== 2, lift = !open && this.fcut && this.shiftT > 0, full = open || f < .5 ? was : Math.max(was, cfg.boost * 9e4 * f * f);
        if ((this.thr < .1 || lift) && full > 12000 && this.armed) { this.pv = full; this.vent = 1; this.armed = false; this.sq = 1.9; this.st = this.sa = 0; } if (this.thr > .3 && !lift) { this.armed = true; this.vent = 0; }
        if (this.vent && c.bov === 2) {
          /* No valve. The wheel cannot push into a full pipe: first the air breaks away from the blades and a patch of stalled air circles with the wheel, while the engine still swallows a little (one falling "chirp", about a quarter of a second).
             Then the flow gives way altogether: the pipe empties backwards through the wheel, the wheel catches, fills it again, and so on. sq = flow through the wheel (1.9 = flat out, negative = backwards), sa = seconds since the throttle shut.
             The rhythm is not set anywhere: it follows from the pipe filling and the wheel slowing down. It comes out at about 8 beats a second rising to 14, as in recordings of real cars */
          const n = Math.max(f, .05), ps = cfg.boost * 1e5; this.sa += h;
          if (this.sa < .3) { this.sq += (.25 - this.sq) * 16 * h; this.pv += (.75 * n * n * ps - this.pv) * 7 * h; }
          else {
            const x = this.sq / n - 1, p = this.pv / ps;
            this.sq = clamp(this.sq + 430 * this.ks * ((.3 + .35 * (1 + 1.5 * x - .5 * x * x * x)) * n * n * (1 + 2.5 * this.bp[4]) - p) * h, -2, 3);
            this.pv = clamp(this.pv + 21 * this.ks * (this.sq - .15 - 2 * this.thr) * ps * h, 1, 1.5 * ps); this.st = this.sq < 0 ? 0 : this.st + h; if (this.st > .4 || n < .2) this.vent = 0;
          }
        } else { this.pv *= 1 - h * (this.vent ? 5.5 : 30); if (this.vent) this.pv = Math.max(this.pv, cfg.boost * 1e5 * .16 * f * f * f); if (this.pv < 1500) { this.pv = 0; this.vent = 0; } }
        this.vo += ((this.vent ? 1 : 0) - this.vo) * h * 70;
      } else this.pb = 0;

      /* load machine */
      let T = 0; const J = this.J;
      if (c.mode === 'hold' || c.mode === 'sweep') {
        let tg = c.target;
        if (c.mode === 'sweep') { if (this.sweepT < 0) { this.sweepT = 0; this.sweepW = Math.max(idle * 1.15, cfg.redline * .16); } this.sweepT += h;
          tg = this.sweepT < 1.2 ? this.sweepW : this.sweepW + (cfg.redline * .99 - this.sweepW) * Math.min(1, (this.sweepT - 1.2) / 13); this.sweepDone = this.sweepT > 14.5; }
        const er = this.w - tg / 9.5493; this.loadI = clamp(this.loadI + er * J * 160 * h, 0, this.Tcap * 2); T = clamp(this.loadI + er * J * 28, 0, this.Tcap * 2.5);
      } else { this.loadI = 0; }
      if (c.mode !== 'sweep') { this.sweepT = -1; this.sweepDone = false; }
      if (c.mode === 'torque') T = c.loadT * clamp((rpm - idle * .6) / (idle * .5), 0, 1);

      /* car: clutch, final drive, rolling and air drag, slope */
      if (cfg.cvt) { const lo = cfg.gears[0], tg = clamp(cfg.cvt[1] * (.55 + .45 * c.thr) / 9.5493 * cfg.tyre / Math.max(.3, this.v * cfg.final), cfg.cvt[0], lo); this.vr = (this.vr || lo) + (tg - (this.vr || lo)) * Math.min(1, h * 6); }
      const eta = cfg.cvt ? ETA_BELT : ETA, gr = this.gear ? this.ratio(this.gear) * cfg.final : 0, M = cfg.mass + DRIVER;
      let F = 0;
      if (gr && this.clutch > 0) {
        /* the clutch slips at a launch speed that rises with the throttle, and closes once the car has caught up */
        const wg = this.v / cfg.tyre * gr, bite = Math.max(idle * 1.2, cfg.redline * .5 * c.thr), eng = this.clutch * Math.max(clamp((rpm - Math.max(idle * .85, bite * .85)) / (idle * 1.1 + 400), 0, 1), clamp((wg * 9.5493 - bite * .75) / (bite * .2), 0, 1)), cap = this.Tcap * eng;
        const locked = clamp((this.w - wg) * J * 420, -cap, cap); T += locked; /* the cush drive smooths the firing pulses before they reach the tyre */
        this.Fw += (locked * gr * eta / cfg.tyre - this.Fw) * Math.min(1, h * 45); const grip = M * 9.81 * (cfg.grip || GRIP); F = clamp(this.Fw, -grip, grip);
        if (c.hold) { this.own = c.hold; c.hold = 0; } this.own = Math.max(0, (this.own || 0) - h);      // seconds during which an automatic stays in the gear the driver has chosen, unless the engine would stall or run too fast
        if (c.auto && this.shiftT <= 0 && this.clutch >= 1) {
          if (rpm > cfg.redline * .965 && this.gear < cfg.gears.length && c.thr > .2) this.auto = this.gear + 1;
          else if (this.gear > 1 && this.own > 0) { if (wg * 9.5493 < idle * 1.3) this.auto = this.gear - 1; }
          else if (this.gear > 1 && wg * 9.5493 * cfg.gears[this.gear - 2] / cfg.gears[this.gear - 1] < cfg.redline * (c.thr > .7 ? .82 : .45)) this.auto = this.gear - 1;
        }
      }
      else this.Fw = 0;
      if (this.auto) { c.gear = this.auto; this.auto = 0; }
      this.s += this.v * h; if (this.s > LOOP) this.s -= 2 * LOOP;
      const v = this.v, res = v > .02 || F > 0 ? M * 9.81 * .012 + .5 * 1.2 * cfg.cda * v * v : 0, slope = M * 9.81 * Math.sin(Math.atan(c.grade / 100)) * (this.gear || v > .02 ? 1 : 0);
      this.v = Math.max(0, v + (F - res - slope - c.brake * M * 8.5) / (M * 1.06) * h);
      if (v < .05 && this.v >= .05) { this.time0 = this.t; } if (this.v < .05) this.time0 = -1;
      if (this.time0 >= 0 && v < 27.78 && this.v >= 27.78) this.t100 = this.t - this.time0;
      this.Tload = T; this.Tb += (T - this.Tb) * Math.min(1, h * 5);
    }

    /* Eight sounds (SOUNDS), each from its own place on the vehicle (sources()). Five come from the engine: A and B = tailpipes of the two banks, I = intake, M = engine block, C = compressor, blow-off valve and starter; and F and R = front and rear tyres, W = wind.
       Pipes, shell, block and ground are added afterwards by the filters from acoustics(). */
    render(A, B, N, I, M, C, F, R, W) {
      const fs = this.fs, c = this.ctl, cfg = this.cfg, sn = this._sn, tb = this.tb, wob = this.wob, dc = this.dc, lps = this.lps; let k = this.ck | 0; this.aud = !!A;
      const fr = 14500, kh = 1 - Math.exp(-fr / fs), kl = 1 - Math.exp(-42000 * (1 - .4 * cfg.muffler) / fs), kt = 1 - Math.exp(-2 * PI * 2000 / fs), kw = 1 - Math.exp(-2 * PI * 45 / fs), kv = 1 - Math.exp(-2 * PI * 220 / fs);
      /* a turbine in the exhaust stands in the way of every pulse: it takes off the edge, less so once the wastegate opens. Behind a closed exhaust valve only the low notes get through */
      const tb1 = this.tn && !cfg.blower ? 1 : 0, kT = 1 - Math.exp(-2 * PI * 620 / fs), kF = 1 - Math.exp(-2 * PI * 520 / fs), kR = 1 - Math.exp(-2 * PI * 230 / fs), kQ = 1 - Math.exp(-2 * PI * 55 / fs), rum = 2.3 * c.vAir * this.rz * Math.sqrt(fs / 48000), tl = this.tl, rn = this.rn, blow = this.tn && !cfg.blower ? .35 : cfg.itb ? 1.6 : .8, kI = cfg.itb ? .4 : .22;
      const two = this.ng > 1, tur = (two ? .3 : .5) * c.vAir * this.az * (tb1 ? 1.5 : 1), calm = 1.8e-4 / this.Gx, wander = 5.5 * c.vary * Math.min(1, this.dT / 40);
      const sh = Math.min(1, this.show);                    // start-up bark: the hot gas sweeps the pipes through their resonances, so the level is held more firmly than while driving
      /* what the wheels meet on a road that is not even (ground): once struck, a hole is done with, and rings on */
      let hF = c.hitF, hR = c.hitR; c.hitF = c.hitR = 0; if (c.loose || hF || hR) this.gT0 = 1; else if (this.gT0) this.gT0 = Math.max(0, this.gT0 - N / fs); const rough = this.gT0 > 0; this.gG = GRAVEL * Math.sqrt(this.roll) * Math.min(1, this.v / 3) * Math.sqrt(Math.max(.3, this.v) / 14);
      for (let s = 0; s < N; s++) {
        if (k-- <= 0) { this.control(32 / fs); k = 31; }
        let s0 = 0, s1 = 0; for (let q = 0; q < this.K; q++) { this.tick(); s0 += sn[0]; s1 += sn[1]; }
        if (!A) continue;
        s0 /= this.K; s1 /= this.K; const h = this.lastEnd;
        if (tb1) { const k = .3 + .25 * Math.min(1, this.pb / (cfg.boost * 1e5)); tl[0] += kT * (s0 - tl[0]); s0 = tl[0] + k * (s0 - tl[0]); if (two) { tl[1] += kT * (s1 - tl[1]); s1 = tl[1] + k * (s1 - tl[1]); } }
        const fl = this.flap; if (fl < .995) { const k = .12 + .88 * fl; tl[2] += kF * (s0 - tl[2]); s0 = tl[2] + k * (s0 - tl[2]); if (two) { tl[3] += kF * (s1 - tl[3]); s1 = tl[3] + k * (s1 - tl[3]); } }
        /* a tailpipe radiates the rate of change of its mass flow; the flow is turbulent, so the noise swells and dies with every pulse */
        tb[0] += kt * (this.rnd() - tb[0]); { const u = Math.abs(s0); s0 *= 1 + tur * u / (u + calm) * tb[0]; } h[0] += kh * (s0 - h[0]);
        wob[0] += kw * (this.rnd() * wander * 9 - wob[0]);       // hot and cool gas slugs change the travel time a little
        let a = (s0 - h[0]) * fr * this.Gx * c.vEx, b = 0;
        if (two) { tb[1] += kt * (this.rnd() - tb[1]); { const u = Math.abs(s1); s1 *= 1 + tur * u / (u + calm) * tb[1]; } h[1] += kh * (s1 - h[1]); wob[1] += kw * (this.rnd() * wander * 9 - wob[1]); b = (s1 - h[1]) * fr * this.Gx * c.vEx; }
        /* induction: runner flow heard through the throttle opening */
        const mi = this.mRun * (1 + .2 * c.vAir * this.az * tb[0]); if (this.fresh) { this.fresh = false; this.lastIn = mi; this.mlp = this.mechP / this.n; } const di = (mi - this.lastIn) * fs; this.lastIn = mi; this.inLP += kI * (di - this.inLP);
        let x = this.inLP * this.Gx * (.12 + .88 * this.thr) * 1.1 * blow / this.ng * c.vIn;
        /* block: knocked by the pressure rise of each explosion */
        const mp = this.mechP / this.n, dp = mp - this.mlp; this.mlp = mp; this.mbp += .55 * (dp - this.mbp); let m = this.mbp * 4e-5 * c.vMech;
        a = dc[0] = .9965 * (dc[0] + a - dc[1]) + (dc[1] = a, 0); lps[0] += kl * (a - lps[0]); a = lps[0];
        if (two) { b = dc[2] = .9965 * (dc[2] + b - dc[3]) + (dc[3] = b, 0); lps[1] += kl * (b - lps[1]); b = lps[1]; }
        /* the stream of gas also rumbles: slow, irregular surges below 300 Hz. Recordings of real cars have far more down there than evenly firing cylinders alone would give */
        tl[4] += kR * (this.rnd() - tl[4]); tl[5] += kR * (tl[4] - tl[5]); tl[6] += kQ * (tl[5] - tl[6]); { const z = rum * (.45 + .55 * this.thr) * this.env * (tl[5] - tl[6]); a += z; if (two) b += z; }
        x = dc[4] = .9965 * (dc[4] + x - dc[5]) + (dc[5] = x, 0); m = dc[6] = .9965 * (dc[6] + m - dc[7]) + (dc[7] = m, 0);
        /* loudness levelling so idle stays audible next to full load. It follows what an ear hears, not the deep bass, and is slow enough to leave every hit its punch */
        const mix = (two ? .85 * (a + b) : a) + .5 * x + .5 * m; lps[2] += kv * (mix - lps[2]); let lv = Math.abs(mix) * .85 + Math.abs(mix - lps[2]) * .65;
        if (two) { const d = .85 * (a - b); lps[3] += kv * (d - lps[3]); const ld = Math.abs(d) * .85 + Math.abs(d - lps[3]) * .65; lv = .85 * Math.sqrt(lv * lv + ld * ld); }   // two tailpipes in opposite phase cancel in the sum but not in the ears
        this.env += (lv - this.env) * (lv > this.env ? 26 + 50 * sh : 2.2 + 12 * sh) / fs; if (c.start && this.bt < 0 && this.env < .05) this.env = .05; const gv = c.vol * .81 * this.ease * this.up * (.62 + .38 * fl) * (c.dyn === 1 ? this.lev : Math.pow(this.lev, c.dyn)) / Math.pow(.0016 + this.env, .6) * (sh > .01 ? Math.pow(.07 / (.0016 + this.env), .4 * sh) : 1);
        A[s] = a * gv; B[s] = b * gv; if (I) { I[s] = x * gv; M[s] = m * gv; } if (C) C[s] = ((this.tn ? this.charge(fs) * c.vTur : 0) + (this.sv > .001 ? this.starter(fs) * c.vSt : 0)) * c.vol;
        if (F) { const g = this.v > .3 ? c.vRoll * c.vol : 0; F[s] = g && g * this.tread(fs, rn, 0, this.rnd()); R[s] = g && g * this.tread(fs, rn, 5, (this.dice = this.dice * 16807 % 2147483647) / 1073741823.5 - 1); W[s] = g && g * this.wind(fs, rn);
          if (rough && g) { F[s] += g * this.ground(fs, this.gF, c.loose, hF); R[s] += g * this.ground(fs, this.gR, c.loose, hR); hF = hR = 0; } }      // the rear tyres have dice of their own
      }
      this.ck = k;
    }

    /* Starter motor, one sample. Measured on 14 cold starts of modern superbikes and 5 of fast cars. It is a coarse grinding between 1 and 3 kHz rather than a note:
       the pinion's teeth meet at some 1,700 per second, and because the pinion never runs quite true the note is split by the motor's own turning into a dense bundle, all of it scraping.
       Every squeeze drags the bundle down by a third; past top dead centre the clutch lets go and it drops back by some 11 dB; the next squeeze grabs with a bite, eight times a second.
       Below it the engine's body thuds. From behind a car only a breath of all this is left */
    starter(fs) {
      const y = this.sp, on = this.ctl.start && this.bt < 0, dt = 1 / fs, w = this.rnd(), bike = this.sB; this.sa1 += dt; let o = 0;
      if (this.sa1 < .1) { y[4] = .5 * y[4] + .5 * w; o = .6 * (w - y[4]) * Math.exp(-this.sa1 / .003); }                                    // relay
      if (on) this.sw += (this.mw - this.sw) * Math.min(1, 300 * dt); else { this.sw *= 1 - 6 * dt; this.sv *= 1 - 25 * dt; }
      if (this.sK) { this.sK = 0; y[8] = 1; } y[8] *= 1 - 60 * dt;
      const tl = on ? .38 + .62 * this.sL * (this.sL > 0 ? 1 : 0) : 0; y[1] += (tl - y[1]) * Math.min(1, (tl > y[1] ? 700 : 70) * dt); y[9] += ((on ? this.sN : 0) - y[9]) * Math.min(1, 60 * dt);
      const tt = on && this.sL > 0 ? .3 + 1.55 * Math.max(0, this.sL - .55) : 0; y[3] += (tt - y[3]) * Math.min(1, (tt > y[3] ? 350 : 130) * dt);      // the note sounds only while the teeth push: each squeeze is one falling chirp, never a glide back up
      if (bike) return this.sG * (o + this.sv * Math.min(1, this.sw / 8) * this.gears(fs, y, w));
      y[2] += (w - y[2]) * .03; const m = y[0] = (y[0] + this.sw * this.sZ * dt) % (200 * PI), t = this.sT * m, l = y[1] * (1 + .8 * y[8]);
      const run = 1 + .6 * Math.sin(m) + .45 * Math.sin(2 * m + 1) + .25 * Math.sin(3 * m + 2.2), rough = 1 + 4 * y[2];                          // pinion out of true, uneven teeth
      const teeth = (Math.sin(t) + .55 * Math.sin(2 * t + .7) + .3 * Math.sin(.45 * t + 2)) * run * rough;
      const k = 2 * Math.sin(PI * Math.min(.2, this.sw * this.sZ * this.sT * 1.15 / (2 * PI) / fs)), kb = 2 * Math.sin(PI * 68 / fs);
      y[5] += k * y[6]; y[6] += k * (w * (1 + .5 * Math.sin(t)) - y[5] - .7 * y[6]);                                                          // the scraping, coloured by the same teeth
      y[7] += kb * y[10]; y[10] += kb * (w - y[7] - .5 * y[10]);                                                                              // the thud of the block
      const body = y[10] * (.5 + y[9]), sv = this.sv * Math.min(1, this.sw / 8);
      y[11] += (1 - Math.exp(-2 * PI * 5000 / fs)) * (sv * (.45 + .55 * l) * (.05 * y[3] * teeth + .75 * y[6] + .3 * w) - y[11]);
      return this.sG * (.3 * o + y[11] + sv * body);
    }
    /* a motorcycle's starter gears: the motor's pinion on the idler and the idler on the starter clutch mesh at two rates that rise and fall together, so four or five lines slide down side by side in every squeeze. They reach the ear through the engine cases, mixed with a broad scrape */
    gears(fs, y, w) {
      const S = Math.sin, a = 2 * PI, G = this.sF, f = this.sw * this.sZ * this.sT / a, e = this.sp[8]; y[2] += .02 * (w - y[2]);
      y[12] += f * (1 + .5 * y[2]) / fs; if (y[12] >= 1) y[12] -= 1; y[13] += f * this.sR * (1 + .4 * y[2]) / fs; if (y[13] >= 1) y[13] -= 1; const p = a * y[12], q = a * y[13];
      const tone = .5 * S(p) + .9 * S(2 * p + 1) + .6 * S(3 * p + 2) + .3 * S(4 * p) + .2 * S(6 * p + 1) + .3 * S(2 * q) + .7 * S(3 * q + 1) + .3 * S(4 * q) + .6 * S(5 * q + 2) + .3 * S(7 * q + 1);
      const h = Math.min(1.3, y[3]), x = (1 + .5 * e) * ((.09 + .91 * h) * .46 * tone * (1 + 4 * y[2]) + (.4 + .6 * h) * 1.05 * w * (1 + .35 * S(q)));      // between squeezes the notes all but vanish and the scrape stays
      const k1 = 2 * S(PI * G[0] / fs), k2 = 2 * S(PI * G[1] / fs), kb = 2 * S(PI * 68 / fs);
      y[14] += k1 * y[15]; y[15] += k1 * (x - y[14] - .9 * y[15]); y[16] += k2 * y[17]; y[17] += k2 * (x - y[16] - .9 * y[17]); y[7] += kb * y[10]; y[10] += kb * (w - y[7] - .5 * y[10]);
      return .5 * y[15] + .4 * y[17] + .035 * x + 2.2 * y[10] * (.5 + y[9]);
    }
    /* the tyres of one axle, one sample; o: where in y this axle has its memory, w: noise, as each rolls over its own piece of road. The tread slaps the road at a rate set by speed and tyre size, spread out by the rough surface */
    tread(fs, y, o, w) {
      const k = 2 * Math.sin(PI * clamp(this.v * this.fT, 160, 1900) / fs);
      y[o] += k * y[o + 1]; y[o + 1] += k * (w - y[o] - 1.1 * y[o + 1]); y[o + 2] += .012 * (w - y[o + 2]); return this.gT * (y[o + 1] + 2.2 * y[o + 2]);
    }
    /* One axle on gravel and through holes, one sample; y: its memory.
       loose: how much of the ground is loose stones, 0 .. 1. Stones are squeezed and turned over, some 20 in every metre: each a short, dull crunch without a pitch, and below them the tyre rolls over what is uneven. Nothing in it may ring: a filter that rings makes bubbles out of stones, and out of a hole a drum.
       hit: how hard the wheel struck the edge of a hole just now, m/s: a low thud that swells within some thousandths of a second and is gone after a tenth */
    ground(fs, y, loose, hit) {
      const die = () => (this.gd = this.gd * 48271 % 2147483647) / 2147483647, w = 2 * die() - 1, v = this.v, low = f => 2 * PI * f / fs;
      if (hit) y[6] = Math.min(1.5, y[6] + hit / 4); y[6] *= 1 - 32 / fs; y[7] += 190 / fs * (y[6] - y[7]);
      const k = low(95); y[4] += k * (w - y[4]); y[5] += k * (y[4] - y[5]);
      let o = y[7] * HOLE * y[5];
      if (loose) {
        const many = Math.min(600, 20 * v); if (die() < many / fs) y[0] += (.4 + die()) * 14 / Math.sqrt(many + 30); y[0] *= 1 - 230 / fs;
        const t = low(700 + 15 * Math.min(40, v)); y[1] += t * (w * y[0] - y[1]); y[2] += t * (y[1] - y[2]); y[3] += low(170) * (y[2] - y[3]);
        o += loose * this.gG * (y[2] - y[3] + 2.5 * y[5]);
      }
      return o;
    }
    /* wind, one sample: a low rush that grows faster than anything else */
    wind(fs, y) { const a = 1 - Math.exp(-2 * PI * (160 + 9 * this.v) / fs); y[3] += a * (this.rnd() - y[3]); y[4] += a * (y[3] - y[4]); return this.gW * 5 * y[4]; }
    /* Compressor and blow-off valve, one sample. The whistle is the wheel itself: one push per blade, six of them, two per turn, and hardly anything once per turn.
       In recordings of real turbos it stands 10-21 dB clear of the sound around it, and the air drawn through the wheel rushes along with it.
       Letting go of the throttle, the charge pipe empties through the valve as a noisy jet whose pitch and loudness follow its speed.
       ctl.bov: 0 = back into the intake (as the factory does), 1 = into the open air, 2 = no valve, so the air beats its way back through the wheel (compressor surge). */
    charge(fs) {
      const tp = this.tp, bp = this.bp, f = this.nt / this.tN, c = this.ctl; let y = 0, beat = 0;
      bp[4] += .004 * (this.rnd() - bp[4]);                                   // slow unevenness of the flow
      if (this.vo > .003 && this.pv > 0) {
        const m = c.bov, U = Math.min(1, Math.sqrt(2 * this.pv / 1.2) / 343), w = this.rnd();
        let g = this.vo * Math.pow(U, 1.6), fc = m === 1 ? 1100 + 3400 * U : 380 + 900 * U, q = m === 1 ? .9 : .55;
        /* The stalled patch circles the wheel at about a third of its speed: a tone that falls as the wheel slows and dips a little further in every beat. It carries the sound, as in recordings of real cars; the air bursting backwards adds a bright hiss around 4 kHz */
        if (m === 2) {
          const A = this.sa < .3, n = Math.max(.2, f), k = 1 - Math.exp(-700 / fs), b = this.sq < 0 ? -this.sq : .2 * this.sq, z = this.vo * Math.pow(Math.min(1, Math.sqrt(this.cfg.boost / 6e-6) / 343), 1.6) / Math.pow(n, .7);
          bp[3] += k * ((A ? .22 * f : b) - bp[3]); bp[8] += k * ((A ? 1.1 * f : .25 * f + .75 * b) - bp[8]); beat = Math.min(1, bp[3]); g = z * Math.pow(bp[3], 1.5) / Math.pow(n, .3) * .26; fc = 2000 + 2200 * f;
          bp[5] += this.nt * (.35 * (.9 + .16 * Math.min(1.2, this.pv / (this.cfg.boost * 1e5 * f * f + 1))) + (A ? .1 * Math.max(0, this.sq) : 0)) * (1 + .4 * bp[4]) / fs; if (bp[5] >= 1) bp[5] -= 1;
          bp[9] += .02 * (w - bp[9]);   // the patch is ragged, so the tone is rough
          y = (1 + 5.5 * bp[9]) * (Math.sin(2 * PI * bp[5]) + .25 * Math.sin(4 * PI * bp[5] + 1)) * z * Math.pow(bp[8], 1.5) / Math.pow(n, .4) * .62;
        }
        const k = 2 * Math.sin(PI * Math.min(.16, fc / fs)); bp[0] += k * bp[1]; bp[1] += k * (w - bp[0] - q * bp[1]);   // resonant band of the jet
        y += (m === 1 ? 1.1 * bp[1] + .3 * (w - bp[2]) : m ? 1.5 * bp[1] : .9 * bp[1]) * g; bp[2] = w;
        y *= m === 2 ? .27 : m === 1 ? .56 : .63;                               // level against the engine: in recordings the first beat of a surge about equals full throttle, the rest lies well below it
      }
      const a = f * f * f * (1 + 9 * bp[4]) * (1 + 2 * beat) / Math.sqrt(this.tn) * (this.cfg.blower ? 1 : .7), bl = this.cfg.blower;
      for (let j = 0; j < this.tn; j++) {
        tp[j] += this.nt * (1 - .017 * j + .05 * bp[4]) / fs; if (tp[j] >= 1) tp[j] -= 1; const p = 2 * PI * tp[j], hi = clamp((.45 * fs - 6 * this.nt) / 2000, 0, 1);
        y += bl ? a * (.1 * Math.sin(p) + .07 * Math.sin(2 * p + 1) + .16 * hi * Math.sin(6 * p + j)) : a * (.01 * Math.sin(p) + .03 * Math.sin(2 * p + 1) + .08 * hi * Math.sin(6 * p + j));
      }
      if (!bl) { const k = 2 * Math.sin(PI * Math.min(.16, 3.2 * this.nt / fs)); bp[6] += k * bp[7]; bp[7] += k * (this.rnd() - bp[6] - 1.3 * bp[7]); y += .3 * a * this.tn * bp[7]; }   // rush of air
      return y;
    }
    /* put the car on the road at s metres from the listener, already moving at v m/s in gear g */
    launch(s, v, g) {
      const cfg = this.cfg; this.s = s; this.v = v; this.gear = this.reqGear = this.ctl.gear = g; this.shiftT = 0; this.auto = 0; this.Fw = 0; this.fcut = false; this.clutch = 1; this.vr = 0;
      if (g && v > 1) { if (cfg.cvt) this.vr = clamp(cfg.cvt[1] / 9.5493 * cfg.tyre / (v * cfg.final), cfg.cvt[0], cfg.gears[0]); this.w = clamp(v / cfg.tyre * this.ratio(g) * cfg.final, cfg.idle / 9.5493, cfg.redline / 9.5493); this.thr = this.ctl.thr; this.pb = cfg.boost * 8e4 * Math.min(1, this.w * 9.5493 / cfg.spool); this.nt = this.tN * .9; }
    }

    snap(full) {
      const o = this.avg, rpm = this.w * 9.5493, pw = o.tq * this.w;
      const s = { rpm, phi: this.phi, tq: o.tq, kw: pw / 1e3, map: this.fixed ? o.map : this.ppl, ve: o.ve, egt: o.egt, pmax: o.pmax, xr: o.xr,
        bsfc: pw > 500 ? o.fuel * this.w / (4 * PI) * this.q / pw * 3.6e9 : 0, thr: this.thr, pb: this.pb, load: this.Tb, gear: this.gear, vr: this.vr || 0, req: this.reqGear, cgear: this.ctl.gear, v: this.v, s: this.s, nt: this.nt, cut: this.cut, ret: this.ret || 0, cam: this.camF,
        t100: this.t100, sweep: this.sweepT, done: !!this.sweepDone, cyc: this.cycles, bang: this.bang }; this.bang = 0;                // bang = strongest backfire since the page last asked, for the flames
      if (full) { s.trace = this.trace.slice(); s.pin = this.pin.slice(); s.pex = this.pex.slice(); }
      return s;
    }
    /* small state that survives the move from page to audio thread */
    carry() { return { vr: this.vr, s: this.s, phi: this.phi, w: this.w, v: this.v, gear: this.gear, reqGear: this.reqGear, idleI: this.idleI, Tex: this.Tex, ppl: this.ppl, thr: this.thr, pb: this.pb, Tf: this.Tf }; }
    adopt(o) { Object.assign(this, o); }
  }

  /* one steady full-throttle dyno point */
  function point(cfg, rpm) {
    const fs = Math.max(26000, rpm * 6 / 1.1), s = new Sim(fs); s.fixed = true; s.w = rpm / 9.5493; s.thr = 1; s.ppl = P0 + 1e5 * cfg.boost; s.pb = 0; s.Tex = 1100; s.ctl.thr = 1; s.ctl.pops = 0;
    s.configure(cfg);
    const warm = 9, meas = 3; let tq = 0, ve = 0, fuel = 0, pm = 0, egt = 0, map = 0, xr = 0, pb = 0, got = 0, last = 0;
    while (got < meas) {
      s.render(null, null, 256);
      if (s.cycles !== last) { last = s.cycles; if (last > warm) { got++; const a = s.avg; tq += a.tq; ve += a.ve; fuel += a.fuel; pm += a.pmax; egt += a.egt; map += a.map; xr += a.xr; pb += s.pb; } }
    }
    tq /= meas; const kw = tq * rpm / 9549.3;
    return { rpm, tq, kw, ve: ve / meas, pmax: pm / meas, egt: egt / meas, map: map / meas, xr: xr / meas, pb: pb / meas, bsfc: kw > .5 ? fuel / meas * rpm / 120 * s.q / kw * 3.6e6 : 0, ret: s.ret || 0 };
  }
  function curveRpms(cfg) { const a = Math.max(800, cfg.redline * .13), n = 30, o = []; for (let i = 0; i <= n; i++) o.push(Math.round((a + (cfg.redline - a) * i / n) / 10) * 10); return o; }

  /* What lies between the gas and the outside of the vehicle, as impulse responses, one for each sound of render().
     Exhaust: a two-chamber silencer solved as a chain of pipes, plus the ringing of its steel shell. by 'out' = out in the open, 'in' = as heard inside a closed car (a motorcycle has no inside).
     The way from there to the ear is the work of Ears. Each sound is made as loud as it should be at the usual place (EAR), or in the driver's seat. No recording is used anywhere. */
  function acoustics(cfg, by, fs) {
    const car = cfg.mass >= 400, inside = by === 'in' && car, N = Math.round(fs * .13), mu = cfg.muffler;
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 1073741823.5 - 1; }, buf = () => new Float32Array(N);
    const mode = (h, f, t60, a, at = 0) => { const d = Math.exp(-6.91 / (t60 * fs)), w = 2 * PI * f / fs; let e = a, n = Math.round(at * fs); for (let i = n; i < N && Math.abs(e) > 1e-6; i++) { h[i] += e * Math.sin(w * (i - n + 1)); e *= d; } };
    const lowpass = (h, fc) => { const k = 1 - Math.exp(-2 * PI * fc / fs); let y = 0; for (let i = 0; i < N; i++) h[i] = y += k * (h[i] - y); return h; };
    const norm = h => { let e = 0; for (const v of h) e += v * v; e = 1 / Math.sqrt(e || 1); for (let i = 0; i < N; i++) h[i] *= e; return h; };

    /* silencer: [length m, area, wool] sections; waves split at every change of area, lose treble to the wool, and reflect at the open end. Its build sets which notes pass:
       'cham' several closed chambers in a row (commuters), 'str' one straight perforated pipe packed with wool, 'twin' a small box amidships and a big one at the tail, 'short' next to nothing */
    const kind = cfg.sil || (car ? 'twin' : cfg.cvt || cfg.mass < 170 ? 'cham' : 'str'), Lm = cfg.mlen || (car ? .55 : .42), size = Lm / .47;
    const SIL = { cham: [[.1, 1, 0], [.3, 1 + 10 * mu, .25], [.1, .7, 0], [.24, 1 + 7 * mu, .25], [.08, .65, 0], [.36, 1 + 5 * mu, .4], [.45, .85, 0]], str: [[.12, 1, 0], [1, 1 + 4.4 * mu, 1.4], [.3, 1, 0]],
      twin: [[.1, 1, 0], [.42, 1 + 3 * mu, .8], [1.35, .95, 0], [.3, 1 + 6 * mu, .3], [.06, .9, 0], [.62, 1 + 5 * mu, .5], [.28, .95, 0]], short: [[.08, 1, 0], [.45, 1.6 + 7 * mu, .7], [.08, .9, 0], [.4, 1.4 + 3 * mu, .5], [.22, 1, 0]] }[kind];
    const silencer = shift => {
      const S = SIL.map(([l, a, wool], i) => ({ n: Math.max(2, Math.round(l * Lm * (i % 2 ? shift : 1) / 470 * fs)), a, wool })), h = buf();
      for (const q of S) { q.f = new Float64Array(q.n); q.b = new Float64Array(q.n); q.y = 0; q.z = 0; q.g = !q.wool ? .99 : kind === 'cham' ? .97 : .94; q.k = 1 - Math.exp(-2 * PI * (q.wool ? 21000 * Math.pow(.14, mu * q.wool) : 22000) / fs); }
      let ref = 0;
      for (let i = 0; i < N; i++) {
        const out = S.map(q => { const j = i % q.n; return [(q.y += q.k * (q.f[j] - q.y)) * q.g, (q.z += q.k * (q.b[j] - q.z)) * q.g]; }), j = q => i % q.n;
        S[0].f[j(S[0])] = i ? 0 : 1;                                             // the pulse goes in; nothing comes back from the engine side
        for (let s = 0; s < S.length - 1; s++) { const A1 = S[s].a, A2 = S[s + 1].a, p = 2 * (A1 * out[s][0] + A2 * out[s + 1][1]) / (A1 + A2); S[s].b[j(S[s])] = p - out[s][0]; S[s + 1].f[j(S[s + 1])] = p - out[s + 1][1]; }
        const L = S[S.length - 1], e = out[S.length - 1][0]; ref += .35 * (e - ref); L.b[j(L)] = -.8 * ref; h[i] = e - .8 * ref * .3;
      }
      return norm(h);
    };
    /* the steel shell rings too: a round can, a flat oval box and a folded chamber box each have their own row of notes */
    const RING = { cham: [1, 1.38, 1.93, 2.35, 3.08, 3.72, 4.9, 6.1, 7.4], str: [1, 1.71, 2.62, 3.4, 4.63, 5.9, 7.2, 8.8, 10.5], twin: [1, 1.52, 2.08, 2.71, 3.33, 4.17, 5.3, 6.6, 8.1], short: [1, 2.2, 3.05, 4.4, 5.2, 6.9, 8.3, 9.7, 11.6] }[kind];
    /* (steel walls are 15-25 dB quieter than the open pipe: they colour the note, they do not carry it) */
    const shell = tune => { const h = buf(), f0 = 420 / Math.pow(size, .85) * tune; RING.forEach((q, i) => mode(h, f0 * q * (1 + .03 * rnd()), (kind === 'str' || kind === 'short' ? .03 : .05) / Math.sqrt(q), (i % 2 ? -1 : 1) / Math.pow(q, .35))); return norm(h); };

    /* as loud as `gain` over the range that carries the sound of an engine, measured on what reaches the two ears */
    const even = (h, pair, gain) => { let e = 0, n = 0; for (let f = 60; f < 2200; f *= 1.18, n++) for (const h of pair) { const w = 2 * PI * f / fs, c = 2 * Math.cos(w); let a = 0, b = 0; for (let i = 0; i < h.length; i++) { const t = h[i] + c * a - b; b = a; a = t; } e += a * a + b * b - c * a * b; } e = gain / Math.sqrt(e / n / 2); return h.map(v => v * e); };
    const pipe = [silencer(1), silencer(1.05)], ring = [shell(1), shell(1.04)];
    for (let b = 0; b < 2; b++) {
      const h = pipe[b], q = ring[b], w = .06 + .08 * mu; for (let i = 0; i < N; i++) h[i] += w * q[i]; lowpass(h, 15000 * Math.pow(.03, mu)); norm(h);
      if (inside) { lowpass(lowpass(h, 1500), 2600); norm(h); for (const [f, a] of [[58, .03], [91, .025], [134, .02]]) mode(h, f, .09, a); norm(h); }   // through the floor and rear bulkhead, with the cabin's own boom
    }
    const V = cfg.rotors ? cfg.rotors * swept(cfg) * 1.5 / 1e3 : cfg.cyl.length * PI / 4 * cfg.bore ** 2 * cfg.stroke / 1e6, box = buf(); box[0] = 2; for (const [f, t, a] of [[150 / Math.cbrt(V / 2), .03, .10], [330 / Math.cbrt(V / 2), .02, .12], [690, .012, .14], [1240, .008, .12]]) mode(box, f, t, a); lowpass(box, inside ? 2600 : 5200); norm(box);
    const block = buf(); [620, 940, 1310, 1720, 2260, 2890, 3650, 4600].forEach((f, i) => mode(block, f * Math.pow(Math.max(.3, V / cfg.cyl.length) / .5, -.18), .011 - .0007 * i, (i % 2 ? -1 : 1) * (1 - .07 * i))); if (inside) lowpass(block, 1800); norm(block);
    const air = buf(); air[0] = 1; lowpass(air, inside ? 2200 : 9000); norm(air); const open = air.subarray(0, Math.round(fs * .006));
    /* the tyres, in a closed car: through floor and wheel arches comes the rumble, hardly any of the hiss */
    const under = inside ? norm(lowpass(lowpass(open.slice(), 420), 800)) : open;
    /* the tyres of both axles together are as loud as it says here; the nearer axle has the larger share of it */
    const axles = (all, S) => { const p = EAR(cfg), [f, r] = S.map(q => inside ? 1 : loud(q, Ears.way(q, p, 0, 1, 0).r, 0)), n = all / Math.hypot(f, r); return [f * n, r * n]; }, gain = inside ? [.7, .7, .9, .7, .6, ...axles(.6, sources(cfg).slice(5, 7)), .6] : [1, 1, .4, car ? .12 : .3, .4, ...axles(.4, sources(cfg).slice(5, 7)), .4];
    return [...pipe, box, block, open, under, under, open].map((h, i) => even(h, reach(cfg, inside ? 'in' : 'out', fs, h, i, null), gain[i]));
  }
  /* Rough ground and things around the vehicle: what they scatter comes from everywhere, a little later and different at each ear. hits: when and how loud, [left, right]; the treble is lost on the way (dull) */
  const dull = (h, fs) => { const k = 1 - Math.exp(-2 * PI * 2600 / fs); let y = 0; for (let i = 0; i < h.length; i++) h[i] = y += k * (h[i] - y); return h; };
  function hits(fs) { let sd = 40; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 1073741823.5 - 1; }, K = 70; return [0, 1].map(() => Array.from({ length: K }, (_, j) => [Math.round((.004 + .075 * (j + .5 + .5 * rnd()) / K) * fs), Math.sign(rnd()) * Math.exp(-3.6 * j / K) / 4.2])); }
  const scatter = fs => hits(fs).map(l => { const o = new Float32Array(Math.round(.081 * fs)); for (const [i, a] of l) o[i] += a; return dull(o, fs); });
  /* Where the sounds leave the vehicle, in the order of render(): bank A, bank B, intake, block, compressor (with it the starter), front tyres, rear tyres, wind. x = metres ahead of its middle, y = up, z = to its right; to = points ahead (1) or back (-1); m, k: how loud it is, m + k straight in front of the opening, m beside it, m - k behind it; w: its share in what is scattered.
     fall: its loudness falls with the distance to this power; for a tailpipe a little less than in empty air (1), as in a recording. size: closer than so many metres it hardly gets louder, as it is no point.  The engine is shut in: what gets out comes from all around its bay and off the road and is soon lost with the distance; it points nowhere, but further back the body stands in the way (m - k there, m everywhere else).
     The tyres are heard where they touch the road, on both sides (wide): the near one is the one that counts, so its place moves over to the side of the ear; and as it is on the ground (down), there is no second way by the ground. The wind breaks at the windscreen and its pillars, or at the rider. Neither points anywhere (to: []).
     cfg.ahead: where the engine sits, when that is not in front. cfg.axles: how far ahead of the middle the front and the rear wheels are, cfg.eye: the driver's eye, [ahead, up], both from the 3D model. cfg.pipes: every tailpipe of the 3D model, [ahead, to the right, and which way it points: ahead, up, right].
     to: a list, as the tailpipes of one bank may point in different directions. beam: low notes spread around the end of a pipe, high ones shoot straight out of it (beam()): the crack of a backfire is sharp for whom the pipe points at, and dull for all others. share: about how much of the whole it is at full throttle, for the recording level */
  const AHEAD = [[1, 0, 0]], mean = (l, k) => l.reduce((s, p) => s + p[k], 0) / l.length;
  const SOUNDS = 8;
  function sources(cfg) {
    const car = cfg.mass >= 400, [front, rear] = cfg.axles || (car ? [1.35, -1.35] : [.72, -.72]), eye = cfg.eye || (car ? [-.2, 1.15] : [0, 1.5]), a = cfg.ahead, two = Math.max(...groups(cfg)) > 0, x0 = car ? -2.2 : -.7, all = cfg.pipes || (two ? [-.5, .5] : [car ? .45 : .22]).map(z => [x0, z, -1, 0, 0]), parts = two && all.some(p => p[1] < 0) && all.some(p => p[1] > 0);
    const outlet = (l, share) => ({ x: mean(l, 0), y: cfg.outz || .33, z: mean(l, 1), to: l.map(p => p.slice(2)).filter((d, i, q) => q.findIndex(e => e.join() === d.join()) === i), pipe: true, m: .55, k: .45, fall: .7, size: 1.5, w: .16, share }), bay = { to: AHEAD, m: 1, k: .5, fall: 1.1, size: car ? 5 : 2.2 }, tyre = { y: .05, z: 0, down: true, wide: car ? .75 : 0, to: [], m: 1, k: 0, fall: 1, size: car ? .9 : .5, w: .1, share: .08 };
    return [outlet(parts ? all.filter(p => p[1] <= 0) : all, two ? .7 : 1), outlet(parts ? all.filter(p => p[1] >= 0) : all, two ? .7 : 0), { x: a ?? (car ? 1.4 : .35), y: .7, z: .1, ...bay, w: .08, share: .35 }, { x: a ?? (car ? 1.5 : .2), y: .5, z: 0, ...bay, w: .08, share: .35 },
      { x: a ?? (car ? 1.4 : .3), y: .6, z: .15, ...bay, w: .1, share: .15 },
      { x: front, ...tyre }, { x: rear, ...tyre }, { x: eye[0] + (car ? .5 : .1), y: eye[1], z: 0, to: [], m: 1, k: 0, fall: 1, size: car ? 2 : .9, w: .1, share: .06 }];
  }
  const beam = c => .04 + .96 * Math.pow(clamp((1 + c) / 2, 0, 1), 2.2), SPLIT = 1000;      // beam: the high notes of a tailpipe, c = how squarely it points at the ear (-1 to 1); SPLIT: from about this note on (Hz), for a pipe as wide as those of cars
  /* Out in the open: how loud the source S is r metres away. WRAP: closer to the vehicle than this many metres the sound comes around its body and off the ground, and it hardly matters where a pipe points; further away it does, more and more */
  const WRAP = 7, wrap = r => r * r / (r * r + WRAP * WRAP), loud = (S, r, on) => Math.pow(4 / Math.hypot(r, S.size), S.fall) * (S.m + S.k * (S.pipe ? on : Math.min(on, 0)) * wrap(r)), sharp = w => 1 - (1 - w.high) * wrap(w.r);
  /* The recording level, as whoever records sets it by the loudest moment to come: from a place where the vehicle is quiet it is turned up, but not all the way (LEVEL: 0 not at all, 1 all the way), so that near stays louder than far. Beside the road that moment is the best one of the whole pass, so the swell and the fading of a pass are untouched */
  const LEVEL = .75;
  /* the walls of a tunnel or garage: they are equally loud wherever the ear is around the vehicle (WALLS, up to HALL metres away). ROOM: with the distance their echo falls only to this power, as the vehicle fills the whole tube, however far it has gone */
  const WALLS = 1.1, HALL = 8, ROOM = .25;
  /* In the open there is no such room, only things that stand along the road and throw the sound back: the fronts of houses, a grandstand (sides, from the file of the place: [metres to the right of the road, how much comes back, how uneven it is along the road]). Each is a mirror: the vehicle is heard once more, as if it drove as far behind that wall as it is in front of it, so the echo is late by the detour, comes from that side, and fades as the vehicle gets away. DULL: a front with windows and balconies throws back little above so many Hz. SIDES: at most so many */
  const DULL = 2600, SIDES = 3, WAYS = 4 + SIDES, uneven = x => (Math.cos(x * PI * 37 / LOOP) + Math.cos(x * PI * 23 / LOOP + 1)) / 2;
  /* the ground throws back less, and duller, what comes down on it steeply (STEEP) than what skims over it; and the steeper, the more the body stands in the way: LOW, as if the ear were that much lower. From higher up a full reflection would hollow out the sound */
  const STEEP = [.1, .3], LOW = .42, ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  /* The usual place: behind the vehicle, where the view that goes around it starts, three metres behind the tail and 17 degrees to its right. The filters of acoustics() are tuned there: the sounds are as loud as they should be against each other, and equally late. Everywhere else they are changed by as much as the way differs from this one.
     An ear: x, y, z metres; rx, rz: the direction in which the right ear lies. road: it stands beside the road, and x counts along the road from the line; else it goes along with the vehicle, and x counts from the vehicle's middle. cabin: it is inside a closed car. hand: the user is moving it just now */
  const EAR = cfg => { const q = cfg.mass >= 400 ? 1 : .73; return { x: -4.9 * q, y: .55 + .88 * q, z: 1.51 * q, rx: .295, rz: .955 }; }, SEAT = { x: 0, y: 1.1, z: 0, rx: 0, rz: 1, cabin: true };
  const lap = d => d - 2 * LOOP * Math.round(d / 2 / LOOP);      // the road is a circle: the shorter way round
  const LAG = .02;     // everything is heard so many seconds late. That leaves room for sounds that have a shorter way than from the usual place
  /* From the outside of the vehicle to the ears. This is the only place where it is worked out how something sounds from somewhere: whoever wants to listen only says where the ear is (ear: see EAR).
     In: the sounds of render(), as the filters of acoustics() give them out. Out: left and right ear, W, what is to be scattered (scatter()), and V (may be left out), what goes to the walls of a tunnel or garage, or between the houses, and comes back as their echo.
     For each sound: the distance, the treble lost in the air, where its opening points, the reflection off the asphalt, two ears; and the time it takes. Every sound is heard as it left the vehicle r / 343 seconds ago, so for an ear beside the road the pitch rises on the way in and drops on the way out by itself (Doppler), and for one that goes along it stays.
     The same holds for a camera that moves by itself. When the user moves it (hand), loudness, treble and the difference between the ears follow at once, but the travel time does not: flung about like that it would bend the pitch. It stays as it was until the ear has come to rest, and is then brought up to date by fading over, slowly enough not to be noticed */
  class Ears {
    constructor(fs, N = fs > 50000 ? 1 << 18 : 1 << 17) { this.fs = fs; this.N = N; this.q = Array.from({ length: SOUNDS }, () => new Float32Array(N)); this.i = 0; this.s = null; this.v = 0; this.g = 0; this.out = 0; this.hold = false; this.key = 0; this.was = null; this.ear = null; this.cfg = null; this.src = []; this.sets = []; this.at = null; this.near = null; this.busy = 0; this.sides = null; this.level = [0, 0, 1]; this.mute = this.q.map(() => 0); }
    /* how source S reaches an ear w metres to the right of the point p (its mirror image below the ground: down = -1), p counted from the vehicle's middle, which drives at v: seconds, metres, how squarely the source points at it (on) and how much of its high notes goes there (high), how far to the right it is heard (-1 to 1) */
    static way(S, p, w, down, v) {
      const X = S.x - p.x - w * p.rx, Z = (S.wide ? clamp(p.z, -S.wide, S.wide) : S.z) - p.z - w * p.rz, H = p.y - down * S.y, D = Z * Z + H * H, z = C0 * C0 - v * v, t = (-X * v + Math.sqrt(X * X * v * v + z * (D + X * X))) / z, r = C0 * t, left = X - v * t;      // left: where it was when the sound left it
      let on = 0, high = 0; for (const [ax, ay, az] of S.to) { const c = -(left * ax - H * down * ay + Z * az) / r; on += c / S.to.length; high += beam(c) / S.to.length; }
      return { t, r, on, high, side: (left * p.rx + Z * p.rz) / r };
    }
    /* the sources of a vehicle, each with what it is like at the usual place: g0, h0 bring its loudness and its high notes there to 1, and late the time to LAG.  z of the travel time is left out: a metre apart, two tailpipes would cancel each other beside the vehicle */
    static from(cfg) { const p = EAR(cfg); return sources(cfg).map(S => { const w = Ears.way(S, p, 0, 1, 0), l = loud(S, w.r, w.on); return { ...S, g0: 1 / l, h0: 1 / sharp(w), late: LAG - Ears.way({ ...S, z: 0 }, p, 0, 1, 0).t }; }); }
    static total(src, p) { let e = 0; for (const S of src) { const w = Ears.way(S, p, 0, 1, 0); e += (S.share * S.g0 * loud(S, w.r, w.on)) ** 2; } return Math.sqrt(e); }
    static record(src, cfg, p) { let now = 0; if (p.road) for (let x = -24; x <= 24; x += 2) now = Math.max(now, Ears.total(src, { ...p, x })); else now = Ears.total(src, p); return Math.pow(Ears.total(src, EAR(cfg)) / now, LEVEL); }
    /* one source S on its way to the left ear (e 0), the right ear (1), by way of the ground (2), or to the walls and all that scatters (3), or by way of what stands along the road (4 and up; mirror: that thing). Sets where that is by the end of this block: t samples late, a loud, h loud above SPLIT, k open to the treble.  c: the way to the middle of the head, base: how late that is, G: the recording level */
    tap(t, S, p, e, c, base, G, v, edge, slow, mirror) {
      const fs = this.fs, cabin = p.cabin, max = .4 * fs; t.t = t.t1; t.a = t.a1; t.h = t.h1; t.k = t.k1;
      if (e === 3) { const u = ease(HALL, 25, c.r); t.t1 = base * fs; t.a1 = edge * S.w * (cabin ? 1 : G * S.g0 * loud(S, c.r, c.on)); t.h1 = this.sides ? 0 : edge * WALLS * (cabin ? 1 : Math.pow(HALL / Math.max(HALL, c.r), ROOM) * (1 - u * .4 * (1 - c.on))); t.k1 = 1 - Math.exp(-2 * PI * Math.min(420000 / c.r, max) / fs); }
      else if (e > 3) {
        const [z, much, rough = 0] = mirror, w = Ears.way({ ...S, z: 2 * z - S.z, to: S.to.map(d => [d[0], d[1], -d[2]]) }, p, 0, 1, v), f2 = 420000 / w.r, there = Math.abs(p.z) < Math.abs(z) || p.z * z < 0 ? 1 : 0;
        t.t1 = (base + w.t - c.t) * fs; t.a1 = edge * there * much * (1 + rough * uneven(this.along + (S.x + p.x) / 2)) * G * S.g0 * loud(S, w.r, w.on); t.h1 = S.pipe ? t.a1 * sharp(w) * S.h0 : t.a1; t.k1 = 1 - Math.exp(-2 * PI / Math.sqrt(1 / (DULL * DULL) + 1 / (f2 * f2)) / fs); t.p = t.p1 ?? w.side; t.p1 = w.side; if (t.new) t.a = t.h = 0, t.t = t.t1, t.k = t.k1, t.p = t.p1;
        if (t.new) { t.new = false; return; }
      } else {
        const w = e === 2 ? c : Ears.way(S, p, e ? .09 : -.09, 1, v), steep = cabin ? 1 : ease(...STEEP, (p.y + S.y) / c.r); let more = w.t - c.t, a = cabin ? 1 : G * S.g0 * loud(S, w.r, w.on), h = cabin || !S.pipe ? a : a * sharp(w) * S.h0;
        const front = 1 - (1 - w.on) / 2 * wrap(w.r), f1 = S.pipe ? 5000 * Math.pow(4.4, front) : 8000 * Math.pow(3, front), f2 = 420000 / w.r; let f = cabin ? 1e5 : 1 / Math.sqrt(1 / (f1 * f1) + 1 / (f2 * f2)), ear;
        if (e === 2) { const low = { ...p, y: p.y * (1 + (LOW - 1) * steep) }; more = Ears.way(S, low, 0, -1, v).t - Ears.way(S, low, 0, 1, v).t; ear = .7 - .5 * steep; f = f * .5 + (Math.min(f, 1500) - f * .5) * steep; } else ear = Math.sqrt(1 + (e ? 1 : -1) * (cabin ? .4 : .78) * w.side);
        t.t1 = (base + more) * fs; t.a1 = a * ear * edge; t.h1 = h * ear * edge; t.k1 = 1 - Math.exp(-2 * PI * Math.min(f, max) / fs);
      }
      if (t.new) { t.t = t.t1; t.a = t.a1; t.h = t.h1; t.k = t.k1; t.new = false; } else if (slow) t.t1 = clamp(t.t1, t.t - slow, t.t + slow);
    }
    /* s = metres past the line, v = m/s. hold = fade out and stay silent while the vehicle is moved elsewhere; a new key: a new listener */
    run(I, L, R, W, n, s, v, cfg, V) {
      const fs = this.fs, E = this.ear || EAR(cfg), road = !!E.road, q = this.q, M = this.N - 1, B = 64, here = E.cabin ? 0 : Math.min(SIDES, this.sides?.length || 0), ks = 1 - Math.exp(-2 * PI * SPLIT / fs); this.along = s; if (!road) s = 0;
      if (this.key !== this.was || cfg !== this.cfg) {
        if (this.key !== this.was) { this.was = this.key; this.s = this.at = null; this.g = 0; this.sets = []; this.mute.fill(1e9); for (const b of q) b.fill(0); }      // a new listener hears nothing of the past
        this.cfg = cfg; this.src = Ears.from(cfg); this.level = [NaN, NaN, 1];
      }
      const far = road && (this.s === null || Math.abs(lap(s - this.s - v * n / fs)) > 3);
      if (this.s === null || !road && !this.hold) { if (this.s === null) this.sets = []; this.s = s; this.v = v; this.out = 0; } else if (far || this.hold) { this.out = 1; if (road) this.s += this.v * n / fs; if (this.g < .004) { this.s = s; this.v = v; this.out = this.hold ? 1 : 0; this.sets = []; } } else { this.out = 0; this.s = s; this.v = v; }   // moved elsewhere: fade out, jump, fade in
      for (let o = 0; o < n; o += B) {
        const m = Math.min(B, n - o), x = road ? this.s - this.v * (n - o - m) / fs : 0, vv = Math.min(this.v, 150), sets = this.sets, u = 1 - Math.exp(-m / fs / .033);
        /* the ear glides from one picture to the next, over some hundredths of a second (near: halfway). By more than a camera moves by itself: that was the user, or another picture */
        const a = this.at ||= { ...E }, b = this.near ||= { ...E }, gone = [0, 0, 0]; if (a.road !== E.road || a.cabin !== E.cabin) { Object.assign(a, E); Object.assign(b, E); } if (E.hand || Math.abs(E.x - a.x) + Math.abs(E.y - a.y) + Math.abs(E.z - a.z) > 2) this.busy = .2; else this.busy -= m / fs;
        for (const k of ['x', 'y', 'z', 'rx', 'rz']) { b[k] += u * (E[k] - b[k]); const d = u * (b[k] - a[k]); a[k] += d; if (k === 'x') gone[0] = d; else if (k === 'y') gone[1] = d; else if (k === 'z') gone[2] = d; }
        const p = { ...a, x: lap(a.x - x) }, edge = road ? clamp((LOOP - Math.abs(p.x)) / 45, 0, 1) : 1, hand = this.busy > 0, time = (S, d) => p.cabin ? LAG : Math.max(.001, S.late + Ears.way({ ...S, z: 0 }, { ...p, x: p.x - d[0], y: p.y - d[1], z: p.z - d[2] }, 0, 1, vv).t);
        if (this.sides !== this.beside) { this.beside = this.sides; for (const c of sets) c.taps.forEach((t, i) => { if (i % WAYS > 3) t.new = true; }); }      // another place
        /* off: by how much the ear has been moved by hand since its travel times were last brought up to date */
        if (hand) for (const c of sets) c.d = c.d.map((e, i) => e + gone[i]); const last = sets[sets.length - 1];
        if (!last || sets.length < 2 && !hand && Math.hypot(...last.d) > .003) sets.push({ d: [0, 0, 0], off: last ? Math.max(...this.src.map(S => Math.abs(time(S, last.d) - time(S, [0, 0, 0])))) : 0, g: last ? 0 : 1, taps: this.src.flatMap(() => Array.from({ length: WAYS }, () => ({ y: 0, u: 0, new: true }))) });
        /* the recording level. Beside the road it only depends on how far away and how high the ear is */
        const l = this.level; if (p.cabin) l[2] = 1; else if (!road) l[2] = Ears.record(this.src, cfg, p); else if (!(Math.abs(l[0] - p.y) + Math.abs(l[1] - p.z) < .01)) { l[0] = p.y; l[1] = p.z; l[2] = Ears.record(this.src, cfg, p); }
        const mid = this.src.map(S => Ears.way(S, p, 0, 1, vv));
        for (let j = 0; j < m; j++) { const w = (this.i + 1 + j) & M, u = o + j; for (let k = 0; k < SOUNDS; k++) if (q[k][w] = I[k][u]) this.mute[k] = 0; L[u] = R[u] = W[u] = 0; if (V) V[u] = 0; }
        const idle = this.mute.map((c, k) => (this.mute[k] = c + m) > 1.5 * fs);      // nothing has come out of it for longer than sound is on its way, like the second bank of an engine that has only one
        const g1 = sets.length > 1 ? Math.min(1, sets[1].g + m / fs / .8) : 1;
        /* half and half of two sounds that do not coincide any more is quieter than either: off = by how many seconds they are apart */
        const like = sets.length > 1 ? Math.exp(-sets[1].off / .0015) : 1, full = u => 1 / Math.sqrt(1 - 2 * u * (1 - u) * (1 - like)), f0 = full(sets.length > 1 ? sets[1].g : 1), f1 = full(g1);
        sets.forEach((c, n) => {
          const from = c.g * f0, to = (sets.length < 2 ? 1 : n ? g1 : 1 - g1) * f1; c.g = to / f1;
          this.src.forEach((S, k) => { for (let e = idle[k] ? 0 : 4 + here; e < WAYS; e++) c.taps[k * WAYS + e].new = true; if (idle[k]) return; const b = q[k], base = time(S, c.d); for (let e = 0; e < 4 + (k < 4 ? here : 0); e++) { if (e === 2 && S.down) continue;
            const t = c.taps[k * WAYS + e]; this.tap(t, S, p, e, mid[k], base, l[2], vv, edge, hand ? .0015 * m : 0, e > 3 ? this.sides[e - 4] : null); const side = e > 3 ? t.p : 0, dp = e > 3 ? (t.p1 - t.p) / m : 0;
            const dt = (t.t1 - t.t) / m, da = (t.a1 * to - t.a * from) / m, dh = (t.h1 * to - t.h * from) / m, dk = (t.k1 - t.k) / m; let y = t.y, u = t.u, D = t.t, a = t.a * from, g = t.h * from, f = t.k;
            for (let j = 0; j < m; j++) {
              D += dt; a += da; g += dh; f += dk; const w = this.i + 1 + j, h = Math.max(2, D), i = h | 0, z = h - i, y0 = b[(w - i + 1) & M], y1 = b[(w - i) & M], y2 = b[(w - i - 1) & M], y3 = b[(w - i - 2) & M], c1 = .5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - .5 * y3, c3 = .5 * (y3 - y0) + 1.5 * (y1 - y2);
              y += f * (((c3 * z + c2) * z + c1) * z + y1 - y); if (e === 3) { W[o + j] += a * y; if (V) V[o + j] += g * y; continue; } u += ks * (y - u); const r = u * a + (y - u) * g; if (e > 3) { const q = .78 * (side + dp * j); L[o + j] += r * Math.sqrt(1 - q); R[o + j] += r * Math.sqrt(1 + q); if (V) V[o + j] += r; continue; } if (e !== 1) L[o + j] += r; if (e) R[o + j] += r;
            }
            t.y = y; t.u = u;
          } });
        });
        if (sets.length > 1 && g1 >= 1) sets.shift();
        this.i = (this.i + m) & M;
        for (let j = 0; j < m; j++) { this.g += ((this.out ? 0 : 1) - this.g) * (this.out ? 22 : 16) / fs; const u = o + j, g = this.g; L[u] *= g; R[u] *= g; W[u] *= g; if (V) V[u] *= g; }
      }
    }
  }
  /* pitch heard / pitch made, at the roadside d metres away, for a vehicle s metres past the listener */
  const pitch = (s, v, d) => { const z = C0 * C0 - v * v, r = C0 * (-s * v + Math.sqrt(s * s * v * v + z * (d * d + s * s))) / z; return 1 / (1 + v * (s - v * r / C0) / (r * C0)); };
  /* The whole way of one of the sounds from the gas to both ears, as an impulse response, for an ear that goes along with the vehicle: [left, right], LAG late. ear: left out, the usual place. For measuring: it is what the page plays, by the same program */
  function reach(cfg, by, fs, h, i, ear) {
    const n = h.length + Math.round(.06 * fs), [L, R, W, z] = [0, 1, 2, 3].map(() => new Float32Array(n)), x = z.slice(), E = new Ears(fs, 1 << 14), I = Array(SOUNDS).fill(z); x.set(h); I[i] = x; Object.assign(E, { ear: ear || (by === 'in' ? SEAT : null), key: 1, was: 1, g: 1 }); E.run(I, L, R, W, n, 0, 0, cfg);
    const out = [L, R]; dull(W, fs); hits(fs).forEach((l, e) => { const o = out[e]; for (const [j, a] of l) for (let k = 0; k < n - j; k++) o[k + j] += a * W[k]; }); return out;
  }
  const heard = (cfg, by, fs, ear = null) => acoustics(cfg, by, fs).map((h, i) => reach(cfg, by, fs, h, i, ear));

  /* output limiter: straight up to .6, then rounds off below 1 */
  const limit = x => { const a = Math.abs(x); return a < .6 ? x : Math.sign(x) * (.6 + .4 * Math.tanh((a - .6) / .4)); };

  /* 0-100 km/h, 0-60 mph and top speed worked out from a dyno curve: slipping clutch at the start, grip limit, .25 s per shift */
  function perf(pts, cfg) {
    const M = cfg.mass + DRIVER, rl = cfg.redline, T = r => { if (r <= pts[0].rpm) return pts[0].tq; for (let i = 1; i < pts.length; i++) if (r <= pts[i].rpm) { const a = pts[i - 1], b = pts[i]; return a.tq + (b.tq - a.tq) * (r - a.rpm) / (b.rpm - a.rpm); } return 0; };
    const best = pts.reduce((a, b) => b.tq > a.tq ? b : a).rpm, launch = clamp(best, rl * .4, rl * .65), rpmAt = (v, g) => v / cfg.tyre * cfg.gears[g] * cfg.final * 9.5493;
    const cvtR = v => clamp(cfg.cvt[1] / 9.5493 * cfg.tyre / Math.max(.3, v * cfg.final), cfg.cvt[0], cfg.gears[0]);
    const force = (v, g) => { if (cfg.cvt) { const q = cvtR(v), w = v / cfg.tyre * q * cfg.final * 9.5493; return w > rl ? -1 : T(Math.max(w, cfg.cvt[1] * .8)) * q * cfg.final * ETA_BELT / cfg.tyre; } const w = rpmAt(v, g); return w > rl ? -1 : T(g ? w : Math.max(w, launch)) * cfg.gears[g] * cfg.final * ETA / cfg.tyre; }, drag = v => M * 9.81 * .012 + .6 * cfg.cda * v * v;
    let v = 0, t = 0, g = 0, sh = 0, t100 = 0, t60 = 0; const h = .005;
    while (t < 90) {
      if (sh <= 0 && g < cfg.gears.length - 1 && (rpmAt(v, g) >= rl * .995 || (g > 0 && force(v, g + 1) > force(v, g)))) { g++; sh = .25; }
      const F = sh > 0 ? 0 : Math.min(Math.max(0, force(v, g)), M * 9.81 * (cfg.grip || GRIP)); sh -= h; t += h; v += (F - drag(v)) / (M * 1.06) * h;
      if (!t60 && v >= 26.82) t60 = t; if (!t100 && v >= 27.78) t100 = t;
      if (sh < -2 && F - drag(v) < M * .012) break;
    }
    return { t100, t60, vmax: v * 3.6 };
  }

  return { Sim, Ears, SOUNDS, LOOP, LAG, EAR, SEAT, pitch, point, perf, acoustics, scatter, heard, limit, DRIVER, ETA, ETA_BELT, curveRpms, fireAngles, cylOffset, groups, chambers, swept, flank, ROT, PHASE, P0 };
}
export const Core = EngineCore();
