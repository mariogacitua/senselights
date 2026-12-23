import { AudioInput } from '../audio/capture.js';
import { HOP } from '../audio/dsp.js';
import { Engine } from '../show/engine.js';
import { PALETTES, STYLES } from '../show/looks.js';
import { Emulator } from '../emulator/emulator.js';
import { Stage, CAMERAS } from '../emulator/escenario.js';
import { STAGE_EFFECTS } from '../show/escenario.js';
import { SCENES, MOMENTS, sceneSettings } from '../show/catalogo.js';
import { COLORS, MODES } from '../fixture/piratesix.js';
import { RyOutput, ticker } from '../salida/ry.js';
import { setupCalibration } from './calibrar.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };
const state = store.load();
for (const k of ['style', 'palette']) {
  const set = k === 'style' ? STYLES : PALETTES;
  if (state.live[k] && state.live[k] !== 'auto' && !set[state.live[k]]) delete state.live[k];
}
const engine = new Engine(state.live);
const emulator = new Emulator($('emu'));
emulator.flashes = state.flashes;
const stage = new Stage($('emu'));
stage.flashes = state.flashes;
const persist = () => store.save(state, engine.live);
const catStage = new Stage($('catEmu'));
catStage.flashes = state.flashes;
engine.catalog = state.catalog ??= {};

let lastFrameAt = 0;
let peakHold = -90, clipUntil = 0;
const audio = new AudioInput({
  onFrame: (f) => {
    lastFrameAt = performance.now();
    engine.feed(f);
    const db = f.peak > 0 ? 20 * Math.log10(f.peak) : -90;
    peakHold = Math.max(db, peakHold - 0.15);
    if (f.peak >= 0.99) clipUntil = lastFrameAt + 1200;
  },
  onStatus: (msg) => { toast(msg); sourceChanged('Sin audio'); },
});

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3500);
}

// ---- pestañas ----
function showTab(name) {
  for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === name);
  for (const s of document.querySelectorAll('.tab')) s.classList.toggle('on', s.id === `tab-${name}`);
  history.replaceState(null, '', `#${name}`);
  // al salir del catálogo se suelta la escena que se estaba probando
  if (name !== 'catalogo' && engine.director.manual?.beats === Infinity) engine.director.trigger(null);
}
$('tabs').addEventListener('click', (e) => e.target.dataset.tab && showTab(e.target.dataset.tab));

// ---- audio ----
function sourceChanged(label) {
  engine.resetAudio(audio.ctx ? audio.ctx.sampleRate / HOP : undefined);
  peakHold = -90;
  $('srcName').textContent = label;
  $('btnListen').textContent = audio.kind ? 'Detener' : 'Escuchar';
}
async function listDevices() {
  const devices = await AudioInput.devices();
  const sel = $('device');
  sel.replaceChildren(el('option', { value: '', textContent: 'Entrada por defecto del computador' }),
    ...devices.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => el('option', { value: d.deviceId, textContent: d.label || `Entrada ${i + 1}` })));
  // Chrome puede cambiar los identificadores: se busca también por nombre
  const saved = devices.find((d) => d.deviceId === state.device?.id) ?? devices.find((d) => d.label && d.label === state.device?.label);
  sel.value = saved?.deviceId ?? '';
  return { saved };
}
function audioError(err) {
  const msg = err.name === 'NotAllowedError' ? 'Falta el permiso de micrófono: actívalo en el candado de la barra de direcciones.'
    : err.name === 'NotFoundError' || err.name === 'OverconstrainedError' ? 'No encuentro esa entrada de audio. Conéctala y apreta "Buscar entradas".'
    : `No se pudo abrir el audio: ${err.message}`;
  toast(msg);
  $('lvlHint').textContent = msg;
}
async function listen(deviceId = $('device').value) {
  try {
    const info = await audio.useDevice(deviceId);
    if (!info) return;
    await listDevices();
    state.device = deviceId ? { id: info.deviceId, label: info.label } : null;
    if (deviceId) $('device').value = info.deviceId;
    persist();
    sourceChanged(info.label || 'Entrada de audio');
  } catch (err) { audioError(err); }
}
$('btnListen').onclick = async () => {
  if (audio.kind) { audio.stop(); sourceChanged('Sin audio'); return; }
  try {
    await audio.ensure();
    const { saved } = await listDevices();
    await listen(saved?.deviceId ?? $('device').value);
  } catch (err) { audioError(err); }
};
$('device').onchange = () => listen();
$('btnDevices').onclick = async () => {
  try {
    // los nombres solo aparecen después de dar permiso
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    await listDevices();
    toast('Lista de entradas actualizada');
  } catch (err) { audioError(err); }
};
$('btnDemo').onclick = async () => { try { await audio.useDemo(140); sourceChanged('Tema de prueba · 140 BPM'); showTab('luces'); } catch (err) { audioError(err); } };
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { await audio.useFile(file); sourceChanged(file.name); showTab('luces'); } catch { toast('No pude leer ese archivo de audio'); }
};
$('btnStop').onclick = () => { audio.stop(); sourceChanged('Sin audio'); };
navigator.mediaDevices?.addEventListener('devicechange', () => listDevices());

// ---- controles en vivo ----
const L = engine.live;
function paint() {
  for (const b of $('styles').children) b.classList.toggle('on', b.dataset.key === L.style);
  for (const b of $('palettes').children) b.classList.toggle('on', b.dataset.key === L.palette);
  $('btnBlackout').classList.toggle('on', L.blackout);
  $('btnFreeze').classList.toggle('on', L.freeze);
  $('btnStrobe').classList.toggle('on', L.strobeHold);
}
$('styles').append(...[['auto', 'Automático'], ...Object.entries(STYLES).map(([k, s]) => [k, s.name])].map(([key, name]) => {
  const b = el('button', { textContent: name });
  b.dataset.key = key;
  b.onclick = () => { engine.setStyle(key); persist(); paint(); };
  return b;
}));
const rgbOf = (key) => `rgb(${COLORS.find((c) => c[2] === key)[4].join(',')})`;
$('palettes').append(...[['auto', { name: 'Automática' }], ...Object.entries(PALETTES)].map(([key, p]) => {
  const sw = el('span', { className: 'swatch' }, ...(p.colors ?? []).slice(0, 3).map((c) => { const i = el('i'); i.style.background = rgbOf(c); return i; }));
  const b = el('button', {}, sw, p.name);
  b.dataset.key = key;
  b.onclick = () => { L.palette = key; persist(); paint(); };
  return b;
}));

const sliders = [
  ['master', 'oMaster', 'master', (v) => v / 100, (x) => Math.round(x * 100), (v) => `${v} %`],
  ['move', 'oMove', 'moveSpeed', (v) => v / 100, (x) => Math.round(x * 100), (v) => `${(v / 100).toFixed(2)}×`],
  ['strobeSpeed', 'oStrobe', 'strobeSpeed', (v) => v, (x) => x, (v) => v],
  ['panHome', 'oPan', 'panHome', (v) => v, (x) => x, (v) => `${Math.round((v / 255) * 540)}°`],
  ['lead', 'oLead', 'lead', (v) => v / 1000, (x) => Math.round(x * 1000), (v) => `${v} ms`],
];
function paintSliders() {
  for (const [id, out, key, , toUi, text] of sliders) { $(id).value = toUi(L[key]); $(out).textContent = text(+$(id).value); }
}
for (const [id, out, key, fromUi, , text] of sliders) {
  $(id).oninput = () => { L[key] = fromUi(+$(id).value); $(out).textContent = text(+$(id).value); persist(); };
}

const strobe = (on) => { L.strobeHold = on; paint(); };
$('btnStrobe').onpointerdown = (e) => { $('btnStrobe').setPointerCapture(e.pointerId); strobe(true); };
for (const ev of ['onpointerup', 'onpointercancel', 'onlostpointercapture']) $('btnStrobe')[ev] = () => strobe(false);
const blackout = () => { L.blackout = !L.blackout; paint(); };
const freeze = () => { L.freeze = !L.freeze; paint(); };
const tap = () => {
  if (!audio.kind) return toast('El tap necesita audio andando');
  if (engine.tap(engine.t + (performance.now() - lastFrameAt) / 1000)) toast(`Pulso a mano: ${Math.round(engine.tracker.bpm)} BPM`);
};
const newTrack = () => { engine.newTrack(); toast(`Tema nuevo: ${STYLES[engine.styleKey].name}`); };
$('btnBlackout').onclick = blackout;
$('btnFreeze').onclick = freeze;
$('btnTap').onpointerdown = tap;
$('btnNew').onclick = newTrack;
$('btnAutoBpm').onclick = () => engine.tracker.release();
for (const b of document.querySelectorAll('[data-force]')) b.onclick = () => (audio.kind ? engine.force(b.dataset.force) : toast('Primero pon audio'));

const STYLE_KEYS = ['auto', ...Object.keys(STYLES)];
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || !$('tab-luces').classList.contains('on') || e.target.matches?.('select, input[type=text]')) return;
  const k = e.key.toLowerCase();
  if (k === 's') strobe(true);
  else if (e.repeat) return;
  else if (k === 'b') blackout();
  else if (k === 'c') freeze();
  else if (k === 't') tap();
  else if (k === 'n') newTrack();
  else if (k === 'd' && audio.kind) engine.force('drop');
  else if (STYLE_KEYS[+k - 1]) { engine.setStyle(STYLE_KEYS[+k - 1]); persist(); paint(); }
});
addEventListener('keyup', (e) => e.key.toLowerCase() === 's' && strobe(false));
addEventListener('blur', () => strobe(false));

// ---- canales ----
let rows = [];
function buildChannels() {
  const M = engine.mode;
  rows = M.names.map((name, i) => {
    const locked = i === M.ch.macro || i === M.ch.reset;
    const input = el('input', { type: 'range', min: 0, max: 255, value: 0, disabled: locked, ariaLabel: name });
    const v = el('span', { className: 'v' }), m = el('span', { className: 'm' });
    const free = el('button', { textContent: '↺', title: 'Volver a automático' });
    const row = el('div', { className: `ch${locked ? ' locked' : ''}` }, el('span', { className: 'n', textContent: i + 1 }), el('span', { className: 'nm', textContent: name }), input, v, m, free);
    input.oninput = () => { engine.manual[i] = +input.value; row.classList.add('manual'); };
    free.onclick = () => { delete engine.manual[i]; row.classList.remove('manual'); };
    return { row, input, v, m };
  });
  $('channels').replaceChildren(...rows.map((r) => r.row));
  $('chTitle').textContent = `Canales DMX · ${M.id}CH · dirección A${String(state.address).padStart(3, '0')}`;
}
$('btnRelease').onclick = () => { engine.manual = {}; rows.forEach((r) => r.row.classList.remove('manual')); };

// ---- escenas (cada una pertenece a un modo DMX) ----
let activeScene = null;
function releaseScene() { activeScene = null; engine.scene = null; }
function paintScenes() {
  const mine = state.scenes.filter((s) => s.values.length === engine.mode.names.length);
  $('scenes').replaceChildren(...(mine.length ? mine.map((s) => {
    const go = el('button', { textContent: s.name, className: activeScene === s ? 'on' : '' });
    go.onclick = () => {
      activeScene = activeScene === s ? null : s;
      engine.scene = activeScene ? Uint8Array.from(s.values) : null;
      paintScenes();
    };
    const rename = el('button', { textContent: '✎', className: 'ghost', title: 'Cambiar nombre' });
    rename.onclick = () => { const n = prompt('Nombre de la escena', s.name)?.trim(); if (n) { s.name = n; persist(); paintScenes(); } };
    const del = el('button', { textContent: '✕', className: 'ghost', title: 'Borrar' });
    del.onclick = () => {
      if (!confirm(`¿Borrar la escena "${s.name}"?`)) return;
      state.scenes.splice(state.scenes.indexOf(s), 1); releaseScene(); persist(); paintScenes();
    };
    return el('div', { className: 'scene' }, go, rename, del);
  }) : [el('p', { className: 'hint', textContent: 'No hay escenas en este modo. Apreta una para sostenerla y de nuevo para volver al automático.' })]));
}
$('btnSave').onclick = () => {
  state.scenes.push({ name: `Escena ${state.scenes.length + 1}`, values: Array.from(engine.frame()) });
  persist(); paintScenes();
};

// ---- salida a la luz ----
const LIGHT = { conectando: 'Conectando…', conectado: 'Conectada.', reconectando: 'Se cortó; reconectando…', perdido: 'Se perdió la conexión. Vuelve a conectar.', desconectado: 'Sin conectar.' };
const output = new RyOutput({
  onStatus: (s) => {
    $('lightState').textContent = LIGHT[s];
    $('btnLight').textContent = s === 'desconectado' || s === 'perdido' ? 'Conectar RY-AI2' : 'Desconectar';
    if (s === 'conectado' || s === 'perdido') toast(`Luz: ${LIGHT[s]}`);
  },
});
$('address').value = output.address = state.address;
$('address').onchange = (e) => {
  state.address = output.address = Math.max(1, Math.min(482, Math.round(+e.target.value) || 1));
  e.target.value = state.address;
  persist(); buildChannels();
};
$('btnLight').onclick = async () => {
  if (output.wanted) return output.disconnect();
  if (!RyOutput.supported) return toast('Este navegador no tiene Bluetooth. Usa Chrome o Edge en computador.');
  try { await output.connect(); } catch (err) {
    if (err.name !== 'NotFoundError') toast(`No se pudo conectar: ${err.message}`);
    output.disconnect();
  }
};

function setMode(n) {
  if (engine.mode.id === n) return;
  releaseScene();
  engine.setMode(n);
  $('mode').value = String(n);
  persist(); buildChannels(); paintScenes();
}
$('mode').onchange = (e) => setMode(+e.target.value);

const calibration = setupCalibration({ engine, output, toast, setMode, stopAudio: () => { audio.stop(); sourceChanged('Sin audio'); } });

/** Lo que hay que mandar ahora: la calibración si está corriendo, si no el motor. */
function currentChannels(now = performance.now()) {
  const test = calibration.channels(now);
  if (test) return test;
  if (now - lastFrameAt > 300) engine.t = now / 1000;
  return engine.frame();
}
// el envío no depende de que la pestaña se esté dibujando
ticker(() => { if (output.connected || calibration.active) output.send(currentChannels()); });

// ---- configuración ----
$('flashes').checked = state.flashes;
$('flashes').onchange = (e) => { state.flashes = emulator.flashes = stage.flashes = catStage.flashes = e.target.checked; persist(); };
$('btnExport').onclick = () => { persist(); store.exportFile(state); };
$('import').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { state: next, kind } = store.parseImport(await file.text(), state);
    Object.assign(state, next);
    Object.assign(L, state.live);
    emulator.flashes = stage.flashes = catStage.flashes = $('flashes').checked = state.flashes;
    engine.catalog = state.catalog ??= {};
    releaseScene();
    engine.setMode(L.mode);
    $('mode').value = String(engine.mode.id);
    $('address').value = output.address = state.address;
    store.save(state);
    paint(); paintSliders(); buildChannels(); paintScenes(); paintStage(); paintCatalog();
    toast(kind === 'visuales' ? 'Guardé los datos de tus visuales para cuando se unan (etapa 3)' : 'Configuración importada');
  } catch (err) { toast(err instanceof SyntaxError ? 'Ese archivo no se puede leer' : err.message); }
};

// ---- escenario (luz en trípode detrás del DJ) ----
L.view ||= 'equipo';
L.camera ||= 'publico';
const chip = (parent, key, text, onclick) => { const b = el('button', { textContent: text, onclick }); b.dataset.key = key; $(parent).append(b); };
for (const [key, c] of Object.entries(CAMERAS)) chip('cameras', key, c.name, () => { L.camera = key; persist(); paintStage(); });
function pickEffect(key) {
  if (key && engine.mode.id !== 31) { setMode(31); toast('Estos efectos mueven cada cabeza: pasé a 31 canales. La luz también debe estar en 31CH.'); }
  L.stage = key; persist(); paintStage();
}
for (const [key, name] of [['', 'Automático'], ['catalogo', 'Catálogo (en vivo)'], ['todos', 'Recorrer todos'], ...Object.entries(STAGE_EFFECTS).map(([k, f]) => [k, f.name])]) chip('stageFx', key, name, () => pickEffect(key));
function paintStage() {
  const on = L.view === 'escenario';
  $('stagePanel').hidden = !on;
  for (const b of $('views').children) b.classList.toggle('on', b.dataset.view === L.view);
  for (const b of $('cameras').children) b.classList.toggle('on', b.dataset.key === L.camera);
  for (const b of $('stageFx').children) b.classList.toggle('on', b.dataset.key === (L.stage || ''));
  $('stageFlip').checked = !!L.stageFlip;
  $('stageDesc').textContent = STAGE_EFFECTS[L.stage]?.desc ?? (L.stage === 'catalogo' ? 'Elige una escena aprobada según el momento de la música' : L.stage === 'todos' ? 'Cambia de efecto cada 16 golpes' : 'La app decide como siempre');
  stage.camera = catStage.camera = L.camera;
}
$('views').onclick = (e) => { const v = e.target.dataset.view; if (v) { L.view = v; persist(); paintStage(); } };
$('stageFlip').onchange = (e) => { L.stageFlip = e.target.checked; persist(); };
paintStage();

// ---- catálogo de escenas ----
const needs31 = () => { if (engine.mode.id !== 31) { setMode(31); toast('Las escenas mueven cada cabeza: pasé a 31 canales. La luz también debe estar en 31CH.'); } };
function playScene(key, beats) {
  if (key) needs31();
  engine.director.trigger(engine.director.manual?.key === key ? null : key, beats);
}
function editScene(key, change) {
  state.catalog[key] = { ...sceneSettings(state.catalog, key), ...change };
  persist(); paintCatalog();
}
function paintCatalog() {
  $('catalog').replaceChildren(...Object.entries(SCENES).map(([key, s]) => {
    const { stars, moments } = sceneSettings(state.catalog, key);
    const go = el('button', { textContent: '▶ Probar', className: 'try', onclick: () => playScene(key, Infinity) });
    go.dataset.scene = key;
    const rate = el('span', { className: 'stars' }, ...[1, 2, 3, 4, 5].map((n) => el('button', { textContent: n <= stars ? '★' : '☆', ariaLabel: `${n} estrellas`, onclick: () => editScene(key, { stars: n }) })));
    const chips = el('div', { className: 'chips' }, ...(s.manual ? [el('span', { className: 'hint', textContent: 'Solo con botón' })] : Object.entries(MOMENTS).map(([m, name]) =>
      el('button', { textContent: name, className: moments.includes(m) ? 'on' : '', onclick: () => editScene(key, { moments: moments.includes(m) ? moments.filter((x) => x !== m) : [...moments, m] }) }))));
    return el('div', { className: `panel card${moments.length || s.manual ? '' : ' off'}` },
      el('div', { className: 'panel-head' }, el('b', { textContent: s.name }), rate, go),
      el('p', { className: 'hint', textContent: moments.length || s.manual ? s.desc : `${s.desc}. No entra sola: asígnale un momento.` }), chips);
  }));
  // botones para lanzar en vivo: las que tienen momento, y el corte
  $('liveScenes').replaceChildren(...Object.entries(SCENES).filter(([key, s]) => s.manual || sceneSettings(state.catalog, key).moments.length).map(([key, s]) => {
    const b = el('button', { textContent: s.name, onclick: () => playScene(key) });
    b.dataset.scene = key;
    return b;
  }));
}
function markPlaying() {
  for (const b of document.querySelectorAll('[data-scene]')) b.classList.toggle('on', b.dataset.scene === engine.playing);
  $('sceneNow').textContent = $('catNow').textContent = engine.playing ? SCENES[engine.playing].name : '';
}
paintCatalog();

// ---- pantalla ----
const SECTION = { silencio: ['silencio', '#3a3f4e'], groove: ['groove', '#3d7bd9'], break: ['break', '#6b46b8'], subida: ['subida', '#e8a23a'], drop: ['drop', '#ff2d3d'], peak: ['peak', '#ff5c9a'] };
$('legend').append(...Object.values(SECTION).map(([name, color]) => { const i = el('i'); i.style.background = color; return el('span', {}, i, name); }));

function drawTimeline() {
  const c = $('timeline'), w = c.clientWidth, h = c.clientHeight;
  if (!w) return;
  if (c.width !== w) { c.width = w; c.height = h; }
  const g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  const bar = w / 720, data = engine.history;
  data.forEach(([, sec, level], i) => {
    g.fillStyle = SECTION[sec][1];
    const height = Math.max(3, level * h);
    g.fillRect(w - (data.length - i) * bar, h - height, bar + 0.5, height);
  });
}

const meterWidth = (db, floor = -54) => `${Math.max(0, Math.min(1, (db - floor) / -floor)) * 100}%`;
let lastT = performance.now(), tick = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const live = now - lastFrameAt < 300;
  if (!live) peakHold = -90;
  const out = currentChannels(now);

  if ($('tab-luces').classList.contains('on')) {
    (L.view === 'escenario' ? stage : emulator).draw(engine.mode.decode(out), dt);
    const since = engine.beatAt == null ? 9 : engine.t - engine.beatAt;
    $('beatDot').classList.toggle('hit', live && since >= 0 && since < 0.12);
    if (tick % 6 === 0) {
      const sec = engine.sections.name;
      $('bpm').textContent = live && engine.tracker.bpm ? Math.round(engine.tracker.bpm) : '–';
      $('section').textContent = SECTION[sec][0];
      $('section').style.borderColor = $('section').style.color = sec === 'silencio' ? '' : SECTION[sec][1];
      $('styleNow').textContent = `${STYLES[engine.styleKey].name} · ${PALETTES[engine.paletteKey].name}`;
      $('flags').textContent = [L.blackout && 'BLACKOUT', L.freeze && 'CONGELADO', engine.scene && 'ESCENA FIJA', Object.keys(engine.manual).length && 'CANALES A MANO', calibration.active && 'CALIBRANDO'].filter(Boolean).join('\n');
      $('btnAutoBpm').hidden = !engine.tracker.manual;
      rows.forEach((r, i) => {
        if (engine.manual[i] === undefined) r.input.value = out[i];
        r.v.textContent = out[i];
        r.m.textContent = engine.mode.describe(i, out[i]);
      });
      drawTimeline();
    }
  }

  if ($('tab-catalogo').classList.contains('on')) catStage.draw(engine.mode.decode(out), dt);
  if (++tick % 6 === 0) markPlaying();

  const bar = $('bigLvl'), clip = now < clipUntil;
  bar.style.width = $('miniLvl').style.width = meterWidth(peakHold);
  bar.className = $('miniLvl').className = clip ? 'clip' : peakHold > -3 ? 'warn' : '';
  const f = live ? engine.features : null;
  $('bBass').style.width = f ? meterWidth(f.bass, -50) : '0';
  $('bMid').style.width = f ? meterWidth(f.mid, -55) : '0';
  $('bHigh').style.width = f ? meterWidth(f.high, -60) : '0';
  if (tick % 6 === 0 || !$('tab-luces').classList.contains('on')) {
    $('lvlDb').textContent = live && peakHold > -89 ? `${Math.round(peakHold)} dB` : '–';
    if (audio.kind) $('lvlHint').textContent = !live || peakHold < -50 ? 'No llega señal: revisa el cable y la entrada elegida.'
      : clip ? 'Está saturando: baja el volumen de la salida del mixer.'
      : peakHold < -30 ? 'Llega, pero bajo: sube un poco la salida.' : 'Señal bien.';
  }
  requestAnimationFrame(frame);
}

$('mode').value = String(engine.mode.id);
paint(); paintSliders(); buildChannels(); paintScenes();
showTab(['visuales', 'luces', 'catalogo', 'config'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'luces');
navigator.mediaDevices && listDevices();
requestAnimationFrame(frame);

// al cerrar la pestaña se intenta apagar la luz
addEventListener('pagehide', () => { if (output.connected) output.disconnect(); });

// para depurar desde la consola
window.senselights = { engine, audio, emulator, output, calibration };

// funciona sin internet después de la primera carga
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
