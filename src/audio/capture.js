// Entrada de audio: tarjeta o micrófono elegido, un archivo, o el tema de prueba.
// Todo pasa por el mismo analizador (en el hilo de audio).
import { synthTrack } from './demo.js';

export class AudioInput {
  constructor({ onFrame, onStatus }) {
    this.onFrame = onFrame;
    this.onStatus = onStatus;
    this.ctx = null;
    this.source = null;
    this.stream = null;
    this.kind = null;      // 'entrada' | 'archivo' | 'demo'
    this.turn = 0;
  }

  async ensure() {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      await ctx.audioWorklet.addModule(new URL('./worklet.js', import.meta.url));
      const node = new AudioWorkletNode(ctx, 'sense-analyzer', { channelCount: 2, channelCountMode: 'explicit' });
      node.port.onmessage = (e) => this.onFrame(e.data);
      // conectado en silencio para que el navegador no lo apague
      const mute = new GainNode(ctx, { gain: 0 });
      node.connect(mute).connect(ctx.destination);
      this.ctx = ctx; this.node = node;
    }
    await this.ctx.resume();
    return this.ctx;
  }

  stop() {
    this.turn++;
    if (this.source) { try { this.source.stop?.(); } catch { /* ya estaba detenida */ } this.source.disconnect(); }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.source = this.stream = this.kind = null;
  }

  async useDevice(deviceId) {
    await this.ensure();
    this.stop();
    const turn = this.turn;
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 };
    if (deviceId) audio.deviceId = { exact: deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    if (turn !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return null; }
    this.stream = stream;
    this.source = this.ctx.createMediaStreamSource(stream);
    this.source.connect(this.node);
    this.kind = 'entrada';
    const track = stream.getAudioTracks()[0];
    track.onended = () => { if (this.stream === stream) { this.stop(); this.onStatus?.('Se desconectó la entrada de audio'); } };
    return { label: track.label, deviceId: track.getSettings().deviceId };
  }

  async playBuffer(buffer, kind, loop) {
    this.stop();
    const src = new AudioBufferSourceNode(this.ctx, { buffer, loop });
    src.connect(this.node);
    src.connect(this.ctx.destination);
    src.start();
    this.source = src;
    this.kind = kind;
    src.onended = () => { if (this.source === src) { this.stop(); this.onStatus?.('Terminó el tema'); } };
  }

  async useDemo(bpm = 140) {
    await this.ensure();
    const data = synthTrack(this.ctx.sampleRate, bpm);
    const buffer = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    await this.playBuffer(buffer, 'demo', true);
  }

  async useFile(file) {
    await this.ensure();
    const buffer = await this.ctx.decodeAudioData(await file.arrayBuffer());
    await this.playBuffer(buffer, 'archivo', false);
  }

  static async devices() {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === 'audioinput');
  }
}
