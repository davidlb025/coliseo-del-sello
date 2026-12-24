import { crepitar, llamarada, rugido } from '../materia/fuego';
import { burbujas } from '../materia/agua';
import { rafaga, silbo } from '../materia/aire';
import { campanilla, campanillas, coro, nota } from '../materia/magia';
import { grava, mazazo, partir, retumbo, roca } from '../materia/tierra';
import { golpe, onda, soplo, tocar, type Toma } from '../taller';
import type { Conjuro } from './tipos';

/** Grito del ave: dos gargantas ásperas y mucho aire, no una nota limpia. */
function grito(t: Toma, t0: number, largo: number, nivel: number, hz: number, pan: number): void {
  const forma = onda(h => (h === 2 ? 1.2 : 1) / h ** 1.25, 7);
  const camino = [[0, hz * 0.72], [largo * 0.22, hz * 1.12], [largo * 0.55, hz], [largo, hz * 0.6]] as const;
  const env = [[0, 0], [largo * 0.18, 1], [largo * 0.5, 0.6], [largo, 0, 2]] as const;
  for (const k of [1, 1.013]) tocar(t, { onda: forma, t0, largo, hz: camino.map(([a, b]) => [a, b * k] as const), env, nivel: nivel * 0.36, pan, tiembla: { hz: 27, hondo: 0.035 } });
  soplo(t, { t0, largo, env, nivel: nivel * 1.1, color: 0, q: 7, ancho: 0.3, pan, hz: camino.map(([a, b]) => [a, b * 2] as const), agita: { hz: 38, volumen: 0.7, filtro: 0.08 } });
}

/** Un aletazo de fuego: el ala empuja el aire y las llamas la siguen. */
function aletazo(t: Toma, t0: number, nivel: number, lado: number): void {
  soplo(t, { t0, largo: 0.36, nivel, color: 1, filtro: 'bajo', q: 0.9, ancho: 0.7, pan: [[0, lado * 0.5], [0.36, -lado * 0.3]],
    env: [[0, 0], [0.11, 1, -1.5], [0.36, 0, 2.5]], hz: [[0, 180], [0.12, 950], [0.36, 200]], agita: { hz: 24, volumen: 0.35, filtro: 0.3 }, fuerza: 0.8 });
}

/** Chisporroteo húmedo de lo que se quema o se apaga. */
function sisear(t: Toma, s: { t0?: number; largo: number; nivel: number; hz?: number; pan?: number }): void {
  const hz = s.hz ?? 3000;
  soplo(t, { t0: s.t0, largo: s.largo, nivel: s.nivel, pan: s.pan, color: 0, q: 0.7, ancho: 0.7, env: [[0, 0], [0.012, 1], [s.largo * 0.3, 0.45, 2], [s.largo, 0, 2.5]],
    hz: [[0, hz], [s.largo, hz * 0.55]], agita: { hz: 36, volumen: 0.75, filtro: 0.25 } });
}

/** Batido de las alas en el dibujo (`edad * 15`): el bucle lleva el mismo compás. */
const ALETEO = 2 * Math.PI / 15;

export const FUEGO: Record<string, Conjuro> = {
  'rafaga-de-fuego': {
    lanzar: {
      largo: 1.1, db: -15, versiones: 3,
      // Cinco bolas en abanico: cinco llamaradas que se abren de un lado a otro en una décima.
      *hacer(t, v) {
        const { azar } = t;
        crepitar(t, { t0: 0, largo: 0.05, densidad: 160, nivel: 0.5, hz: [1400, 4200] });
        const lado = v % 2 ? -1 : 1;
        let t0 = 0.008;
        for (let i = 0; i < 5; i++) {
          llamarada(t, { t0, largo: 0.26 + i * 0.035, nivel: 0.95 - i * 0.07, brillo: azar.entre(1500, 2500) * (1 - i * 0.05), pan: lado * (i - 2) * 0.38, grave: i === 0 ? 0.95 : 0.4 });
          t0 += azar.entre(0.026, 0.048);
          yield;
        }
        rugido(t, { t0: 0.03, largo: 0.7, nivel: 0.75, env: [[0, 0], [0.1, 1], [0.7, 0, 2.6]], hz: [[0, 700], [0.7, 190]] });
        yield;
        crepitar(t, { t0: 0.08, largo: 0.85, densidad: [[0, 90], [0.3, 45], [0.85, 3]], nivel: 0.55 });
        campanillas(t, { t0: 0.07, grados: [[5, 8], [7, 5], [6, 9]][v % 3], cada: 0.07, nivel: 0.05, caida: 0.22 });
      },
    },
    impacto: {
      largo: 0.8, db: -16.5, versiones: 3,
      *hacer(t) {
        const { azar } = t;
        golpe(t, { hz: azar.entre(190, 235), fin: 88, caida: 0.045, nivel: 0.75, fuerza: 1.8, medio: 0.35 });
        llamarada(t, { largo: azar.entre(0.15, 0.2), nivel: 0.95, brillo: azar.entre(2600, 3400), grave: 0 });
        yield;
        // Lo que lo distingue del azote del Tornado: brasas que saltan y siguen crujiendo.
        crepitar(t, { t0: 0.008, largo: 0.72, densidad: [[0, 260], [0.12, 110], [0.72, 6]], nivel: 1.1, hz: [600, 3600] });
      },
    },
  },

  fenix: {
    lanzar: {
      largo: 1.9, db: -13.5,
      // Se prende, abre las alas de un golpe, grita y sale.
      *hacer(t) {
        llamarada(t, { largo: 0.5, nivel: 0.75, brillo: 1500, grave: 0.8 });
        aletazo(t, 0.02, 1.15, -1);
        aletazo(t, 0.02 + ALETEO, 0.85, 1);
        aletazo(t, 0.02 + ALETEO * 2, 0.5, -1);
        yield;
        rugido(t, { largo: 1.5, nivel: 0.95, env: [[0, 0], [0.22, 1], [0.6, 0.6], [1.5, 0, 2]], hz: [[0, 260], [0.25, 720], [1.5, 200]], aleteo: 8 });
        yield;
        grito(t, 0.16, 0.42, 0.42, nota(7), 0.15);
        grito(t, 0.66, 0.34, 0.16, nota(8), 0.5);
        yield;
        crepitar(t, { t0: 0.05, largo: 1.5, densidad: [[0, 80], [0.4, 60], [1.5, 4]], nivel: 0.5 });
        coro(t, { t0: 0.05, largo: 1.7, grados: [-5, -2, 0, 2], nivel: 0.085, env: [[0, 0], [0.4, 1], [0.8, 0.8], [1.7, 0, 2]] });
        yield;
        campanillas(t, { t0: 0.22, grados: [5, 7, 8, 10], cada: 0.09, nivel: 0.05, caida: 0.5 });
      },
    },
    impacto: {
      largo: 2.2, db: -11.5,
      // Explosión grande y, después, plumas encendidas que caen.
      *hacer(t) {
        golpe(t, { hz: 150, fin: 43, caida: 0.17, nivel: 1.15, fuerza: 2.4, baja: 0.045 });
        golpe(t, { t0: 0.005, hz: 260, fin: 105, caida: 0.07, nivel: 0.6, fuerza: 1.8 });
        soplo(t, { largo: 0.09, nivel: 0.8, color: 0, filtro: 'bajo', hz: [[0, 6500], [0.09, 900]], env: [[0, 0], [0.0012, 1], [0.09, 0, 4]], ancho: 0.4 });
        soplo(t, { largo: 0.5, nivel: 0.9, color: 1, q: 0.5, ancho: 0.8, hz: [[0, 2200], [0.5, 500]], env: [[0, 0], [0.004, 1], [0.5, 0, 4]], agita: { hz: 30, volumen: 0.5, filtro: 0.4 } });
        llamarada(t, { t0: 0.004, largo: 0.95, nivel: 1.25, brillo: 3300, grave: 0 });
        yield;
        llamarada(t, { t0: 0.12, largo: 0.6, nivel: 0.5, brillo: 1500, pan: -0.6, grave: 0.4 });
        llamarada(t, { t0: 0.21, largo: 0.6, nivel: 0.42, brillo: 1300, pan: 0.6, grave: 0.4 });
        yield;
        rugido(t, { largo: 1.6, nivel: 1.2, env: [[0, 0], [0.03, 1], [0.4, 0.5], [1.6, 0, 2.4]], hz: [[0, 1100], [1.6, 150]] });
        yield;
        crepitar(t, { t0: 0.03, largo: 1.7, densidad: [[0, 200], [0.3, 80], [1.7, 4]], nivel: 0.75, hz: [500, 3800] });
        campanillas(t, { t0: 0.3, grados: [11, 9, 8, 7, 5, 3], cada: 0.13, nivel: 0.075, caida: 0.5, ancho: 0.8 });
        coro(t, { t0: 0.02, largo: 1.5, grados: [-5, 0, 2], nivel: 0.07, env: [[0, 0], [0.06, 1], [1.5, 0, 2]] });
      },
    },
    bucle: {
      largo: ALETEO * 8, db: -20, compas: true,
      *hacer(t) {
        rugido(t, { nivel: 0.3, hz: 560, aleteo: 7, ancho: 0.8 });
        yield;
        for (let i = 0; i < 8; i++) aletazo(t, i * ALETEO, 1.5 * [1, 0.85, 0.95, 0.75, 0.7, 0.85, 1, 0.9][i], i % 2 ? 1 : -1);
        yield;
        crepitar(t, { densidad: 42, nivel: 0.5 });
        soplo(t, { nivel: 0.2, hz: 1500, q: 0.5, ancho: 1, agita: { hz: 8, volumen: 0.7, filtro: 0.5 } });
        coro(t, { grados: [0, 3], nivel: 0.045, vocal: 'o' });
      },
    },
  },

  'cortina-ignea': {
    lanzar: {
      largo: 1.4, db: -14.5,
      // El velo prende de un extremo al otro, como un telón que se corre.
      *hacer(t) {
        crepitar(t, { largo: 0.12, densidad: 130, nivel: 0.45 });
        for (let i = 0; i < 6; i++) {
          llamarada(t, { t0: 0.01 + i * 0.055, largo: 0.5, nivel: 0.55 + i * 0.05, brillo: 1500 + i * 130, pan: -0.95 + i * 0.38, grave: i ? 0.25 : 0.7 });
          if (i % 2) yield;
        }
        rugido(t, { t0: 0.05, largo: 1.3, nivel: 1.25, env: [[0, 0], [0.33, 1], [0.7, 0.6], [1.3, 0, 1.5]], hz: [[0, 260], [0.35, 900], [1.3, 380]], aleteo: 12, ancho: 1 });
        yield;
        crepitar(t, { t0: 0.2, largo: 1.1, densidad: [[0, 30], [0.3, 60], [1.1, 8]], nivel: 0.4 });
        coro(t, { t0: 0.05, largo: 1.2, grados: [-5, -3], nivel: 0.06, vocal: 'o', env: [[0, 0], [0.4, 1], [1.2, 0, 1.5]] });
      },
    },
    bucle: {
      largo: 2.9, db: -20,
      *hacer(t) {
        rugido(t, { nivel: 0.95, hz: 640, aleteo: 11, ancho: 1 });
        yield;
        soplo(t, { nivel: 0.4, hz: 1500, q: 0.5, ancho: 1, agita: { hz: 13, volumen: 0.7, filtro: 0.5 } });
        yield;
        crepitar(t, { densidad: 26, nivel: 0.5 });
      },
    },
    para: {
      largo: 0.7, db: -15.5, versiones: 2,
      // El fuego se traga el golpe: aspira y devuelve una llamarada.
      *hacer(t) {
        soplo(t, { largo: 0.13, nivel: 0.9, hz: [[0, 350], [0.12, 1700]], q: 0.8, env: [[0, 0], [0.11, 1, -1.5], [0.13, 0]] });
        golpe(t, { t0: 0.02, hz: 150, fin: 70, caida: 0.05, nivel: 0.5 });
        yield;
        llamarada(t, { t0: 0.1, largo: t.azar.entre(0.4, 0.5), nivel: 1, brillo: t.azar.entre(1900, 2700), grave: 0.6 });
        crepitar(t, { t0: 0.12, largo: 0.4, densidad: [[0, 120], [0.4, 5]], nivel: 0.5 });
      },
    },
    rompe: {
      largo: 1.3, db: -16,
      // Se queda sin aire: un último soplo, vapor y tizones.
      *hacer(t) {
        rugido(t, { largo: 0.6, nivel: 1, env: [[0, 0], [0.02, 1], [0.6, 0, 2]], hz: [[0, 800], [0.6, 130]], aleteo: 19 });
        sisear(t, { t0: 0.06, largo: 1.1, nivel: 0.42 });
        yield;
        crepitar(t, { t0: 0.05, largo: 1.1, densidad: [[0, 90], [1.1, 5]], nivel: 0.6, hz: [500, 2600] });
        campanillas(t, { t0: 0.1, grados: [5, 3, 0], cada: 0.12, nivel: 0.05 });
      },
    },
  },

  'anillo-de-brasas': {
    lanzar: {
      largo: 0.95, db: -16.5,
      // Las brasas corren en círculo por el suelo: el crepitar da la vuelta entera durante el aviso.
      *hacer(t) {
        golpe(t, { hz: 140, fin: 75, caida: 0.04, nivel: 0.4 });
        crepitar(t, { largo: 0.09, densidad: 140, nivel: 0.5 });
        for (let i = 0; i < 9; i++) crepitar(t, { t0: 0.02 + i * 0.048, largo: 0.09, densidad: 90 + i * 16, nivel: 0.42 + i * 0.03, ancho: 0.2 + Math.abs(Math.sin(i * 0.8)) * 0.8 });
        yield;
        soplo(t, { largo: 0.62, nivel: 0.95, hz: [[0, 420], [0.42, 1250], [0.62, 500]], q: 1.2, ancho: 0.4, env: [[0, 0], [0.05, 0.5], [0.42, 1, -1], [0.62, 0]],
          pan: [[0, -0.9], [0.1, 0], [0.2, 0.9], [0.3, 0], [0.4, -0.9], [0.5, 0]], agita: { hz: 22, volumen: 0.6, filtro: 0.4 } });
        campanillas(t, { t0: 0.04, grados: [3, 5, 6, 8], cada: 0.095, nivel: 0.05, caida: 0.2, ancho: 0.9 });
      },
    },
    brota: {
      largo: 0.95, db: -15,
      *hacer(t) {
        llamarada(t, { largo: 0.32, nivel: 0.8, brillo: 1500, grave: 0.9 });
        llamarada(t, { t0: 0.045, largo: 0.55, nivel: 0.85, brillo: 2600, grave: 0 });
        yield;
        rugido(t, { largo: 0.9, nivel: 0.8, env: [[0, 0], [0.09, 1], [0.9, 0, 2]], hz: [[0, 350], [0.1, 850], [0.9, 260]] });
        crepitar(t, { t0: 0.03, largo: 0.8, densidad: [[0, 110], [0.8, 12]], nivel: 0.5 });
      },
    },
    impacto: {
      largo: 0.65, db: -16,
      // Cruzar el borde: chamusca más que golpea.
      *hacer(t) {
        golpe(t, { hz: 190, fin: 95, caida: 0.03, nivel: 0.45 });
        sisear(t, { largo: 0.55, nivel: 0.6, hz: 2300 });
        yield;
        llamarada(t, { t0: 0.01, largo: 0.24, nivel: 0.75, brillo: 2100, grave: 0 });
        crepitar(t, { largo: 0.4, densidad: [[0, 180], [0.4, 8]], nivel: 0.5, hz: [1100, 4200] });
      },
    },
    bucle: {
      largo: 2.7, db: -21.5, mono: true,
      *hacer(t) {
        crepitar(t, { densidad: 64, nivel: 0.75, hz: [500, 3600] });
        yield;
        rugido(t, { nivel: 0.55, hz: 430, aleteo: 15 });
      },
    },
    final: {
      largo: 1, db: -21,
      *hacer(t) {
        crepitar(t, { largo: 0.95, densidad: [[0, 85], [0.3, 30], [0.95, 3]], nivel: 0.8, hz: [500, 2800] });
        yield;
        sisear(t, { largo: 0.6, nivel: 0.2, hz: 1700 });
      },
    },
  },

  'fuego-fatuo': {
    lanzar: {
      largo: 1.3, db: -16,
      // Un fantasma de llama que se separa de ti: soplo hueco y dos voces que se alejan.
      *hacer(t) {
        llamarada(t, { largo: 0.3, nivel: 0.55, brillo: 1300, grave: 0.6 });
        silbo(t, { t0: 0.02, largo: 1.1, nivel: 0.55, q: 9, env: [[0, 0], [0.2, 1], [1.1, 0, 1.5]], hz: [[0, nota(0)], [0.3, nota(3)], [1.1, nota(1)]], pan: [[0, -0.5], [1.1, 0.6]] });
        yield;
        coro(t, { t0: 0.03, largo: 1.2, grados: [0, 3, 5], nivel: 0.13, vocal: 'u', env: [[0, 0], [0.22, 1], [1.2, 0, 1.6]] });
        yield;
        rugido(t, { t0: 0.02, largo: 0.9, nivel: 0.6, env: [[0, 0], [0.1, 1], [0.9, 0, 2]], hz: [[0, 380], [0.9, 240]], aleteo: 21 });
        crepitar(t, { t0: 0.05, largo: 0.8, densidad: [[0, 35], [0.8, 4]], nivel: 0.3 });
        campanillas(t, { t0: 0.1, grados: [8, 7, 10], cada: 0.16, nivel: 0.045, caida: 0.35 });
      },
    },
    bucle: {
      largo: 2.3, db: -22, mono: true,
      *hacer(t) {
        rugido(t, { nivel: 0.7, hz: 460, aleteo: 18 });
        yield;
        silbo(t, { nivel: 0.22, q: 9, hz: [[0, nota(1)], [0.8, nota(3)], [1.6, nota(0)], [2.3, nota(1)], [2.8, nota(1)]] });
        coro(t, { grados: [0, 3], nivel: 0.07, vocal: 'u' });
      },
    },
    para: {
      largo: 0.6, db: -16,
      *hacer(t) {
        golpe(t, { hz: 165, fin: 80, caida: 0.045, nivel: 0.6 });
        soplo(t, { largo: 0.3, nivel: 1, hz: [[0, 1700], [0.3, 350]], q: 0.7, env: [[0, 0], [0.008, 1], [0.3, 0, 3]], agita: { hz: 30, volumen: 0.5, filtro: 0.4 } });
        yield;
        crepitar(t, { t0: 0.01, largo: 0.4, densidad: [[0, 90], [0.4, 6]], nivel: 0.45 });
      },
    },
    rompe: {
      largo: 0.95, db: -17.5,
      // Una vela que alguien apaga.
      *hacer(t) {
        soplo(t, { largo: 0.24, nivel: 0.9, hz: [[0, 900], [0.05, 1500], [0.24, 300]], q: 0.9, env: [[0, 0], [0.03, 1], [0.24, 0, 2.5]] });
        silbo(t, { t0: 0.04, largo: 0.8, nivel: 0.5, q: 9, env: [[0, 0], [0.05, 1], [0.8, 0, 2]], hz: [[0, nota(4)], [0.8, nota(-2)]] });
        yield;
        coro(t, { largo: 0.9, grados: [3, 0], nivel: 0.1, vocal: 'u', env: [[0, 0], [0.04, 1], [0.9, 0, 2]] });
        campanillas(t, { t0: 0.05, grados: [7, 5, 3], cada: 0.1, nivel: 0.05, caida: 0.3 });
      },
    },
  },

  'lanza-solar': {
    carga: {
      largo: 0.65, db: -16.5,
      // Un sol que se enciende en la punta: el aire entra, el coro se abre y el metal empieza a cantar.
      *hacer(t) {
        soplo(t, { largo: 0.65, nivel: 0.8, hz: [[0, 260], [0.62, 1900]], q: 0.9, ancho: 0.9, env: [[0, 0], [0.02, 0.15], [0.62, 1, -2.4], [0.65, 0.5]], agita: { hz: 19, volumen: 0.5, filtro: 0.4 } });
        coro(t, { largo: 0.65, grados: [0, 3, 5, 8], nivel: 0.13, env: [[0, 0], [0.62, 1, -1.8], [0.65, 0.5]] });
        yield;
        campanillas(t, { t0: 0.03, grados: [0, 3, 5, 8, 10], cada: 0.115, nivel: 0.075, caida: 0.35 });
        crepitar(t, { largo: 0.64, densidad: [[0, 15], [0.64, 120]], nivel: 0.35 });
        retumbo(t, { largo: 0.65, nivel: 0.5, env: [[0, 0], [0.03, 0.2], [0.62, 1, -2], [0.65, 0.5]], hz: [[0, 90], [0.65, 190]] });
      },
    },
    lanzar: {
      largo: 1.6, db: -12.5,
      // Una jabalina de sol: arranque seco, estela que se va recta y un acorde que queda brillando.
      *hacer(t) {
        golpe(t, { hz: 230, fin: 60, caida: 0.08, nivel: 0.9, fuerza: 2.2 });
        soplo(t, { largo: 0.07, nivel: 1.3, color: 0, filtro: 'bajo', hz: [[0, 6200], [0.07, 900]], env: [[0, 0], [0.001, 1], [0.07, 0, 4]] });
        yield;
        rafaga(t, { t0: 0.005, largo: 0.75, nivel: 1.35, hz: 1250, de: 0, a: 0.25, cima: 0.08, q: 0.8 });
        rugido(t, { largo: 0.8, nivel: 0.8, env: [[0, 0], [0.015, 1], [0.8, 0, 3]], hz: [[0, 1300], [0.8, 180]], aleteo: 16 });
        yield;
        for (const [g, k] of [[0, 1], [3, 0.85], [5, 0.7], [8, 0.45]] as const) campanilla(t, 0.004, g, 0.17 * k, 0.75, (g - 4) * 0.12);
        coro(t, { largo: 1.4, grados: [0, 3, 5], nivel: 0.07, env: [[0, 0], [0.02, 1], [1.4, 0, 2]] });
      },
    },
    impacto: {
      largo: 1.5, db: -12.5,
      // Atraviesa y estalla en rayos.
      *hacer(t) {
        partir(t, { nivel: 0.8, hz: 420, esquirlas: 25 });
        golpe(t, { hz: 200, fin: 50, caida: 0.11, nivel: 0.9, fuerza: 2.4 });
        yield;
        llamarada(t, { t0: 0.012, largo: 0.6, nivel: 0.95, brillo: 3800, grave: 0 });
        crepitar(t, { t0: 0.03, largo: 0.9, densidad: [[0, 150], [0.2, 50], [0.9, 4]], nivel: 0.5 });
        yield;
        campanillas(t, { t0: 0.02, grados: [13, 10, 8, 5], cada: 0.05, nivel: 0.12, caida: 0.6, ancho: 0.8 });
        retumbo(t, { largo: 1.1, nivel: 0.55, env: [[0, 0], [0.02, 1], [1.1, 0, 2]], hz: [[0, 260], [1.1, 90]] });
      },
    },
  },

  'marca-de-combustion': {
    lanzar: {
      largo: 0.85, db: -16,
      // Hierro al rojo: chasquido, siseo y un sello grave que vuela.
      *hacer(t) {
        roca(t, { hz: 620, nivel: 0.5, cuerpo: 1.6 });
        llamarada(t, { t0: 0.006, largo: 0.3, nivel: 0.75, brillo: 1700, grave: 0.7 });
        yield;
        sisear(t, { t0: 0.01, largo: 0.7, nivel: 0.55, hz: 3500 });
        campanilla(t, 0.02, -5, 0.24, 0.4);
        campanilla(t, 0.05, -2, 0.16, 0.35, 0.4);
        crepitar(t, { t0: 0.05, largo: 0.5, densidad: [[0, 60], [0.5, 5]], nivel: 0.35 });
      },
    },
    impacto: {
      largo: 1.25, db: -15,
      // El hierro se apoya y no se levanta.
      *hacer(t) {
        golpe(t, { hz: 150, fin: 62, caida: 0.06, nivel: 0.9, fuerza: 2, medio: 0.4 });
        roca(t, { hz: 240, nivel: 0.5, roce: 0.004 });
        yield;
        sisear(t, { t0: 0.02, largo: 1.1, nivel: 0.85, hz: 4000 });
        crepitar(t, { t0: 0.03, largo: 1.1, densidad: [[0, 80], [1.1, 14]], nivel: 0.4, hz: [900, 3600] });
        yield;
        campanilla(t, 0.012, -7, 0.32, 0.65);
        campanilla(t, 0.012, -5, 0.2, 0.5);
      },
    },
  },

  'lluvia-de-ascuas': {
    lanzar: {
      largo: 1.05, db: -15.5,
      // Las ascuas se juntan arriba y, en el último tramo del aviso, se desploman silbando.
      *hacer(t) {
        llamarada(t, { largo: 0.25, nivel: 0.45, brillo: 1500, grave: 0.6 });
        crepitar(t, { largo: 0.6, densidad: [[0, 60], [0.35, 90], [0.6, 30]], nivel: 0.45, hz: [1300, 4600], ancho: 1 });
        yield;
        for (let i = 0; i < 5; i++) {
          const t0 = 0.26 + i * 0.035;
          soplo(t, { t0, largo: 0.36, nivel: 0.5, q: 3, color: 1, pan: [0, -0.8, 0.7, -0.4, 0.9][i], ancho: 0.3, env: [[0, 0], [0.3, 1, -1.5], [0.36, 0]],
            hz: [[0, 2100 + i * 170], [0.36, 620 + i * 60]], agita: { hz: 15, volumen: 0.4, filtro: 0.1 } });
        }
        yield;
        retumbo(t, { t0: 0.1, largo: 0.65, nivel: 0.5, env: [[0, 0], [0.5, 1, -1], [0.65, 0]], hz: [[0, 110], [0.65, 210]] });
        campanillas(t, { t0: 0.02, grados: [10, 12, 9, 11, 8], cada: 0.075, nivel: 0.045, caida: 0.22, ancho: 0.9 });
      },
    },
    impacto: {
      largo: 1.3, db: -13.5,
      // Cinco golpes en una décima: el del centro y los cuatro de alrededor.
      *hacer(t) {
        const { azar } = t;
        for (let i = 0; i < 5; i++) {
          const t0 = i ? 0.02 + i * 0.032 + azar.entre(0, 0.012) : 0;
          golpe(t, { t0, hz: azar.entre(150, 200), fin: 62, caida: i ? 0.045 : 0.09, nivel: i ? 0.5 : 0.85, fuerza: 2, medio: 0.5 });
          llamarada(t, { t0, largo: azar.entre(0.24, 0.4), nivel: i ? 0.6 : 0.8, brillo: azar.entre(1900, 3300), grave: 0 });
          yield;
        }
        crepitar(t, { t0: 0.03, largo: 1.2, densidad: [[0, 190], [0.25, 80], [1.2, 5]], nivel: 0.65, hz: [500, 3600] });
        grava(t, { t0: 0.06, largo: 0.6, densidad: [[0, 40], [0.6, 4]], nivel: 0.2 });
      },
    },
  },

  'semilla-volcanica': {
    lanzar: {
      largo: 0.95, db: -16,
      // Algo pesado y caliente que se entierra.
      *hacer(t) {
        roca(t, { hz: 260, nivel: 0.65, roce: 0.004 });
        golpe(t, { t0: 0.004, hz: 125, fin: 58, caida: 0.07, nivel: 0.75, medio: 0.5 });
        yield;
        grava(t, { t0: 0.03, largo: 0.45, densidad: [[0, 75], [0.45, 6]], nivel: 0.35, hz: [350, 1300] });
        burbujas(t, { t0: 0.12, largo: 0.65, densidad: [[0, 14], [0.65, 24]], hz: [110, 300], nivel: 0.65, sube: 0.12, ancho: 0.3 });
        yield;
        rugido(t, { t0: 0.08, largo: 0.8, nivel: 0.55, env: [[0, 0], [0.25, 1], [0.8, 0, 1.5]], hz: 260, aleteo: 7 });
        campanilla(t, 0.02, -5, 0.13, 0.4);
      },
    },
    brota: {
      largo: 0.7, db: -20,
      // Se arma: la corteza se raja y queda latiendo.
      *hacer(t) {
        partir(t, { nivel: 0.55, hz: 520, esquirlas: 14 });
        golpe(t, { t0: 0.09, hz: 85, fin: 52, caida: 0.07, nivel: 0.6, ataque: 0.012 });
        golpe(t, { t0: 0.24, hz: 80, fin: 50, caida: 0.08, nivel: 0.45, ataque: 0.012 });
        yield;
        crepitar(t, { t0: 0.02, largo: 0.4, densidad: [[0, 50], [0.4, 5]], nivel: 0.4 });
        campanilla(t, 0.02, 3, 0.1, 0.3);
      },
    },
    impacto: {
      largo: 2.1, db: -11,
      // Erupción: la tierra revienta, sube la columna y llueven pegotes.
      *hacer(t) {
        const { azar } = t;
        mazazo(t, { nivel: 1.1, hz: 42, caida: 0.18, piedra: 150 });
        partir(t, { t0: 0.004, nivel: 0.7, hz: 300, esquirlas: 40 });
        yield;
        rugido(t, { t0: 0.015, largo: 1.5, nivel: 1.5, env: [[0, 0], [0.1, 1], [0.5, 0.7], [1.5, 0, 2]], hz: [[0, 350], [0.14, 1500], [1.5, 190]], aleteo: 14, ancho: 0.8 });
        yield;
        for (let i = 0; i < 9; i++) {
          const t0 = 0.55 + i * 0.1 + azar.entre(0, 0.08);
          golpe(t, { t0, hz: azar.entre(150, 240), fin: 80, caida: 0.03, nivel: 0.4 * 0.88 ** i, ataque: 0.006 });
          burbujas(t, { t0, largo: 0.04, densidad: 90, hz: [140, 420], nivel: 0.5 * 0.88 ** i });
        }
        yield;
        crepitar(t, { t0: 0.04, largo: 1.8, densidad: [[0, 170], [0.5, 70], [1.8, 5]], nivel: 0.55, hz: [450, 3000] });
        grava(t, { t0: 0.1, largo: 1.3, densidad: [[0, 70], [1.3, 5]], nivel: 0.3, hz: [350, 1500] });
        coro(t, { largo: 1.5, grados: [-10, -7], nivel: 0.08, vocal: 'o', env: [[0, 0], [0.1, 1], [1.5, 0, 2]] });
      },
    },
    bucle: {
      largo: 2.4, db: -24, mono: true,
      // Dos latidos y el burbujear de la lava. Muy bajo: avisa a quien se acerque.
      *hacer(t) {
        for (const t0 of [0.1, 1.3]) {
          golpe(t, { t0, hz: 105, fin: 62, caida: 0.07, nivel: 0.55, ataque: 0.014, medio: 0.5 });
          golpe(t, { t0: t0 + 0.22, hz: 95, fin: 58, caida: 0.08, nivel: 0.38, ataque: 0.014, medio: 0.5 });
        }
        yield;
        burbujas(t, { densidad: 9, hz: [120, 380], nivel: 0.5, sube: 0.12 });
        rugido(t, { nivel: 0.3, hz: 300, aleteo: 5 });
        crepitar(t, { densidad: 9, nivel: 0.3 });
      },
    },
  },

  'carrera-de-ascuas': {
    lanzar: {
      largo: 1.05, db: -15.5,
      // Prende bajo los pies y sale corriendo: el fuego te sigue.
      *hacer(t) {
        golpe(t, { hz: 150, fin: 66, caida: 0.05, nivel: 0.75 });
        llamarada(t, { largo: 0.22, nivel: 0.7, brillo: 2300, grave: 0 });
        yield;
        rafaga(t, { t0: 0.02, largo: 0.5, nivel: 1.1, hz: 820, de: -0.8, a: 0.8, cima: 0.55, q: 0.8 });
        rugido(t, { t0: 0.02, largo: 0.75, nivel: 1.05, env: [[0, 0], [0.28, 1], [0.75, 0, 2]], hz: [[0, 330], [0.3, 1150], [0.75, 260]], aleteo: 27 });
        yield;
        crepitar(t, { t0: 0.1, largo: 0.9, densidad: [[0, 40], [0.25, 110], [0.9, 8]], nivel: 0.5 });
        campanillas(t, { t0: 0.03, grados: [3, 5, 8], cada: 0.06, nivel: 0.04, caida: 0.2 });
      },
    },
    impacto: {
      largo: 0.5, db: -17.5,
      // Atravesar la estela: prende un instante y te quedas humeando.
      *hacer(t) {
        golpe(t, { hz: 135, fin: 75, caida: 0.045, nivel: 0.55, ataque: 0.01 });
        llamarada(t, { t0: 0.02, largo: 0.2, nivel: 0.9, brillo: 1400, grave: 0 });
        yield;
        crepitar(t, { t0: 0.05, largo: 0.4, densidad: [[0, 45], [0.4, 14]], nivel: 1, hz: [500, 1900] });
        rugido(t, { t0: 0.02, largo: 0.45, nivel: 0.6, env: [[0, 0], [0.09, 1], [0.45, 0, 1.6]], hz: [[0, 300], [0.09, 800], [0.45, 200]], aleteo: 24 });
      },
    },
    bucle: {
      largo: 1.7, db: -22, mono: true,
      *hacer(t) {
        crepitar(t, { densidad: 48, nivel: 0.6, hz: [600, 3000] });
        yield;
        rugido(t, { nivel: 0.75, hz: 760, aleteo: 23 });
      },
    },
    final: {
      largo: 0.8, db: -22.5,
      *hacer(t) {
        crepitar(t, { largo: 0.75, densidad: [[0, 60], [0.75, 4]], nivel: 0.8, hz: [600, 2400] });
        yield;
        rugido(t, { largo: 0.45, nivel: 0.5, env: [[0, 0], [0.02, 1], [0.45, 0, 2]], hz: [[0, 600], [0.45, 180]] });
      },
    },
  },

  'retroceso-igneo': {
    lanzar: {
      largo: 1, db: -14.5,
      // Un cañonazo hacia delante y tú que sales hacia atrás.
      *hacer(t) {
        golpe(t, { hz: 210, fin: 52, caida: 0.1, nivel: 1, fuerza: 2.4, medio: 0.45 });
        soplo(t, { largo: 0.1, nivel: 1.1, color: 0, filtro: 'bajo', hz: [[0, 5200], [0.1, 500]], env: [[0, 0], [0.0012, 1], [0.1, 0, 4]] });
        yield;
        llamarada(t, { t0: 0.005, largo: 0.4, nivel: 1, brillo: 2700, grave: 0 });
        soplo(t, { t0: 0.06, largo: 0.6, nivel: 0.85, hz: [[0, 1300], [0.6, 260]], q: 1, ancho: 0.9, env: [[0, 0], [0.09, 1], [0.6, 0, 2]] });
        yield;
        crepitar(t, { t0: 0.04, largo: 0.8, densidad: [[0, 90], [0.8, 4]], nivel: 0.45 });
        campanillas(t, { t0: 0.06, grados: [5, 3], cada: 0.08, nivel: 0.05, caida: 0.25 });
      },
    },
  },
};
