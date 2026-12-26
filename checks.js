/* Design check: finds engine settings that would break or make no sense, and works out the nearest setting that is fine.
   Piston-to-valve clearance, piston speed, piston acceleration and crank room are computed from the geometry; the limits are
   rules of thumb, set so that every vehicle in presets.js passes. The simulation itself does not break anything. */
const DesignCheck = (() => {
  const D = Math.PI / 180, P0 = 1.01325;
  const lobe = (th, c, dur) => { const x = Math.abs(th - c) / (dur / 2); return x >= 1 ? 0 : Math.pow(1 - Math.pow(x, 2.3), 1.9); };   // same cam as core.js
  /* largest closing acceleration of the lobe, per rad²: the valve spring has to supply it. It scales with 1/dur². */
  const NOSE = (() => { let m = 0; for (let a = 0; a < 99; a += .5) m = Math.max(m, (2 * lobe(a, 0, 200) - lobe(a + .5, 0, 200) - lobe(a - .5, 0, 200)) / (.5 * D) ** 2); return m * 200 * 200; })();

  /* rotary: no valves, pistons or rods. The limits are the seals at the three tips, the load on the rotor bearing and the ports */
  function rotary(c) {
    const w = c.redline * Math.PI / 30, size = c.rr / 105 * c.wid / 80;
    return { seal: w * (c.rr / 3 + c.ecc) / 1e3, load: w * w * c.ecc / 1e6, K: c.rr / c.ecc, ov: c.ec - c.io, ic: c.ic, eo: c.eo, big: Math.max(c.portI / (26 * (c.rr / 105) ** 2), c.portE / (18 * size)), bigI: c.portI / (26 * (c.rr / 105) ** 2) > c.portE / (18 * size),
      ecr: c.cr * Math.sqrt(1 + c.boost / P0) + (c.spark > 0 ? .15 : .1) * c.spark, ecrMax: 12.4 + Math.min(1, c.boost), peak: 5.6 * (1 + c.boost) * c.cr };
  }
  function numbers(c) {
    if (c.rotors) return rotary(c);
    const r = c.stroke / 2, L = c.rod, B = c.bore, w = c.redline * Math.PI / 30, n = c.cyl.length, head = B * (c.valves === 4 ? .405 : .525);
    const y = a => L + r - r * Math.cos(a * D) - Math.sqrt(L * L - (r * Math.sin(a * D)) ** 2);
    /* room between a closed valve and the piston at top dead centre: part of the chamber height plus an assumed valve pocket in the crown */
    const room = .35 * c.stroke / (c.cr - 1) + .045 * B, gap = (cen, dur, lift) => { let g = 99, at = 0; for (let a = -130; a <= 130; a++) { const q = room + y(a) - lobe(a, cen, dur) * lift; if (q < g) { g = q; at = a; } } return [g, at]; };
    const [gi, ai] = gap(c.inC, c.inDur, c.lift), [ge, ae] = gap(-c.exC, c.exDur, c.lift * .94);
    const s = [0, 0]; for (const q of c.cyl) { const t = (2 * q.bank - q.pin) * D; s[0] += Math.cos(t); s[1] += Math.sin(t); }
    const fire = c.cyl.map(q => ((q.bank - q.pin - 360 * q.k) % 720 + 720) % 720).sort((a, b) => a - b);   // same convention as fireAngles in core.js
    let same = n > 1 ? 720 : 999; fire.forEach((f, i) => { if (n > 1) same = Math.min(same, i ? f - fire[i - 1] : 720 - fire[n - 1] + f); });
    return {
      gi, ai, ge, ae, room, sp: 2 * c.stroke / 1e3 * c.redline / 60, acc: r / 1e3 * w * w * (1 + r / L), crank: L - c.stroke - .5 * B, crankMin: -.08 * B, ratio: L / c.stroke,
      spring: c.lift / 1e3 * NOSE / Math.min(c.inDur, c.exDur) ** 2 * w * w * head / 1e3 / (c.valves === 4 ? 560 : 380),          // 1 = limit; big valves are heavy, two-valve heads mostly have pushrods or rockers
      ld: c.lift / head, overlap: (c.inDur + c.exDur) / 2 - c.inC - c.exC, ivc: c.inC + c.inDur / 2 - 180, evo: c.exC + c.exDur / 2 - 180,
      ecr: c.cr * Math.sqrt(1 + c.boost / P0) + (c.spark > 0 ? .15 : .1) * c.spark, ecrMax: 14.3 + 1.3 * Math.min(1, c.boost) + .9 * Math.min(1, Math.max(0, c.boost - 1) / .45), peak: 5.6 * (1 + c.boost) * c.cr, shape: B / c.stroke,
      shake: Math.hypot(s[0], s[1]) / n, same, vgap: c.layout === 'V' ? 2 * (L - r - .3 * B) * Math.sin(c.vee / 2 * D) / B : 9
    };
  }

  /* lv 2 = would break or not run, 1 = questionable. f = settings to mark. t = settings that can cure it: [key, direction]. act = other cure. */
  function check(c, pts) {
    const m = numbers(c), o = [], add = (lv, id, title, why, f, t, act) => o.push({ lv, id, title, why, f, t: t || [], act }), x = (v, d = 1) => v.toFixed(d), k = v => Math.round(v).toLocaleString('en-US');
    const side = (g, at, id, name, dir, cen, dur, cdir) => { if (g < .8) add(g < 0 ? 2 : 1, id, g < 0 ? `${name}門會撞到活塞` : `${name}門離活塞太近`, `上死點${at < 0 ? '前' : '後'} ${Math.abs(at)}° 時${g < 0 ? `兩者重疊 ${x(-g)} mm` : `只剩 ${x(g)} mm`}，一般至少要留 1 mm。`, ['lift', dur, cen], [['lift', -1], [dur, -1], [cen, cdir], ['cr', -1]]); };
    side(m.gi, m.ai, 'vi', '進氣', 1, 'inC', 'inDur', 1); side(m.ge, m.ae, 've', '排氣', -1, 'exC', 'exDur', 1);
    if (m.spring > 1) add(m.spring > 1.35 ? 2 : 1, 'float', m.spring > 1.35 ? '氣門關不回來，會撞到活塞' : '氣門彈簧負擔太大', `斷油轉速 ${k(c.redline)} rpm 時，氣門需要的回位力是一般上限的 ${x(m.spring * 100, 0)}%。`, ['redline', 'lift'], [['redline', -1], ['lift', -1]]);
    if (m.crank < 2) add(m.crank < m.crankMin ? 2 : 1, 'rod', m.crank < m.crankMin ? '活塞裙部會撞到曲軸配重' : '活塞裙部離曲軸配重太近', `連桿 ${x(c.rod, 0)} mm 配行程 ${x(c.stroke)} mm、缸徑 ${x(c.bore)} mm，下死點時${m.crank < 0 ? `空間少 ${x(-m.crank, 0)} mm` : `只剩 ${x(m.crank, 0)} mm`}。`, ['rod', 'stroke', 'bore'], [['rod', 1], ['stroke', -1], ['bore', -1]]);
    else if (m.ratio < 1.47) add(1, 'ratio', '連桿太短，活塞側壓大', `連桿長度是行程的 ${x(m.ratio, 2)} 倍，一般在 1.5 倍以上。`, ['rod', 'stroke'], [['rod', 1], ['stroke', -1]]);
    if (m.sp > 27) add(m.sp > 31 ? 2 : 1, 'speed', m.sp > 31 ? '活塞速度過高，油膜撐不住' : '活塞速度偏高', `斷油時平均 ${x(m.sp)} m/s，量產車大多在 26 m/s 以下。`, ['redline', 'stroke'], [['redline', -1], ['stroke', -1]]);
    if (m.acc > 92e3) add(m.acc > 115e3 ? 2 : 1, 'gforce', m.acc > 115e3 ? '連桿可能被拉斷' : '連桿受力偏高', `斷油時活塞加速度約 ${k(m.acc / 9.81)} G，高轉重機大約 8,000 G。`, ['redline', 'stroke'], [['redline', -1], ['stroke', -1]]);
    if (c.rotors) {
      if (m.seal > 50) add(m.seal > 58 ? 2 : 1, 'seal', m.seal > 58 ? '菱封會跳動刮傷殼體' : '菱封滑動速度偏高', `斷油時轉子尖端的菱封以 ${x(m.seal, 0)} m/s 刮過殼體，RX-8 大約是 47 m/s。`, ['redline', 'rr', 'ecc'], [['redline', -1], ['ecc', -1], ['rr', -1]]);
      if (m.load > 16) add(m.load > 22 ? 2 : 1, 'load', m.load > 22 ? '轉子軸承會咬死' : '轉子軸承負擔偏高', `斷油時轉子的離心加速度約 ${k(m.load * 1e3 / 9.81)} G，建議 1,630 G 以下。`, ['redline', 'ecc'], [['redline', -1], ['ecc', -1]]);
      if (m.K < 6 || m.K > 9.2) add(m.K < 5.6 ? 2 : 1, 'K', m.K < 6 ? '偏心量太大，菱封斜得太厲害' : '偏心量太小，排氣量做不大', `生成半徑是偏心量的 ${x(m.K)} 倍，一般在 6 到 8 倍，13B 是 7 倍。`, ['ecc', 'rr'], m.K < 6 ? [['ecc', -1], ['rr', 1]] : [['ecc', 1], ['rr', -1]]);
      if (c.cr > 11.6) add(1, 'cr', '轉子的燃燒室撐不起這個壓縮比', `壓縮比 ${x(c.cr)}。燃燒室又長又扁，壓縮比越高越燒不完，量產轉子最高大約 10。`, ['cr'], [['cr', -1]]);
      if (m.ov > 75) add(1, 'overlap', '進排氣口同時打開太久', `重疊 ${x(m.ov, 0)}°，怠速會不穩，廢氣會倒灌進進氣道。`, ['io', 'ec'], [['io', 1], ['ec', -1]]);
      if (m.ic > 90) add(1, 'ivc', '進氣口關得太晚', `下死點後 ${x(m.ic, 0)}° 才關，低轉時會把吸進來的空氣又推回去。`, ['ic'], [['ic', -1]]);
      if (m.eo > 95) add(1, 'evo', '排氣口開得太早', `下死點前 ${x(m.eo, 0)}° 就開，還在做功的壓力會白白排掉。`, ['eo'], [['eo', -1]]);
      if (m.big > 1) add(1, 'port', m.bigI ? '進氣口太大，會挖到水道' : '排氣口太大，菱封會卡進去', `面積是這個尺寸轉子一般上限的 ${x(m.big * 100, 0)}%。`, [m.bigI ? 'portI' : 'portE'], [[m.bigI ? 'portI' : 'portE', -1]]);
    }
    if (m.ecr > m.ecrMax) add(m.ecr > m.ecrMax + 1.3 ? 2 : 1, 'knock', m.ecr > m.ecrMax + 1.3 ? '一定會爆震' : '容易爆震', `${c.boost > 0 ? `壓縮比 ${x(c.cr)} 加上 ${x(c.boost, 2)} bar 增壓，` : ''}等效壓縮比 ${x(m.ecr)}，汽油大約只能到 ${x(m.ecrMax)}。`, c.boost > 0 ? ['cr', 'boost', 'spark'] : ['cr', 'spark'], [...(c.boost > 0 ? [['boost', -1]] : []), ['cr', -1], ...(c.spark > 0 ? [['spark', -1]] : [])]);
    if (c.boost > 0 && m.peak > 150) add(m.peak > 190 ? 2 : 1, 'press', m.peak > 190 ? (c.rotors ? '燃燒壓力過高，會壓斷菱封' : '汽缸壓力過高，會吹開汽缸床墊') : c.rotors ? '燃燒壓力偏高' : '汽缸壓力偏高', `估計最高 ${x(m.peak, 0)} bar，量產汽油引擎大多在 130 bar 以下。`, ['boost', 'cr'], [['boost', -1], ['cr', -1]]);
    if (c.boost > .2 && c.lambda > .95) add(c.lambda > 1 ? 2 : 1, 'lean', c.lambda > 1 ? `增壓時供油太稀，${c.rotors ? '菱封' : '活塞'}會燒熔` : '增壓時供油偏稀', `λ ${x(c.lambda, 2)}，增壓引擎全油門通常在 0.75 到 0.9。`, ['lambda'], [['lambda', -1]]);
    else if (c.lambda > 1.05) add(1, 'lean', '供油太稀', `λ ${x(c.lambda, 2)}，容易失火，排氣溫度也會升高。`, ['lambda'], [['lambda', -1]]);
    else if (c.lambda < .74) add(1, 'rich', '供油太濃', `λ ${x(c.lambda, 2)}，汽油會沖掉${c.rotors ? '殼體內壁' : '缸壁'}的機油，火星塞也容易積碳。`, ['lambda'], [['lambda', 1]]);
    if (c.spark < -12) add(1, 'late', '點火太晚', '大半燃燒會拖到排氣行程，排氣門和渦輪會過熱。', ['spark'], [['spark', 1]]);
    if (m.overlap > 85) add(1, 'overlap', '進排氣門同時打開太久', `重疊 ${x(m.overlap, 0)}°，怠速會不穩，廢氣也會倒灌進歧管。`, ['inDur', 'exDur', 'inC', 'exC'], [['inDur', -1], ['exDur', -1], ['inC', 1], ['exC', 1]]);
    if (m.ivc > 95) add(1, 'ivc', '進氣門關得太晚', `下死點後 ${x(m.ivc, 0)}° 才關，低轉時會把吸進來的空氣又推回去。`, ['inC', 'inDur'], [['inDur', -1], ['inC', -1]]);
    if (m.evo > 92) add(1, 'evo', '排氣門開得太早', `下死點前 ${x(m.evo, 0)}° 就開，還在做功的壓力會白白排掉。`, ['exC', 'exDur'], [['exDur', -1], ['exC', -1]]);
    if (m.ld > .42) add(1, 'ld', '氣門揚程超過需要', `揚程是氣門直徑的 ${x(m.ld * 100, 0)}%。超過大約 40% 後進氣不會再增加，只會加重彈簧負擔。`, ['lift'], [['lift', -1]]);
    if (m.shape > 1.8 || m.shape < .65) add(1, 'shape', m.shape > 1 ? '缸徑和行程差太多，燃燒室太扁' : '行程比缸徑長太多，氣門放不大', `缸徑是行程的 ${x(m.shape, 2)} 倍，常見範圍是 0.7 到 1.7 倍。`, ['bore', 'stroke'], m.shape > 1 ? [['stroke', 1], ['bore', -1]] : [['bore', 1], ['stroke', -1]]);
    if (m.vgap < .5) add(1, 'vee', 'V 型夾角太小，兩排汽缸底部會重疊', `${c.vee}° 需要像 VR6 那樣把兩排汽缸錯開。`, ['vee', 'rod'], [['vee', 1], ['rod', 1]]);
    if (m.same < 20) add(1, 'same', '有汽缸同時點火', '扭力會變成一下一下的重擊，曲軸和變速箱負擔很大。', ['crank'], [], 'even');
    if (c.cyl.length > 2 && m.shake > .3) add(1, 'shake', '曲軸不平衡，高轉會劇烈震動', `活塞的一次慣性力有 ${x(m.shake * 100, 0)}% 沒有互相抵消，靠曲軸配重也消不掉。`, ['crank'], [], 'even');
    if (c.vvt && c.vvt >= c.redline) add(1, 'vvt', c.rotors ? '輔助進氣口永遠不會打開' : '高角度凸輪永遠不會切換', `切換轉速 ${k(c.vvt)} rpm 高於斷油轉速。`, ['vvt', 'redline'], [['vvt', -1]]);
    if (c.boost > 0 && c.spool > c.redline * .85) add(1, 'spool', '渦輪來不及發揮', `${k(c.spool)} rpm 才到全增壓，但 ${k(c.redline)} rpm 就斷油。`, ['spool', 'redline'], [['spool', -1]]);
    if (c.idle > c.redline * .4) add(1, 'idle', '怠速太接近斷油轉速', `可用轉速只有 ${k(c.idle)} 到 ${k(c.redline)} rpm。`, ['idle', 'redline'], [['idle', -1], ['redline', 1]]);
    if (c.cvt) { if (c.cvt[1] > c.redline * .97) add(1, 'cvt', '無段變速的轉速設在斷油區', `全油門維持 ${k(c.cvt[1])} rpm，斷油是 ${k(c.redline)} rpm，會一直頓挫。`, ['redline'], [['redline', 1]]); if (c.cvt[0] >= c.gears[0]) add(2, 'gears', '變速比上下限顛倒', '最小變速比必須比最大變速比小。', ['gears'], [], 'gears'); }
    else { const up = c.gears.findIndex((g, i) => i && g >= c.gears[i - 1]), wide = c.gears.findIndex((g, i) => i && c.gears[i - 1] / g > 1.95); if (up > 0) add(1, 'gears', '檔位順序顛倒', `${up + 1} 檔的齒比沒有比 ${up} 檔小，進檔後轉速不會降。`, ['gear' + up], [], 'gears'); else if (wide > 0) add(1, 'wide', `${wide} 檔到 ${wide + 1} 檔落差太大`, `進檔後轉速會掉 ${x((1 - c.gears[wide] / c.gears[wide - 1]) * 100, 0)}%，容易掉出有力的區間。`, ['gear' + wide], [], 'gears'); }
    if (pts && pts.length) {
      const pk = pts.reduce((a, b) => b.tq > a.tq ? b : a), dead = pts.find(p => p.rpm > pk.rpm && p.rpm <= c.redline && p.tq <= 0), push = pk.tq * c.gears[0] * c.final * .92 / c.tyre / ((c.mass + 75) * 9.81);
      if (pk.tq <= 0) add(2, 'dead', '這具引擎輸出不了動力', '燃燒的力量全被摩擦和進排氣阻力吃掉。', ['lambda', 'flow'], []);
      else { if (dead) add(1, 'choke', '轉不到斷油轉速', `大約 ${k(dead.rpm)} rpm 以後，摩擦就比燃燒的力量大。`, ['redline', 'flow'], [['redline', -1]]);
        if (push > 2) add(1, 'spin', '起步一定會打滑', `1 檔的推力是車重的 ${x(push)} 倍，輪胎大約只撐得住 1 倍。`, ['final', 'mass'], [['final', -1]]); else if (push < .2) add(1, 'weak', '起步沒有力氣', `1 檔的推力只有車重的 ${x(push * 100, 0)}%，陡坡會爬不動。`, ['final', 'mass'], [['final', 1], ['mass', -1]]); }
    }
    o.sort((a, b) => b.lv - a.lv);
    return { list: o, m };
  }

  const score = l => l.reduce((s, q) => s + (q.lv === 2 ? 100 : 1), 0);
  /* smallest change of one setting that clears issue q without making anything else worse. range = {key: [min, max, step]} */
  function cures(c, pts, q, range) {
    const from = score(check(c, pts).list), out = [];
    for (const [k, dir] of q.t) {
      const [a, b, s] = range[k], n = Math.floor((dir > 0 ? b - c[k] : c[k] - a) / s + 1e-9); if (n < 1) continue;
      const with_ = i => { const d = { ...c, [k]: +(c[k] + dir * i * s).toFixed(5) }; if (k === 'vee') d.cyl = c.cyl.map(z => ({ ...z, bank: z.b ? d.vee / 2 : -d.vee / 2 })); return d; };
      const good = i => { const l = check(with_(i), pts).list; return !l.some(z => z.id === q.id) && score(l) < from; };
      const st = Math.max(1, Math.floor(n / 40)); let hit = 0; for (let i = st; i <= n; i += st) if (good(i)) { hit = i; break; } if (!hit && good(n)) hit = n; if (!hit) continue;
      while (hit > 1 && good(hit - 1)) hit--;
      out.push({ k, from: c[k], to: with_(hit)[k], cfg: with_(hit), cost: hit * s / (b - a) });
    }
    return out.sort((x, y) => x.cost - y.cost);
  }
  /* put gears in order; if a step is still too wide, spread them evenly */
  function gears(c) {
    if (c.cvt) { const [a, b] = [Math.max(c.gears[0], c.cvt[0]), Math.min(c.gears[0], c.cvt[0])]; return { ...c, gears: [a > b ? a : b * 1.5], cvt: [b, c.cvt[1]] }; }
    const g = [...c.gears].sort((a, b) => b - a), n = g.length - 1, ok = g.every((v, i) => !i || (g[i - 1] / v < 1.95 && v < g[i - 1])); if (ok) return { ...c, gears: g };
    const q = Math.min(1.9, Math.max(1.15, Math.pow(g[0] / g[n], 1 / n))); return { ...c, gears: g.map((_, i) => +(g[0] / Math.pow(q, i)).toFixed(3)) };
  }

  /* Clear every issue, one setting at a time. even(cfg) spaces the firings evenly (the page knows how). Where no single setting is
     enough, the settings involved go back to those of base, the vehicle the user started from, and at worst all of them do. */
  function repair(c, pts, range, base, even) {
    for (let i = 0; i < 24; i++) {
      const l = check(c, pts).list; if (!l.length) break; let next = null;
      for (const q of l) { if (q.act) { const d = q.act === 'gears' ? gears(c) : even(c); if (score(check(d, pts).list) < score(l)) next = d; } else next = cures(c, pts, q, range)[0]?.cfg; if (next) break; }
      if (!next) { const back = ks => { const d = { ...c }; for (const k of ks) if (k in range && k !== 'vee' && base[k] !== undefined) d[k] = base[k]; return d; }; next = back(l.flatMap(q => q.f)); if (score(check(next, pts).list) >= score(l)) { next = back(Object.keys(range)); if (score(check(next, pts).list) >= score(l)) break; } }
      c = next;
    }
    return c;
  }
  return { check, cures, gears, repair, score, numbers };
})();
if (typeof module !== 'undefined') module.exports = DesignCheck;
