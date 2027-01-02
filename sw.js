/* Keeps the whole page on the device, so the installed app opens at once and without a network.
   The version and the list of files are written by  node dev/files.mjs  (from src/version.js and the imports); do not edit them here. A new version is what makes installed copies fetch the new files, all together, so old and new files never mix. */
const VERSION = '1.39.0', SHELL = 'powerband-' + VERSION, CARS = 'powerband-models-10', DEV = /^(localhost|127\.)/.test(location.hostname);
const FILES = /* files */ [
  './', 'style.css', 'start.css', 'src/start.js', 'src/diary/index.js', 'src/log.js', 'src/version.js', 'src/diary/device.js', 'src/io/pwa.js',
  'src/io/sums.js', 'src/diary/keep.js', 'src/io/diary.js', 'src/diary/words.js', 'src/io/cars.js', 'src/io/keep.js', 'src/io/models.js', 'src/io/glb.js',
  'src/io/meshopt.js', 'src/io/made.js', 'src/io/unpack.js', 'src/io/reader.js', 'src/io/lines.js', 'src/io/store.js', 'src/ui/notes.js',
  'src/io/notes.js', 'src/state.js', 'src/sim/core.js', 'src/util.js', 'src/ui/frame/dom.js', 'src/ui/start/index.js', 'src/ui/start/glide.js',
  'src/ui/start/neon.js', 'src/ui/start/shots.js', 'src/app.js', 'src/audio/host.js', 'src/audio/tape.js', 'src/audio/threads.js', 'src/diary/follow.js',
  'src/drive.js', 'src/diary/mark.js', 'src/edit.js', 'src/audio/curves.js', 'src/ui/nodata.js', 'src/ui/index.js', 'src/ui/pages/engine/index.js',
  'src/view3d/stage.js', 'three.js', 'src/view3d/ahead.js', 'src/view3d/render/picture/film.js', 'src/view3d/render/tools/nodes.js',
  'src/ui/pages/listen/index.js', 'src/ui/pages/listen/picture.js', 'src/view3d/scene.js', 'src/view3d/arrive.js', 'src/view3d/camera.js',
  'src/view3d/math.js', 'src/view3d/render/inputs/origin.js', 'src/view3d/render/tools/math.js', 'src/view3d/chassis.js', 'src/view3d/lens.js',
  'src/view3d/company.js', 'src/view3d/veh.js', 'src/view3d/glasses.js', 'src/view3d/packed.js', 'src/view3d/render/detail/crisp.js',
  'src/view3d/panel.js', 'src/view3d/render/matter/kinds.js', 'src/view3d/render/movers.js', 'src/view3d/render/inputs/movers.js',
  'src/view3d/render/quality.js', 'src/view3d/render/options.js', 'src/view3d/render/screen/index.js', 'src/view3d/render/screen/corners.js',
  'src/view3d/render/screen/space.js', 'src/view3d/render/screen/first.js', 'src/view3d/render/inputs/view.js', 'src/view3d/render/screen/reflections.js',
  'src/view3d/render/screen/settle.js', 'src/view3d/veh/dials.js', 'src/view3d/veh/materials.js', 'src/view3d/render/matter/skin.js',
  'src/view3d/render/cabin.js', 'src/view3d/render/inputs/lamps.js', 'src/view3d/render/inputs/sky.js', 'src/view3d/render/lights/rows.js',
  'src/view3d/render/shadows/movers.js', 'src/view3d/render/shadows/map.js', 'src/view3d/render/shadows/slim.js', 'src/view3d/render/shadows/world.js',
  'src/view3d/render/shadows/bridge.js', 'src/view3d/render/lights/lamp.js', 'src/view3d/render/mirrors/around.js', 'src/view3d/render/lights/dome.js',
  'src/view3d/render/mirrors/fold.js', 'src/view3d/render/mirrors/six.js', 'src/view3d/render/lights/index.js', 'src/view3d/render/lights/around.js',
  'src/view3d/render/lights/beams.js', 'src/view3d/render/lights/ripples.js', 'src/view3d/render/inputs/clock.js', 'src/view3d/render/inputs/water.js',
  'src/view3d/render/tools/noise.js', 'src/view3d/render/lights/sky.js', 'src/view3d/render/bounce/row.js', 'src/view3d/render/lights/sparks.js',
  'src/view3d/render/lights/sun.js', 'src/view3d/render/mirrors/rear.js', 'src/view3d/veh/driver.js', 'src/view3d/veh/parts.js', 'src/view3d/rider.js',
  'src/view3d/veh/plates.js', 'src/view3d/veh/springs.js', 'src/view3d/veh/model.js', 'src/io/rider.js', 'src/view3d/flame.js', 'src/view3d/kit/shapes.js',
  'src/view3d/kit/patterns.js', 'src/view3d/textures.js', 'src/view3d/render/index.js', 'src/view3d/render/inputs/index.js',
  'src/view3d/render/inputs/air.js', 'src/view3d/render/matter/stones.js', 'src/view3d/render/mirrors/road.js', 'src/view3d/render/shadows/ground.js',
  'src/view3d/render/tools/steps.js', 'src/view3d/render/detail/fine.js', 'src/view3d/render/detail/coarse.js', 'src/view3d/render/detail/worker.js',
  'src/view3d/render/moving/drops.js', 'src/view3d/render/air/lit.js', 'src/view3d/render/moving/rain.js', 'src/view3d/render/picture/index.js',
  'src/view3d/render/air/shafts.js', 'src/view3d/render/picture/view.js', 'src/view3d/render/air/mist.js', 'src/view3d/render/picture/dazzle.js',
  'src/view3d/render/picture/edges.js', 'src/view3d/render/picture/focus.js', 'src/view3d/render/picture/soften.js', 'src/view3d/render/picture/gather.js',
  'src/view3d/render/picture/glow.js', 'src/view3d/render/picture/heat.js', 'src/view3d/render/air/hot.js', 'src/view3d/render/picture/streaks.js',
  'src/view3d/render/picture/frames.js', 'src/view3d/show/changing.js', 'src/view3d/show/chip.js', 'src/view3d/show/darkroom.js',
  'src/view3d/show/dressing.js', 'src/view3d/show/frames.js', 'src/view3d/show/garage.js', 'src/view3d/show/ready.js', 'src/view3d/veh/scraps.js',
  'src/view3d/show/stills.js', 'src/view3d/show/tell.js', 'src/view3d/show/where.js', 'src/view3d/kit/mood.js', 'src/view3d/places/index.js',
  'src/view3d/places/garage.js', 'src/view3d/render/matter/placing.js', 'src/view3d/places/garage/floor.js', 'src/view3d/render/matter/coat.js',
  'src/view3d/render/matter/index.js', 'src/view3d/render/matter/matter.js', 'src/view3d/render/air/haze.js', 'src/view3d/render/matter/patterns.js',
  'src/view3d/places/garage/plan.js', 'src/view3d/places/garage/lamps.js', 'src/view3d/kit/placing.js', 'src/view3d/places/garage/pillars.js',
  'src/view3d/places/garage/pipes.js', 'src/view3d/places/garage/shell.js', 'src/view3d/places/garage/stuff.js', 'src/view3d/places/motorway.js',
  'src/view3d/city.js', 'src/view3d/dome.js', 'src/view3d/skies.js', 'src/view3d/places/motorway/above.js', 'src/view3d/signs.js',
  'src/view3d/places/motorway/plan.js', 'src/view3d/places/motorway/barriers.js', 'src/view3d/places/motorway/green.js',
  'src/view3d/places/motorway/ground.js', 'src/view3d/render/matter/asphalt.js', 'src/view3d/render/matter/relief.js', 'src/view3d/render/matter/wet.js',
  'src/view3d/render/moving/water.js', 'src/view3d/places/motorway/stuff.js', 'src/view3d/places/race.js', 'src/view3d/places/race/edges.js',
  'src/view3d/places/race/plan.js', 'src/view3d/places/race/shapes.js', 'src/view3d/render/moving/cloth.js', 'src/view3d/places/race/words.js',
  'src/view3d/places/race/stuff.js', 'src/view3d/places/race/fair.js', 'src/view3d/places/race/people.js', 'src/view3d/places/race/gates.js',
  'src/view3d/places/race/ground.js', 'src/view3d/places/race/pits.js', 'src/view3d/places/race/lamps.js', 'src/view3d/places/race/land.js',
  'src/view3d/places/race/paddock.js', 'src/view3d/places/race/stands.js', 'src/view3d/places/race/yard.js', 'src/view3d/places/sea.js',
  'src/view3d/places/sea/cables.js', 'src/view3d/places/sea/plan.js', 'src/view3d/places/sea/signs.js', 'src/view3d/places/sea/deck.js',
  'src/view3d/places/sea/isles.js', 'src/view3d/places/sea/parapets.js', 'src/view3d/places/sea/road.js', 'src/view3d/places/sea/ships.js',
  'src/view3d/places/sea/sparks.js', 'src/view3d/places/sea/stuff.js', 'src/view3d/places/sea/towers.js', 'src/view3d/places/sea/water.js',
  'src/view3d/places/tunnel.js', 'src/view3d/places/tunnel/along.js', 'src/view3d/places/tunnel/plan.js', 'src/view3d/places/tunnel/doors.js',
  'src/view3d/places/tunnel/fans.js', 'src/view3d/places/tunnel/lamps.js', 'src/view3d/places/tunnel/shell.js', 'src/view3d/places/tunnel/stuff.js',
  'src/view3d/places/viaduct.js', 'src/view3d/places/viaduct/below.js', 'src/view3d/places/viaduct/plan.js', 'src/view3d/places/viaduct/beside.js',
  'src/view3d/places/viaduct/decks.js', 'src/view3d/places/viaduct/road.js', 'src/view3d/places/viaduct/stuff.js', 'src/view3d/places/viaduct/town.js',
  'src/view3d/turnover.js', 'src/view3d/watch.js', 'src/ui/pages/listen/rest.js', 'src/ui/pages/listen/roadmap.js', 'src/ui/pages/listen/previews.js',
  'src/io/pictures.js', 'src/ui/frame/thumbs.js', 'src/ui/pages/listen/trial.js', 'src/ui/pages/listen/places.js', 'src/ui/pages/listen/views/index.js',
  'src/ui/pages/listen/views/moves/index.js', 'src/ui/pages/listen/views/moves/auto.js', 'src/ui/pages/listen/views/moves/board.js',
  'src/ui/pages/listen/views/moves/mount.js', 'src/ui/pages/listen/views/moves/play.js', 'src/ui/pages/listen/views/moves/settings.js',
  'src/ui/pages/listen/views/moves/close.js', 'src/ui/pages/listen/views/moves/crane.js', 'src/ui/pages/listen/views/moves/drone.js',
  'src/ui/pages/listen/views/moves/fpv.js', 'src/ui/pages/listen/views/moves/front.js', 'src/ui/pages/listen/views/moves/side.js',
  'src/ui/pages/listen/views/moves/street.js', 'src/ui/pages/listen/views/moves/tail.js', 'src/ui/pages/listen/views/moves/flyby.js',
  'src/ui/pages/listen/views/moves/run.js', 'src/ui/pages/listen/views/moves/stand.js', 'src/ui/pages/listen/views/moves/low.js',
  'src/ui/pages/listen/views/moves/reel.js', 'src/ui/pages/listen/views/chase/index.js', 'src/ui/pages/listen/views/chase/orbit.js',
  'src/ui/pages/listen/views/driver/index.js', 'src/ui/pages/listen/views/driver/seat.js', 'src/ui/pages/load/index.js', 'src/ui/pages/curve/index.js',
  'src/ui/pages/curve/chart.js', 'src/ui/pages/data/index.js', 'src/ui/pages/data/cylinder.js', 'src/ui/pages/data/live.js', 'src/ui/pages/data/real.js',
  'src/ui/pages/data/table.js', 'src/ui/frame/index.js', 'src/ui/frame/tools.js', 'src/ui/frame/menus.js', 'src/ui/frame/tree.js', 'src/ui/deck.js',
  'src/ui/dev/index.js', 'src/ui/dev/items.js', 'src/ui/dev/lows.js', 'src/ui/dev/wave.js', 'src/ui/settings/index.js', 'src/ui/settings/sections.js',
  'src/ui/settings/fields.js', 'src/ui/settings/checks.js', 'src/sim/checks.js', 'src/sim/layout.js', 'src/ui/settings/crank.js',
  'src/ui/settings/device.js', 'src/ui/settings/diary.js', 'src/diary/report.js', 'src/io/save.js', 'src/diary/zip.js', 'src/ui/settings/effects.js',
  'src/ui/settings/previews.js', 'src/ui/settings/rate.js', 'src/ui/settings/trial.js', 'src/ui/settings/version.js', 'src/ui/settings/gears.js',
  'src/ui/settings/help.js', 'src/ui/picker.js', 'src/ui/find.js', 'src/ui/install.js', 'data/cars.json', 'data/cards.bin', 'data/notes.json',
  'manifest.webmanifest', 'icons/icon-192.png', 'fonts/dial600.woff2', 'fonts/dial700.woff2', 'fonts/num500.woff2', 'fonts/num600.woff2',
  'fonts/num700.woff2', 'fonts/tc.woff2'
];

const NOTE = /* note */ '新增「效能測試」（設定 → 開發者選項）：按一下，用現在這台車在賽車場的雨夜自動開約 2 分鐘，輪流關掉各項效果，量出每一項在你的裝置上花多少時間，也記下卡頓時程式在做什麼；結果會寫進除錯日誌，測完設定不變。濕路面和地板的倒影裡，車改用簡單的模型，手機畫得比較快（只有 GT-R 和 H2 有差，其他車本來就簡單）；設定 → 畫質的「反射模型細節」選「高」就是原本的樣子。效能顯示的幀時間圖改成「幀率圖」：橫向是時間，高度是幀率，往下掉就是卡頓。車開動時，路邊的反射光改成每張畫面只重畫一小部分，不再每隔幾張就一次畫完而卡一下；車燈陰影的資料也不再每畫一樣東西就重送一次。私人頁面開啟時會核對每個檔案是不是這一版的，結果寫在開場畫面、裝置資訊和日誌；有舊檔會自動換成新的再開一次';

/* while the files come in, the start screen of the pages that are open is told how far it is (src/io/pwa.js, renew) */
let done = 0, last = ''; const say = async () => { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage({ v: VERSION, note: NOTE, done, all: FILES.length, file: last }); };
self.addEventListener('install', e => e.waitUntil((async () => {
  const got = await Promise.all(FILES.map(async f => { const r = await fetch(f + '?v=' + VERSION, { cache: 'reload' }); if (!r.ok) throw new Error(f + ' ' + r.status); await r.clone().arrayBuffer(); done++; last = f; say(); return [f, r]; }));
  if (!(await got.find(g => g[0] === 'src/version.js')[1].clone().text()).includes(`VERSION = '${VERSION}'`)) throw new Error('the site is still being updated');      // try again on the next visit
  const c = await caches.open(SHELL); await Promise.all(got.map(([f, r]) => c.put(f, r)));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('powerband-') && ![SHELL, CARS].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); else say(); });      // the page decides when a new version takes over

const shell = async r => {
  const u = new URL(r.url), home = new URL('./', location).pathname, c = await caches.open(SHELL), hit = await c.match(u.pathname === home || u.pathname === home + 'index.html' ? './' : r, { ignoreSearch: true });
  if (DEV) try { return await fetch(r); } catch (e) { if (hit) return hit; throw e; }
  return hit || fetch(r);
};
/* what belongs to a vehicle (its 3D model, itself as lines) is kept from the first time it is asked for; ?v= is the edition of this one file, and an older one goes when the new one is here. (The name of the store is from when all models had one number, then 10: what was kept under it is still good) */
const goods = async r => {
  const c = await caches.open(CARS), hit = await c.match(r); if (hit) return hit; const a = await fetch(r); if (a.ok) c.put(r, a.clone()).then(async () => { for (const k of await c.keys(r, { ignoreSearch: true })) if (k.url !== r.url) c.delete(k); }).catch(() => { }); return a;
};
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || r.cache === 'no-store') return;      // src/io/keep.js fetches and keeps by itself
  if (u.origin === location.origin) e.respondWith(/\/(m|lines)\/[a-z0-9]+\.bin$/.test(u.pathname) ? goods(r) : shell(r));
});
