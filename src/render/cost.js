/* What the picture costs: how often something is drawn for it, how many triangles, how long the graphics chip takes, what is kept there. For the plate and the log (src/README.md, 除錯日誌).
   three.js counts all of that by itself. Only the time of the graphics chip has to be asked for, and costs a little, so that is done only after clock(true), or while the automatic level wants to know whether there is time to spare (need); some devices do not tell it at all */
export function watch(R, gpu) {
  let wish = false,
    need = false,
    timing = false,
    calls = 0,
    tris = 0,
    ms = null;

  /* the name of the graphics chip, as far as the browser gives it */
  const chip = (() => {
    try {
      if (gpu) {
        const { vendor, architecture, device, description } = R.backend.device.adapterInfo;
        return [vendor, architecture, device, description].filter(Boolean).join(' ');
      }
      const gl = R.getContext(),
        more = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    } catch (e) {
      return '';
    }
  })();

  const choose = () => {
    timing = (wish || need) && !!R.backend.hasTimestamp;
    if (!timing) ms = null;
  };
  return {
    clock(on) {
      wish = on;
      choose();
    },
    need(on) {
      if (on === need) return;
      need = on;
      choose();
    },
    /* draw() makes a picture, or finds that there is none to make, and then gives false */
    picture(draw) {
      const { render } = R.info,
        c0 = render.drawCalls,
        t0 = render.triangles,
        t = timing ? R.backend.beginTimer() : null;
      let done = false;
      try {
        return (done = draw());
      } finally {
        if (t)
          R.backend
            .endTimer(t)
            .then(q => {
              if (q && timing && done) ms = q.delta;
            })
            .catch(() => {});
        if (done) {
          calls = render.drawCalls - c0;
          tris = render.triangles - t0;
        }
      }
    },
    /* gpu: thousandths of a second for the last picture that has been measured. undefined: this device does not tell; null: nothing has been measured yet */
    get figures() {
      const { textures, geometries, total } = R.info.memory;
      return { by: gpu ? 'WebGPU' : 'WebGL', chip, calls, tris, textures, geometries, bytes: total, gpu: R.backend.hasTimestamp ? ms : undefined };
    }
  };
}
