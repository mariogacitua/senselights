// Seguidor de pulso: tempo por autocorrelación y fase por el bombo. Predice el próximo golpe,
// así las luces pueden salir justo encima (o un poco antes) en vez de reaccionar tarde.
export class BeatTracker {
  constructor(fps, { min = 115, max = 175, prior = 142 } = {}) {
    Object.assign(this, { fps, min, max, prior });
    this.L = Math.round(fps * 8);
    this.env = new Float32Array(this.L);
    this.low = new Float32Array(this.L);
    this.reset();
  }

  reset() {
    this.n = 0; this.bpm = 0; this.next = null; this.index = 0;
    this.cand = 0; this.candN = 0; this.bad = 0; this.manual = false;
    this.env.fill(0); this.low.fill(0); this.taps = [];
  }

  /** Devuelve los golpes que caen en este cuadro. `lead` = segundos que se adelantan. */
  push(t, onset, lowOnset, lead = 0) {
    this.env[this.n % this.L] = onset;
    this.low[this.n % this.L] = lowOnset;
    this.n++;
    if (!this.manual && this.n % Math.round(this.fps / 2) === 0 && this.n >= this.fps * 4) this.estimate(t);
    const out = [];
    if (this.next != null && this.bpm) {
      const P = 60 / this.bpm;
      if (t - this.next > 2) this.next = t;
      while (t + lead >= this.next) { out.push({ t: this.next, index: this.index++ }); this.next += P; }
    }
    return out;
  }

  /** Posición continua en golpes (la parte decimal es la fase dentro del golpe). */
  position(t) {
    if (this.next == null || !this.bpm) return 0;
    return this.index - ((this.next - t) * this.bpm) / 60;
  }

  series(buf) {
    const len = Math.min(this.n, this.L), x = new Float32Array(len);
    for (let i = 0; i < len; i++) x[i] = buf[(this.n - len + i) % this.L];
    const r = Math.round(this.fps * 0.2), y = new Float32Array(len);
    let sum = 0, count = 0;
    for (let i = -r; i < len; i++) {
      if (i + r < len) { sum += x[i + r]; count++; }
      if (i - r - 1 >= 0) { sum -= x[i - r - 1]; count--; }
      if (i >= 0) y[i] = Math.max(0, x[i] - sum / count);
    }
    const z = new Float32Array(len);
    for (let i = 2; i < len - 2; i++) z[i] = 0.25 * y[i - 2] + 0.6 * y[i - 1] + y[i] + 0.6 * y[i + 1] + 0.25 * y[i + 2];
    // los bordes sin suavizar, para no perder el golpe recién llegado
    for (const i of [0, 1, len - 2, len - 1]) if (i >= 0 && i < len) z[i] = y[i];
    return z;
  }

  estimate(t) {
    const env = this.series(this.env), low = this.series(this.low), len = env.length;
    const maxLag = Math.min(len - 1, Math.ceil((4 * 60 * this.fps) / this.min) + 2);
    const ac = new Float32Array(maxLag + 1);
    for (let lag = 1; lag <= maxLag; lag++) {
      let s = 0;
      for (let i = 0; i + lag < len; i++) s += (env[i] + low[i]) * (env[i + lag] + low[i + lag]);
      ac[lag] = s / (len - lag);
    }
    const at = (arr, x) => { const i = Math.floor(x); return i < 0 || i + 1 >= arr.length ? 0 : arr[i] + (arr[i + 1] - arr[i]) * (x - i); };
    let best = 0, bestBpm = 0, sum = 0, count = 0;
    for (let bpm = this.min; bpm <= this.max; bpm += 0.2) {
      const P = (60 * this.fps) / bpm;
      let s = at(ac, P) + 0.7 * at(ac, 2 * P) + 0.5 * at(ac, 3 * P) + 0.7 * at(ac, 4 * P);
      s *= Math.exp(-(Math.log(bpm / this.prior) ** 2) / (2 * 0.3 ** 2));
      sum += s; count++;
      if (s > best) { best = s; bestBpm = bpm; }
    }
    if (!best || best < (1.25 * sum) / count) return;

    if (!this.bpm) this.bpm = bestBpm;
    else if (Math.abs(bestBpm - this.bpm) < 1.5) { this.bpm += 0.25 * (bestBpm - this.bpm); this.candN = 0; }
    else {
      if (Math.abs(bestBpm - this.cand) < 1.5) this.candN++; else { this.cand = bestBpm; this.candN = 1; }
      if (this.candN >= 5) { this.bpm = bestBpm; this.candN = 0; }
    }

    // fase: ¿dónde cae el peine de golpes que más bombo junta?
    const P = (60 * this.fps) / this.bpm;
    let bs = 0, bo = 0, ps = 0, pn = 0;
    for (let off = 0; off < P; off += 0.5) {
      let s = 0, w = 1;
      for (let k = 0; k < 16 && len - 1 - off - k * P >= 0; k++, w *= 0.85) s += w * at(low, len - 1 - off - k * P);
      ps += s; pn++;
      if (s > bs) { bs = s; bo = off; }
    }
    if (!bs || bs < (2 * ps) / pn) return; // sin bombo claro, el reloj sigue solo
    const Ps = 60 / this.bpm, measured = t - bo / this.fps;
    if (this.next == null) { this.next = measured; while (this.next <= t) this.next += Ps; return; }
    let err = measured - this.next;
    err -= Math.round(err / Ps) * Ps;
    if (Math.abs(err) < 0.12 * Ps) { this.next += 0.3 * err; this.bad = 0; }
    else if (++this.bad >= 3) { this.next += err; this.bad = 0; }
  }

  /** Pulso a mano: con 3 toques o más fija tempo y fase. */
  tap(t) {
    if (this.taps.length && t - this.taps.at(-1) > 2) this.taps = [];
    this.taps.push(t);
    if (this.taps.length > 8) this.taps.shift();
    if (this.taps.length < 3) return false;
    const iv = this.taps.slice(1).map((v, i) => v - this.taps[i]).sort((a, b) => a - b);
    this.bpm = 60 / iv[iv.length >> 1];
    this.next = t + 60 / this.bpm;
    this.manual = true;
    return true;
  }

  release() { this.manual = false; this.taps = []; this.candN = 0; }
}
