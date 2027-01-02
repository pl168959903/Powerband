/* node dev/tools.mjs [folder of powerband-cars]   do the programs that make the vehicles (powerband-cars/tools) still get on with this web site? About 15 seconds.
   What they use of it, and what is tried, stands in their own tests/site_t.mjs. It is run in a copy of theirs that looks at this folder, so nothing there changes */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ROOT } from './server.mjs';
const cars = path.resolve(process.argv[2] || ROOT + '/../powerband-cars'),
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-tools-')),
  leave = /^(site|out|web|rb|node_modules)$/;
fs.cpSync(cars + '/tools', home + '/tools', {
  recursive: true,
  filter: f => !leave.test(path.relative(cars + '/tools', f))
});
fs.symlinkSync(cars + '/cars', home + '/cars');
fs.symlinkSync(path.resolve(ROOT), home + '/tools/site');
const r = spawnSync('node', [home + '/tools/tests/site_t.mjs'], { encoding: 'utf8' });
fs.rmSync(home, { recursive: true, force: true });
console.log((r.stdout + r.stderr).trim());
process.exit(r.status === 0 ? 0 : 1);
