/* The graphics chip: how it is opened, when it is done, and what is read back from it */
import * as T from '../../../three.js';

/* null: it cannot be used */
export async function open(canvas, webgl, say) {
  let R;
  try {
    R = new T.WebGPURenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', forceWebGL: !!webgl });
    await R.init();
  } catch (e) {
    say('error', '繪圖晶片打不開', e);
    return null;
  }
  if (!R.backend.isWebGPUBackend && !R.getContext().getExtension('EXT_color_buffer_float')) {
    say('error', '繪圖晶片太舊，少了浮點數的畫布');
    R.dispose();
    return null;
  }
  R.autoClear = false;
  R.outputColorSpace = T.LinearSRGBColorSpace;
  R.toneMapping = T.NoToneMapping;
  return R;
}
/* resolves when the graphics chip has done all it was given */
export async function idle(R) {
  if (R.backend.isWebGPUBackend) return R.backend.device.queue.onSubmittedWorkDone();
  const gl = R.backend.gl,
    s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (s && !gl.isContextLost() && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise(ok => setTimeout(ok, 4));
  gl.deleteSync(s);
}
/* what was read back from a picture, the top row first: WebGL begins at the bottom */
export function pixels(b, w, h, gpu) {
  const row = w * 4,
    d = new Uint8ClampedArray(row * h);
  for (let y = 0; y < h; y++) d.set(b.subarray(y * row, (y + 1) * row), (gpu ? y : h - 1 - y) * row);
  return d;
}
