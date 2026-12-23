// Análisis de audio puro (sin APIs del navegador): lo usan el AudioWorklet y las pruebas en Node.
export const N = 2048, HOP = 512;

export class Analyzer {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.ring = new Float32Array(N);
    this.fill = 0;            // muestras nuevas desde el último cuadro
    this.pos = 0;
    this.total = 0;
    this.hopSq = 0;
    this.hopPeak = 0;
    this.re = new Float32Array(N);
    this.im = new Float32Array(N);
    this.win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    this.prev = new Float32Array(N / 2);
    this.rev = new Uint16Array(N);
    const bits = Math.log2(N);
    for (let i = 0; i < N; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.cos = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / N));
    this.sin = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / N));
    const hz = sampleRate / N;
    const bins = (lo, hi) => [Math.max(1, Math.round(lo / hz)), Math.min(N / 2 - 1, Math.round(hi / hz))];
    this.b = { sub: bins(30, 65), bass: bins(30, 130), low: bins(30, 150), mid: bins(250, 2500), high: bins(3000, 12000), all: bins(30, 9000) };
  }

  get fps() { return this.sr / HOP; }

  /** Agrega muestras mono; devuelve los cuadros de análisis completados (uno cada HOP muestras). */
  push(samples) {
    const out = [];
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      this.ring[this.pos] = x;
      this.pos = (this.pos + 1) % N;
      this.total++;
      this.hopSq += x * x;
      const a = Math.abs(x);
      if (a > this.hopPeak) this.hopPeak = a;
      if (++this.fill === HOP) out.push(this.frame());
    }
    return out;
  }

  fft() {
    const { re, im, cos, sin } = this;
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half;
          const tr = re[l] * cos[k] - im[l] * sin[k];
          const ti = re[l] * sin[k] + im[l] * cos[k];
          re[l] = re[j] - tr; im[l] = im[j] - ti;
          re[j] += tr; im[j] += ti;
        }
      }
    }
  }

  frame() {
    const { re, im, ring, win, rev, prev, b } = this;
    for (let i = 0; i < N; i++) {
      re[rev[i]] = ring[(this.pos + i) % N] * win[i];
      im[i] = 0;
    }
    this.fft();
    const scale = 4 / N;
    let eSub = 0, eBass = 0, eMid = 0, eHigh = 0, fluxLow = 0, fluxAll = 0, fluxHigh = 0, num = 0, den = 0;
    for (let k = 1; k <= b.high[1]; k++) {
      const amp = Math.hypot(re[k], im[k]) * scale;
      const e = amp * amp;
      if (k >= b.sub[0] && k <= b.sub[1]) eSub += e;
      if (k >= b.bass[0] && k <= b.bass[1]) eBass += e;
      if (k >= b.mid[0] && k <= b.mid[1]) eMid += e;
      if (k >= b.high[0]) eHigh += e;
      const m = Math.log1p(100 * amp);
      const d = m - prev[k];
      prev[k] = m;
      if (d > 0) {
        if (k >= b.low[0] && k <= b.low[1]) fluxLow += d;
        if (k <= b.all[1]) fluxAll += d;
        if (k >= b.high[0]) fluxHigh += d;
      }
      num += k * amp; den += amp;
    }
    const db = (e) => 10 * Math.log10(e + 1e-12);
    const f = {
      // el ataque de un golpe se ve cuando ya entró un cuarto de ventana
      t: (this.total - N / 4) / this.sr,
      db: db(this.hopSq / HOP),
      peak: this.hopPeak,
      sub: db(eSub), bass: db(eBass), mid: db(eMid), high: db(eHigh),
      fluxLow: fluxLow / (b.low[1] - b.low[0] + 1),
      fluxAll: fluxAll / (b.all[1] - b.all[0] + 1),
      fluxHigh: fluxHigh / (b.high[1] - b.high[0] + 1),
      centroid: den > 1e-6 ? (num / den) * (this.sr / N) : 0,
    };
    this.fill = 0; this.hopSq = 0; this.hopPeak = 0;
    return f;
  }
}
