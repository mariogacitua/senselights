// Corre una secuencia de prueba en la luz y, a la vez, la filma con la cámara.
import { SEQUENCES, frameAt, duration } from '../show/calibracion.js';

const $ = (id) => document.getElementById(id);

export function setupCalibration({ engine, output, toast, setMode, stopAudio }) {
  let run = null;     // { key, steps, total, start, recorder }
  let camera = null;

  async function listCameras() {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const sel = $('camera'), chosen = sel.value;
    sel.replaceChildren(...cams.map((d, i) => Object.assign(document.createElement('option'), { value: d.deviceId, textContent: d.label || `Cámara ${i + 1}` })));
    if (cams.some((d) => d.deviceId === chosen)) sel.value = chosen;
  }

  function closeCamera() {
    camera?.getTracks().forEach((t) => t.stop());
    camera = null;
    $('camView').srcObject = null;
    $('camView').hidden = true;
  }

  async function openCamera() {
    closeCamera();
    const video = { width: { ideal: 1280 }, height: { ideal: 720 } };
    if ($('camera').value) video.deviceId = { exact: $('camera').value };
    camera = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    $('camView').srcObject = camera;
    $('camView').hidden = false;
    await listCameras();
  }

  async function save(name, blob) {
    try {
      const res = await fetch(`captura/${name}`, { method: 'POST', body: blob });
      if (res.ok) return toast(`Guardado en referencia/${name}`);
    } catch { /* sin servidor local: se descarga */ }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`Descargado: ${name}`);
  }

  function record(key) {
    const type = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(camera, { mimeType: type, videoBitsPerSecond: 3_000_000 });
    const chunks = [], stamp = new Date().toISOString().slice(0, 19).replace(/\D/g, '');
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.meta = { sequence: key, stamp, discard: false };
    recorder.onstop = async () => {
      closeCamera();
      if (recorder.meta.discard) return;
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      await save(`calib-${key}-${stamp}.${ext}`, new Blob(chunks, { type }));
    };
    recorder.start(1000);
    return recorder;
  }

  async function start(key) {
    if (run) return;
    const { steps } = SEQUENCES[key];
    const film = $('film').checked;
    if (!output.connected && !confirm('La luz no está conectada: la secuencia se verá solo en el emulador. ¿Seguir?')) return;
    try {
      if (film) await openCamera();
    } catch (err) { return toast(`No pude abrir la cámara: ${err.message}`); }
    stopAudio();
    setMode(31);
    run = { key, steps, total: duration(steps), start: 0, recorder: null };
    if (film) run.recorder = record(key);
    // un par de segundos de video antes de la primera señal
    run.start = performance.now() + (film ? 2000 : 0);
    document.querySelectorAll('[data-seq]').forEach((b) => (b.disabled = true));
    $('calStop').hidden = false;
  }

  function finish(completed) {
    if (!run) return;
    const { recorder } = run;
    run = null;
    if (recorder) { recorder.meta.discard = !completed; recorder.stop(); } else closeCamera();
    document.querySelectorAll('[data-seq]').forEach((b) => (b.disabled = false));
    $('calStop').hidden = true;
    $('calBar').style.width = '0';
    $('calStep').textContent = completed ? 'Listo.' : 'Detenido.';
  }

  for (const b of document.querySelectorAll('[data-seq]')) {
    const s = SEQUENCES[b.dataset.seq];
    b.textContent = `${s.name} (${Math.ceil(duration(s.steps) / 60)} min)`;
    b.onclick = () => start(b.dataset.seq);
  }
  $('calStop').onclick = () => finish(false);
  $('film').onchange = () => listCameras();
  listCameras().catch(() => {});

  return {
    get active() { return !!run; },
    /** Canales de la secuencia en este instante, o null si no hay una corriendo. */
    channels(now = performance.now()) {
      if (!run) return null;
      const t = Math.max(0, (now - run.start) / 1000);
      const f = frameAt(run.steps, t);
      if (!f) { finish(true); return null; }
      $('calBar').style.width = `${(100 * t) / run.total}%`;
      $('calStep').textContent = `${f.label} · quedan ${Math.ceil(run.total - t)} s`;
      if (engine.live.blackout) return new Uint8Array(31);
      return f.values;
    },
    stop: () => finish(false),
  };
}
