import { burbujas, hielo, masa, salpicar } from '../materia/agua';
import { rafaga } from '../materia/aire';
import { anicos, campanilla, campanillas, coro, cristal, nota } from '../materia/magia';
import { arrastrar } from '../materia/tierra';
import { golpe, onda, resonar, soplo, sucesos, tocar, type Curva, type Toma } from '../taller';
import type { Conjuro } from './tipos';

const GOMA = onda(h => 1 / h ** 2.2, 5);

/** Una burbuja grande que se estira o se encoge: la membrana canta mientras cambia de tamaño. */
function globo(t: Toma, g: { t0?: number; largo?: number; hz: Curva; env?: Curva; nivel: number; pan?: number; tiembla?: number }): void {
  tocar(t, { onda: GOMA, t0: g.t0, largo: g.largo, hz: g.hz, env: g.env, nivel: g.nivel, pan: g.pan, tiembla: { hz: g.tiembla ?? 9, hondo: 0.05 } });
}

/** Una burbuja grande que revienta: chasquido de membrana y tono que se escapa hacia arriba. */
function reventar(t: Toma, t0: number, nivel: number, hz = 300): void {
  soplo(t, { t0, largo: 0.035, nivel: nivel * 1.3, color: 0, filtro: 'bajo', hz: [[0, 5000], [0.035, 900]], env: [[0, 0], [0.0008, 1], [0.035, 0, 4]] });
  globo(t, { t0, largo: 0.09, nivel: nivel * 0.8, hz: [[0, hz], [0.09, hz * 2.6]], env: [[0, 0], [0.004, 1], [0.09, 0, 3]] });
}

export const AGUA: Record<string, Conjuro> = {
  'ola-rasante': {
    lanzar: {
      largo: 1.9, db: -14,
      // El agua se recoge, se levanta y rompe hacia delante.
      *hacer(t) {
        golpe(t, { hz: 120, fin: 58, caida: 0.09, nivel: 0.6, ataque: 0.008 });
        masa(t, { largo: 1.6, nivel: 1.5, env: [[0, 0], [0.03, 0.5], [0.24, 1], [0.55, 0.7], [1.6, 0, 2]], hz: [[0, 190], [0.26, 950], [0.7, 520], [1.6, 160]] });
        yield;
        salpicar(t, { t0: 0.004, largo: 0.3, nivel: 0.42 });
        salpicar(t, { t0: 0.2, largo: 1, nivel: 0.62, fina: 1.3 });
        yield;
        burbujas(t, { largo: 0.4, densidad: [[0, 120], [0.4, 40]], hz: [170, 620], nivel: 0.42 });
        burbujas(t, { t0: 0.2, largo: 1.3, densidad: [[0, 190], [0.5, 90], [1.3, 6]], hz: [600, 2200], nivel: 0.3, sube: 0.04 });
        yield;
        coro(t, { t0: 0.02, largo: 1.4, grados: [-5, -3, 0], nivel: 0.06, vocal: 'u', env: [[0, 0], [0.3, 1], [1.4, 0, 2]] });
        campanillas(t, { t0: 0.24, grados: [5, 7, 9], cada: 0.1, nivel: 0.04, caida: 0.4 });
      },
    },
    impacto: {
      largo: 1.5, db: -13,
      // Una pared de agua que te cae encima: masa, salpicón y chorreo.
      *hacer(t) {
        golpe(t, { hz: 175, fin: 60, caida: 0.1, nivel: 0.75, fuerza: 1.8, ataque: 0.004 });
        salpicar(t, { largo: 0.5, nivel: 0.95 });
        salpicar(t, { t0: 0.07, largo: 0.7, nivel: 0.5, pan: 0.5 });
        yield;
        masa(t, { t0: 0.01, largo: 0.8, nivel: 1.2, env: [[0, 0], [0.03, 1], [0.8, 0, 2.6]], hz: [[0, 1100], [0.8, 180]] });
        yield;
        burbujas(t, { t0: 0.02, largo: 0.45, densidad: [[0, 240], [0.45, 30]], hz: [190, 700], nivel: 0.42 });
        // Lo último son gotas pequeñas, no burbujas sueltas que hagan gracia.
        burbujas(t, { t0: 0.12, largo: 1.2, densidad: [[0, 150], [0.4, 80], [1.2, 12]], hz: [650, 2300], nivel: 0.32, sube: 0.04 });
      },
    },
    bucle: {
      largo: 3.2, db: -19,
      *hacer(t) {
        masa(t, { nivel: 1.3, hz: 520 });
        yield;
        soplo(t, { nivel: 0.55, hz: 1700, q: 0.6, color: 1, ancho: 1, agita: { hz: 9, volumen: 0.6, filtro: 0.5 } });
        yield;
        burbujas(t, { densidad: 130, hz: [300, 1900], nivel: 0.34 });
      },
    },
    final: {
      largo: 1.7, db: -20,
      // La espuma se retira por la arena.
      *hacer(t) {
        soplo(t, { largo: 1.5, nivel: 0.8, color: 1, q: 0.6, ancho: 1, env: [[0, 0], [0.12, 1], [1.5, 0, 2]], hz: [[0, 1100], [0.4, 1600], [1.5, 750]], agita: { hz: 16, volumen: 0.6, filtro: 0.3 } });
        masa(t, { largo: 0.7, nivel: 0.8, env: [[0, 0], [0.05, 1], [0.7, 0, 2]], hz: [[0, 480], [0.7, 150]] });
        yield;
        burbujas(t, { largo: 1.6, densidad: [[0, 110], [1.6, 8]], hz: [700, 2600], nivel: 0.35 });
      },
    },
  },

  granizo: {
    lanzar: {
      largo: 1.3, db: -16, versiones: 3,
      // Seis esquirlas, una cada 0,12 s como en el juego: hielo que se arranca, silba y sale.
      *hacer(t, v) {
        const { azar } = t;
        const tonos = [[1, 1.26, 0.9, 1.4, 1.12, 1.55], [1.2, 0.95, 1.5, 1.08, 1.33, 0.86], [0.9, 1.35, 1.1, 1.6, 1.25, 1.02]][v % 3];
        for (let i = 0; i < 6; i++) {
          const t0 = i * 0.12 + (i ? azar.signo() * 0.005 : 0);
          const pan = (i % 2 ? 0.55 : -0.55) * azar.entre(0.5, 1);
          const hz = 880 * tonos[i];
          hielo(t, { t0, hz, nivel: 0.8, pan, crudo: 0.7 });
          resonar(t, { t0: t0 + 0.002, hz: hz * 0.31, modos: [[1, 1, 0.009], [1.7, 0.7, 0.007], [2.6, 0.5, 0.005]], nivel: 0.45, pan, roce: 0.003 });
          rafaga(t, { t0: t0 + 0.006, largo: 0.2, nivel: 0.62, hz: 1500 * azar.entre(0.85, 1.15), de: pan * 0.4, a: pan * 1.6, cima: 0.22, q: 1.6 });
          if (i % 2 === 0) campanilla(t, t0 + 0.01, [5, 7, 8, 9, 10][Math.floor(azar.uno() * 5)], 0.09, 0.3, -pan);
        }
        yield;
        // Escarcha que cruje por debajo.
        sucesos(t, 0, 0.75, [[0, 75], [0.75, 20]], t0 => hielo(t, { t0, hz: azar.hz(1300, 3600), nivel: 0.1 * azar.uno(), pan: azar.signo(), caida: 0.012, crudo: 1 }));
        soplo(t, { largo: 0.95, nivel: 0.13, color: 0, hz: 3800, q: 0.7, ancho: 1, env: [[0, 0], [0.05, 1], [0.65, 0.7], [0.95, 0]], agita: { hz: 21, volumen: 0.8, filtro: 0.3 } });
      },
    },
    impacto: {
      largo: 0.9, db: -17, versiones: 3,
      // Una esquirla que revienta en trocitos.
      *hacer(t) {
        const { azar } = t;
        const hz = azar.entre(700, 1000);
        hielo(t, { t0: 0, hz, nivel: 0.8, crudo: 0.9, caida: 0.045 });
        golpe(t, { hz: 330, fin: 170, caida: 0.022, nivel: 0.6, fuerza: 0.8 });
        yield;
        sucesos(t, 0.012, 0.42, [[0, 95], [0.1, 45], [0.42, 6]], (t0, u) =>
          hielo(t, { t0, hz: azar.hz(950, 3000), nivel: 0.42 * (1 - u * 0.7) * azar.entre(0.2, 1), pan: azar.signo(), caida: azar.entre(0.012, 0.045), crudo: 0.4 }));
      },
    },
  },

  'cupula-de-agua': {
    lanzar: {
      largo: 1.4, db: -14.5,
      // Una burbuja enorme se hincha a tu alrededor y se cierra por encima.
      *hacer(t) {
        golpe(t, { hz: 115, fin: 60, caida: 0.06, nivel: 0.55 });
        globo(t, { largo: 0.6, nivel: 0.42, hz: [[0, 110], [0.45, 300], [0.6, 260]], env: [[0, 0], [0.05, 0.6], [0.4, 1], [0.6, 0, 1.5]] });
        yield;
        masa(t, { largo: 1.2, nivel: 1.5, env: [[0, 0], [0.04, 0.5], [0.4, 1], [1.2, 0, 1.6]], hz: [[0, 220], [0.42, 1000], [1.2, 260]], pan: [[0, -0.6], [0.4, 0.6], [1.2, 0]] });
        yield;
        burbujas(t, { largo: 1.1, densidad: [[0, 90], [0.4, 120], [1.1, 8]], hz: [220, 1100], nivel: 0.4 });
        burbujas(t, { t0: 0.42, largo: 0.05, densidad: 90, hz: [130, 220], nivel: 0.8 });
        coro(t, { t0: 0.1, largo: 1.2, grados: [-5, -2, 0], nivel: 0.09, vocal: 'u', env: [[0, 0], [0.4, 1], [1.2, 0, 1.5]] });
      },
    },
    bucle: {
      largo: 3, db: -23,
      // Dentro de una pecera.
      *hacer(t) {
        masa(t, { nivel: 1.2, hz: 330 });
        yield;
        burbujas(t, { densidad: 26, hz: [230, 900], nivel: 0.45, canto: 1.6 });
        coro(t, { grados: [-5, -2], nivel: 0.05, vocal: 'u' });
      },
    },
    para: {
      largo: 0.75, db: -15.5, versiones: 2,
      // El golpe se hunde en la membrana.
      *hacer(t) {
        const hz = t.azar.entre(150, 190);
        globo(t, { largo: 0.32, nivel: 0.6, hz: [[0, hz * 1.7], [0.1, hz], [0.32, hz * 1.25]], env: [[0, 0], [0.006, 1], [0.32, 0, 2]], tiembla: 17 });
        golpe(t, { hz: 140, fin: 70, caida: 0.05, nivel: 0.55 });
        yield;
        salpicar(t, { largo: 0.35, nivel: 0.55, fina: 0.5 });
        burbujas(t, { t0: 0.03, largo: 0.5, densidad: [[0, 130], [0.5, 10]], hz: [260, 1200], nivel: 0.4 });
      },
    },
    rompe: {
      largo: 1.3, db: -14.5,
      *hacer(t) {
        reventar(t, 0, 0.9, 170);
        golpe(t, { t0: 0.09, hz: 130, fin: 62, caida: 0.07, nivel: 0.6 });
        salpicar(t, { t0: 0.02, largo: 0.35, nivel: 0.6 });
        yield;
        salpicar(t, { t0: 0.12, largo: 0.9, nivel: 0.8 });
        masa(t, { t0: 0.08, largo: 0.7, nivel: 1.1, env: [[0, 0], [0.05, 1], [0.7, 0, 2]], hz: [[0, 900], [0.7, 180]] });
        yield;
        burbujas(t, { t0: 0.15, largo: 1.1, densidad: [[0, 160], [1.1, 9]], hz: [450, 2200], nivel: 0.4 });
      },
    },
  },

  'espejo-de-marea': {
    lanzar: {
      largo: 1.35, db: -15.5,
      // Una lámina de agua sube y se queda tensa: del chapoteo al cristal.
      *hacer(t) {
        salpicar(t, { largo: 0.35, nivel: 0.5 });
        soplo(t, { largo: 0.7, nivel: 0.85, hz: [[0, 500], [0.4, 2300], [0.7, 1500]], q: 1.1, ancho: 1, env: [[0, 0], [0.04, 0.5], [0.33, 1], [0.7, 0, 2]], agita: { hz: 25, volumen: 0.4, filtro: 0.2 } });
        yield;
        burbujas(t, { largo: 0.45, densidad: [[0, 110], [0.45, 20]], hz: [350, 1600], nivel: 0.35 });
        golpe(t, { hz: 130, fin: 75, caida: 0.045, nivel: 0.45 });
        yield;
        for (const [i, g] of [0, 3, 5, 7].entries()) cristal(t, { t0: 0.24 + i * 0.045, hz: nota(g), nivel: 0.2 - i * 0.025, caida: 0.42, pan: i % 2 ? 0.7 : -0.7 });
        coro(t, { t0: 0.2, largo: 1.1, grados: [0, 3], nivel: 0.055, env: [[0, 0], [0.2, 1], [1.1, 0, 2]] });
      },
    },
    bucle: {
      largo: 2.6, db: -23.5, mono: true,
      *hacer(t) {
        soplo(t, { nivel: 0.6, hz: 1300, q: 0.8, agita: { hz: 12, volumen: 0.5, filtro: 0.3 } });
        yield;
        burbujas(t, { densidad: 45, hz: [600, 2000], nivel: 0.3 });
        anicos(t, { largo: 2.6, densidad: 2.5, nivel: 0.12, grados: [5, 9], caida: 0.3 });
      },
    },
    para: {
      largo: 0.85, db: -15, versiones: 2,
      // Da en el espejo y rebota: cristal mojado y el golpe que se devuelve.
      *hacer(t, v) {
        cristal(t, { hz: nota(v ? 2 : 3), nivel: 0.6, caida: 0.35, crudo: 0.5 });
        cristal(t, { t0: 0.004, hz: nota(v ? 5 : 6), nivel: 0.35, caida: 0.25 });
        salpicar(t, { largo: 0.3, nivel: 0.6, fina: 0.7 });
        yield;
        soplo(t, { t0: 0.03, largo: 0.35, nivel: 0.7, hz: [[0, 500], [0.35, 1900]], q: 1.2, env: [[0, 0], [0.1, 1], [0.35, 0, 2]] });
        golpe(t, { hz: 175, fin: 95, caida: 0.035, nivel: 0.45 });
        burbujas(t, { t0: 0.03, largo: 0.4, densidad: [[0, 90], [0.4, 8]], hz: [600, 2000], nivel: 0.3 });
      },
    },
    rompe: {
      largo: 1.25, db: -15.5,
      *hacer(t) {
        cristal(t, { hz: nota(1), nivel: 0.45, caida: 0.18, crudo: 0.9 });
        anicos(t, { t0: 0.005, largo: 0.6, densidad: [[0, 80], [0.6, 8]], nivel: 0.3, grados: [3, 11] });
        yield;
        salpicar(t, { t0: 0.04, largo: 0.8, nivel: 0.85 });
        golpe(t, { t0: 0.03, hz: 140, fin: 70, caida: 0.05, nivel: 0.45 });
        burbujas(t, { t0: 0.1, largo: 1, densidad: [[0, 130], [1, 8]], hz: [600, 2300], nivel: 0.35 });
      },
    },
  },

  'corriente-de-retorno': {
    lanzar: {
      largo: 1.4, db: -16,
      // Una poza que empieza a girar sobre sí misma, lenta y honda.
      *hacer(t) {
        golpe(t, { hz: 105, fin: 55, caida: 0.07, nivel: 0.5 });
        burbujas(t, { largo: 0.3, densidad: [[0, 120], [0.3, 30]], hz: [160, 500], nivel: 0.5 });
        for (let i = 0; i < 3; i++) {
          masa(t, { t0: i * 0.32, largo: 0.65, nivel: 1.25 - i * 0.2, env: [[0, 0], [i ? 0.28 : 0.05, 1], [0.65, 0, 1.6]], hz: [[0, 330], [0.3, 760 - i * 90], [0.65, 250]], pan: [[0, i % 2 ? 0.95 : -0.95], [0.65, i % 2 ? -0.95 : 0.95]] });
          yield;
        }
        burbujas(t, { t0: 0.15, largo: 1.1, densidad: [[0, 40], [1.1, 14]], hz: [300, 900], nivel: 0.35, canto: 1.5 });
        coro(t, { t0: 0.05, largo: 1.3, grados: [-7, -5], nivel: 0.1, vocal: 'u', env: [[0, 0], [0.4, 1], [1.3, 0, 1.6]] });
      },
    },
    bucle: {
      largo: 2.6, db: -22, mono: true,
      *hacer(t) {
        masa(t, { nivel: 1.2, hz: [[0, 420], [0.65, 700], [1.3, 420], [1.95, 700], [2.6, 420], [3.1, 420]] });
        yield;
        burbujas(t, { densidad: 34, hz: [280, 1000], nivel: 0.45 });
      },
    },
    para: {
      largo: 1, db: -15,
      // El fuego entra en el agua: siseo de vapor y burbujas que ceden.
      *hacer(t) {
        soplo(t, { largo: 0.6, nivel: 1, color: 0, hz: [[0, 1200], [0.04, 3000], [0.6, 1100]], q: 0.7, env: [[0, 0], [0.015, 1], [0.6, 0, 2.5]], agita: { hz: 38, volumen: 0.6, filtro: 0.3 } });
        golpe(t, { hz: 150, fin: 65, caida: 0.06, nivel: 0.6 });
        yield;
        burbujas(t, { t0: 0.01, largo: 0.85, densidad: [[0, 190], [0.85, 12]], hz: [180, 900], nivel: 0.55 });
        campanillas(t, { t0: 0.06, grados: [0, 3, 5], cada: 0.06, nivel: 0.06, caida: 0.35 });
      },
    },
    impacto: {
      largo: 0.65, db: -18,
      // Solo moja: un cubo de agua.
      *hacer(t) {
        salpicar(t, { largo: 0.4, nivel: 0.9 });
        yield;
        burbujas(t, { largo: 0.55, densidad: [[0, 130], [0.55, 10]], hz: [350, 1500], nivel: 0.45 });
      },
    },
  },

  'chorro-a-presion': {
    lanzar: {
      largo: 1.05, db: -14.5,
      // Se abre la válvula: agua dura, recta y con siseo de manguera.
      *hacer(t) {
        golpe(t, { hz: 185, fin: 85, caida: 0.04, nivel: 0.65 });
        soplo(t, { largo: 0.8, nivel: 1.25, hz: [[0, 700], [0.03, 1750], [0.5, 1350], [0.8, 500]], q: 0.9, ancho: 0.4, color: 1, env: [[0, 0], [0.008, 1], [0.45, 0.75], [0.8, 0, 1.8]], agita: { hz: 45, volumen: 0.25, filtro: 0.12 }, fuerza: 1 });
        yield;
        soplo(t, { t0: 0.01, largo: 0.65, nivel: 0.28, color: 0, filtro: 'alto', hz: 4300, ancho: 0.9, env: [[0, 0], [0.02, 1], [0.4, 0.7], [0.65, 0]], agita: { hz: 60, volumen: 0.4 } });
        masa(t, { largo: 0.75, nivel: 1.1, env: [[0, 0], [0.02, 1], [0.75, 0, 1.5]], hz: [[0, 420], [0.75, 230]] });
        yield;
        burbujas(t, { t0: 0.2, largo: 0.8, densidad: [[0, 50], [0.35, 100], [0.8, 8]], hz: [700, 2300], nivel: 0.3 });
      },
    },
    impacto: {
      largo: 0.8, db: -15,
      // Chapoteo duro contra algo plano.
      *hacer(t) {
        soplo(t, { largo: 0.06, nivel: 1.4, filtro: 'bajo', color: 0, hz: [[0, 4000], [0.06, 800]], env: [[0, 0], [0.001, 1], [0.06, 0, 3]] });
        golpe(t, { hz: 200, fin: 85, caida: 0.045, nivel: 0.7, fuerza: 1.8 });
        yield;
        salpicar(t, { t0: 0.008, largo: 0.6, nivel: 0.9 });
        burbujas(t, { t0: 0.04, largo: 0.7, densidad: [[0, 110], [0.7, 9]], hz: [550, 2300], nivel: 0.35 });
      },
    },
  },

  'prision-de-burbuja': {
    lanzar: {
      largo: 1.25, db: -16,
      // Alguien sopla una pompa enorme: se hincha, se suelta y se va temblando.
      *hacer(t) {
        soplo(t, { largo: 0.35, nivel: 0.6, hz: [[0, 500], [0.35, 900]], q: 1.2, env: [[0, 0], [0.04, 0.8], [0.2, 1], [0.35, 0]], agita: { hz: 20, volumen: 0.4, filtro: 0.2 } });
        globo(t, { largo: 0.4, nivel: 0.5, hz: [[0, 140], [0.28, 330], [0.4, 260]], env: [[0, 0], [0.03, 0.7], [0.28, 1], [0.4, 0]] });
        yield;
        globo(t, { t0: 0.34, largo: 0.85, nivel: 0.4, hz: [[0, 310], [0.15, 230], [0.35, 285], [0.6, 245], [0.85, 265]], env: [[0, 0], [0.02, 1], [0.85, 0, 1.6]], tiembla: 7 });
        burbujas(t, { t0: 0.02, largo: 0.9, densidad: [[0, 45], [0.35, 60], [0.9, 6]], hz: [380, 1300], nivel: 0.4, canto: 2 });
        yield;
        campanillas(t, { t0: 0.3, grados: [5, 8, 7, 10], cada: 0.09, nivel: 0.06, caida: 0.4, ancho: 0.8 });
      },
    },
    impacto: {
      largo: 1, db: -15.5,
      // «Glup»: te traga y se cierra.
      *hacer(t) {
        globo(t, { largo: 0.2, nivel: 0.75, hz: [[0, 420], [0.09, 140], [0.2, 210]], env: [[0, 0], [0.005, 1], [0.2, 0, 1.5]] });
        golpe(t, { hz: 120, fin: 62, caida: 0.05, nivel: 0.5 });
        yield;
        globo(t, { t0: 0.16, largo: 0.75, nivel: 0.45, hz: [[0, 180], [0.12, 270], [0.3, 215], [0.5, 250], [0.75, 230]], env: [[0, 0], [0.05, 1], [0.75, 0, 1.5]], tiembla: 7 });
        burbujas(t, { t0: 0.02, largo: 0.8, densidad: [[0, 90], [0.8, 10]], hz: [250, 1000], nivel: 0.45, canto: 1.6 });
        campanillas(t, { t0: 0.17, grados: [3, 5], cada: 0.09, nivel: 0.05 });
      },
    },
    bucle: {
      largo: 2.4, db: -22.5, mono: true,
      *hacer(t) {
        globo(t, { nivel: 0.4, hz: [[0, 230], [0.3, 275], [0.62, 215], [1, 260], [1.35, 225], [1.8, 280], [2.4, 230], [2.9, 230]], env: 1, tiembla: 6 });
        yield;
        masa(t, { nivel: 0.8, hz: 420 });
        burbujas(t, { densidad: 14, hz: [450, 1300], nivel: 0.35, canto: 1.8 });
      },
    },
    final: {
      largo: 0.8, db: -15.5,
      // Revienta.
      *hacer(t) {
        reventar(t, 0, 1, 290);
        salpicar(t, { t0: 0.01, largo: 0.4, nivel: 0.6 });
        yield;
        burbujas(t, { t0: 0.04, largo: 0.7, densidad: [[0, 130], [0.7, 8]], hz: [600, 2300], nivel: 0.4 });
        campanillas(t, { t0: 0.02, grados: [10, 8], cada: 0.05, nivel: 0.06, caida: 0.25 });
      },
    },
  },

  'latigo-de-marea': {
    lanzar: {
      largo: 0.95, db: -14.5,
      // El látigo cruza silbando, cada vez más agudo, y chasquea mojado al final.
      *hacer(t) {
        golpe(t, { hz: 135, fin: 75, caida: 0.04, nivel: 0.45 });
        soplo(t, { largo: 0.27, nivel: 1.15, hz: [[0, 420], [0.2, 2100, -1], [0.27, 900]], q: 1.6, ancho: 0.4, pan: [[0, -0.85], [0.22, 0.7]], env: [[0, 0], [0.02, 0.45], [0.2, 1, -1], [0.27, 0]] });
        masa(t, { largo: 0.45, nivel: 1.2, env: [[0, 0], [0.03, 0.8], [0.2, 1], [0.45, 0, 2]], hz: [[0, 350], [0.2, 1000], [0.45, 220]], pan: [[0, -0.7], [0.25, 0.6]] });
        yield;
        soplo(t, { t0: 0.2, largo: 0.05, nivel: 1.7, color: 0, filtro: 'bajo', pan: 0.4, hz: [[0, 6000], [0.05, 1000]], env: [[0, 0], [0.0008, 1], [0.05, 0, 4]] });
        salpicar(t, { t0: 0.205, largo: 0.5, nivel: 0.65, pan: 0.4 });
        burbujas(t, { t0: 0.22, largo: 0.6, densidad: [[0, 110], [0.6, 7]], hz: [600, 2100], nivel: 0.32 });
      },
    },
    impacto: {
      largo: 0.95, db: -15,
      // Se enrosca y tira.
      *hacer(t) {
        soplo(t, { largo: 0.045, nivel: 1.5, color: 0, filtro: 'bajo', hz: [[0, 5200], [0.045, 900]], env: [[0, 0], [0.0008, 1], [0.045, 0, 4]] });
        salpicar(t, { largo: 0.3, nivel: 0.6 });
        yield;
        globo(t, { t0: 0.05, largo: 0.4, nivel: 0.35, hz: [[0, 210], [0.4, 95]], env: [[0, 0], [0.06, 1], [0.4, 0, 1.5]], tiembla: 24 });
        soplo(t, { t0: 0.05, largo: 0.5, nivel: 0.95, hz: [[0, 1300], [0.5, 280]], q: 1.4, env: [[0, 0], [0.12, 1], [0.5, 0, 2]], agita: { hz: 24, volumen: 0.5, filtro: 0.2 } });
        burbujas(t, { t0: 0.08, largo: 0.75, densidad: [[0, 90], [0.75, 8]], hz: [300, 1400], nivel: 0.4 });
      },
    },
  },

  'deslizamiento-de-marea': {
    lanzar: {
      largo: 1.35, db: -16,
      // Patinar: el filo roza el hielo mientras se va formando debajo.
      *hacer(t) {
        const { azar } = t;
        salpicar(t, { largo: 0.22, nivel: 0.45 });
        soplo(t, { largo: 0.85, nivel: 1.1, hz: [[0, 700], [0.3, 1500], [0.6, 1050], [0.85, 600]], q: 1.7, ancho: 0.4, color: 0, pan: [[0, -0.7], [0.4, 0.5], [0.85, -0.2]], env: [[0, 0], [0.04, 1], [0.6, 0.75], [0.85, 0, 1.5]], agita: { hz: 31, volumen: 0.35, filtro: 0.15 } });
        yield;
        arrastrar(t, { t0: 0.02, largo: 0.65, cada: 70, nivel: 0.16, hz: 900, env: u => 1 - u * 0.4 });
        sucesos(t, 0.08, 1.1, [[0, 30], [0.5, 60], [1.1, 6]], t0 => hielo(t, { t0, hz: azar.hz(900, 3000), nivel: 0.32 * azar.uno(), pan: azar.signo(), caida: 0.025, crudo: 0.8 }));
        yield;
        masa(t, { largo: 0.7, nivel: 0.8, env: [[0, 0], [0.1, 1], [0.7, 0, 1.5]], hz: 420 });
        campanillas(t, { t0: 0.1, grados: [8, 10, 9, 12], cada: 0.13, nivel: 0.05, caida: 0.35, ancho: 0.8 });
      },
    },
    bucle: {
      largo: 3.1, db: -25.5, mono: true,
      // La pista cruje de vez en cuando.
      *hacer(t) {
        const { azar } = t;
        sucesos(t, 0, 3.1, 7, t0 => hielo(t, { t0, hz: azar.hz(500, 2200), nivel: 0.4 * azar.uno(), caida: azar.entre(0.015, 0.05), crudo: 0.9 }));
        yield;
        soplo(t, { nivel: 0.16, hz: 1900, q: 0.8, color: 0, agita: { hz: 3, volumen: 0.7, filtro: 0.4 } });
      },
    },
  },

  surtidor: {
    lanzar: {
      largo: 1.75, db: -14,
      // El géiser empuja desde abajo, la columna ruge y luego llueve.
      *hacer(t) {
        golpe(t, { hz: 80, fin: 130, caida: 0.09, nivel: 0.85, baja: 0.08 });
        burbujas(t, { largo: 0.2, densidad: 160, hz: [120, 420], nivel: 0.6 });
        yield;
        masa(t, { largo: 1, nivel: 1.7, env: [[0, 0], [0.05, 0.8], [0.25, 1], [1, 0, 1.6]], hz: [[0, 260], [0.35, 1500], [1, 300]] });
        soplo(t, { t0: 0.02, largo: 0.95, nivel: 0.9, hz: [[0, 700], [0.4, 2400], [0.95, 1200]], q: 0.7, ancho: 1, env: [[0, 0], [0.2, 1], [0.95, 0, 1.8]], agita: { hz: 26, volumen: 0.5, filtro: 0.3 } });
        yield;
        salpicar(t, { t0: 0.62, largo: 0.8, nivel: 0.45 });
        burbujas(t, { t0: 0.45, largo: 1.25, densidad: [[0, 40], [0.35, 150], [1.25, 6]], hz: [600, 2400], nivel: 0.35, ancho: 1 });
        campanillas(t, { t0: 0.03, grados: [0, 3, 5, 8, 10], cada: 0.075, nivel: 0.05, caida: 0.4 });
      },
    },
  },

  'remolino-de-arrastre': {
    lanzar: {
      largo: 1.05, db: -15.5,
      // El agua gira en el suelo durante el aviso, vuelta a vuelta más cerrada.
      *hacer(t) {
        golpe(t, { hz: 120, fin: 62, caida: 0.05, nivel: 0.45 });
        let t0 = 0;
        for (let i = 0; i < 5; i++) {
          const largo = 0.3 - i * 0.03;
          soplo(t, { t0, largo, nivel: 0.8 + i * 0.1, hz: [[0, 420 + i * 60], [largo / 2, 950 + i * 170], [largo, 420 + i * 70]], q: 1.4, ancho: 0.3, pan: [[0, i % 2 ? 0.95 : -0.95], [largo, i % 2 ? -0.95 : 0.95]], env: [[0, 0], [i ? largo / 2 : 0.03, 1], [largo, 0]] });
          t0 += largo * 0.45;
        }
        yield;
        masa(t, { largo: 0.75, nivel: 1.2, env: [[0, 0], [0.05, 0.5], [0.45, 1], [0.75, 0]], hz: [[0, 260], [0.45, 620], [0.75, 240]] });
        burbujas(t, { largo: 0.8, densidad: [[0, 50], [0.45, 130], [0.8, 10]], hz: [250, 1200], nivel: 0.45 });
      },
    },
    impacto: {
      largo: 1.2, db: -14.5,
      // El tirón: todo se va por el desagüe.
      *hacer(t) {
        golpe(t, { hz: 130, fin: 48, caida: 0.12, nivel: 0.85 });
        globo(t, { largo: 0.55, nivel: 0.5, hz: [[0, 390], [0.5, 85]], env: [[0, 0], [0.03, 1], [0.55, 0, 1.4]], tiembla: 21 });
        yield;
        masa(t, { largo: 0.75, nivel: 1.5, env: [[0, 0], [0.05, 1], [0.75, 0, 1.5]], hz: [[0, 1500], [0.6, 190]] });
        burbujas(t, { t0: 0.1, largo: 1, densidad: [[0, 150], [0.4, 70], [1, 7]], hz: [140, 620], nivel: 0.6, sube: 0.12 });
        yield;
        salpicar(t, { t0: 0.02, largo: 0.4, nivel: 0.4 });
        coro(t, { largo: 1, grados: [-5, -8], nivel: 0.07, vocal: 'u', env: [[0, 0], [0.05, 1], [1, 0, 2]] });
      },
    },
  },
};
