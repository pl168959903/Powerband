/* Engine physics core.
   One self-contained function, so the same source runs in three places:
   the page (silent mode), an AudioWorklet (live sound) and a Worker (dyno curves).
   Units are SI inside: Pa, m3, kg, K, rad/s. Angles in the cycle are degrees, 0 = firing TDC. */
function EngineCore() {
  const RG = 287, P0 = 101325, PI = Math.PI, R2D = 180 / PI;
  const NT = 1440;              // table resolution: 0.5 degree over a 720 degree cycle
  const CL = 1024, GL = 4096;   // delay line lengths (per cylinder / per exhaust bank)
  const LHV = 44e6, AFR = 14.7;
  const DRIVER = 75, ETA = .92, ETA_BELT = .82, GRIP = .85;   // kg on board, driveline efficiency

  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

  /* cylinder angle offset: theta = crank + pin - bank + 360*k */
  const cylOffset = c => (((c.pin - c.bank + 360 * c.k) % 720) + 720) % 720;
  /* crank angle (0-720) at which each cylinder fires */
  const fireAngles = cfg => cfg.cyl.map(c => (720 - cylOffset(c)) % 720);

  /* which exhaust collector a cylinder feeds */
  function groups(cfg) {
    const n = cfg.cyl.length;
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
                   vEx: 1, vIn: .5, vMech: .35, vAir: 0, rasp: .5, pops: .4, vol: .7, test: '', dg: 4 };
      this.gear = 0; this.reqGear = 0; this.shiftT = 0; this.clutch = 1; this.v = 0; this.shiftUp = false;
      this.thr = 0; this.idleI = 1; this.idleA = 1; this.trim = 0; this.thrA = 0; this.dN = 0; this.rN = 0; this.pb = 0; this.loadI = 0; this.Tload = 0; this.cut = false;
      this.ppl = P0 * .28; this.Tex = 800; this.bov = 0; this.t = 0;
      this.sweepT = -1; this.avg = { tq: 0, ve: 0, map: P0 * .6, fuel: 0, pmax: 0, egt: 800, xr: 0 };
      this.acc = { W: 0, ang: 0, air: 0, fuel: 0, map: 0, n: 0, pmax: 0, eT: 0, eM: 0, xr: 0, load: 0 };
      this.cycles = 0; this.Tb = 0;
      this.trace = new Float32Array(720); this.pin = new Float32Array(720); this.pex = new Float32Array(720);
      this.hp1 = 0; this.hp2 = 0; this.x1 = 0; this.x2 = 0; this.wh = 0; this.lp1 = 0; this.lp2 = 0; this.env = .1; this.whA = 0; this.tick2 = 0; this.gearPh = 0; this.nf = 0; this.sf = 0;
      this.lastEnd = [0, 0]; this.lastIn = 0; this.inLP = 0; this.mlp = 0; this.mbp = 0;
      this.time0 = -1; this.t100 = 0;
      this.aud = false; this._sn = new Float64Array(2); this.Jx = 0; this.Fw = 0; this.tt = -1; this.st = 0; this.T0 = 0; this.testDone = false; this.popW = 0;
      if (cfg) this.configure(cfg);
    }

    configure(cfg) {
      this.cfg = cfg = JSON.parse(JSON.stringify(cfg));   // own copy: the page edits its object in place
      const n = this.n = cfg.cyl.length;
      const B = cfg.bore / 1e3, S = cfg.stroke / 1e3, L = cfg.rod / 1e3, r = S / 2;
      const Ab = this.Ab = PI / 4 * B * B; this.B = B; this.S = S;
      const Vd1 = this.Vd1 = Ab * S, Vc = Vd1 / (cfg.cr - 1);
      this.Vd = n * Vd1;
      this.K = this.fixed ? 1 : Math.max(1, Math.ceil(cfg.redline * 6 / this.fs / 1.3));
      this.dt = 1 / (this.fs * this.K);
      const fr = this.fs * this.K;

      /* valves */
      const four = cfg.valves === 4, nv = four ? 2 : 1;
      const Di = B * (four ? .405 : .525), De = B * (four ? .35 : .405), lift = cfg.lift / 1e3;
      const Ati = nv * PI / 4 * Di * Di * .82, Ate = nv * PI / 4 * De * De * .84;
      const lobe = (th, c, dur) => { const x = Math.abs(th - c) / (dur / 2); return x >= 1 ? 0 : Math.pow(1 - Math.pow(x, 2.3), 1.9); };
      const eff = (lf, D, At) => { const Ac = nv * PI * D * lf * .92; return Ac <= 0 ? 0 : .86 * (cfg.flow || 1) / Math.sqrt(1 / (Ac * Ac) + 1 / (At * At)); };
      const tV = this.tV = new Float64Array(NT + 2), tD = this.tD = new Float64Array(NT + 2);
      const tAi = this.tAi = new Float64Array(NT + 2), tAe = this.tAe = new Float64Array(NT + 2);
      const hAi = this.hAi = new Float64Array(NT + 2), hAe = this.hAe = new Float64Array(NT + 2), lAi = this.lAi = new Float64Array(NT + 2), lAe = this.lAe = new Float64Array(NT + 2);
      /* variable valve timing: a mild cam below cfg.vvt rpm, the full cam above it */
      const lid = Math.min(cfg.inDur, 224), led = Math.min(cfg.exDur, 222), lci = 360 + Math.max(cfg.inC, 112), lce = 360 - Math.max(cfg.exC, 114), ll = lift * .8;
      this.tLi = new Float32Array(720); this.tLe = new Float32Array(720);
      const ci = 360 + cfg.inC, ce = 360 - cfg.exC;
      for (let k = 0; k < NT + 2; k++) {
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
      this.grp = groups(cfg); this.ng = Math.max(...this.grp) + 1;
      this.gn = [0, 0]; this.grp.forEach(g => this.gn[g]++);
      const nMax = Math.max(...this.gn);
      this.Ac = Ap * (1 + (nMax - 1) / 3); this.Am = this.Ac * (1 + 7 * cfg.muffler); this.At = this.Ac * .95;
      this.lenE = cfg.cyl.map((c, i) => cfg.primary / 1e3 * (1 + cfg.uneq / 100 * [0, .9, .35, 1.25, .15, 1.05, .55, .8, .25, 1.15, .45, .95][i % 12]));
      this.lenC = cfg.tail * .28; this.lenH = cfg.tail * .24; this.lenT = cfg.tail * .48;
      this.dE = new Float64Array(n);
      const lp = fc => 1 - Math.exp(-2 * PI * fc / fr);
      this.aI = lp(9000); this.aE = lp(8500); this.aH = lp(12000 * Math.pow(.055, cfg.muffler)); this.aR = lp(3600); this.gE = .985;
      this.aH2 = lp(9000); this.aB = lp(2600);
      const mref = this.mref = .5 * this.Vd * cfg.redline / 60 * 1.18 * (1 + cfg.boost);
      this.kb = ((2500 + 20000 * cfg.muffler) + cfg.boost * 75000) / Math.pow(mref / this.ng, 2);
      this.Vp = Math.max(.0008, this.Vd * 1.3);
      this.Ath = mref / (P0 / Math.sqrt(RG * 300)) / Math.sqrt(2 * .035) * 1.0;

      this.A0 = .5 * this.Vd * cfg.idle / 60 * 1.18 * .2 / (P0 * .7 / 293.4);

      /* friction, inertia */
      this.J = cfg.inertia; this.Tcap = this.Vd * 1e3 * 260 * (1 + cfg.boost) + 20;
      this.Gx = 1 / (mref / this.ng) / 3300;

      this.off = cfg.cyl.map(cylOffset);
      if (!this.cp || this.cp.length !== n) {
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
      } else for (let i = 0; i < n; i++) {   // geometry edit on a running engine: keep the gas, adopt the new volume
        const th = (this.phi + this.off[i]) % 720, V = this.vol(th);
        this.cV[i] = V; this.cm[i] = Math.max(1e-7, this.cp[i] * V / (RG * Math.max(300, Math.min(2600, this.cp[i] * this.cV[i] / (this.cm[i] * RG))))); this.cth[i] = th;
      }
      this.setExSpeed();
    }

    vol(th) { const x = th * 2, k = x | 0; return this.tV[k] + (this.tV[k + 1] - this.tV[k]) * (x - k); }

    setCam() {
      const v = this.cfg.vvt, f = v ? clamp((this.w * 9.5493 / v - .96) / .08, 0, 1) : 1; if (Math.abs(f - this.camF) < .02 && !((f === 0 || f === 1) && f !== this.camF)) return; this.camF = f;
      const { tAi, tAe, hAi, hAe, lAi, lAe } = this; for (let k = 0; k < NT + 2; k++) { tAi[k] = lAi[k] + (hAi[k] - lAi[k]) * f; tAe[k] = lAe[k] + (hAe[k] - lAe[k]) * f; }
    }

    setExSpeed() {  // hot gas carries sound faster: 420 m/s at idle to about 620 m/s flat out
      const fr = this.fs * this.K, T = 300 + .78 * (this.Tex - 300), c = Math.sqrt(1.34 * RG * T), c2 = Math.sqrt(1.36 * RG * (300 + .6 * (this.Tex - 300)));
      this.Ze = c / this.Ap; this.Zc = c / this.Ac; this.Zh = c2 / this.Am; this.Zt = c2 / this.At;
      for (let i = 0; i < this.n; i++) this.dE[i] = clamp(this.lenE[i] / c * fr, 1.01, CL - 3);
      this.dC = clamp(this.lenC / c * fr, 1.01, GL - 3); this.dH = clamp(this.lenH / c2 * fr, 1.01, GL - 3); this.dT = clamp(this.lenT / c2 * fr, 1.01, GL - 3);
    }

    rd(ln, d) { const q = d | 0, f = d - q, o = ln * GL, G = this.G, a = this.wi - q; return G[o + (a & (GL - 1))] * (1 - f) + G[o + ((a - 1) & (GL - 1))] * f; }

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
      const Sp = 2 * this.S * rpm / 60;
      const fmep = 1e5 * (.42 + .062 * Sp + .0014 * Sp * Sp) + .006 * a.pmax;
      this.Tf = fmep * this.Vd / (4 * PI);
      o.tq = a.W / (4 * PI) - this.Tf; o.imep = a.W / this.Vd;
      o.ve = a.air / (this.Vd * P0 / (RG * 298)); o.map = a.map / Math.max(1, a.n); o.fuel = a.fuel; o.pmax = a.pmax; o.xr = a.xr / this.n;
      if (a.eM > 0) { const fl = a.eM * this.w / (4 * PI) / this.mref; o.egt = 440 + (a.eT / a.eM - 440) * Math.exp(-.018 / Math.max(.001, fl)); }  // the port wall cools a trickle of gas far more than a full flow
      a.W = a.air = a.fuel = a.map = a.n = a.pmax = a.eT = a.eM = a.xr = 0;
    }

    tick() {
      const { dt, n, cp, cm, cx, cV, cg, ch, IA, IB, EA, EB, G, gl, cfg, tV, tD, tAi, tAe, off, acc } = this;
      const w = this.w, dphi = w * dt * R2D, wi = this.wi = (this.wi + 1) | 0;
      let phi = this.phi + dphi; if (phi >= 720) { phi -= 720; this.endCycle(); }
      this.phi = phi;
      const cm1 = CL - 1, gm1 = GL - 1, c = this.ctl, Zi = this.Zi, Ze = this.Ze, Tin = 296 + 24 * this.pb / 1e5;

      /* intake runner delay split */
      const dI = this.dI, iI = Math.floor(dI), fI = dI - iI, r0 = (wi - iI) & cm1, r1 = (wi - iI - 1) & cm1, w0 = wi & cm1;
      const pp = this.ppl - P0, rl = .06, k1 = 1 / (1 + rl), k2 = (1 - rl) * k1;
      let Tg = 0, mRun = 0, mechP = 0; const sA = this._sA, ex = this._ex; sA[0] = sA[1] = 0;
      const wRpm = w * 9.5493;

      for (let i = 0; i < n; i++) {
        const o = i * CL;
        const aI = IA[o + r0] * (1 - fI) + IA[o + r1] * fI, bI = IB[o + r0] * (1 - fI) + IB[o + r1] * fI;
        const wo = pp * k1 - bI * k2;                       // plenum end of the runner
        this.lI1[i] += this.aI * (wo - this.lI1[i]); IA[o + w0] = this.lI1[i];
        mRun += (wo - bI) * this.Yi;
        const dE = this.dE[i], iE = Math.floor(dE), fE = dE - iE, e0 = o + ((wi - iE) & cm1), e1 = o + ((wi - iE - 1) & cm1);
        const aE = EB[e0] * (1 - fE) + EB[e1] * fE; ex[i] = EA[e0] * (1 - fE) + EA[e1] * fE; sA[this.grp[i]] += ex[i];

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
          const on = c.ign && !this.cut && !this.fcut && wRpm > 60 && xb < .62;
          if (on) {
            const fuel = air / (lam * AFR); acc.fuel += fuel;
            const oxy = lam < 1 ? lam * (1 - .25 * (1 - lam)) : 1;
            const var1 = 1 + this.rnd() * (.035 + .16 * Math.max(0, xb - .12));
            this.cQ[i] = fuel * LHV * oxy * .915 * var1 * (lam < 1 ? 1 / 1 : 1);
            const pm = p / P0 * Math.pow(V / tV[0], 1.33), knock = clamp((pm - 29) * .34, 0, 22); this.ret = knock;
            const slow = 1 + 3 * Math.pow(Math.abs(lam - .9), 1.6);
            const dur = (36 + .0011 * wRpm * this.B / .086 + 70 * xb) * slow; this.cd[i] = dur;
            this.cs[i] = 8 + knock + this.trim - cfg.spark - .5175 * dur + this.rnd() * 1.2; this.cx0[i] = xb; this.burn[i] = 1; this.unb[i] = 0;
          } else { this.burn[i] = 0; this.unb[i] = (c.ign && wRpm > 1200) ? 1 : 0; }
          this.cf[i] = 0;
        }
        if (this.burn[i]) {
          const ts = th > 360 ? th - 720 : th, z = (ts - this.cs[i]) / this.cd[i];
          if (z > 0) {
            this.burn[i] = 2;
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
          if (this.unb[i] && th > 150 && th < 260) { if (.5 + .5 * this.rnd() < c.pops * this.popW * 26 * 120 / (wRpm * n)) this.pop[i] = (.35 + .65 * Math.abs(this.rnd())) * 9e4; this.unb[i] = 0; }
        }
        let wx = aE + Ze * me;
        if (c.vAir > 0 && me !== 0) wx += this.rnd() * .03 * c.vAir * Ze * Math.abs(me);
        if (this.pop[i] > 100) { wx += this.pop[i]; this.pop[i] *= 1 - 700 * dt; }
        this.lE1[i] += this.aE * (wx * this.gE - this.lE1[i]); EA[o + w0] = this.lE1[i];

        /* intake valve <-> runner; gas pushed back into the port returns first */
        if (Ai > 1e-7) {
          const pu = Math.max(8e3, P0 + 2 * aI), gz = g * RG * dt / V; T = p * V / (m * RG);
          if (pu > p) {
            const back = this.bk[i] > 0, Tu = back ? 520 : Tin; mi = this.orf(Ai, pu, Tu, p, Zi + gz * Tu); const d = mi * dt;
            p += gz * Tu * mi; xb = (xb * m + (back ? d : 0)) / (m + d); m += d; if (back) this.bk[i] -= d;
          } else { mi = -Math.min(this.orf(Ai, p, T, pu, Zi + gz * T), .25 * m / dt); p += gz * T * mi; m += mi * dt; this.bk[i] -= mi * dt * xb; }
        }
        const wv = aI - Zi * mi; this.lI2[i] += this.aI * (wv - this.lI2[i]); IB[o + w0] = this.lI2[i];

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
        const q = j * 6, bc = this.rd(q + 1, this.dC), pj = 2 * (Yp * sA[j] + Yc * bc) / (this.gn[j] * Yp + Yc);
        if (j) this.pj1 = pj; else this.pj0 = pj; G[q * GL + gw] = pj - bc; fo[j] = this.rd(q, this.dC); hb[j] = this.rd(q + 3, this.dH);
      }
      for (let i = 0; i < n; i++) { const pj = this.grp[i] ? this.pj1 : this.pj0; this.lE2[i] += this.aB * ((pj - ex[i]) * .93 - this.lE2[i]); EB[i * CL + w0] = this.lE2[i]; }
      const X = cfg.xpipe && ng === 2, px = X ? (Yc * (fo[0] + fo[1]) + Yh * (hb[0] + hb[1])) / (Yc + Yh) : 0;
      const end = this._end, sn = this._sn;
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
        if (this.aud) { const u = et * 1.7e-5 * c.rasp; sn[j] = (this.rd(q + 4, Math.max(1.01, this.dT * (1 - (u > .4 ? .4 : u < -.4 ? -.4 : u)))) + .96 * gl[q + 2]) / this.Zt; } this.mg[j] += dt * 30 * (Math.abs(end[j]) - this.mg[j]);
      }

      /* plenum and throttle */
      const gp = 1.38 * RG * Tin * dt / this.Vp, up = P0 + this.pb, A = this.Ath * this.thrA + this.A0 * this.idleA;
      let mt = 0; if (up > this.ppl) mt = this.orf(A, up, 300, this.ppl, gp); else mt = -this.orf(A, this.ppl, 300, up, gp);
      this.ppl = Math.max(6e3, this.ppl + gp * (mt - mRun)); this.mt = mt; this.mRun = mRun; this.mechP = mechP;
      acc.W += Tg * dphi / R2D; acc.map += this.ppl; acc.n++;

      /* crank */
      if (!this.fixed) {
        const Tf = (this.Tf || this.Vd * 6000) * Math.min(1, w / 6);
        let Ts = 0; if (c.start && wRpm < 420) Ts = clamp((30 - w) * this.Vd * 1e3 * 6, 0, this.Vd * 1e3 * 75 + 25) + Math.max(0, -Tg) * clamp((24 - w) / 8, 0, 1);   // at crawling speed the starter also carries the compression, as a decompressor would: a small single never sticks
        let nw = w + (Tg - Tf + Ts - this.Tload) / (this.J + this.Jx) * dt; if (nw < 0) nw = 0; this.w = nw;
      }
    }

    /* turn the key: from rest, with nothing left over from the engine that ran before */
    crank() { this.w = 0; this.thr = 0; this.fired = 0; this.shiftT = 0; this.gear = this.reqGear = this.ctl.gear; this.cut = this.fcut = false; this.Tf = 0; this.idleI = 1; this.dN = 0; this.rN = 0; this.ctl.ign = 1; this.ctl.start = 1; }

    /* gearbox ratio of gear g. A scooter has one "gear": the variator slides from gears[0] (short) to cvt[0] (tall) and holds the engine near cvt[1] rpm at full throttle */
    ratio(g) { return this.cfg.cvt ? this.vr || this.cfg.gears[0] : this.cfg.gears[g - 1]; }

    /* everything slower than the gas: throttle, idle valve, limiter, turbo, brake, clutch, car. Runs at about 1.5 kHz. */
    control(h) {
      const c = this.ctl, cfg = this.cfg, rpm = this.w * 9.5493, idle = cfg.idle; this.t += h;
      const ec = this._ec = (this._ec | 0) + 1;
      if (!this.fixed) { this.Tex += (clamp(this.avg.egt, 420, 1500) - this.Tex) * .0015; this.setExSpeed(); }
      if (ec % 8 === 0) { if (this.fixed) { this.Tex += (clamp(this.avg.egt, 420, 1500) - this.Tex) * .2; this.setExSpeed(); } this.setCam(); }
      this.popW = c.thr > .3 && this.thr > .3 ? 1 : this.popW * Math.exp(-h * 1.3);
      this.dN += ((rpm - this.rN) / idle / h * .1 - this.dN) * Math.min(1, h * 14); this.rN = rpm;
      let want = c.thr;
      if (c.mode === 'sweep') want = 1;
      if (c.mode === 'test') want = this.testStep(h, rpm); else { this.tt = -1; this.Jx = 0; this.testDone = false; }
      if (c.start) want = Math.min(want, .1);          // while cranking the throttle stays nearly shut and the clutch open
      /* gear change: drop the clutch, cut or blip, re-engage */
      if (c.gear !== this.reqGear) { this.shiftUp = c.gear > this.reqGear; this.reqGear = c.gear; this.shiftT = .2; }
      if (this.shiftT > 0) {
        this.shiftT -= h; this.clutch = 0;
        if (this.shiftT < .1) this.gear = this.reqGear;
        if (this.gear) { const wg = this.v / cfg.tyre * this.ratio(this.gear) * cfg.final; if (this.shiftUp) want = 0; else want = this.w < wg ? .75 : 0; }
      } else this.clutch = c.start ? 0 : Math.min(1, this.clutch + h * 9);
      this.fcut = this.shiftT > .02 && this.shiftUp && this.gear > 0 && c.thr > .3;
      this.thr += clamp(want - this.thr, -h * 14, h * 11);
      if (this.fixed) this.thr = 1;
      this.thrA = Math.pow(this.thr, 1.75);
      if (this.thr < .02 && !this.fixed) {
        const er = (idle - rpm) / idle; if (er > -.9 && er < .5) this.idleI = clamp(this.idleI + er * h * .7, .35, 3);
        this.idleA = clamp(this.idleI + .9 * er - 3 * this.dN, this.idleI * .6, 3.5); this.trim = clamp(15 - er * 90 + this.dN * 60, -4, 32);
      } else { this.idleA = this.idleI; this.trim = 0; }
      if (c.start && rpm > idle * .75) { this.fired = (this.fired || 0) + h; if (this.fired > .4) { c.start = 0; this.fired = 0; } }
      if (rpm > cfg.redline) this.cut = true; else if (rpm < cfg.redline - Math.max(120, cfg.redline * .018)) this.cut = false;
      if (this.fixed) this.cut = false;
      if (!this.fixed && this.thr < .015 && rpm > idle * 1.9 + 500) this.fcut = true;

      /* turbo: full boost from cfg.spool rpm, fading near redline as the turbine chokes */
      if (cfg.boost > 0) {
        const sp = clamp((rpm / cfg.spool * Math.min(1, this.ppl / P0) - .3) / .7, 0, 1), fade = 1 - cfg.taper * clamp((rpm / cfg.redline - .6) / .4, 0, 1),
          tgt = cfg.boost * 1e5 * sp * sp * (3 - 2 * sp) * fade * (this.thr > .25 ? 1 : .15);
        const was = this.pb; this.pb += (tgt - this.pb) * h * (this.fixed ? 40 : tgt > this.pb ? 2.6 : 7);
        if (this.thr < .1 && was > 15000 && !this.bovArm) { this.bov = was / 1e5; this.bovArm = true; } if (this.thr > .3) this.bovArm = false;
      } else this.pb = 0;
      this.bov *= 1 - 5 * h;

      /* load machine */
      let T = 0; const J = this.J;
      if (c.mode === 'hold' || c.mode === 'sweep' || (c.mode === 'test' && !this.Jx)) {
        let tg = c.mode === 'test' ? this.testRpm() : c.target;
        if (c.mode === 'sweep') { if (this.sweepT < 0) { this.sweepT = 0; this.sweepW = Math.max(idle * 1.15, cfg.redline * .16); } this.sweepT += h;
          tg = this.sweepT < 1.2 ? this.sweepW : this.sweepW + (cfg.redline * .99 - this.sweepW) * Math.min(1, (this.sweepT - 1.2) / 13); this.sweepDone = this.sweepT > 14.5; }
        const er = this.w - tg / 9.5493; this.loadI = clamp(this.loadI + er * J * 160 * h, 0, this.Tcap * 2); T = clamp(this.loadI + er * J * 28, 0, this.Tcap * 2.5);
      } else { this.loadI = 0; }
      if (c.mode !== 'sweep') { this.sweepT = -1; this.sweepDone = false; }
      if (c.mode === 'test' && this.Jx) T = this.testT;
      if (c.mode === 'torque') T = c.loadT * clamp((rpm - idle * .6) / (idle * .5), 0, 1);

      /* car: clutch, final drive, rolling and air drag, slope */
      if (cfg.cvt) { const lo = cfg.gears[0], tg = clamp(cfg.cvt[1] * (.55 + .45 * c.thr) / 9.5493 * cfg.tyre / Math.max(.3, this.v * cfg.final), cfg.cvt[0], lo); this.vr = (this.vr || lo) + (tg - (this.vr || lo)) * Math.min(1, h * 6); }
      const eta = cfg.cvt ? ETA_BELT : ETA, gr = this.gear ? this.ratio(this.gear) * cfg.final : 0, M = cfg.mass + DRIVER;
      let F = 0;
      if (gr && this.clutch > 0) {
        /* the clutch slips at a launch speed that rises with the throttle, and closes once the car has caught up */
        const wg = this.v / cfg.tyre * gr, bite = Math.max(idle * 1.2, cfg.redline * .5 * c.thr), eng = this.clutch * Math.max(clamp((rpm - Math.max(idle * .85, bite * .85)) / (idle * 1.1 + 400), 0, 1), clamp((wg * 9.5493 - bite * .75) / (bite * .2), 0, 1)), cap = this.Tcap * eng;
        const locked = clamp((this.w - wg) * J * 420, -cap, cap); T += locked; /* the cush drive smooths the firing pulses before they reach the tyre */
        this.Fw += (locked * gr * eta / cfg.tyre - this.Fw) * Math.min(1, h * 45); const grip = M * 9.81 * GRIP; F = clamp(this.Fw, -grip, grip);
        if (c.auto && this.shiftT <= 0 && this.clutch >= 1) {
          if (rpm > cfg.redline * .965 && this.gear < cfg.gears.length && c.thr > .2) this.auto = this.gear + 1;
          else if (this.gear > 1 && wg * 9.5493 * cfg.gears[this.gear - 2] / cfg.gears[this.gear - 1] < cfg.redline * (c.thr > .7 ? .82 : .45)) this.auto = this.gear - 1;
        }
      }
      else this.Fw = 0;
      if (this.auto) { c.gear = this.auto; this.auto = 0; }
      const v = this.v, res = v > .02 || F > 0 ? M * 9.81 * .012 + .5 * 1.2 * cfg.cda * v * v : 0, slope = M * 9.81 * Math.sin(Math.atan(c.grade / 100)) * (this.gear || v > .02 ? 1 : 0);
      this.v = Math.max(0, v + (F - res - slope - c.brake * M * 8.5) / (M * 1.06) * h);
      if (v < .05 && this.v >= .05) { this.time0 = this.t; } if (this.v < .05) this.time0 = -1;
      if (this.time0 >= 0 && v < 27.78 && this.v >= 27.78) this.t100 = this.t - this.time0;
      this.Tload = T; this.Tb += (T - this.Tb) * Math.min(1, h * 5);
    }

    /* Load-machine tests. The car sits on rollers in gear c.dg, so once the rollers are freed the engine also has to move its weight.
       tip : speed held, throttle snapped open              -> how fast torque builds
       load: full throttle, then half as much load again    -> how far the revs drop and how long they take to return
       pull: full throttle against the car's own weight and drag, up to the limiter */
    testRpm() { const c = this.cfg; return this.ctl.test === 'pull' ? Math.max(c.idle * 1.4, c.redline * .3) : this.ctl.test === 'tip' ? c.redline * .4 : c.redline * .6; }
    testStep(h, rpm) {
      const c = this.ctl, cfg = this.cfg, gr = testRatio(cfg, c.dg) * cfg.final, Jx = (cfg.mass + DRIVER) * 1.06 * (cfg.tyre / gr) ** 2, k = c.test, R = this.testRpm();
      if (this.tt < 0) { this.tt = 0; this.st = 0; this.t1 = 0; this.testDone = false; this.Jx = 0; }
      if (this.st === 0 && Math.abs(rpm - R) > R * .03 && this.tt < 6) { this.t1 = 0; }   // wait for the brake to settle on the start speed
      this.tt += h; this.t1 += h; const go = s => { this.st = s; this.t1 = 0; };
      if (this.st === 0) { if (this.t1 > (k === 'load' ? 2.5 : 1.8)) { this.T0 = this.avg.tq; go(1); if (k !== 'tip') this.Jx = Jx; this.testT = this.T0; } return k === 'load' ? 1 : .15; }
      if (k === 'tip') { if (this.t1 > 4) this.testDone = true; return 1; }
      if (k === 'load') {
        if (this.st === 1) { this.testT = this.T0 * 1.5; if (this.t1 > 2 || rpm < cfg.idle * 1.3) go(2); }
        else if (this.st === 2) { this.testT = this.T0 * .5; if (rpm >= R || this.t1 > 12) this.testDone = true; }
        return 1;
      }
      const v = this.w * cfg.tyre / gr; this.testT = ((cfg.mass + DRIVER) * 9.81 * .012 + .6 * cfg.cda * v * v) * cfg.tyre / gr / (cfg.cvt ? ETA_BELT : ETA);
      if (rpm > cfg.redline * .95 || this.t1 > 40) this.testDone = true; return 1;
    }

    render(L, R, N) {
      const fs = this.fs, c = this.ctl, cfg = this.cfg, sn = this._sn; let k = this.ck | 0; this.aud = !!L;
      const fr = 14500, kh = 1 - Math.exp(-fr / fs), kl = 1 - Math.exp(-42000 * (1 - .55 * cfg.muffler) / fs);
      for (let s = 0; s < N; s++) {
        if (k-- <= 0) { this.control(32 / fs); k = 31; }
        let s0 = 0, s1 = 0; for (let q = 0; q < this.K; q++) { this.tick(); s0 += sn[0]; s1 += sn[1]; }
        if (!L) continue;
        const e = this._end, w = this.w; s0 /= this.K; s1 /= this.K;
        /* a tailpipe radiates the rate of change of its mass flow */
        const h = this.lastEnd; h[0] += kh * (s0 - h[0]); h[1] += kh * (s1 - h[1]);
        const d0 = (s0 - h[0]) * fr, d1 = this.ng > 1 ? (s1 - h[1]) * fr : d0;
        const nz = this.rnd(); this.nf += .35 * (nz - this.nf);
        const hiss = this.nf * c.vAir * (Math.abs(e[0]) + Math.abs(e[1])) * 520 * (1 - .75 * cfg.muffler);
        const xe0 = (d0 + hiss) * this.Gx, xe1 = (d1 + hiss) * this.Gx;
        /* induction: runner flow heard through the throttle opening */
        const mi = this.mRun; let di = (mi - this.lastIn) * fs; this.lastIn = mi; this.inLP += .16 * (di - this.inLP);
        const xi = this.inLP * this.Gx * (.12 + .88 * this.thr) * .55 / this.ng;
        /* mechanical: block knocks from cylinder pressure rise, plus valve gear noise */
        const mp = this.mechP / this.n; const dp = (mp - this.mlp); this.mlp = mp; this.mbp += .25 * (dp - this.mbp);
        let xm = this.mbp * 1.1e-5;
        this.gearPh += w * 11 / fs; if (this.gearPh > 6.2832) this.gearPh -= 6.2832;
        if (c.start && w * 9.55 < 420) xm += Math.sin(this.gearPh * 5) * .10 + Math.sin(this.gearPh * 10) * .04;
        if (this.pb > 0) { this.wh += (.45 + .5 * Math.sqrt(this.pb / 1e5)) * 7000 * 6.2832 / fs; if (this.wh > 6.2832) this.wh -= 6.2832; xm += Math.sin(this.wh) * .006 * Math.min(1, this.pb / 6e4); }
        if (this.bov > .02) { this.bl = (this.bl || 0) + .12 * (nz - (this.bl || 0)); xm += this.bl * this.bov * .5; }
        const il = xi * c.vIn * 1.5 + xm * c.vMech * 1.6;
        let l = (this.ng > 1 ? xe0 * .78 + xe1 * .34 : xe0) * c.vEx + il, r = (this.ng > 1 ? xe1 * .78 + xe0 * .34 : xe0) * c.vEx + il;
        this.hp1 = .9965 * (this.hp1 + l - this.x1); this.x1 = l; this.hp2 = .9965 * (this.hp2 + r - this.x2); this.x2 = r;
        this.lp1 += kl * (this.hp1 - this.lp1); this.lp2 += kl * (this.hp2 - this.lp2);
        /* gentle loudness levelling so idle stays audible next to full load */
        const lv = Math.abs(this.lp1) + Math.abs(this.lp2); this.env += (lv - this.env) * (lv > this.env ? 14 : 1.8) / fs; const gv = c.vol * .9 / Math.pow(.006 + this.env, .56);
        l = this.lp1 * gv; r = this.lp2 * gv;
        L[s] = l / (1 + Math.abs(l)) * 1.25; R[s] = r / (1 + Math.abs(r)) * 1.25;
      }
      this.ck = k;
    }

    snap(full) {
      const o = this.avg, rpm = this.w * 9.5493, pw = o.tq * this.w;
      const s = { rpm, phi: this.phi, tq: o.tq, kw: pw / 1e3, map: this.fixed ? o.map : this.ppl, ve: o.ve, egt: o.egt, pmax: o.pmax, xr: o.xr,
        bsfc: pw > 500 ? o.fuel * this.w / (4 * PI) / pw * 3.6e9 : 0, thr: this.thr, pb: this.pb, load: this.Tb, gear: this.gear, vr: this.vr || 0, req: this.reqGear, cgear: this.ctl.gear, v: this.v, cut: this.cut, ret: this.ret || 0, cam: this.camF,
        t100: this.t100, sweep: this.sweepT, done: !!this.sweepDone, tt: this.tt, st: this.st, t1: this.t1 || 0, tdone: this.testDone, T0: this.T0, cyc: this.cycles };
      if (full) { s.trace = this.trace.slice(); s.pin = this.pin.slice(); s.pex = this.pex.slice(); }
      return s;
    }
    /* small state that survives the move from page to audio thread */
    carry() { return { vr: this.vr, phi: this.phi, w: this.w, v: this.v, gear: this.gear, reqGear: this.reqGear, idleI: this.idleI, Tex: this.Tex, ppl: this.ppl, thr: this.thr, pb: this.pb, Tf: this.Tf }; }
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
    return { rpm, tq, kw, ve: ve / meas, pmax: pm / meas, egt: egt / meas, map: map / meas, xr: xr / meas, pb: pb / meas, bsfc: kw > .5 ? fuel / meas * rpm / 120 / kw * 3.6e6 : 0, ret: s.ret || 0 };
  }
  function curveRpms(cfg) { const a = Math.max(800, cfg.redline * .13), n = 30, o = []; for (let i = 0; i <= n; i++) o.push(Math.round((a + (cfg.redline - a) * i / n) / 10) * 10); return o; }

  /* gear used by the load-machine tests; a scooter's variator is held halfway */
  function testRatio(cfg, g) { return cfg.cvt ? Math.sqrt(cfg.gears[0] * cfg.cvt[0]) : cfg.gears[clamp(g, 1, cfg.gears.length) - 1]; }

  /* 0-100 km/h, 0-60 mph and top speed worked out from a dyno curve: slipping clutch at the start, grip limit, .25 s per shift */
  function perf(pts, cfg) {
    const M = cfg.mass + DRIVER, rl = cfg.redline, T = r => { if (r <= pts[0].rpm) return pts[0].tq; for (let i = 1; i < pts.length; i++) if (r <= pts[i].rpm) { const a = pts[i - 1], b = pts[i]; return a.tq + (b.tq - a.tq) * (r - a.rpm) / (b.rpm - a.rpm); } return 0; };
    const best = pts.reduce((a, b) => b.tq > a.tq ? b : a).rpm, launch = clamp(best, rl * .4, rl * .65), rpmAt = (v, g) => v / cfg.tyre * cfg.gears[g] * cfg.final * 9.5493;
    const cvtR = v => clamp(cfg.cvt[1] / 9.5493 * cfg.tyre / Math.max(.3, v * cfg.final), cfg.cvt[0], cfg.gears[0]);
    const force = (v, g) => { if (cfg.cvt) { const q = cvtR(v), w = v / cfg.tyre * q * cfg.final * 9.5493; return w > rl ? -1 : T(Math.max(w, cfg.cvt[1] * .8)) * q * cfg.final * ETA_BELT / cfg.tyre; } const w = rpmAt(v, g); return w > rl ? -1 : T(g ? w : Math.max(w, launch)) * cfg.gears[g] * cfg.final * ETA / cfg.tyre; }, drag = v => M * 9.81 * .012 + .6 * cfg.cda * v * v;
    let v = 0, t = 0, g = 0, sh = 0, t100 = 0, t60 = 0; const h = .005;
    while (t < 90) {
      if (sh <= 0 && g < cfg.gears.length - 1 && (rpmAt(v, g) >= rl * .995 || (g > 0 && force(v, g + 1) > force(v, g)))) { g++; sh = .25; }
      const F = sh > 0 ? 0 : Math.min(Math.max(0, force(v, g)), M * 9.81 * GRIP); sh -= h; t += h; v += (F - drag(v)) / (M * 1.06) * h;
      if (!t60 && v >= 26.82) t60 = t; if (!t100 && v >= 27.78) t100 = t;
      if (sh < -2 && F - drag(v) < M * .012) break;
    }
    return { t100, t60, vmax: v * 3.6 };
  }

  return { Sim, point, perf, testRatio, DRIVER, ETA, ETA_BELT, curveRpms, fireAngles, cylOffset, groups, P0 };
}
if (typeof module !== 'undefined') module.exports = EngineCore;
