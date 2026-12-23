// Máquina de secciones con memoria: groove, break, subida, drop, peak y silencio.
// Trabaja por golpes (qué pasó en el último beat) y además mira cuadro a cuadro para pillar el drop al instante.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const pct = (arr, p) => [...arr].sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor(arr.length * p))];
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
function slope(ys) {
  const n = ys.length, mx = (n - 1) / 2, my = mean(ys);
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (i - mx) * (ys[i] - my); den += (i - mx) ** 2; }
  return den ? num / den : 0;
}

// dB de subgrave bajo lo normal del tema: con más de SALE el bombo ya no está; para darlo por vuelto se exige quedar a menos de VUELVE
const SUB_SALE = 14, SUB_VUELVE = 6;

export class SectionTracker {
  constructor() { this.reset(); }

  reset() {
    this.name = 'silencio';
    this.beats = 0;           // golpes dentro de la sección
    this.ref = null;          // cómo suena el groove de este tema
    this.warm = [];
    this.noKick = 0;
    this.hist = [];
    this.pending = [];
    this.buildScore = 0;
    this.buildN = 0;
    this.hadBuild = false;
    this.lastBreak = 0;
    this.strength = 0;
    this.trackBpm = 0; this.diffN = 0;
    this.silentSince = null;
    this.loudSince = null;
    this.lastStrong = -9;
    this.recent = [];
    this.recentSub = [];
    this.lastEval = 0;
    this.hiMean = 0; this.hiPrev = 0; this.hiPrev2 = 0; this.hiLast = -9;
    this.clearAcc();
  }

  clearAcc() { this.acc = { low: 0, sub: -120, bass: -120, mid: 0, high: 0, db: 0, cent: 0, n: 0, onsets: 0 }; }

  go(name, events, extra = {}) {
    if (this.name === name) return;
    this.name = name;
    this.beats = 0;
    events.push({ type: name, ...extra });
  }

  drop(events) {
    this.lastBreak = this.noKick;
    this.strength = clamp(0.45 + 0.45 * Math.min(1, this.noKick / 32) + (this.hadBuild ? 0.2 : 0));
    this.noKick = 0; this.hadBuild = false; this.buildN = 0; this.buildScore = 0;
    this.go('drop', events, { strength: this.strength });
  }

  beat(b) { this.pending.push(b); }

  /** Un cuadro de análisis. Devuelve los eventos (cambios de sección, tema nuevo). */
  frame(f, bpm) {
    const events = [], P = bpm ? 60 / bpm : 0.43;

    if (f.db < -55) {
      this.loudSince = null;
      this.silentSince ??= f.t;
      if (f.t - this.silentSince > 1.2) this.go('silencio', events);
      if (f.t - this.silentSince > 4 && this.ref) { this.ref = null; this.warm = []; this.trackBpm = 0; }
    } else if (f.db > -50) {
      if (this.name === 'silencio') {
        const long = this.silentSince != null && f.t - this.silentSince > 4;
        this.go('groove', events);
        this.noKick = 0;
        if (long) events.push({ type: 'tema' });
      }
      this.silentSince = null;
    }

    // golpes de agudos (hats y redobles)
    this.hiMean += 0.02 * (f.fluxHigh - this.hiMean);
    if (this.hiPrev > this.hiPrev2 && this.hiPrev >= f.fluxHigh && this.hiPrev > 1.6 * this.hiMean + 0.02 && f.t - this.hiLast > 0.055) {
      this.acc.onsets++; this.hiLast = f.t;
    }
    this.hiPrev2 = this.hiPrev; this.hiPrev = f.fluxHigh;

    const a = this.acc;
    a.low = Math.max(a.low, f.fluxLow);
    a.bass = Math.max(a.bass, f.bass);
    a.sub = Math.max(a.sub, f.sub);
    a.mid += f.mid; a.high += f.high; a.db += f.db; a.cent += Math.log2(Math.max(100, f.centroid)); a.n++;

    // drop al instante: en un break, el primer bombo fuerte
    // el salto del bombo se ve un par de cuadros antes que su energía: se miran juntos
    this.recent.push(f.fluxLow);
    if (this.recent.length > 6) this.recent.shift();
    this.recentSub.push(f.sub);
    if (this.recentSub.length > 12) this.recentSub.shift();
    if ((this.name === 'break' || this.name === 'subida') && this.ref && Math.max(...this.recent) > 0.6 * this.ref.kick && f.bass > this.ref.bass - 6 && Math.max(...this.recentSub) > this.ref.sub - SUB_VUELVE && f.t - this.lastStrong > 0.25) {
      const pos = this.noKick + clamp((f.t - this.lastEval) / P, 0, 1);
      const onPhrase = Math.abs(pos - 4 * Math.round(pos / 4)) < 0.75;
      const twice = f.t - this.lastStrong < 1.4 * P;
      if (this.noKick >= 8 && (this.hadBuild || onPhrase)) this.drop(events);
      else if (twice) { if (this.noKick >= 8) this.drop(events); else { this.noKick = 0; this.go('groove', events); } }
      this.lastStrong = f.t;
    }

    while (this.pending.length && f.t >= this.pending[0].t + 0.12) this.evaluate(this.pending.shift(), f.t, bpm, events);
    return events;
  }

  evaluate(beat, t, bpm, events) {
    this.lastEval = beat.t;
    const a = this.acc;
    if (!a.n) return;
    const s = { low: a.low, sub: a.sub, bass: a.bass, mid: a.mid / a.n, high: a.high / a.n, db: a.db / a.n, cent: a.cent / a.n, onsets: a.onsets };
    this.clearAcc();
    if (this.name === 'silencio') return;
    this.beats++;

    if (!this.ref) {
      if (s.db > -50) this.warm.push(s);
      if (this.warm.length >= 8) {
        this.ref = { kick: pct(this.warm.map((w) => w.low), 0.75), bass: pct(this.warm.map((w) => w.bass), 0.75), sub: pct(this.warm.map((w) => w.sub), 0.75), high: mean(this.warm.map((w) => w.high)) };
      }
      return;
    }

    // el subgrave se mira aparte: en varios breaks desaparece el bombo pero queda un bajo más agudo
    const open = this.name !== 'break' && this.name !== 'subida';
    const kick = s.low > 0.4 * this.ref.kick && s.bass > this.ref.bass - 9 && s.sub > this.ref.sub - (open ? SUB_SALE : SUB_VUELVE);
    s.kick = kick;
    this.hist.push(s);
    if (this.hist.length > 32) this.hist.shift();

    if (kick && open) {
      this.ref.kick += 0.05 * (s.low - this.ref.kick);
      this.ref.bass += 0.05 * (s.bass - this.ref.bass);
      this.ref.sub += 0.05 * (s.sub - this.ref.sub);
      this.ref.high += 0.05 * (s.high - this.ref.high);
    }
    this.noKick = kick ? (open ? 0 : this.noKick) : this.noKick + 1;

    if (open) {
      if (this.noKick >= 4) { this.hadBuild = false; this.buildN = 0; this.go('break', events); }
      else if (this.name === 'drop' && this.beats >= 16) this.go(s.high >= this.ref.high - 3 && s.bass >= this.ref.bass - 4 ? 'peak' : 'groove', events);
      else if (this.name === 'peak' && this.beats >= 48) this.go('groove', events);
    } else {
      if (kick) {
        if (this.noKick >= 8) this.drop(events);
        else { this.noKick = 0; this.go('groove', events); }
        return;
      }
      this.measureBuild(events);
    }
    this.watchTrack(s, bpm, events);
  }

  measureBuild(events) {
    const w = this.hist.slice(-Math.min(8, this.noKick));
    if (w.length < 6) return;
    const half = w.length >> 1;
    const dens = mean(w.slice(half).map((x) => x.onsets)), before = mean(w.slice(0, half).map((x) => x.onsets));
    let score = 0.35 * clamp(slope(w.map((x) => x.high)) / 0.6)
      + 0.25 * clamp(slope(w.map((x) => x.cent)) / 0.08)
      + 0.2 * clamp(slope(w.map((x) => x.db)) / 0.5)
      + 0.2 * clamp((dens - before) / 1.2);
    if (dens >= 3 && slope(w.map((x) => x.db)) > 0) score += 0.25;
    this.buildScore = score;
    if (this.name === 'break') {
      this.buildN = score > 0.42 ? this.buildN + 1 : 0;
      if (this.buildN >= 2) { this.hadBuild = true; this.go('subida', events); }
    } else {
      this.buildN = score < 0.1 ? this.buildN + 1 : 0;
      if (this.buildN >= 8) { this.buildN = 0; this.go('break', events); }
    }
  }

  // ¿cambió el tema? En una mezcla solo es confiable cuando cambia el tempo (o hay silencio).
  // Para lo demás está el botón "Tema nuevo".
  watchTrack(s, bpm, events) {
    if (!bpm || !s.kick) return;
    this.trackBpm ||= bpm;
    this.diffN = Math.abs(bpm - this.trackBpm) > 2.5 ? this.diffN + 1 : 0;
    if (this.diffN >= 32) { this.diffN = 0; this.trackBpm = bpm; events.push({ type: 'tema' }); }
  }

  /** Forzar a mano: el DJ sabe lo que viene. */
  force(name) {
    const events = [];
    if (name === 'drop') { this.noKick = Math.max(this.noKick, 32); this.hadBuild = true; this.drop(events); }
    else { if (name === 'break' || name === 'subida') this.noKick = Math.max(this.noKick, 4); this.go(name, events); }
    return events;
  }
}
