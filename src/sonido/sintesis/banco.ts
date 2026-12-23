import type { ElementoHechizo } from '../../contratos';
import { azar, completar, FRECUENCIA, semillaDe, sintetizar, type Receta } from './dsp';
import { agua, aire, arcano, capa, fuego, golpes, roca } from './hechizos';
import { INTERFAZ_COLISEO, recetasColiseo } from './interfaz-coliseo';
import { prepararJefe, type ClaveArchimago, type ClaveMonstruo } from './jefes';

export const ELEMENTOS = ['fuego', 'agua', 'aire', 'tierra', 'neutro'] as const;
export const INTERFAZ = ['mover', 'aceptar', 'volver', 'equipar', 'error', 'inventario', 'entra', 'listo', 'todos', ...INTERFAZ_COLISEO] as const;
export const BUCLES = ['llamas', 'agua', 'remolino', 'viento', 'tornado', 'publico', 'rodar', 'girar'] as const;
export type Bucle = typeof BUCLES[number];
export type Golpe = 'impacto' | 'bloqueo' | 'acierto';
export type Clave = `lanzar:${string}` | `${Golpe}:${ElementoHechizo}`
  | `ui:${typeof INTERFAZ[number]}` | `bucle:${Bucle}` | `base:${ElementoHechizo}`
  | 'herida' | 'pulso' | 'egida' | 'egida-rota' | 'estructura-rota' | 'muerte' | 'reaparece'
  | 'peligro' | 'recarga' | 'rayo' | 'carga-rayo' | 'carga-lanza'
  | ClaveMonstruo | ClaveArchimago;

const firmas = {
  fuego: { voz: fuego, hz: 174 },
  agua: { voz: agua, hz: 306 },
  aire: { voz: aire, hz: 680 },
  tierra: { voz: roca, hz: 132 },
  neutro: { voz: arcano, hz: 455 },
};

const recetas = new Map<Clave, Receta>();
for (const elemento of ELEMENTOS) {
  const { voz, hz } = firmas[elemento];
  recetas.set(`base:${elemento}`, { largo: 0.28, nivel: 0.11, capas: [voz(0.2, hz, { fin: hz * 0.7 })] });
  recetas.set(`impacto:${elemento}`, {
    largo: 0.255, nivel: 0.088,
    capas: [voz(0.17, hz, { fin: hz * 0.62, caida: 3.2 }), roca(0.1, 106, { nivel: 0.25 })],
  });
  recetas.set(`bloqueo:${elemento}`, {
    largo: 0.31, nivel: 0.105,
    capas: [voz(0.21, hz * 0.83, { ataque: 0.003, caida: 3.3 }),
      arcano(0.165, 574, { inicio: 0.012, fin: 456, nivel: 0.52, caida: 3.7 })],
  });
  recetas.set(`acierto:${elemento}`, {
    largo: 0.32, nivel: 0.19,
    capas: [voz(0.21, hz * 0.82, { fin: hz * 0.61, nivel: 0.56 }),
      roca(0.115, 145, { nivel: 0.5 }),
      arcano(0.16, 548, { ataque: 0.004, nivel: 0.59, modos: [1, 1.99] }),
      arcano(0.16, 731, { inicio: 0.057, ataque: 0.011, nivel: 0.46, modos: [1, 2.01] })],
  });
}

function anotar(clave: Clave, largo: number, nivel: number, capas: Receta['capas'], sala = 0.16): void {
  recetas.set(clave, { largo, nivel, capas, sala });
}

anotar('herida', 0.34, 0.176, [
  roca(0.23, 145, { fin: 67, ataque: 0.004, caida: 1.8 }),
  capa(0.16, 235, { fin: 131, fm: 1.3, nivel: 0.56, caida: 2.9 }),
  fuego(0.13, 110, { ruido: 0.94, banda: 590, nivel: 0.55 }),
]);
anotar('pulso', 0.17, 0.073, [roca(0.113, 143, { fin: 86, ruido: 0.43, caida: 3.5 })]);
anotar('egida', 0.29, 0.132, [
  arcano(0.2, 376, { modos: [1, 1.47, 2.79, 3.93], caida: 3 }), roca(0.12, 118, { nivel: 0.52 }),
]);
anotar('egida-rota', 0.49, 0.162, [
  ...golpes([0, 0.023, 0.052, 0.097, 0.145], i =>
    arcano(0.245, 606 - i * 69, { nivel: 1 - i * 0.12, fin: 440 - i * 55, ruido: 0.31 })),
  roca(0.24, 105, { nivel: 0.65 }),
]);
anotar('estructura-rota', 0.51, 0.153, golpes([0, 0.048, 0.104, 0.183, 0.236], i =>
  roca(0.192, 154 - i * 14, { nivel: 1 - i * 0.12, fin: 106 - i * 9, ruido: 0.54, banda: 940 })));
anotar('muerte', 0.77, 0.187, [
  roca(0.39, 114, { fin: 56, nivel: 0.82, caida: 1.4 }),
  arcano(0.59, 310, { inicio: 0.044, fin: 174, modos: [1, 1.49, 2.01], caida: 1.1 }),
  capa(0.38, 156, { inicio: 0.15, ataque: 0.073, nivel: 0.55, fin: 97 }),
]);
anotar('reaparece', 0.63, 0.141, golpes([0, 0.083, 0.165], i =>
  arcano(0.36, [294, 392, 587][i], { ataque: 0.02, nivel: 0.73, caida: 1.7 })));
anotar('peligro', 0.4, 0.137, golpes([0, 0.093], i =>
  capa(0.216, 316 - i * 31, { fin: 275 - i * 30, fm: 1.18, ataque: 0.013, ruido: 0.13 })));
anotar('recarga', 0.074, 0.028, [roca(0.064, 195, { nivel: 0.5, caida: 4.1 })], 0);
anotar('rayo', 0.24, 0.104, [
  aire(0.15, 254, { ruido: 0.87, fm: 2.8, banda: 2500, ataque: 0.003 }),
  roca(0.15, 84, { inicio: 0.011, nivel: 0.4 }),
]);
anotar('carga-rayo', 0.48, 0.125, [
  aire(0.09, 318, { ruido: 0.82, nivel: 0.33, ataque: 0.005 }),
  aire(0.462, 164, { fin: 614, fm: 1.9, ruido: 0.47, ataque: 0.22, caida: 0.45, pulso: 27 }),
], 0.035);
anotar('carga-lanza', 0.69, 0.132, [
  fuego(0.11, 132, { ruido: 0.86, nivel: 0.33 }),
  fuego(0.659, 127, { fin: 422, fm: 1.2, ruido: 0.63, ataque: 0.31, caida: 0.3, bandaFin: 1840 }),
], 0.035);

anotar('ui:mover', 0.095, 0.064, [arcano(0.08, 438, { fin: 381, caida: 4 })], 0.02);
anotar('ui:aceptar', 0.24, 0.106, golpes([0, 0.058], i =>
  arcano(0.152, [392, 587][i], { nivel: 0.8, caida: 2.5 })), 0.055);
anotar('ui:volver', 0.21, 0.087, golpes([0, 0.049], i =>
  arcano(0.14, [412, 310][i], { nivel: 0.77, caida: 2.8 })), 0.035);
anotar('ui:equipar', 0.31, 0.106, [
  roca(0.115, 193, { nivel: 0.71, ruido: 0.43 }),
  arcano(0.216, 554, { inicio: 0.036, modos: [1, 1.51, 2.82], nivel: 0.71 }),
], 0.058);
anotar('ui:error', 0.19, 0.081, [
  capa(0.146, 256, { fin: 187, fm: 0.77, ruido: 0.17, caida: 2.4 }),
  roca(0.09, 144, { nivel: 0.53, caida: 3.5 }),
], 0.018);
anotar('ui:inventario', 0.23, 0.103, [
  aire(0.12, 245, { ruido: 0.91, banda: 1340, nivel: 0.72 }),
  arcano(0.136, 378, { inicio: 0.029, fin: 517, nivel: 0.66 }),
], 0.035);
// La sala: alguien llega (dos golpes en la puerta), un sello se enciende y todos encendidos.
anotar('ui:entra', 0.34, 0.1, golpes([0, 0.1], i =>
  roca(0.12, 150 + i * 40, { nivel: 0.8, ruido: 0.3, caida: 3 })), 0.06);
anotar('ui:listo', 0.42, 0.125, [
  roca(0.12, 140, { nivel: 0.8, ruido: 0.4 }),
  arcano(0.34, 440, { inicio: 0.04, fin: 660, modos: [1, 2.01], nivel: 0.8, ataque: 0.02 }),
], 0.12);
anotar('ui:todos', 0.72, 0.135, golpes([0, 0.09, 0.19], i =>
  arcano(0.5, [440, 554, 659][i], { nivel: 0.75, ataque: 0.015, caida: 1.8, modos: [1, 2.01, 3.02] })), 0.18);
for (const tipo of INTERFAZ_COLISEO) recetas.set(`ui:${tipo}`, recetasColiseo[tipo]);

const texturas = {
  llamas: { voz: fuego, hz: 126, ruido: 0.97, banda: 1050, pulso: 4.3 },
  agua: { voz: agua, hz: 165, ruido: 0.95, banda: 1000, pulso: 1.7 },
  remolino: { voz: agua, hz: 158, ruido: 0.92, banda: 790, pulso: 5.3 },
  viento: { voz: aire, hz: 404, ruido: 0.96, banda: 1560, pulso: 1.1 },
  tornado: { voz: aire, hz: 272, ruido: 0.95, banda: 1520, pulso: 7.3 },
  publico: { voz: roca, hz: 129, ruido: 0.97, banda: 470, pulso: 0.9 },
  rodar: { voz: roca, hz: 83, ruido: 0.8, banda: 480, pulso: 13 },
  girar: { voz: aire, hz: 392, ruido: 0.86, banda: 1370, pulso: 19 },
};

function* bucle(tipo: Bucle, semilla: number): Generator<void, Float32Array> {
  const { voz, hz, ruido, banda, pulso } = texturas[tipo];
  const aleatorio = azar(semilla);
  const largo = tipo === 'publico' ? 5.1 : 3.3;
  const capas = [
    voz(largo, hz, { ruido, banda, bandaFin: banda * 0.85, ataque: 0.18, pulso, caida: 0.13 }),
    voz(largo, hz * 0.83, {
      ruido: 1, banda: banda * 0.55, bandaFin: banda, ataque: 0.18, nivel: 0.5, pulso: pulso * 0.761, caida: 0.08,
    }),
  ];
  for (let inicio = 0.11; inicio < largo - 0.38; inicio += 0.12 + aleatorio() * 0.19) {
    const f = hz * (0.85 + aleatorio() * 0.55);
    capas.push(voz(0.17 + aleatorio() * 0.21, f, {
      inicio, fin: f * (tipo === 'remolino' || tipo === 'agua' ? 1.34 : 0.84),
      ruido: tipo === 'publico' ? 0.91 : ruido * 0.92, banda, ataque: 0.055, nivel: 0.18, caida: 1.2,
    }));
  }
  const bruto = yield* sintetizar({ largo, nivel: 0.095, capas, sala: 0.11 }, semilla);
  const solape = Math.round(FRECUENCIA * 0.39);
  const muestras = new Float32Array(bruto.length - solape);
  let suma = 0;
  for (let i = 0; i < muestras.length; i++) {
    if (i % 512 === 0) yield;
    const x = (i - (muestras.length - solape)) / solape;
    const mezcla = x > 0 ? x * x * (3 - 2 * x) : 0;
    const cruzada = mezcla > 0 ? bruto[i - (muestras.length - solape)] : 0;
    muestras[i] = bruto[i + solape] * (1 - mezcla) + cruzada * mezcla;
    suma += muestras[i];
  }
  const fundido = 192;
  const ultimo = muestras.length - 1;
  const ajuste = muestras[0] - muestras[ultimo];
  for (let i = 0; i <= fundido; i++) {
    const u = i / fundido;
    const correccion = ajuste * u * u * (3 - 2 * u);
    muestras[ultimo - fundido + i] += correccion;
    suma += correccion;
  }
  const media = suma / muestras.length;
  for (let i = 0; i < muestras.length; i++) {
    if (i % 512 === 0) yield;
    muestras[i] -= media;
  }
  return muestras;
}

export const CLAVES_COMUNES: Clave[] = [
  ...INTERFAZ.map((tipo): Clave => `ui:${tipo}`), ...[...recetas.keys()].filter(clave => !clave.startsWith('ui:')),
  ...BUCLES.map((tipo): Clave => `bucle:${tipo}`),
  'archimago:furia', 'archimago:muerte',
];

export function prepararComun(clave: Clave, semilla = semillaDe(clave)): Generator<void, Float32Array | undefined> | undefined {
  if (clave.startsWith('monstruo:') || clave.startsWith('archimago:')) {
    return prepararJefe(clave as ClaveMonstruo | ClaveArchimago, semilla);
  }
  if (clave.startsWith('bucle:')) return bucle(clave.slice(6) as Bucle, semilla);
  const receta = recetas.get(clave);
  return receta && sintetizar(receta, semilla);
}

export function sintetizarComun(clave: Clave, semilla = semillaDe(clave)): Float32Array | undefined {
  const trabajo = prepararComun(clave, semilla);
  return trabajo && completar(trabajo);
}
