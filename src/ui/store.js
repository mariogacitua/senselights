// Guardado en el navegador y archivo para llevarlo a otro computador.
const KEY = 'senselights-v1';
const DEFAULTS = () => ({ live: {}, device: null, scenes: [], catalog: {}, flashes: true, address: 1, visuals: null });
const PERSIST = ['style', 'palette', 'master', 'moveSpeed', 'strobeSpeed', 'lead', 'panHome', 'mode', 'stage', 'stageFlip', 'view', 'camera'];

export function load() {
  try { return { ...DEFAULTS(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS(); }
}
export function save(state, live) {
  if (live) state.live = Object.fromEntries(PERSIST.map((k) => [k, live[k]]));
  localStorage.setItem(KEY, JSON.stringify(state));
}
export function exportFile(state) {
  const blob = new Blob([JSON.stringify({ app: 'senselights', version: 1, state }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'senselights-config.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const validScene = (s) => s && typeof s.name === 'string' && Array.isArray(s.values) && (s.values.length === 17 || s.values.length === 31) && s.values.every((v) => Number.isInteger(v) && v >= 0 && v <= 255);

/** Acepta un archivo de SenseLights o el exportado por las visuales antiguas (se guarda para la etapa 3). */
export function parseImport(text, current) {
  const d = JSON.parse(text);
  if (d?.app === 'senselights' && d.state) {
    const s = { ...current, ...d.state };
    s.scenes = (Array.isArray(s.scenes) ? s.scenes : []).filter(validScene);
    s.catalog = Object.fromEntries(Object.entries(s.catalog ?? {}).filter(([, v]) => Number.isInteger(v?.stars) && v.stars >= 1 && v.stars <= 5 && Array.isArray(v.moments) && v.moments.every((m) => typeof m === 'string')));
    s.live = Object.fromEntries(Object.entries(s.live ?? {}).filter(([k, v]) => PERSIST.includes(k) && (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' || typeof v === 'boolean')));
    return { state: s, kind: 'senselights' };
  }
  if (d?.app === 'd3lahz-vj' && Array.isArray(d.tracks)) return { state: { ...current, visuals: d }, kind: 'visuales' };
  throw new Error('No es un archivo de SenseLights');
}
