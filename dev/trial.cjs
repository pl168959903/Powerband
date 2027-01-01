/* only for the trial: gives the browser of every test other switches, without touching the tests */
const { chromium } = require('playwright'), launch = chromium.launch.bind(chromium), mac = process.platform === 'darwin';
chromium.launch = (o = {}) => {
  const drop = /^--(use-gl|use-angle|use-vulkan|enable-unsafe-swiftshader|enable-features=Vulkan|enable-webgl)/, args = o.args || [];
  return launch(mac ? { ...o, channel: 'chromium', args: [...args.filter(a => !drop.test(a)), '--use-angle=metal', '--enable-gpu', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] } : { ...o, args: [...args, '--disable-gpu-watchdog', '--disable-gpu-process-crash-limit'] });
};
