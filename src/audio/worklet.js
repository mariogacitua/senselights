// Corre en el hilo de audio: así el análisis no se frena aunque las visuales pesen o la pestaña quede atrás.
import { Analyzer } from './dsp.js';

class SenseAnalyzer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.an = new Analyzer(sampleRate);
    this.mono = new Float32Array(128);
  }
  process(inputs) {
    const ch = inputs[0];
    const n = ch && ch.length ? ch[0].length : 128;
    if (this.mono.length !== n) this.mono = new Float32Array(n);
    this.mono.fill(0);
    if (ch && ch.length) for (const c of ch) for (let i = 0; i < n; i++) this.mono[i] += c[i] / ch.length;
    for (const f of this.an.push(this.mono)) this.port.postMessage(f);
    return true;
  }
}
registerProcessor('sense-analyzer', SenseAnalyzer);
