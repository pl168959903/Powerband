/* The browser of every test and tool in this folder:  const b = await browser({ gpu, sound, flat })
     gpu: WebGPU, left out: WebGL 2.  sound: it may play without being touched first.  flat: for a page that does not draw in 3D
   Where there is no graphics card the processor draws, seconds per picture. A Mac has one, also those that GitHub lends (.github/workflows/tests.yml), and there the same tests take less than half as long.
   Nothing else in dev/ says how a browser is started. Playwright is only asked for when one is: the deployment reads some of these files and does not have it */
import { createRequire } from 'module';

const playwright = () => createRequire(import.meta.url)('playwright');
const CARD = process.platform === 'darwin';

const WEBGL = CARD
  ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const WEBGPU = CARD
  ? [...WEBGL, '--enable-unsafe-webgpu']
  : ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=vulkan', '--ignore-gpu-blocklist'];

/* How much longer a test waits for something before it says that it does not happen. A computer that is lent may be slow for a while. What a test measures is not touched by this, and here it waits as long as it always did */
export const PATIENCE = process.env.CI ? 3 : 1;

/* Where there is no card, the page itself is put together by the processor in the same slow way as the 3D view, and every menu takes seconds (measured 2027-01-02 on a Linux computer of GitHub: 12 seconds for what takes .6 without). flat does without that */
const FLAT = CARD ? WEBGL : ['--disable-gpu'];

/* only the whole browser uses the card; the small one that Playwright takes by itself has none */
const options = ({ gpu = false, sound = false, flat = false } = {}) => ({
  channel: CARD ? 'chromium' : undefined,
  args: [...(gpu ? WEBGPU : flat ? FLAT : WEBGL), ...(sound ? ['--autoplay-policy=no-user-gesture-required'] : [])]
});

export const browser = o => playwright().chromium.launch(options(o));
/* one that keeps what it has stored in a folder, as the browser of a user does */
export const lasting = (folder, { sound, gpu, flat, ...more } = {}) =>
  playwright().chromium.launchPersistentContext(folder, { ...options({ sound, gpu, flat }), ...more });
/* one that runs by itself, so that its process can be looked at */
export async function apart(o) {
  const { chromium } = playwright(),
    server = await chromium.launchServer(options(o));
  return [await chromium.connect(server.wsEndpoint()), server];
}
/* what Playwright knows about a phone: how large its screen is, and that it is touched */
export const device = name => playwright().devices[name];
