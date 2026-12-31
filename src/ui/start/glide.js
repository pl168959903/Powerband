/* A bar or a needle that follows a figure the way a heavy one would: it gathers speed and slows down, it never jumps, stops short or runs back. What is known of the figure comes in steps; between two of them it goes on as fast as the last steps came, more and more slowly, and never further ahead than about one step, nor past `end`, where the present piece of work is over.
   The whole way of the next seconds is handed to the browser at once, so that it goes on while the page is busy making shaders.
   parts: [element, x => its transform at x]; told(x): called with every picture while it moves */
const STEP = .05, AHEAD = 5, STIFF = 3.2, OFTEN = 120, LEAST = .006;

export function glide(parts, told = () => { }, from = 0) {
  let way = [from], pace = [0], t0 = performance.now(), goal = from, end = from, stiff = STIFF, timer = 0, frame = 0, last = [], rate = 0, leap = 0, since = t0;
  const where = l => { const k = Math.min(l.length - 1, Math.max(0, (performance.now() - t0) / 1e3 / STEP)), i = Math.floor(k); return l[i] + ((l[i + 1] ?? l[i]) - l[i]) * (k - i); };
  function lay() {
    timer = 0; let x = where(way), v = where(pace); const h = STEP / 5, X = [x], V = [v], lead = Math.min(end - goal, Math.max(LEAST, leap * 1.2)), fast = rate / Math.max(1e-6, lead);
    for (let i = 1; i <= AHEAD / STEP; i++) { for (let k = 0; k < 5; k++) { const to = goal + lead * (1 - Math.exp(-((i - 1) * STEP + k * h) * fast)); v = Math.max(0, v + ((to - x) * stiff * stiff - 2 * stiff * v) * h); x += v * h; } X.push(x = Math.min(x, 1)); V.push(v); }
    way = X; pace = V; t0 = performance.now(); const old = last;
    last = parts.map(([e, draw]) => { const a = e.animate(X.map(x => ({ transform: draw(x) })), { duration: AHEAD * 1e3, fill: 'both' }); try { a.startTime = t0; } catch (e) { } return a; }); for (const a of old) a.cancel();
    if (!frame) frame = requestAnimationFrame(watch);
  }
  function watch() { frame = 0; told(where(way)); if (performance.now() - t0 < AHEAD * 1e3 + 100) frame = requestAnimationFrame(watch); }
  for (const [e, draw] of parts) e.style.transform = draw(from); told(from);
  return {
    get x() { return where(way); },
    /* the figure is x now; e: where it will be when the present piece of work is over. swift: it is the last one */
    to(x, e = x, swift) { x = Math.max(goal, x); e = Math.max(x, e); if (x === goal && e === end) return; if (x > goal) { const n = performance.now(), d = x - goal, dt = Math.max(.05, (n - since) / 1e3), k = 1 - Math.exp(-dt / 1.5); rate += (d / dt - rate) * k; leap += (d - leap) * Math.max(.3, k); since = n; } goal = x; end = e; if (swift) stiff = 9; if (!timer) timer = setTimeout(lay, swift ? 0 : Math.max(0, OFTEN - (performance.now() - t0))); },
    stop() { clearTimeout(timer); cancelAnimationFrame(frame); },
    /* stays where it is now, and says where that is */
    hold() { const x = where(way); this.stop(); this.to = () => { }; way = [x]; pace = [0]; for (const [e, draw] of parts) e.style.transform = draw(x); for (const a of last) a.cancel(); told(x); return x; }
  };
}
