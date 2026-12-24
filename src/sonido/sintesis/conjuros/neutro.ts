import { rafaga } from '../materia/aire';
import { anicos, campanilla, campanillas, coro, cristal, cuerda, nota } from '../materia/magia';
import { golpe, soplo } from '../taller';
import type { Conjuro } from './tipos';

export const NEUTRO: Record<string, Conjuro> = {
  'dardo-arcano': {
    lanzar: {
      largo: 0.5, db: -20, versiones: 3,
      // Un pellizco de arpa y un soplo. Se oye cientos de veces: corto y suave.
      *hacer(t, v) {
        cuerda(t, { hz: nota([5, 7, 6][v % 3]), nivel: 0.5, caida: 0.11, blanda: 0.65 });
        cuerda(t, { t0: 0.012, hz: nota([0, 2, 3][v % 3]), nivel: 0.4, caida: 0.1, blanda: 0.75 });
        golpe(t, { hz: 210, fin: 130, caida: 0.022, nivel: 0.32 });
        yield;
        rafaga(t, { t0: 0.004, largo: 0.24, nivel: 0.55, hz: 950 * t.azar.entre(0.9, 1.1), de: -0.1, a: 0.3, cima: 0.12 });
      },
    },
    impacto: {
      largo: 0.35, db: -21, versiones: 3,
      *hacer(t, v) {
        cristal(t, { hz: nota([5, 6, 8][v % 3]), nivel: 0.4, caida: 0.06, crudo: 0.5 });
        golpe(t, { hz: 230, fin: 130, caida: 0.022, nivel: 0.5 });
        yield;
        soplo(t, { largo: 0.16, nivel: 0.45, hz: [[0, 1700], [0.16, 600]], q: 0.8, env: [[0, 0], [0.003, 1], [0.16, 0, 3]] });
      },
    },
  },

  'saeta-arcana': {
    lanzar: {
      largo: 0.85, db: -17.5, versiones: 3,
      // Un arco de verdad: la cuerda suelta, la madera responde y la flecha se va.
      *hacer(t, v) {
        const g = [-5, -4, -3][v % 3];
        cuerda(t, { hz: nota(g), nivel: 0.75, caida: 0.2, blanda: 0.35 });
        cuerda(t, { t0: 0.003, hz: nota(g) * 1.498, nivel: 0.4, caida: 0.14, blanda: 0.3 });
        golpe(t, { hz: 190, fin: 105, caida: 0.03, nivel: 0.55 });
        yield;
        rafaga(t, { t0: 0.006, largo: 0.5, nivel: 0.8, hz: 820, de: 0, a: 0.25, cima: 0.08, q: 1.3 });
        cristal(t, { t0: 0.015, hz: nota(g + 10), nivel: 0.1, caida: 0.3, pan: 0.3 });
      },
    },
    impacto: {
      largo: 0.55, db: -18.5, versiones: 2,
      *hacer(t, v) {
        golpe(t, { hz: 240, fin: 95, caida: 0.04, nivel: 0.75, fuerza: 1.8 });
        cristal(t, { hz: nota(v ? 1 : 3), nivel: 0.5, caida: 0.14, crudo: 0.8 });
        yield;
        anicos(t, { t0: 0.02, largo: 0.3, densidad: [[0, 45], [0.3, 4]], nivel: 0.16, grados: [8, 13], caida: 0.06 });
        cuerda(t, { t0: 0.004, hz: nota(-5), nivel: 0.3, caida: 0.09, blanda: 0.4 });
      },
    },
  },

  'esquirlas-arcanas': {
    lanzar: {
      largo: 0.55, db: -19, versiones: 3,
      // Un cristal que se parte en tres delante de ti: chasquido y tres trozos, uno detrás de otro.
      *hacer(t, v) {
        const { azar } = t;
        const grados = [[5, 8, 6], [7, 5, 9], [6, 9, 7]][v % 3];
        soplo(t, { largo: 0.035, nivel: 1.1, color: 0, filtro: 'bajo', hz: [[0, 3600], [0.035, 800]], env: [[0, 0], [0.0008, 1], [0.035, 0, 4]] });
        golpe(t, { hz: 185, fin: 110, caida: 0.026, nivel: 0.45 });
        grados.forEach((g, i) => cristal(t, { t0: 0.01 + i * 0.052, hz: nota(g), nivel: 0.5 - i * 0.07, caida: 0.07, pan: (i - 1) * 0.8, crudo: 0.95 }));
        yield;
        anicos(t, { t0: 0.02, largo: 0.4, densidad: [[0, 90], [0.4, 6]], nivel: 0.2, grados: [8, 13], caida: 0.05 });
        for (let i = 0; i < 3; i++) rafaga(t, { t0: 0.01 + i * 0.052, largo: 0.13, nivel: 0.3, hz: azar.entre(1100, 1500), de: (i - 1) * 0.3, a: (i - 1) * 0.9, cima: 0.15 });
      },
    },
    impacto: {
      largo: 0.4, db: -21, versiones: 3,
      *hacer(t) {
        golpe(t, { hz: 250, fin: 150, caida: 0.018, nivel: 0.4 });
        anicos(t, { largo: 0.16, densidad: [[0, 70], [0.16, 12]], nivel: 0.4, grados: [5, 11], caida: 0.045 });
        cristal(t, { hz: nota(7) * t.azar.entre(0.99, 1.01), nivel: 0.3, caida: 0.05, crudo: 0.9 });
      },
    },
  },

  'egida-arcana': {
    lanzar: {
      largo: 1.2, db: -17,
      // Un escudo de cristal entero: un acorde que se enciende y se queda.
      *hacer(t) {
        golpe(t, { hz: 145, fin: 80, caida: 0.045, nivel: 0.4 });
        for (const [i, g] of [-5, -2, 0, 3].entries()) cristal(t, { t0: i * 0.018, hz: nota(g), nivel: 0.3 - i * 0.03, caida: 0.5, pan: (i - 1.5) * 0.5, crudo: 0.1 });
        yield;
        soplo(t, { largo: 0.5, nivel: 0.6, hz: [[0, 500], [0.2, 1500], [0.5, 900]], q: 0.9, ancho: 1, env: [[0, 0], [0.12, 1], [0.5, 0, 2]] });
        coro(t, { largo: 1.1, grados: [-5, 0, 3], nivel: 0.12, env: [[0, 0], [0.16, 1], [1.1, 0, 1.8]] });
      },
    },
    para: {
      largo: 0.8, db: -15, versiones: 3,
      // Campana de cristal grueso: firme.
      *hacer(t, v) {
        const g = [-2, 0, -4][v % 3];
        golpe(t, { hz: 175, fin: 85, caida: 0.045, nivel: 0.75, fuerza: 1.6, medio: 0.5 });
        cristal(t, { hz: nota(g), nivel: 0.65, caida: 0.3, crudo: 0.4 });
        cristal(t, { t0: 0.002, hz: nota(g + 3), nivel: 0.3, caida: 0.2 });
        yield;
        soplo(t, { largo: 0.2, nivel: 0.5, hz: [[0, 2000], [0.2, 600]], q: 0.8, env: [[0, 0], [0.002, 1], [0.2, 0, 3]] });
      },
    },
    rompe: {
      largo: 1.5, db: -12.5,
      *hacer(t) {
        golpe(t, { hz: 190, fin: 60, caida: 0.09, nivel: 0.9, fuerza: 2 });
        soplo(t, { largo: 0.08, nivel: 1.2, color: 0, filtro: 'bajo', hz: [[0, 5500], [0.08, 900]], env: [[0, 0], [0.001, 1], [0.08, 0, 4]] });
        for (const g of [-5, 0, 3]) cristal(t, { hz: nota(g) * t.azar.entre(0.99, 1.01), nivel: 0.35, caida: 0.16, crudo: 0.8 });
        yield;
        anicos(t, { t0: 0.01, largo: 1.2, densidad: [[0, 130], [0.25, 50], [1.2, 4]], nivel: 0.34, grados: [2, 13], caida: 0.09 });
      },
    },
  },

  'egida-partida': {
    lanzar: {
      largo: 1.15, db: -17,
      // Dos mitades que se despliegan por separado y no llegan a casar.
      *hacer(t) {
        golpe(t, { hz: 130, fin: 72, caida: 0.045, nivel: 0.5 });
        [[0, -0.9, 0], [0.12, 0.9, 1]].forEach(([t0, pan, i]) => {
          cuerda(t, { t0, hz: nota(i ? -3 : -5), nivel: 0.5, caida: 0.35, pan, blanda: 0.5 });
          cristal(t, { t0: t0 + 0.005, hz: nota(i ? 2 : 0), nivel: 0.3, caida: 0.3, pan });
          soplo(t, { t0, largo: 0.3, nivel: 0.6, pan, hz: [[0, 450], [0.12, 1100], [0.3, 500]], q: 1, ancho: 0.3, env: [[0, 0], [0.08, 1], [0.3, 0, 2]] });
        });
        yield;
        coro(t, { t0: 0.04, largo: 1, grados: [-10, -5], nivel: 0.13, vocal: 'o', env: [[0, 0], [0.18, 1], [1, 0, 1.8]] });
      },
    },
    para: {
      largo: 0.65, db: -15.5, versiones: 3,
      // Cristal rajado: suena sordo y algo se cuela.
      *hacer(t, v) {
        const hz = nota([-5, -7, -4][v % 3]);
        golpe(t, { hz: 155, fin: 66, caida: 0.06, nivel: 0.85, fuerza: 2, medio: 0.6 });
        cristal(t, { hz, nivel: 0.5, caida: 0.09, crudo: 0.8 });
        cristal(t, { t0: 0.022, hz: hz * 1.09, nivel: 0.4, caida: 0.07, crudo: 0.7 });
        yield;
        soplo(t, { t0: 0.02, largo: 0.35, nivel: 0.8, hz: [[0, 1100], [0.35, 300]], q: 0.9, env: [[0, 0], [0.03, 1], [0.35, 0, 2.5]] });
      },
    },
    rompe: {
      largo: 1.4, db: -13,
      // Cae una mitad y después la otra.
      *hacer(t) {
        [0, 0.19].forEach((t0, i) => {
          golpe(t, { t0, hz: 165 - i * 25, fin: 58, caida: 0.07, nivel: 0.85, fuerza: 2, medio: 0.55 });
          cristal(t, { t0, hz: nota(i ? -7 : -3), nivel: 0.5, caida: 0.13, crudo: 0.9 });
          anicos(t, { t0: t0 + 0.01, largo: 0.55 + i * 0.3, densidad: [[0, 75], [0.55, 5]], nivel: 0.3, grados: [0, 9], caida: 0.07 });
        });
        yield;
        coro(t, { largo: 0.8, grados: [-5, -10], nivel: 0.07, vocal: 'o', env: [[0, 0], [0.02, 1], [0.8, 0, 2]] });
      },
    },
  },

  'egida-viva': {
    lanzar: {
      largo: 1.25, db: -17.5,
      // Los pétalos se abren uno a uno: un arpa que sube y respira.
      *hacer(t) {
        [-5, -3, -2, 0, 2, 3, 5].forEach((g, i) => cuerda(t, { t0: i * 0.055, hz: nota(g), nivel: 0.42, caida: 0.38, pan: Math.sin(i * 1.7) * 0.8, blanda: 0.6 }));
        yield;
        soplo(t, { largo: 0.8, nivel: 0.5, hz: [[0, 450], [0.4, 1200], [0.8, 700]], q: 1, ancho: 1, env: [[0, 0], [0.05, 0.4], [0.35, 1], [0.8, 0, 1.6]] });
        coro(t, { t0: 0.15, largo: 1, grados: [0, 2], nivel: 0.08, vocal: 'u', env: [[0, 0], [0.3, 1], [1, 0, 1.8]] });
      },
    },
    para: {
      largo: 0.7, db: -15.5, versiones: 3,
      // Madera tierna y dos cuerdas: cede sin romperse.
      *hacer(t, v) {
        const g = [-3, -5, -2][v % 3];
        golpe(t, { hz: 200, fin: 120, caida: 0.04, nivel: 0.65 });
        cuerda(t, { hz: nota(g), nivel: 0.75, caida: 0.22, blanda: 0.7 });
        cuerda(t, { t0: 0.028, hz: nota(g + 3), nivel: 0.45, caida: 0.2, blanda: 0.65 });
        yield;
        soplo(t, { largo: 0.22, nivel: 0.4, hz: [[0, 1300], [0.22, 500]], q: 0.8, env: [[0, 0], [0.004, 1], [0.22, 0, 3]] });
      },
    },
    rompe: {
      largo: 1.4, db: -14,
      // Se marchita: el arpa se cae por la escalera.
      *hacer(t) {
        golpe(t, { hz: 170, fin: 70, caida: 0.06, nivel: 0.75, fuerza: 1.8 });
        cuerda(t, { hz: nota(-5), nivel: 0.6, caida: 0.12, blanda: 0.1 });
        [8, 6, 5, 3, 2, 0, -2, -5].forEach((g, i) => cuerda(t, { t0: 0.02 + i * 0.055, hz: nota(g), nivel: 0.5 * 0.94 ** i, caida: 0.16, blanda: 0.35, pan: Math.sin(i * 2) * 0.7 }));
        yield;
        soplo(t, { t0: 0.02, largo: 0.9, nivel: 0.65, hz: [[0, 1700], [0.9, 350]], q: 0.8, env: [[0, 0], [0.02, 1], [0.9, 0, 2.2]], agita: { hz: 21, volumen: 0.7, filtro: 0.3 } });
        campanillas(t, { t0: 0.05, grados: [5, 3, 0], cada: 0.12, nivel: 0.06, caida: 0.3 });
        campanilla(t, 0.005, 3, 0.1, 0.3);
      },
    },
  },
};
