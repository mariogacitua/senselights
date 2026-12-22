// Paletas y estilos. Los estilos son tu propia clasificación (Serio, Algo Serio, Hard, No Serio)
// y los valores de efectos son los que ya calibraste.
export const PALETTES = {
  rojo: { name: 'Rojo D3LAHZ', colors: ['rojo', 'rojo', 'blanco'], dark: 'rojo' },
  fuego: { name: 'Fuego', colors: ['rojo', 'amarillo', 'blanco'], dark: 'rojo' },
  hipnotico: { name: 'Hipnótico', colors: ['morado', 'azul', 'rojo'], dark: 'morado' },
  frio: { name: 'Frío', colors: ['azul', 'celeste', 'blanco'], dark: 'azul' },
  neon: { name: 'Neón', colors: ['magenta', 'celeste', 'rosa'], dark: 'morado' },
  acido: { name: 'Ácido', colors: ['verde', 'amarillo', 'celeste'], dark: 'verde' },
  raw: { name: 'Blanco crudo', colors: ['blanco', 'full', 'blanco'], dark: 'blanco' },
  arcoiris: { name: 'Todos', colors: ['rojo', 'verde', 'azul', 'amarillo', 'magenta', 'celeste'], dark: 'azul' },
};

export const STYLES = {
  serio: {
    name: 'Techno Serio', palettes: ['hipnotico', 'frio'], strip: [95, 135, 20], y: [140, 180, 60], move: ['seno'],
    period: [32, 16], amp: [60, 95], phrase: 32, colorEvery: 32, pulse: 0.22, strobe: 140, lasers: 0, strobeAccent: false,
  },
  algo: {
    name: 'Techno Algo Serio', palettes: ['hipnotico', 'neon', 'frio'], strip: [80, 95, 135, 70], y: [110, 180, 60, 80], move: ['seno'],
    period: [16, 8], amp: [85, 128], phrase: 32, colorEvery: 16, pulse: 0.3, strobe: 170, lasers: 0.2, strobeAccent: false,
  },
  hard: {
    name: 'Hard Techno', palettes: ['rojo', 'fuego', 'raw'], strip: [105, 255, 50, 40], y: [30, 50, 65, 80, 110, 140, 150], move: ['martillo', 'paso', 'martillo'],
    period: [4, 8], amp: [85], phrase: 16, colorEvery: 16, pulse: 0.55, strobe: 230, lasers: 0.9, strobeAccent: true,
  },
  noserio: {
    name: 'Techno No Serio', palettes: ['neon', 'acido', 'fuego', 'arcoiris'], strip: [255, 175, 40, 55, 230], y: [30, 50, 65, 80, 110, 140, 150, 170], move: ['seno', 'paso'],
    period: [8, 4], amp: [128], phrase: 16, colorEvery: 8, pulse: 0.45, strobe: 200, lasers: 0.6, strobeAccent: true,
  },
};

/** Estilos candidatos según el tempo, cuando está en automático. */
export const stylesForBpm = (bpm) => (bpm >= 148 ? ['hard', 'noserio'] : bpm >= 138 ? ['hard', 'algo', 'noserio'] : ['serio', 'algo']);
