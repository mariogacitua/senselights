// Tema de prueba sintetizado: sirve para probar sin conectar nada y para las pruebas automáticas.
// Cada parte: [nombre, beats]. 'subida' = sin bombo, con redoble y barrido que crecen.
export const DEMO_PARTS = [
  ['groove', 64], ['break', 16], ['subida', 16], ['drop', 64], ['break', 32], ['subida', 16], ['drop', 32],
];

export function synthTrack(sampleRate, bpm = 140, parts = DEMO_PARTS, gain = 0.8) {
  const beat = 60 / bpm;
  const total = parts.reduce((s, p) => s + p[1], 0);
  const out = new Float32Array(Math.ceil(total * beat * sampleRate));
  let seed = 12345;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
  const add = (t, dur, fn) => {
    const i0 = Math.round(t * sampleRate), n = Math.round(dur * sampleRate);
    for (let i = 0; i < n && i0 + i < out.length; i++) out[i0 + i] += fn(i / sampleRate);
  };
  const kick = (t) => {
    let ph = 0;
    add(t, 0.22, (x) => { ph += (2 * Math.PI * (48 + 110 * Math.exp(-x * 35))) / sampleRate; return Math.sin(ph) * Math.exp(-x * 13) * 0.85; });
  };
  const hat = (t, a) => { let p = 0; add(t, 0.05, (x) => { const n = noise(), h = n - p; p = n; return h * a * Math.exp(-x * 90); }); };
  const snare = (t, a) => add(t, 0.09, (x) => (noise() * 0.7 + Math.sin(2 * Math.PI * 190 * x)) * a * Math.exp(-x * 35));
  const pad = (t, dur, a) => add(t, dur, (x) => (Math.sin(2 * Math.PI * 220 * x) + Math.sin(2 * Math.PI * 329.6 * x) + Math.sin(2 * Math.PI * 440 * x)) * a * Math.min(1, x * 4) * Math.min(1, (dur - x) * 4));
  let b = 0;
  for (const [name, len] of parts) {
    for (let i = 0; i < len; i++, b++) {
      const t = b * beat;
      if (name === 'groove' || name === 'drop') {
        kick(t);
        hat(t + beat / 2, name === 'drop' ? 0.28 : 0.18);
        if (name === 'drop') { hat(t + beat / 4, 0.14); hat(t + (3 * beat) / 4, 0.14); }
        if (i % 2 === 1) snare(t, name === 'drop' ? 0.22 : 0.12);
        add(t + beat * 0.3, beat * 0.6, (x) => Math.sin(2 * Math.PI * 55 * x) * 0.18 * Math.min(1, x * 30));
      } else if (name === 'break') {
        if (i % 8 === 0) pad(t, Math.min(8, len - i) * beat, 0.07);
      } else {
        const p = i / len;
        const div = p < 0.5 ? 1 : p < 0.75 ? 2 : 4;
        for (let j = 0; j < div; j++) snare(t + (j * beat) / div, 0.08 + 0.2 * p);
        let prev = 0;
        add(t, beat, (x) => { const q = (i + x / beat) / len, n = noise(); const h = n - prev * (0.2 + 0.8 * q); prev = n; return h * (0.01 + 0.12 * q); });
        if (i % 8 === 0) pad(t, Math.min(8, len - i) * beat, 0.05 + 0.05 * p);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * gain);
  return out;
}
