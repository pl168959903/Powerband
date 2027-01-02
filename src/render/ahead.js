/* Shaders made ahead of the picture that needs them. three.js makes a shader when something is first drawn, and the page stands still meanwhile; here a picture is gone through without drawing it, what it lacks is noted down, and made bit by bit while the present picture goes on. The browser translates them on the side.
   This reaches into three.js r188, which the site brings along (three.js at the top): dev/turns.mjs tells when a newer one no longer fits. */
import { Frustum } from '../../three.js';

export function ahead(R) {
  const P = R._pipelines,
    N = R._nodes,
    direct = R._renderObjectDirect,
    ask = P.getForRender,
    wait = [];
  let list = null,
    known = null,
    making = false,
    fresh = 0,
    late = [];
  /* What is no longer used is kept for a while: all vehicles use the same few shaders, and going back to a place needs none that is new */
  const rest = (most, drop) => {
    const l = new Set();
    return x => {
      l.delete(x);
      l.add(x);
      if (l.size > most) {
        const [o] = l;
        l.delete(o);
        drop(o);
      }
    };
  };
  {
    const pipe = P._releasePipeline,
      prog = P._releaseProgram,
      had = N.nodeBuilderCache,
      gone = had.delete;
    P._releasePipeline = rest(240, p => {
      if (!p.usedTimes) pipe.call(P, p);
    });
    P._releaseProgram = rest(240, p => {
      if (!p.usedTimes) prog.call(P, p);
    });
    const later = rest(240, k => {
      const s = had.get(k);
      if (s && !s.usedTimes) gone.call(had, k);
    });
    had.delete = k => {
      later(k);
      return true;
    };
  }
  /* something noted down but never made has taken no buffers, so it must not give any back */
  {
    const B = R._bindings,
      gone = B.deleteForRender;
    B.deleteForRender = function (o) {
      if (this.get(o).initialized) gone.call(this, o);
      else this.delete(o);
    };
  }
  P.getForRender = function (o, promises = null) {
    return ask.call(this, o, promises || (making ? wait : null));
  };
  {
    const { backend } = P,
      make = backend.createRenderPipeline;
    backend.createRenderPipeline = function (...a) {
      fresh++;
      if (!making) late.push(a[0].material.type + ' ' + (a[0].object.name || a[0].object.parent?.name || a[0].object.type));
      return make.apply(this, a);
    };
  }
  const build = (o, range, group) => {
    o.drawRange = range;
    o.group = group;
    N.updateBefore(o);
    R._geometries.updateForRender(o);
    N.updateForRender(o);
    R._bindings.updateForRender(o);
    P.updateForRender(o);
    N.updateAfter(o);
  };
  R._renderObjectDirect = function (object, material, scene, camera, lights, group, clip, pass) {
    if (!list) return direct.call(this, object, material, scene, camera, lights, group, clip, pass);
    const o = this._objects.get(object, material, scene, camera, lights, this._currentRenderContext, clip, pass),
      p = P.get(o).pipeline;
    if (p && p.cacheKey === P._getRenderCacheKey(o, p.vertexProgram, p.fragmentProgram)) return N.updateBefore(o); // it may still have to see to a shadow map
    if (this._currentSourceMaterial) {
      making = true;
      try {
        build(o, object.geometry.drawRange, group);
      } finally {
        making = false;
      }
      return;
    } // a shadow: small, and its material stands for many only at this moment
    if (known.has(o)) return;
    known.add(o);
    list.push({
      object,
      material,
      scene,
      camera,
      lights,
      lit: [...lights.getLights()],
      group,
      clip,
      pass,
      side: material.side,
      vertex: material.vertexNode,
      context: this._currentRenderContext,
      on: { ...this._currentRenderContext },
      state: this._getPrecompilationState()
    });
  };
  return {
    /* goes through what f draws and gives the list of what is missing. Nothing is drawn. What is out of sight counts too: it will be seen after the next turn */
    look(f) {
      const sees = Frustum.prototype.intersectsObject;
      Frustum.prototype.intersectsObject = () => true;
      list = [];
      known = new Set();
      try {
        f();
        return list;
      } finally {
        Frustum.prototype.intersectsObject = sees;
        list = known = null;
      }
    },
    /* makes one of them. Everything has to stand as it did when it was noted down */
    make(q) {
      const { state, material: m } = q,
        { side, vertexNode } = m,
        on = { ...q.context };
      Object.assign(q.context, q.on);
      state.item = q;
      R._beginPreCompile(state);
      N.nodeFrame.renderId = ++R.info.calls;
      q.lights.setLights(q.lit);
      making = true;
      m.vertexNode = q.vertex;
      try {
        build(R._objects.get(q.object, m, q.scene, q.camera, q.lights, q.context, q.clip, q.pass), q.object.geometry.drawRange, q.group);
      } finally {
        making = false;
        m.vertexNode = vertexNode;
        m.side = side;
        Object.assign(q.context, on);
        R._finishPreCompile();
      }
    },
    /* when all that was made so far is ready to be used */
    settled: () => Promise.all(wait.splice(0)),
    /* all that f draws, bit by bit, so that nothing has to wait when it draws in earnest. What only shows once something else is there is found by looking again. good(): whether it is still wanted */
    async all(f, good = () => true) {
      for (let round = 0; round < 5 && good(); round++) {
        const was = fresh,
          todo = this.look(f);
        while (todo.length) {
          const until = performance.now() + 8;
          do this.make(todo.shift());
          while (todo.length && performance.now() < until);
          await new Promise(ok => setTimeout(ok));
          if (!good()) return;
        }
        await this.settled();
        if (fresh === was) return;
      }
    },
    /* how many shaders have been made since the start */
    get made() {
      return fresh;
    },
    /* those that were missing when a picture was drawn: what the look ahead did not find */
    late
  };
}
