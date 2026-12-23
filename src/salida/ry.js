// Salida a la luz por el dongle RY-AI2 (Bluetooth). Mismo protocolo que ya funcionó en dmx-lights.
import { PASSWORD, SIN } from './tablas.js';

export const HANDSHAKE = Uint8Array.of(0xbb, 0x99, 0x77, 0x01, 0x77, 0x99, 0x00, 0x55);
export const GOODBYE = Uint8Array.of(0xbb, 0x77, 0x99, 0x10, 0x99, 0x77, 0x00, 0x55);
const SERVICE = '0000ae30-0000-1000-8000-00805f9b34fb';
const WRITE = '0000ae03-0000-1000-8000-00805f9b34fb';
const EVERY_MS = 75;

/** Trama de 512 bytes con hasta 480 canales, ubicados desde la dirección DMX indicada. */
export function buildFrame(channels, code, address = 1) {
  const frame = new Uint8Array(512);
  frame.set([0xbb, 0x4b, 0x54], 0);
  frame.set(channels.subarray(0, Math.max(0, 481 - address)), 4 + address);
  frame.set([0x54, 0x4b], 510);
  const table = PASSWORD[SIN[code] % 5];
  for (let i = 5; i < 485; i++) frame[i] = table[(frame[i] + code) % 256];
  frame[508] = SIN[code] & 0xff;
  frame[509] = code;
  return frame;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Abierta desde este computador con tools/servidor.py, la app puede usar su puente en vez del Bluetooth del navegador. */
const isLocal = () => typeof location !== 'undefined' && ['127.0.0.1', 'localhost'].includes(location.hostname);
async function bridgeAvailable() {
  if (!isLocal()) return false;
  try { return (await (await fetch('luz/estado')).json()).disponible; } catch { return false; }
}

export class RyOutput {
  constructor({ onStatus } = {}) {
    this.onStatus = onStatus ?? (() => {});
    this.device = this.char = null;
    this.code = 0;
    this.last = 0;
    this.busy = false;
    this.wanted = false;
    this.address = 1;
    this.sent = 0;
  }

  static get supported() { return isLocal() || (typeof navigator !== 'undefined' && !!navigator.bluetooth); }
  get connected() { return !!this.char; }

  async connect() {
    if (await bridgeAvailable()) return this.openBridge();
    const device = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'RY-' }], optionalServices: [SERVICE] });
    if (this.device !== device) {
      this.device?.removeEventListener('gattserverdisconnected', this.lost);
      this.device = device;
      this.lost = () => this.reconnect();
      device.addEventListener('gattserverdisconnected', this.lost);
    }
    this.wanted = true;
    await this.open();
  }

  async openBridge() {
    this.wanted = true;
    this.onStatus('conectando');
    const res = await fetch('luz/conectar', { method: 'POST', body: buildFrame(new Uint8Array(32), 1, this.address) });
    if (!res.ok) throw new Error((await res.text()) || 'el puente no respondió');
    this.char = {
      bridge: true,
      writeValueWithoutResponse: async (frame) => {
        const sent = await fetch('luz/trama', { method: 'POST', body: frame }).catch(() => null);
        if (sent?.ok) return;
        if (this.wanted) { this.wanted = false; this.char = null; this.onStatus('perdido'); }
        throw new Error('puente');
      },
    };
    this.onStatus('conectado');
  }

  async open() {
    this.onStatus('conectando');
    const server = await this.device.gatt.connect();
    const char = await (await server.getPrimaryService(SERVICE)).getCharacteristic(WRITE);
    await sleep(500);
    await char.writeValueWithoutResponse(HANDSHAKE);
    this.char = char;
    this.onStatus('conectado');
  }

  async reconnect() {
    this.char = null;
    for (let i = 0; this.wanted && i < 8; i++) {
      this.onStatus('reconectando');
      await sleep(600 + i * 600);
      if (!this.wanted) return;
      try { await this.open(); return; } catch { /* se reintenta */ }
    }
    if (this.wanted) { this.wanted = false; this.onStatus('perdido'); }
  }

  /** Se llama seguido; envía a lo más una trama cada 75 ms. */
  send(channels, now = performance.now()) {
    if (!this.char || this.busy || now - this.last < EVERY_MS) return false;
    this.last = now;
    this.busy = true;
    this.code = (this.code + 1) % 256;
    this.char.writeValueWithoutResponse(buildFrame(channels, this.code, this.address))
      .then(() => this.sent++, () => {})
      .finally(() => { this.busy = false; });
    return true;
  }

  async disconnect() {
    this.wanted = false;
    const char = this.char;
    this.char = null;
    if (char?.bridge) {
      await fetch('luz/desconectar', { method: 'POST' }).catch(() => {});
    } else if (char) {
      try {
        await sleep(90);
        this.code = (this.code + 1) % 256;
        await char.writeValueWithoutResponse(buildFrame(new Uint8Array(32), this.code, this.address)); // apagada
        await sleep(90);
        await char.writeValueWithoutResponse(GOODBYE);
        await sleep(90);
      } catch { /* ya se había cortado */ }
    }
    this.device?.gatt.disconnect();
    this.onStatus('desconectado');
  }
}

/** Reloj en un Worker: sigue andando aunque la pestaña quede en segundo plano. */
export function ticker(fn, ms = 40) {
  const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms});`], { type: 'text/javascript' }));
  const worker = new Worker(url);
  worker.onmessage = fn;
  return worker;
}
