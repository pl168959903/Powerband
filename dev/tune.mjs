/* node dev/tune.mjs   the numbers of the engine in the settings: a changed one changes the engine, can be taken back, belongs to this vehicle only, and a bad one is named. The 3D view is off */
import { cars, stays, tour } from './visit.mjs';
await tour(
  '改引擎的數字',
  async ({ p, at, T }) => {
    /* a number changed in the settings changes the engine; 復原 and 全部還原 take it back; a bad one is named where it is and by the design check */
    {
      const bore = () => p.inputValue('#f-bore-n'),
        type = async v => {
          await p.fill('#f-bore-n', v);
          await p.press('#f-bore-n', 'Enter');
          await p.waitForTimeout(700);
        };
      await p.click('#cfgOpen');
      await p.click('#cfgBody [data-go="tune"]');
      await p.click('#s-block button');
      await p.waitForTimeout(350);
      const b0 = await bore();
      await type(String(+b0 + 2));
      if (!/已修改/.test(await T('carEng'))) at('改了缸徑，車名下面沒有寫已修改');
      await p.click('#undo');
      await p.waitForTimeout(100);
      if ((await bore()) !== b0) at(`復原後缸徑是 ${await bore()}，應該是 ${b0}`);
      await p.fill('#f-cr-n', '16');
      await p.press('#f-cr-n', 'Enter');
      await p.waitForTimeout(700);
      if (!(await p.$('#cfgBody:has(#s-block[data-lv]):has(.front .lead[data-lv]) [data-p="tune/block"] .row[data-lv] .why')))
        at('壓縮比 16，設定裡沒有標出來');
      if (/沒有/.test(await p.$eval('#s-check small', e => e.textContent))) at('壓縮比 16，設計檢查說沒有問題');
      await p.click('#reset');
      await p.waitForTimeout(100);
      if ((await bore()) !== b0 || (await p.$('.why'))) at('全部還原後，設定不是原廠的');
      /* what was changed belongs to this vehicle: another one is as it left the factory, and this one still has it when it comes back */
      {
        const take = id =>
          p.evaluate(async id => {
            const { S } = await import('./src/state.js'),
              was = S.preset.id;
            (await import('./src/edit.js')).loadCar(id);
            return was;
          }, id);
        await type(String(+b0 + 2));
        const now = await p.evaluate(async () => (await import('./src/state.js')).S.preset.id),
          was = await take(cars.find(c => c.id !== now && c.kind === 'moto').id);
        await p.waitForTimeout(400);
        if (/已修改/.test(await T('carEng'))) at('改了一台車，另一台也寫著已修改');
        await take(was);
        await p.waitForTimeout(400);
        if ((await bore()) !== String(+b0 + 2)) at(`換車再換回來，缸徑是 ${await bore()}，應該是 ${+b0 + 2}`);
        await p.click('#reset');
        await p.waitForTimeout(100);
        if ((await bore()) !== b0) at('換回來之後，全部還原沒有用');
      }
      await p.click('#cfgClose');
      if (await stays(p, '#cfg')) at('設定關不掉');
    }
  },
  { said: '改、復原、換車、設計檢查都正常' }
);
