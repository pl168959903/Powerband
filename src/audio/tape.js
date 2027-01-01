/* The last seconds of what was heard, for the log (src/diary/mark.js). One self-contained class: the audio thread gets it as text (threads.js), and where there is no such thread the page uses it as it is.
   The sound is kept as it goes to the loudspeaker. Beside it stands how strong each sound of the vehicle was (core.js, SOUNDS), twenty times a second */
export class Tape {
  constructor(rate, seconds, sounds) {
    this.rate = rate;
    this.size = Math.round(rate * seconds);
    this.at = this.full = 0;
    this.sides = [0, 1].map(() => new Int16Array(this.size));
    this.step = Math.round(rate / 20);
    this.sum = new Float64Array(sounds);
    this.n = 0;
    this.levels = [];
    this.most = seconds * 20;
  }
  /* out: left and right. parts: the sounds of the vehicle, each alone; missing ones are silent */
  run(out, parts, n) {
    const { sides, size } = this;
    for (let k = 0; k < 2; k++) {
      const x = out[k] || out[0];
      for (let i = 0, w = this.at; i < n; i++, w = w + 1 === size ? 0 : w + 1) sides[k][w] = x ? Math.max(-1, Math.min(1, x[i])) * 32767 : 0;
    }
    this.at = (this.at + n) % size;
    this.full = Math.min(size, this.full + n);
    for (let p = 0; p < this.sum.length; p++) { const x = parts[p]; if (x) { let a = 0; for (let i = 0; i < n; i++) a += x[i] * x[i]; this.sum[p] += a; } }
    if ((this.n += n) < this.step) return;
    this.levels.push(Array.from(this.sum, a => Math.sqrt(a / this.n)));
    if (this.levels.length > this.most) this.levels.shift();
    this.sum.fill(0);
    this.n = 0;
  }
  /* what there is, the oldest first: { rate, sides: [left, right], levels } */
  cut() {
    const from = this.full < this.size ? 0 : this.at;
    return { rate: this.rate, levels: this.levels.slice(), sides: this.sides.map(x => { const y = new Int16Array(this.full); y.set(x.subarray(from, this.full)); y.set(x.subarray(0, from), this.full - from); return y; }) };
  }
}
