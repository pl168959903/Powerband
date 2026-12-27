const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader'] });
  const one = async (name, url, init, vp, act) => {
    const c = await b.newContext({ viewport: vp || { width: 1280, height: 720 }, hasTouch: !!vp, isMobile: !!vp }), p = await c.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); if (init) await p.addInitScript(init);
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 }); await p.waitForTimeout(3000); await p.click('#ign'); await p.waitForTimeout(3000);
    console.log(name, 'rpm', await p.$eval('#rpm', e => e.textContent), 'errors', errs.length ? errs : 'none'); if (act) await act(p); await c.close();
  };
  await Promise.all([
    one('file://', 'file://./site/index.html'),
    one('no worklet', 'http://localhost:8123/', () => { delete window.AudioWorkletNode; }),
    one('no audio', 'http://localhost:8123/', () => { delete window.AudioContext; delete window.webkitAudioContext; }),
    one('real', 'http://localhost:8123/', null, { width: 390, height: 664 }, async p => { await p.click('#nav [data-v=data]'); await p.click('#dataTabs [data-v=real]'); await p.waitForTimeout(2500); await p.screenshot({ path: 'f_real.png' });
    })
  ]);
  await b.close();
})();
