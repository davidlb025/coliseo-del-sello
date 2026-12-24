// Las voces de los cinco jefes. Los avisos duran siempre un segundo, crecen hasta el golpe y se distinguen por
// lo que se oye hacer al jefe, no por un pitido.
import type { AccionMonstruo, MonstruoId } from '../../contratos';
import type { Pieza } from './conjuros/tipos';
import { burbujas, masa } from './materia/agua';
import { chispas, rafaga, restallido, silbo, trueno } from './materia/aire';
import { crepitar, llamarada, rugido } from './materia/fuego';
import { anicos, campanillas, coro, cristal, nota } from './materia/magia';
import { bestia } from './materia/seres';
import { arrastrar, grava, mazazo, partir, retumbo, roca } from './materia/tierra';
import { golpe, soplo, type Curva, type Toma } from './taller';

export const TIPOS_MONSTRUO = ['golem-coloso', 'dragon-de-brasas', 'dragon-de-tormenta'] as const;
export const MAGOS_JEFE = ['archimaga', 'archimago'] as const;
export type MagoJefe = typeof MAGOS_JEFE[number];
export type ClaveMonstruo = `monstruo:${MonstruoId}:${string}`;
export type ClaveArchimago = `${MagoJefe}:${'furia' | 'muerte'}`;

export const claveMonstruo = (tipo: MonstruoId, sonido: string): ClaveMonstruo => `monstruo:${tipo}:${sonido}`;
export const avisoMonstruoSegundos = 1;

/** Ataques con id de hechizo que hay que tener listos con cada uno. */
export const ATAQUES_DE: Record<MonstruoId | MagoJefe, readonly string[]> = {
  'golem-coloso': ['roca-del-coloso', 'lluvia-del-coloso'],
  'dragon-de-brasas': ['bola-de-dragon', 'poza-de-dragon'],
  'dragon-de-tormenta': ['bola-de-tormenta', 'rayo-del-cielo', 'tornado-de-tormenta'],
  archimaga: ['ola-de-la-archimaga'],
  archimago: [],
};

export const JEFES: Record<string, Pieza> = {};
export const CLAVES_MONSTRUOS: ClaveMonstruo[] = [];

const golem = 'golem-coloso';
const brasas = 'dragon-de-brasas';
const tormenta = 'dragon-de-tormenta';

/** Sube todo el segundo y corta justo en el golpe. */
const CRECE: Curva = [[0, 0], [0.04, 0.3], [0.94, 1, -1.3], [1, 0]];

function anotar(tipo: MonstruoId, sonido: string, pieza: Pieza): void {
  const clave = claveMonstruo(tipo, sonido);
  JEFES[clave] = pieza;
  CLAVES_MONSTRUOS.push(clave);
}
const aviso = (tipo: MonstruoId, accion: AccionMonstruo, hacer: Pieza['hacer']) => anotar(tipo, `aviso-${accion}`, { largo: 1, db: -11.5, mono: true, hacer });
const efecto = (tipo: MonstruoId, sonido: string, largo: number, db: number, hacer: Pieza['hacer'], mas: Partial<Pieza> = {}) => anotar(tipo, sonido, { largo, db, mono: true, hacer, ...mas });

export function claveAviso(tipo: MonstruoId, accion: AccionMonstruo): ClaveMonstruo | undefined {
  const clave = claveMonstruo(tipo, `aviso-${accion}`);
  return JEFES[clave] && clave;
}

// ───── Gólem coloso: piedra que se mueve ─────

aviso(golem, 'pisoton', function* (t) {
  // Levanta la pierna: un solo quejido de piedra que sube y un gruñido.
  arrastrar(t, { t0: 0.02, largo: 0.9, cada: [[0, 40], [0.9, 130]], nivel: 0.4, hz: 190, env: u => 0.3 + u * 0.7 });
  yield;
  bestia(t, { largo: 1, nivel: 0.9, hz: [[0, 46], [1, 88]], boca: [[0, 230], [1, 620]], env: CRECE });
  retumbo(t, { largo: 1, nivel: 0.8, env: CRECE, hz: [[0, 90], [1, 200]] });
});
aviso(golem, 'roca', function* (t) {
  // Arranca un bloque: tirones secos cada vez más juntos.
  [0.02, 0.24, 0.43, 0.59, 0.72, 0.82, 0.9].forEach((t0, i) => partir(t, { t0, nivel: 0.35 + i * 0.12, hz: 420 - i * 22, esquirlas: 10 }));
  yield;
  grava(t, { largo: 0.95, densidad: [[0, 25], [0.95, 130]], nivel: 0.3 });
  bestia(t, { t0: 0.45, largo: 0.52, nivel: 0.6, hz: [[0, 60], [0.5, 96]], boca: [[0, 350], [0.5, 760]], env: [[0, 0], [0.45, 1, -1], [0.52, 0]] });
});
aviso(golem, 'embestida', function* (t) {
  // Escarba con el pie, como un toro.
  [0, 0.3, 0.55, 0.76].forEach((t0, i) => {
    arrastrar(t, { t0, largo: 0.17, cada: 170, nivel: 0.35 + i * 0.13, hz: 260, env: u => 1 - u * 0.5 });
    golpe(t, { t0, hz: 120, fin: 58, caida: 0.05, nivel: 0.5 + i * 0.16 });
  });
  yield;
  bestia(t, { t0: 0.1, largo: 0.9, nivel: 0.7, hz: [[0, 62], [0.9, 72]], boca: [[0, 420], [0.9, 520]], env: [[0, 0], [0.84, 1, -1.2], [0.9, 0]], aspera: 1.7 });
});
aviso(golem, 'lluvia', function* (t) {
  // Brama al cielo y las piedras empiezan a silbar.
  bestia(t, { largo: 1, nivel: 0.7, hz: [[0, 74], [0.4, 118], [1, 104]], boca: [[0, 500], [0.4, 1000], [1, 850]], env: CRECE });
  yield;
  for (let i = 0; i < 5; i++) {
    const t0 = 0.25 + i * 0.1;
    soplo(t, { t0, largo: 0.96 - t0, nivel: 0.4 + i * 0.07, q: 4, hz: [[0, 1900 - i * 190], [0.96 - t0, 700 - i * 60]], env: [[0, 0], [(0.96 - t0) * 0.93, 1, -1], [0.96 - t0, 0]] });
  }
});
efecto(golem, 'paso', 0.45, -16, function* (t, v) {
  golpe(t, { hz: [100, 118, 86][v % 3], fin: [48, 57, 42][v % 3], caida: 0.07, nivel: 0.9, ataque: 0.005, medio: 0.8 });
  roca(t, { hz: t.azar.entre(120, 160), nivel: 0.45, roce: 0.006, cuerpo: 1.6 });
  yield;
  grava(t, { t0: 0.03, largo: 0.3, densidad: [[0, 40], [0.3, 5]], nivel: 0.2 });
}, { versiones: 3 });
efecto(golem, 'pisoton', 1.9, -9.5, function* (t) {
  mazazo(t, { nivel: 1.4, hz: 40, caida: 0.2, piedra: 115 });
  roca(t, { t0: 0.004, hz: 270, nivel: 1.1, cuerpo: 2.2 });
  yield;
  // La onda se aleja por el suelo.
  retumbo(t, { t0: 0.03, largo: 1.6, nivel: 1.3, env: [[0, 0], [0.05, 1], [1.6, 0, 1.6]], hz: [[0, 330], [1.6, 90]], tiembla: 19 });
  partir(t, { t0: 0.005, nivel: 0.7, hz: 210, esquirlas: 50 });
  yield;
  grava(t, { t0: 0.08, largo: 1.5, densidad: [[0, 110], [1.5, 6]], nivel: 0.36 });
});
efecto(golem, 'roca', 0.95, -14, function* (t) {
  bestia(t, { largo: 0.35, nivel: 0.8, hz: [[0, 84], [0.1, 112], [0.35, 64]], boca: [[0, 500], [0.1, 900], [0.35, 350]], env: [[0, 0], [0.04, 1], [0.35, 0, 2]] });
  yield;
  soplo(t, { t0: 0.03, largo: 0.8, nivel: 1.1, filtro: 'bajo', hz: [[0, 320], [0.12, 950], [0.8, 180]], env: [[0, 0], [0.1, 1], [0.8, 0, 2]] });
  roca(t, { hz: 150, nivel: 0.6, cuerpo: 1.5 });
});
efecto(golem, 'embestida', 1.7, -12, function* (t) {
  for (let i = 0; i < 7; i++) {
    const t0 = 0.02 + i * 0.19;
    golpe(t, { t0, hz: 118, fin: 50, caida: 0.075, nivel: 0.95 - i * 0.07 });
    roca(t, { t0, hz: t.azar.entre(120, 180), nivel: 0.6 - i * 0.05, cuerpo: 1.4 });
  }
  yield;
  bestia(t, { largo: 1.2, nivel: 0.7, hz: [[0, 92], [1.2, 66]], boca: [[0, 800], [1.2, 420]], env: [[0, 0], [0.04, 1], [1.2, 0, 1.4]], aspera: 1.4 });
  grava(t, { largo: 1.5, densidad: 60, nivel: 0.24 });
});
efecto(golem, 'lluvia', 1.5, -14, function* (t) {
  bestia(t, { largo: 1.1, nivel: 0.8, hz: [[0, 128], [0.3, 116], [1.1, 72]], boca: [[0, 1050], [1.1, 480]], env: [[0, 0], [0.03, 1], [1.1, 0, 1.6]] });
  yield;
  for (let i = 0; i < 4; i++) soplo(t, { t0: 0.2 + i * 0.14, largo: 0.7, nivel: 0.45, q: 4, hz: [[0, 1700 - i * 130], [0.7, 560]], env: [[0, 0], [0.5, 1], [0.7, 0]] });
});
efecto(golem, 'aturdido', 2.4, -11, function* (t) {
  // Se estrella y se queda tambaleándose.
  mazazo(t, { nivel: 1.2, hz: 42, caida: 0.18, piedra: 105 });
  partir(t, { t0: 0.01, nivel: 0.9, hz: 250, esquirlas: 60 });
  yield;
  bestia(t, { t0: 0.35, largo: 1.6, nivel: 0.6, hz: [[0, 72], [0.4, 54], [0.8, 64], [1.6, 40]], boca: [[0, 520], [0.4, 330], [0.8, 430], [1.6, 220]], env: [[0, 0], [0.12, 1], [1.6, 0, 1.3]] });
  for (let i = 0; i < 6; i++) roca(t, { t0: 0.3 + i * 0.26 + t.azar.entre(0, 0.09), hz: t.azar.entre(190, 420), nivel: 0.45 * 0.85 ** i });
  grava(t, { t0: 0.05, largo: 2, densidad: [[0, 100], [2, 6]], nivel: 0.3 });
});
efecto(golem, 'furia', 2.4, -10, function* (t) {
  bestia(t, { largo: 1.9, nivel: 1.1, hz: [[0, 58], [0.35, 122], [1, 112], [1.9, 58]], boca: [[0, 320], [0.35, 1050], [1, 900], [1.9, 330]], env: [[0, 0], [0.25, 1], [1, 0.9], [1.9, 0, 1.6]], aspera: 1.5 });
  yield;
  // Se le abren grietas nuevas.
  for (let i = 0; i < 8; i++) partir(t, { t0: 0.1 + i * 0.13 + t.azar.entre(0, 0.05), nivel: 0.6, hz: t.azar.entre(240, 520), esquirlas: 14 });
  yield;
  retumbo(t, { largo: 2.2, nivel: 1, env: [[0, 0], [0.4, 1], [2.2, 0, 1.6]], hz: [[0, 110], [0.5, 260], [2.2, 90]] });
});
efecto(golem, 'muerte', 3.4, -9.5, function* (t) {
  bestia(t, { largo: 1.6, nivel: 0.9, hz: [[0, 104], [1.6, 34]], boca: [[0, 850], [1.6, 190]], env: [[0, 0], [0.04, 1], [1.6, 0, 1.2]], aspera: 1.7 });
  yield;
  for (let i = 0; i < 14; i++) {
    const t0 = 0.45 + i * 0.13 + t.azar.entre(0, 0.07);
    roca(t, { t0, hz: t.azar.entre(95, 300), nivel: 0.85 * 0.95 ** i, cuerpo: 1.4, roce: 0.004 });
    if (i % 2) golpe(t, { t0, hz: 120, fin: 48, caida: 0.08, nivel: 0.7 });
  }
  yield;
  mazazo(t, { t0: 1.55, nivel: 1.3, hz: 38, caida: 0.25, piedra: 85 });
  retumbo(t, { t0: 0.4, largo: 2.8, nivel: 1.1, env: [[0, 0], [1.2, 1], [2.8, 0, 1.8]], hz: [[0, 200], [2.8, 80]] });
  yield;
  grava(t, { t0: 0.4, largo: 2.9, densidad: [[0, 50], [1.2, 140], [2.9, 5]], nivel: 0.36 });
  coro(t, { t0: 1.4, largo: 1.9, grados: [-10, -5, 0], nivel: 0.13, vocal: 'o', env: [[0, 0], [0.4, 1], [1.9, 0, 1.6]] });
});

// ───── Los dos dragones: la misma garganta, una llena de brasas y otra de tormenta ─────

aviso(brasas, 'aliento', function* (t) {
  // Coge aire y se le enciende el pecho.
  soplo(t, { largo: 1, nivel: 1.2, hz: [[0, 330], [0.95, 1900]], q: 0.9, env: CRECE, agita: { hz: 13, volumen: 0.4, filtro: 0.2 } });
  yield;
  rugido(t, { largo: 1, nivel: 1, env: [[0, 0], [0.3, 0.1], [0.94, 1, -1.6], [1, 0]], hz: [[0, 200], [1, 1000]], aleteo: 17 });
  crepitar(t, { t0: 0.3, largo: 0.68, densidad: [[0, 20], [0.68, 170]], nivel: 0.5 });
});
aviso(brasas, 'coletazo', function* (t) {
  // La cola barre a un lado y se tensa al otro.
  [[0.02, 0.46, 380], [0.48, 0.48, 620]].forEach(([t0, largo, hz], i) => soplo(t, { t0, largo, nivel: 0.8 + i * 0.5, hz: [[0, hz * 0.6], [largo * 0.7, hz * 1.9], [largo, hz]], q: 1.3, env: [[0, 0], [largo * 0.8, 1, -0.6], [largo, 0]] }));
  yield;
  arrastrar(t, { t0: 0.02, largo: 0.9, cada: [[0, 30], [0.9, 110]], nivel: 0.24, hz: 420, env: u => 0.4 + 0.6 * u });
  bestia(t, { t0: 0.4, largo: 0.58, nivel: 0.5, hz: [[0, 88], [0.55, 112]], boca: [[0, 600], [0.55, 950]], env: [[0, 0], [0.53, 1, -1], [0.58, 0]] });
});
aviso(brasas, 'embestida', function* (t) {
  bestia(t, { largo: 1, nivel: 1, hz: [[0, 66], [0.6, 74], [1, 104]], boca: [[0, 380], [0.6, 480], [1, 880]], env: CRECE, aspera: 2 });
  yield;
  for (const [t0, k] of [[0.1, 0.5], [0.4, 0.7], [0.66, 0.9], [0.86, 1]] as const) golpe(t, { t0, hz: 110, fin: 52, caida: 0.06, nivel: 0.75 * k });
});
const alas = (t: Toma, tiempos: readonly number[], hz: number, nivel: number) => tiempos.forEach((t0, i) => {
  soplo(t, { t0, largo: 0.36, nivel: nivel * (0.7 + 0.3 * (i + 1) / tiempos.length), filtro: 'bajo', q: 1, hz: [[0, hz * 0.3], [0.12, hz], [0.36, hz * 0.25]], env: [[0, 0], [0.12, 1, -1], [0.36, 0, 2]], fuerza: 1 });
  golpe(t, { t0: t0 + 0.06, hz: 95, fin: 55, caida: 0.05, nivel: nivel * 0.3, ataque: 0.015 });
});
aviso(brasas, 'vuelo', function* (t) {
  alas(t, [0, 0.27, 0.49, 0.67, 0.8], 900, 1.4);
  yield;
  bestia(t, { t0: 0.35, largo: 0.62, nivel: 0.45, hz: [[0, 118], [0.6, 165]], boca: [[0, 800], [0.6, 1300]], env: [[0, 0], [0.55, 1, -1], [0.62, 0]] });
  crepitar(t, { largo: 0.95, densidad: [[0, 15], [0.95, 70]], nivel: 0.4 });
});
aviso(brasas, 'rugido', function* (t) {
  bestia(t, { largo: 1, nivel: 1.1, hz: [[0, 82], [0.5, 126], [1, 158]], boca: [[0, 420], [0.5, 900], [1, 1300]], env: CRECE, aspera: 1.2 });
  yield;
  llamarada(t, { t0: 0.6, largo: 0.4, nivel: 0.7, brillo: 1800, grave: 0 });
});

aviso(tormenta, 'aliento', function* (t) {
  // El viento entra silbando y el aire se carga.
  silbo(t, { largo: 1, nivel: 0.7, q: 8, env: CRECE, hz: [[0, nota(-3)], [0.95, nota(6)]] });
  soplo(t, { largo: 1, nivel: 1, hz: [[0, 500], [0.95, 2500]], q: 1, env: CRECE, agita: { hz: 23, volumen: 0.7, filtro: 0.3 } });
  yield;
  chispas(t, { largo: 0.95, densidad: [[0, 8], [0.95, 140]], nivel: 0.6 });
});
aviso(tormenta, 'coletazo', function* (t) {
  // Dos latigazos de prueba y el bueno que se tensa.
  [[0.02, 0.18], [0.36, 0.2], [0.66, 0.32]].forEach(([t0, largo], i) => soplo(t, { t0, largo, nivel: 0.8 + i * 0.3, color: 0, q: 1.9, hz: [[0, 700], [largo * 0.7, 2500], [largo, 1300]], env: [[0, 0], [largo * 0.75, 1, -0.6], [largo, 0]] }));
  yield;
  bestia(t, { largo: 0.98, nivel: 0.5, hz: [[0, 98], [0.95, 140]], boca: [[0, 700], [0.95, 1250]], env: [[0, 0], [0.9, 1, -1.3], [0.98, 0]] });
});
aviso(tormenta, 'embestida', function* (t) {
  bestia(t, { largo: 1, nivel: 0.9, hz: [[0, 92], [1, 148]], boca: [[0, 620], [1, 1350]], env: CRECE, aspera: 1.8 });
  yield;
  chispas(t, { largo: 0.95, densidad: [[0, 30], [0.95, 90]], nivel: 0.5 });
  trueno(t, { largo: 0.98, nivel: 0.5, brillo: 900 });
});
aviso(tormenta, 'vuelo', function* (t) {
  alas(t, [0, 0.23, 0.43, 0.6, 0.74, 0.85], 1500, 1.3);
  yield;
  silbo(t, { largo: 1, nivel: 0.45, q: 8, env: CRECE, hz: [[0, nota(0)], [1, nota(5)]] });
});
aviso(tormenta, 'rugido', function* (t) {
  bestia(t, { largo: 1, nivel: 1, hz: [[0, 116], [0.4, 190], [0.6, 150], [1, 232]], boca: [[0, 800], [0.4, 1600], [0.6, 1100], [1, 1900]], env: CRECE });
  yield;
  trueno(t, { t0: 0.1, largo: 0.88, nivel: 0.5, brillo: 1300 });
});
aviso(tormenta, 'rayos', function* (t) {
  // El cielo se eriza: chispas que se juntan sobre un trueno que se acerca.
  chispas(t, { largo: 0.97, densidad: [[0, 25], [0.5, 90], [0.97, 260]], nivel: 1 });
  yield;
  retumbo(t, { largo: 1, nivel: 1.1, env: CRECE, hz: [[0, 90], [1, 300]], tiembla: 24 });
  soplo(t, { largo: 1, nivel: 0.5, color: 0, hz: [[0, 1400], [1, 3000]], q: 0.8, env: CRECE, agita: { hz: 47, volumen: 1 } });
});
aviso(tormenta, 'tornados', function* (t) {
  // El viento da vueltas, cada una más corta.
  let t0 = 0;
  for (let i = 0; i < 6; i++) {
    const largo = 0.32 - i * 0.03;
    rafaga(t, { t0, largo, nivel: 0.8 + i * 0.13, hz: 480 + i * 110, cima: 0.5 });
    t0 += largo * 0.72;
  }
  yield;
  silbo(t, { largo: 1, nivel: 0.4, q: 8, env: CRECE, hz: [[0, nota(-4)], [1, nota(1)]] });
  retumbo(t, { largo: 1, nivel: 0.6, env: CRECE, hz: 150, tiembla: 6 });
});

for (const tipo of [brasas, tormenta] as const) {
  const rayo = tipo === tormenta;
  /** El de tormenta es más agudo y delgado. */
  const k = rayo ? 1.42 : 1;
  const voz = (t: Toma, t0: number, largo: number, nivel: number, hz: readonly (readonly [number, number])[], aspera = 1.2) => bestia(t, { t0, largo, nivel, aspera,
    hz: hz.map(([s, v]) => [s * largo, v * k] as const), boca: hz.map(([s, v]) => [s * largo, v * 7.6 * k ** 0.6] as const), env: [[0, 0], [largo * 0.1, 1], [largo * 0.5, 0.85], [largo, 0, 1.6]] });
  const cola = (t: Toma, t0: number, largo: number, nivel: number) => {
    if (rayo) {
      trueno(t, { t0, largo, nivel, brillo: 2600 });
      chispas(t, { t0, largo: largo * 0.7, densidad: [[0, 90], [largo * 0.7, 6]], nivel: nivel * 0.45 });
    } else {
      rugido(t, { t0, largo, nivel, env: [[0, 0], [largo * 0.12, 1], [largo, 0, 1.8]], hz: [[0, 450], [largo * 0.2, 1200], [largo, 200]], aleteo: 14 });
      crepitar(t, { t0, largo, densidad: [[0, 130], [largo, 6]], nivel: nivel * 0.55 });
    }
  };
  efecto(tipo, 'rugido', 2, -10.5, function* (t) {
    voz(t, 0, 1.7, 1.1, [[0, 104], [0.18, 146], [0.55, 128], [1, 72]]);
    yield;
    cola(t, 0.05, 1.8, 0.8);
  });
  efecto(tipo, 'coletazo', 0.95, -12, function* (t) {
    soplo(t, { largo: 0.32, nivel: 1.4, filtro: 'bajo', hz: [[0, 700], [0.13, rayo ? 2900 : 1900], [0.32, 400]], env: [[0, 0], [0.12, 1], [0.32, 0, 2]] });
    mazazo(t, { t0: 0.13, nivel: 0.8, hz: 52, caida: 0.09, piedra: 160 });
    yield;
    if (rayo) restallido(t, { t0: 0.13, nivel: 0.9, descargas: [0, 0.03], brillo: 4500 });
    else crepitar(t, { t0: 0.13, largo: 0.6, densidad: [[0, 140], [0.6, 6]], nivel: 0.5 });
    grava(t, { t0: 0.16, largo: 0.6, densidad: [[0, 70], [0.6, 5]], nivel: 0.25 });
  });
  efecto(tipo, 'embestida', 1.4, -11.5, function* (t) {
    voz(t, 0, 0.9, 0.9, [[0, 128], [0.25, 140], [1, 78]], 1.8);
    for (let i = 0; i < 5; i++) golpe(t, { t0: 0.02 + i * 0.15, hz: 125, fin: 54, caida: 0.06, nivel: 0.85 - i * 0.08 });
    yield;
    cola(t, 0.05, 1.2, 0.7);
  });
  efecto(tipo, 'furia', 2.7, -9.5, function* (t) {
    voz(t, 0, 0.7, 0.8, [[0, 92], [0.4, 150], [1, 96]]);
    voz(t, 0.55, 1.9, 1.2, [[0, 118], [0.2, 178], [0.6, 156], [1, 70]], 1.6);
    yield;
    cola(t, 0.6, 1.9, 1);
    mazazo(t, { t0: 0.55, nivel: 0.6, hz: 46, caida: 0.14, piedra: 140 });
  });
  efecto(tipo, 'muerte', 3.4, -9.5, function* (t) {
    voz(t, 0, 1.8, 1, [[0, 158], [0.2, 138], [0.6, 82], [1, 40]], 1.5);
    yield;
    mazazo(t, { t0: 1.45, nivel: 1.3, hz: 40, caida: 0.22, piedra: 100 });
    mazazo(t, { t0: 1.8, nivel: 0.6, hz: 48, caida: 0.12, piedra: 140 });
    yield;
    cola(t, 1.45, 1.8, 0.9);
    coro(t, { t0: 1.3, largo: 2, grados: [-10, -5, 0], nivel: 0.13, vocal: 'o', env: [[0, 0], [0.4, 1], [2, 0, 1.6]] });
    campanillas(t, { t0: 1.7, grados: [8, 5, 3, 0], cada: 0.16, nivel: 0.09, caida: 0.6 });
  });
  anotar(tipo, 'vuelo', {
    largo: 2.8, db: -18, mono: true,
    *hacer(t) {
      alas(t, [0, 0.7, 1.4, 2.1], rayo ? 1500 : 950, 1.8);
      yield;
      if (rayo) soplo(t, { nivel: 0.45, hz: 900, q: 0.8, agita: { hz: 6, volumen: 0.6, filtro: 0.4 } });
      else rugido(t, { nivel: 0.45, hz: 450 });
    },
  });
  anotar(tipo, 'aliento', {
    largo: 2.6, db: -14.5, mono: true,
    *hacer(t) {
      if (rayo) {
        soplo(t, { nivel: 1.5, hz: 1050, q: 0.7, agita: { hz: 11, volumen: 0.4, filtro: 0.35 } });
        yield;
        chispas(t, { densidad: 70, nivel: 0.6 });
        silbo(t, { nivel: 0.2, q: 8, hz: [[0, nota(1)], [1.3, nota(3)], [2.6, nota(1)], [3.1, nota(1)]] });
      } else {
        rugido(t, { nivel: 1.7, hz: 1050, aleteo: 16 });
        yield;
        soplo(t, { nivel: 0.7, hz: 1900, q: 0.6, agita: { hz: 21, volumen: 0.6, filtro: 0.4 } });
        crepitar(t, { densidad: 80, nivel: 0.55 });
      }
      yield;
      bestia(t, { nivel: 0.4, hz: 92 * k, boca: 700 * k, env: 1 });
    },
  });
}
efecto(tormenta, 'rayos', 2.2, -12, function* (t) {
  bestia(t, { largo: 0.9, nivel: 0.8, hz: [[0, 170], [0.2, 225], [0.9, 120]], boca: [[0, 1200], [0.2, 1800], [0.9, 800]], env: [[0, 0], [0.05, 1], [0.9, 0, 1.6]] });
  restallido(t, { t0: 0.05, nivel: 0.9 });
  yield;
  trueno(t, { t0: 0.07, largo: 2, nivel: 1.2 });
});
efecto(tormenta, 'tornados', 1.8, -13, function* (t) {
  for (let i = 0; i < 5; i++) rafaga(t, { t0: i * 0.2, largo: 0.6, nivel: 1.3 - i * 0.16, hz: 760 + (i % 2) * 260, cima: i ? 0.4 : 0.08 });
  yield;
  retumbo(t, { largo: 1.6, nivel: 0.8, env: [[0, 0], [0.1, 1], [1.6, 0, 1.6]], hz: [[0, 260], [1.6, 110]], tiembla: 7 });
  bestia(t, { largo: 0.7, nivel: 0.5, hz: [[0, 150], [0.7, 110]], boca: 1100, env: [[0, 0], [0.05, 1], [0.7, 0, 2]] });
});

// ───── Los dos magos jefe ─────

JEFES['archimaga:furia'] = {
  largo: 2.7, db: -11, mono: true,
  // El mar responde a su voz.
  *hacer(t) {
    masa(t, { largo: 2.4, nivel: 1.7, env: [[0, 0], [0.5, 1], [2.4, 0, 1.6]], hz: [[0, 250], [0.55, 1300], [2.4, 220]] });
    burbujas(t, { largo: 2.2, densidad: [[0, 60], [0.5, 200], [2.2, 10]], hz: [170, 1300], nivel: 0.45 });
    yield;
    coro(t, { largo: 2.5, grados: [0, 3, 5, 7], nivel: 0.25, env: [[0, 0], [0.4, 1], [1.2, 0.8], [2.5, 0, 1.5]] });
    yield;
    golpe(t, { t0: 0.45, hz: 130, fin: 46, caida: 0.16, nivel: 0.9 });
    for (const [i, g] of [5, 8, 10, 12].entries()) cristal(t, { t0: 0.1 + i * 0.1, hz: nota(g), nivel: 0.22, caida: 0.6 });
  },
};
JEFES['archimaga:muerte'] = {
  largo: 3.3, db: -10.5, mono: true,
  *hacer(t) {
    coro(t, { largo: 2.6, grados: [5, 3, 0, -5], nivel: 0.22, env: [[0, 0], [0.06, 1], [2.6, 0, 1.4]] });
    golpe(t, { hz: 150, fin: 44, caida: 0.2, nivel: 1 });
    yield;
    masa(t, { t0: 0.1, largo: 2.6, nivel: 1.6, env: [[0, 0], [0.12, 1], [2.6, 0, 1.6]], hz: [[0, 1600], [2.6, 150]] });
    soplo(t, { t0: 0.05, largo: 1.8, nivel: 0.8, hz: [[0, 2300], [1.8, 900]], q: 0.6, env: [[0, 0], [0.03, 1], [1.8, 0, 2]] });
    yield;
    burbujas(t, { t0: 0.2, largo: 3, densidad: [[0, 190], [3, 6]], hz: [400, 2300], nivel: 0.4 });
    campanillas(t, { t0: 0.2, grados: [13, 10, 8, 5, 3, 0], cada: 0.17, nivel: 0.12, caida: 0.7 });
  },
};
JEFES['archimago:furia'] = {
  largo: 2.8, db: -11, mono: true,
  // El Sello se resquebraja y cambia de manos el poder: piedra, cristal y voces graves.
  *hacer(t) {
    mazazo(t, { nivel: 0.9, hz: 44, caida: 0.18, piedra: 130 });
    for (let i = 0; i < 6; i++) partir(t, { t0: 0.1 + i * 0.11, nivel: 0.45, hz: 300 + i * 60, esquirlas: 10 });
    yield;
    coro(t, { largo: 2.6, grados: [-10, -7, -5, 0], nivel: 0.28, vocal: 'o', env: [[0, 0], [0.35, 1], [1.3, 0.85], [2.6, 0, 1.5]] });
    yield;
    for (const [i, g] of [-5, 0, 3, 5].entries()) cristal(t, { t0: 0.5 + i * 0.05, hz: nota(g), nivel: 0.32, caida: 0.8, crudo: 0.4 });
    soplo(t, { t0: 0.1, largo: 1, nivel: 0.8, hz: [[0, 400], [0.45, 2100], [1, 700]], env: [[0, 0], [0.42, 1, -1], [1, 0, 2]] });
  },
};
JEFES['archimago:muerte'] = {
  largo: 3.8, db: -10, mono: true,
  // El Sello se rompe del todo.
  *hacer(t) {
    mazazo(t, { nivel: 1.2, hz: 40, caida: 0.24, piedra: 110 });
    for (const g of [-10, -5, 0, 3, 5]) cristal(t, { hz: nota(g) * t.azar.entre(0.992, 1.008), nivel: 0.35, caida: 0.35, crudo: 0.8 });
    yield;
    anicos(t, { t0: 0.02, largo: 2.6, densidad: [[0, 160], [0.5, 60], [2.6, 5]], nivel: 0.32, grados: [0, 15], caida: 0.14 });
    yield;
    coro(t, { t0: 0.1, largo: 3.4, grados: [-10, -5, 0, 3, 5], nivel: 0.22, env: [[0, 0], [0.9, 1], [3.4, 0, 1.5]] });
    retumbo(t, { largo: 2.6, nivel: 0.9, env: [[0, 0], [0.05, 1], [2.6, 0, 1.6]], hz: [[0, 260], [2.6, 80]] });
    yield;
    campanillas(t, { t0: 0.9, grados: [0, 3, 5, 8, 10, 13, 15], cada: 0.16, nivel: 0.13, caida: 0.8 });
  },
};
