import type { AccionMonstruo, MonstruoId } from '../../contratos';
import { azar, FRECUENCIA, sintetizar, type Capa, type Receta } from './dsp';
import { aire, arcano, capa, fuego, golpes, roca } from './hechizos';

export const TIPOS_MONSTRUO = ['golem-coloso', 'dragon-de-brasas', 'dragon-de-tormenta'] as const;
export type ClaveMonstruo = `monstruo:${MonstruoId}:${string}`;
export type ClaveArchimago = 'archimago:furia' | 'archimago:muerte';

const avisos = new Map<ClaveMonstruo, readonly Capa[]>();
const efectos = new Map<ClaveMonstruo | ClaveArchimago, Receta>();
const bucles = new Map<ClaveMonstruo, Receta>();

export function claveMonstruo(tipo: MonstruoId, sonido: string): ClaveMonstruo {
  return `monstruo:${tipo}:${sonido}`;
}

export function claveAviso(tipo: MonstruoId, accion: AccionMonstruo): ClaveMonstruo | undefined {
  const clave = claveMonstruo(tipo, `aviso-${accion}`);
  return avisos.has(clave) ? clave : undefined;
}

export const avisoMonstruoSegundos = 1;

function aviso(tipo: MonstruoId, accion: AccionMonstruo, ...capas: Capa[]): void {
  avisos.set(claveMonstruo(tipo, `aviso-${accion}`), capas);
}

const golem = 'golem-coloso';
const brasas = 'dragon-de-brasas';
const tormenta = 'dragon-de-tormenta';

// Las distinciones principales son el patrón rítmico, el sentido del barrido y la textura.
aviso(golem, 'pisoton',
  roca(0.99, 205, { ataque: 0.036, fin: 95, caida: 0, ruido: 0.12 }),
  capa(0.99, 275, { ataque: 0.095, fin: 109, nivel: 0.55, caida: 0 }));
aviso(golem, 'roca',
  ...golpes([0.025, 0.12, 0.2, 0.59, 0.64, 0.86], i =>
    roca(i === 5 ? 0.13 : 0.065, 360 + 36 * i, { ruido: 0.86, banda: 2490, ataque: 0.003 })),
  roca(0.99, 212, { nivel: 0.26, ataque: 0.08, caida: 0 }));
aviso(golem, 'embestida',
  ...golpes([0, 0.29, 0.51, 0.69, 0.83], i =>
    roca(0.15, 151 - i * 10, { fin: 71, ruido: 0.34, ataque: 0.009, caida: 1.6 })),
  roca(0.98, 97, { nivel: 0.23, caida: 0, ataque: 0.06 }));
aviso(golem, 'lluvia',
  ...golpes([0, 0.17, 0.37, 0.59, 0.79], i =>
    arcano(0.2, 1100 - 157 * i, { fin: 650 - i * 97, ruido: 0.21, ataque: 0.018, nivel: 0.69 + i * 0.15 })),
  roca(0.99, 240, { nivel: 0.2, ruido: 0.65, ataque: 0.08, caida: 0 }));

aviso(brasas, 'aliento',
  fuego(0.99, 135, { fin: 301, ruido: 0.91, banda: 560, bandaFin: 2960, ataque: 0.09, caida: 0 }),
  capa(0.99, 230, { fin: 413, modos: [1, 2, 3], nivel: 0.36, ataque: 0.15, caida: 0 }));
aviso(brasas, 'coletazo',
  ...golpes([0.02, 0.56], i =>
    aire(0.42, 1270 - i * 330, { fin: 229 + i * 90, ruido: 0.56, ataque: 0.025, caida: 0.65 })),
  fuego(0.98, 171, { nivel: 0.27, ataque: 0.07, caida: 0 }));
aviso(brasas, 'embestida',
  capa(0.99, 175, { fin: 224, fm: 3.9, pulso: 15, ataque: 0.042, caida: 0, ruido: 0.14 }),
  capa(0.98, 113, { fin: 42, nivel: 0.72, ataque: 0.035, caida: 0 }));
aviso(brasas, 'vuelo',
  ...golpes([0.01, 0.3, 0.61], i =>
    capa(0.38, [235, 353, 470][i], { fin: [206, 310, 417][i], modos: [1, 1.99, 3.03], ataque: 0.074, caida: 1.2 })),
  aire(0.99, 190, { nivel: 0.51, ataque: 0.08, caida: 0, banda: 900 }));
aviso(brasas, 'rugido',
  fuego(0.99, 280, { fin: 140, fm: 5, ruido: 0.33, pulso: 6, ataque: 0.068, caida: 0 }));

aviso(tormenta, 'aliento',
  capa(0.99, 2560, { fin: 2010, ruido: 0.05, pulso: 8, ataque: 0.043, caida: 0 }),
  capa(0.99, 2840, { fin: 2080, ruido: 0.1, pulso: 8, nivel: 0.7, ataque: 0.074, caida: 0 }),
  aire(0.99, 390, { ruido: 0.99, banda: 2750, nivel: 0.25, ataque: 0.05, caida: 0 }));
aviso(tormenta, 'coletazo',
  ...golpes([0.025, 0.125, 0.45, 0.55, 0.78, 0.875], i =>
    aire(0.105, i % 2 ? 2050 : 2750, { fin: 1550, ruido: 0.24, ataque: 0.004 })),
  aire(0.99, 550, { nivel: 0.31, ruido: 0.75, ataque: 0.06, caida: 0 }));
aviso(tormenta, 'embestida',
  capa(0.99, 330, { fin: 520, modos: [1, 1.16, 2.4], fm: 3.9, pulso: 38, ataque: 0.038, caida: 0 }),
  aire(0.99, 590, { nivel: 0.56, banda: 2800, pulso: 38, ataque: 0.052, caida: 0 }));
aviso(tormenta, 'vuelo',
  ...golpes([0, 0.23, 0.68], i =>
    capa(0.31, [653, 492, 850][i], { fin: [765, 521, 1030][i], modos: [1, 1.5], ataque: 0.063, caida: 1.5 })),
  aire(0.99, 450, { ataque: 0.075, caida: 0, nivel: 0.51 }));
aviso(tormenta, 'rugido',
  ...golpes([0.008, 0.43], i => capa(0.48 + i * 0.08, 380 + i * 103, { fin: 655 + i * 193,
    modos: [1, 2.1, 3.65], fm: 4.9, pulso: 12, nivel: 0.72 + i * 0.48, ataque: 0.073, caida: 1.1 })),
  capa(0.99, 196, { fin: 292, nivel: 0.28, ataque: 0.059, caida: 0 }));
aviso(tormenta, 'rayos',
  ...golpes([0.012, 0.052, 0.18, 0.39, 0.425, 0.61, 0.712, 0.8, 0.856, 0.92], i =>
    aire(0.056, 1200 + i * 115, { fin: 2460, ruido: 0.92, banda: 7500, bandaFin: 4600, ataque: 0.002 })),
  aire(0.99, 1060, { ruido: 0.95, banda: 6100, ataque: 0.068, nivel: 0.48, caida: 0 }));
aviso(tormenta, 'tornados',
  aire(0.99, 419, { fin: 1070, ruido: 0.22, fm: 1.2, pulso: 4, ataque: 0.045, caida: 0 }),
  capa(0.99, 856, { fin: 353, nivel: 0.67, pulso: 4, ataque: 0.045, caida: 0 }));

function impacto(tipo: MonstruoId, id: string, largo: number, ...capas: Capa[]): void {
  efectos.set(claveMonstruo(tipo, id), { largo, nivel: 0.19, capas, sala: 0.24 });
}

impacto(golem, 'paso', 0.28, roca(0.22, 107, { fin: 53, ruido: 0.52, banda: 380 }));
impacto(golem, 'pisoton', 0.87, roca(0.78, 88, { fin: 39, caida: 1.4, ruido: 0.64, banda: 500 }),
  roca(0.46, 159, { fin: 59, caida: 2.2, banda: 1370 }));
impacto(golem, 'roca', 0.51, roca(0.17, 148, { ruido: 0.53 }),
  aire(0.41, 444, { inicio: 0.049, fin: 154, banda: 1290, ataque: 0.032 }));
impacto(golem, 'embestida', 0.79, ...golpes([0, 0.13, 0.245, 0.342, 0.43], i =>
  roca(0.29, 118 - i * 9, { fin: 61, ruido: 0.46, caida: 2.3 })));
impacto(golem, 'lluvia', 1.02, ...golpes([0.04, 0.19, 0.34, 0.41, 0.49, 0.66, 0.73, 0.79], i =>
  roca(0.19, 165 - i * 7, { fin: 78, ruido: 0.71, banda: 1460 - i * 72 })));
impacto(golem, 'aturdido', 1.14, roca(0.68, 96, { fin: 39, ruido: 0.65, banda: 1390, caida: 1.4 }),
  ...golpes([0.2, 0.37, 0.55, 0.76], i => roca(0.19, 190 + i * 21, { nivel: 0.57 - i * 0.08 })));

for (const tipo of [brasas, tormenta] as const) {
  const electrico = tipo === tormenta;
  const voz = electrico ? aire : fuego;
  const base = electrico ? 310 : 137;
  impacto(tipo, 'rugido', 1.03,
    capa(0.94, base, { fin: base * 0.56, modos: [1, 2, 3.13], fm: 3.5, pulso: 11, ataque: 0.071, caida: 1.25 }),
    voz(0.77, base * 1.61, { ruido: 0.83, ataque: 0.046, banda: electrico ? 4200 : 1650 }));
  impacto(tipo, 'coletazo', 0.53,
    voz(0.37, base * 2.7, { fin: base * 0.74, ruido: 0.89, ataque: 0.034 }),
    roca(0.26, 107, { inicio: 0.16, fin: 62, ruido: 0.55 }));
  impacto(tipo, 'embestida', 0.77,
    voz(0.7, base * 1.2, { fin: base * 0.49, fm: 2.7, pulso: 13, ataque: 0.012, caida: 1.16 }),
    ...golpes([0, 0.18, 0.34], i => roca(0.31, 116 - i * 14, { fin: 52, ruido: 0.39 })));

  const largo = 3.06;
  const ala = 0.67;
  bucles.set(claveMonstruo(tipo, 'vuelo'), { largo, nivel: 0.13, sala: 0.09, capas: [
    voz(largo, base, { ruido: 1, nivel: 0.24, ataque: 0.11, caida: 0.15 }),
    ...golpes([0, ala, 2 * ala, 3 * ala, 4 * ala], () =>
      aire(0.45, base * 1.6, { fin: base * 0.53, ruido: 0.85, banda: electrico ? 2400 : 980,
        bandaFin: electrico ? 1410 : 380, ataque: 0.075, caida: 2.4 })),
  ] });
  const aleatorio = azar(electrico ? 27193 : 14863);
  bucles.set(claveMonstruo(tipo, 'aliento'), { largo, nivel: 0.145, sala: 0.06, capas: [
    voz(largo, base, { ruido: electrico ? 0.91 : 0.98, banda: electrico ? 2700 : 1380,
      bandaFin: electrico ? 1990 : 950, pulso: electrico ? 5 : 12, ataque: 0.12, caida: 0.14 }),
    ...golpes(Array.from({ length: 19 }, (_, i) => 0.06 + i * 0.146 + aleatorio() * 0.05), () =>
      voz(electrico ? 0.18 : 0.08, base * (1.1 + aleatorio()), {
        nivel: 0.32, ruido: 0.86, banda: electrico ? 3350 : 2450, ataque: electrico ? 0.045 : 0.005,
      })),
  ] });
}

impacto(tormenta, 'rayos', 0.91,
  ...golpes([0, 0.033, 0.12, 0.29, 0.48], i =>
    aire(0.27, 468 - i * 40, { fin: 142, ruido: 0.85, banda: 5030, bandaFin: 1720, fm: 4, ataque: 0.002 })),
  roca(0.72, 81, { fin: 43, ruido: 0.34, inicio: 0.028, caida: 1.7 }));
impacto(tormenta, 'tornados', 1.13,
  ...golpes([0, 0.18, 0.38], i => aire(0.68, 310 + i * 130, {
    fin: 730 - i * 65, ruido: 0.87, pulso: 8 + i * 3, ataque: 0.081, caida: 0.85,
  })));

for (const tipo of [...TIPOS_MONSTRUO, 'archimago'] as const) {
  const piedra = tipo === golem;
  const electrico = tipo === tormenta;
  const mago = tipo === 'archimago';
  const voz = piedra ? roca : electrico ? aire : mago ? arcano : fuego;
  const hz = piedra ? 121 : electrico ? 382 : mago ? 286 : 177;
  const clave = (id: 'furia' | 'muerte') => mago ? `archimago:${id}` as const : claveMonstruo(tipo, id);
  efectos.set(clave('furia'), { largo: 1.34, nivel: 0.23, sala: 0.28, capas: [
    roca(0.56, 88, { fin: 52, caida: 1.7, ruido: 0.51 }),
    ...golpes([0.035, 0.22, 0.46], i => voz(0.75, hz * (1 + i * 0.27), {
      fin: hz * (1.45 + i * 0.29), ataque: 0.092, caida: 1.18, fm: mago ? 0.7 : 2.1,
    })),
  ] });
  efectos.set(clave('muerte'), { largo: 1.69, nivel: 0.22, sala: 0.35, capas: [
    voz(1.34, hz * 1.34, { fin: hz * 0.43, ataque: 0.032, fm: mago ? 0.6 : 2.6, caida: 1.8 }),
    ...golpes([0.13, 0.32, 0.59, 0.79], i => roca(0.71, 110 - i * 14, {
      fin: 42, ruido: 0.55, ataque: 0.02, nivel: 0.93 - i * 0.14, caida: 1.65,
    })),
  ] });
}

export const CLAVES_MONSTRUOS = [...avisos.keys(), ...bucles.keys(),
  ...[...efectos.keys()].filter(clave => clave.startsWith('monstruo:')) as ClaveMonstruo[]];

export function* prepararJefe(
  clave: ClaveMonstruo | ClaveArchimago, semilla: number,
): Generator<void, Float32Array | undefined> {
  const aviso = avisos.get(clave as ClaveMonstruo);
  if (aviso) {
    const muestras = yield* sintetizar({ largo: avisoMonstruoSegundos, nivel: 0.34, capas: aviso, sala: 0.016 }, semilla);
    for (let i = 0; i < muestras.length; i++) {
      if (i % 512 === 0) yield;
      muestras[i] *= 0.46 + 0.54 * (i / (muestras.length - 1)) ** 1.25;
    }
    yield* centrarAviso(muestras);
    return muestras;
  }
  const efecto = efectos.get(clave);
  if (efecto) return yield* sintetizar(efecto, semilla);
  const bucle = bucles.get(clave as ClaveMonstruo);
  if (bucle) return yield* cerrarBucle(yield* sintetizar(bucle, semilla));
}

function* centrarAviso(muestras: Float32Array): Generator<void> {
  let suma = 0;
  for (let i = 0; i < muestras.length; i++) {
    if (i % 512 === 0) yield;
    suma += muestras[i];
  }
  const ultimo = muestras.length - 1;
  for (let i = 1; i < ultimo; i++) {
    if (i % 512 === 0) yield;
    muestras[i] -= suma / ultimo * (1 - Math.cos(2 * Math.PI * i / ultimo));
  }
}

function* cerrarBucle(bruto: Float32Array): Generator<void, Float32Array> {
  const solape = Math.round(FRECUENCIA * 0.38);
  const muestras = new Float32Array(bruto.length - solape);
  let suma = 0;
  for (let i = 0; i < muestras.length; i++) {
    if (i % 512 === 0) yield;
    const cruce = Math.max(0, i - (muestras.length - solape)) / (solape - 1);
    const mezcla = cruce * cruce * (3 - 2 * cruce);
    muestras[i] = bruto[i + solape] * (1 - mezcla)
      + (mezcla ? bruto[i - (muestras.length - solape) + 1] * mezcla : 0);
    suma += muestras[i];
  }
  for (let i = 0; i < muestras.length; i++) {
    if (i % 512 === 0) yield;
    muestras[i] -= suma / muestras.length;
  }
  return muestras;
}
