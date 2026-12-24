import { chispas, rafaga, restallido, silbo, trueno } from '../materia/aire';
import { crepitar } from '../materia/fuego';
import { campanilla, campanillas, coro, cuerda, nota } from '../materia/magia';
import { grava, partir, retumbo, roca } from '../materia/tierra';
import { golpe, soplo, type Curva, type Toma } from '../taller';
import type { Conjuro } from './tipos';

/** Hojas secas que el viento arrastra. */
function hojas(t: Toma, h: { t0?: number; largo?: number; densidad: Curva; nivel: number }): void {
  crepitar(t, { ...h, hz: [2200, 5200], ancho: 1 });
}

/** Corte: aire rasgado por un filo, seco y sin tono de láser. */
function tajo(t: Toma, c: { t0?: number; largo: number; nivel: number; hz: number; de?: number; a?: number }): void {
  const { largo: l, hz, de = -0.6, a = 0.6 } = c;
  soplo(t, { t0: c.t0, largo: l, nivel: c.nivel, color: 0, q: 2.4, ancho: 0.3, pan: [[0, de], [l, a]], env: [[0, 0], [l * 0.12, 1], [l, 0, 3]], hz: [[0, hz * 0.7], [l * 0.14, hz * 1.4], [l, hz * 0.45]] });
  soplo(t, { t0: c.t0, largo: l * 1.2, nivel: c.nivel * 0.8, color: 1, q: 0.8, ancho: 0.5, pan: [[0, de], [l, a]], env: [[0, 0], [l * 0.15, 1], [l * 1.2, 0, 2.5]], hz: [[0, hz * 0.25], [l * 0.16, hz * 0.55], [l * 1.2, hz * 0.16]] });
}

export const AIRE: Record<string, Conjuro> = {
  tornado: {
    lanzar: {
      largo: 2, db: -14.5,
      // El aire se enrosca: cada vuelta pasa más deprisa por los oídos y se vuelve más grande.
      *hacer(t) {
        golpe(t, { hz: 115, fin: 60, caida: 0.07, nivel: 0.45, ataque: 0.01 });
        let t0 = 0;
        for (let i = 0; i < 6; i++) {
          const largo = 0.52 - i * 0.045;
          rafaga(t, { t0, largo, nivel: 0.7 + i * 0.09, hz: 520 + i * 95, de: i % 2 ? 0.95 : -0.95, a: i % 2 ? -0.95 : 0.95, cima: i ? 0.45 : 0.16 });
          t0 += largo * 0.5;
        }
        yield;
        retumbo(t, { largo: 1.8, nivel: 0.6, env: [[0, 0], [0.7, 1], [1.8, 0, 1.5]], hz: [[0, 110], [0.8, 260], [1.8, 130]], tiembla: 6 });
        yield;
        silbo(t, { t0: 0.08, largo: 1.5, nivel: 0.42, env: [[0, 0], [0.6, 1], [1.5, 0, 2]], hz: [[0, nota(-1)], [0.7, nota(3)], [1.5, nota(1)]], pan: [[0, -0.6], [0.5, 0.7], [1, -0.5], [1.5, 0.4]] });
        silbo(t, { t0: 0.2, largo: 1.4, nivel: 0.24, env: [[0, 0], [0.6, 1], [1.4, 0, 2]], hz: [[0, nota(2)], [0.7, nota(6)], [1.4, nota(4)]], pan: 0.3 });
        yield;
        grava(t, { t0: 0.1, largo: 1.3, densidad: [[0, 5], [0.6, 26], [1.3, 3]], nivel: 0.12, hz: [700, 2400] });
        campanillas(t, { t0: 0.35, grados: [5, 6, 8, 10], cada: 0.1, nivel: 0.035, caida: 0.35 });
      },
    },
    impacto: {
      largo: 0.75, db: -17, versiones: 3,
      // Latigazo de viento con tierra dentro.
      *hacer(t, v) {
        const { azar } = t;
        const lado = v % 2 ? 1 : -1;
        golpe(t, { hz: azar.entre(120, 145), fin: 74, caida: 0.045, nivel: 0.4, ataque: 0.012 });
        // Tres maneras de azotar: de un golpe, en dos tirones o enroscándose hacia arriba.
        const [latigos, cima] = ([[[[0, 0.4, 950], [0.12, 0.55, 430]], 0.3], [[[0, 0.26, 620], [0.16, 0.5, 1050]], 0.35], [[[0, 0.55, 700], [0.06, 0.6, 1250]], 0.42]] as const)[v % 3];
        latigos.forEach(([t0, largo, hz], i) => {
          const de = i % 2 ? lado : -lado;
          rafaga(t, { t0, largo, nivel: i ? 0.75 : 1.15, hz: hz * azar.entre(0.9, 1.1), de: de * 0.8, a: -de * 0.8, cima });
        });
        yield;
        silbo(t, { largo: 0.6, nivel: 0.3, q: 9, env: [[0, 0], [0.14, 1], [0.6, 0, 2]], hz: [[0, nota(0)], [0.2, nota(4)], [0.6, nota(1)]] });
        grava(t, { t0: 0.03, largo: 0.5, densidad: [[0, 25], [0.5, 5]], nivel: 0.13, hz: [600, 1800] });
      },
    },
    bucle: {
      largo: 3.77, db: -18.5,
      // Nueve vueltas exactas del embudo, con dos aullidos que se persiguen.
      *hacer(t) {
        const vuelta = t.segundos / 9;
        retumbo(t, { nivel: 0.55, hz: 200, tiembla: 5 });
        yield;
        for (let i = 0; i < 9; i++) {
          const f = 1 + 0.22 * Math.sin(2 * Math.PI * i / 9);
          rafaga(t, { t0: i * vuelta, largo: vuelta * 1.3, nivel: 0.95, hz: 780 * f, de: -1, a: 1, cima: 0.5 });
          rafaga(t, { t0: (i + 0.5) * vuelta, largo: vuelta * 1.3, nivel: 0.7, hz: 460 * f, de: 1, a: -1, cima: 0.5 });
        }
        yield;
        // Vagan de nota en nota: una fija durante cuatro segundos sería un pitido.
        silbo(t, { nivel: 0.22, hz: [[0, nota(1)], [0.9, nota(2)], [2.1, nota(0)], [3.1, nota(2)], [3.8, nota(1)]], pan: -0.4, q: 11 });
        silbo(t, { nivel: 0.16, hz: [[0, nota(3)], [1.2, nota(5)], [2.4, nota(4)], [3.8, nota(3)]], pan: 0.5, q: 12 });
        yield;
        grava(t, { densidad: 16, nivel: 0.16, hz: [600, 2300], ancho: 1 });
        soplo(t, { nivel: 0.2, hz: 2600, q: 0.6, color: 0, ancho: 1, agita: { hz: 5, volumen: 0.8, filtro: 0.4 } });
      },
    },
    final: {
      largo: 1.6, db: -20,
      // Se deshilacha: vueltas cada vez más lentas y arena que cae.
      *hacer(t) {
        [[0, 0.5, 620], [0.25, 0.6, 470], [0.6, 0.8, 340]].forEach(([t0, largo, hz], i) =>
          rafaga(t, { t0, largo, nivel: 0.9 - i * 0.22, hz, de: i % 2 ? 0.9 : -0.9, a: i % 2 ? -0.9 : 0.9, cima: 0.2 }));
        silbo(t, { largo: 1.2, nivel: 0.25, env: [[0, 0], [0.1, 1], [1.2, 0, 2]], hz: [[0, nota(3)], [1.2, nota(-2)]] });
        yield;
        grava(t, { t0: 0.15, largo: 1.1, densidad: [[0, 14], [0.35, 45], [1.1, 4]], nivel: 0.2, hz: [600, 2200] });
      },
    },
  },

  'rayo-de-tormenta': {
    carga: {
      largo: 0.5, db: -17,
      // El aire se eriza: chispas cada vez más juntas sobre un zumbido irregular, sin tono que suba como un láser.
      *hacer(t) {
        chispas(t, { largo: 0.49, densidad: [[0, 14], [0.3, 60], [0.49, 170]], nivel: 1.1 });
        soplo(t, { largo: 0.5, nivel: 0.55, color: 1, hz: [[0, 300], [0.5, 1300]], q: 1, ancho: 0.9, env: [[0, 0], [0.02, 0.18], [0.47, 1, -2.2], [0.5, 0.6]], agita: { hz: 48, volumen: 0.9, filtro: 0.4 } });
        yield;
        retumbo(t, { largo: 0.5, nivel: 0.6, env: [[0, 0], [0.03, 0.25], [0.47, 1, -2], [0.5, 0.6]], hz: [[0, 90], [0.5, 210]], tiembla: 30 });
        coro(t, { largo: 0.5, grados: [0, 4], nivel: 0.05, env: [[0, 0], [0.46, 1, -2], [0.5, 0.4]] });
      },
    },
    lanzar: {
      largo: 2.6, db: -10.5,
      // Restalla en el acto; el trueno rueda detrás.
      *hacer(t) {
        restallido(t, { nivel: 2 });
        golpe(t, { hz: 210, fin: 58, caida: 0.09, nivel: 0.95, fuerza: 2.4, baja: 0.02, ataque: 0.001 });
        yield;
        trueno(t, { t0: 0.02, largo: 2.4, nivel: 1.35 });
        yield;
        retumbo(t, { t0: 0.05, largo: 2, nivel: 0.75, env: [[0, 0], [0.12, 1], [0.7, 0.55], [2, 0, 1.5]], hz: [[0, 170], [2, 85]], tiembla: 9 });
        yield;
        chispas(t, { t0: 0.06, largo: 0.6, densidad: [[0, 70], [0.6, 4]], nivel: 0.35 });
        campanillas(t, { t0: 0.1, grados: [10, 8, 5], cada: 0.06, nivel: 0.05, caida: 0.45 });
      },
    },
    impacto: {
      largo: 1, db: -14,
      // Donde cae: la piedra salta y queda chisporroteando.
      *hacer(t) {
        restallido(t, { nivel: 1, descargas: [0, 0.022], brillo: 5000 });
        partir(t, { nivel: 0.6, hz: 330, esquirlas: 40 });
        yield;
        chispas(t, { t0: 0.02, largo: 0.75, densidad: [[0, 120], [0.2, 45], [0.75, 4]], nivel: 0.5, hz: [1100, 5200] });
        soplo(t, { t0: 0.01, largo: 0.6, nivel: 0.35, color: 0, hz: [[0, 3400], [0.6, 1500]], q: 0.7, ancho: 1, env: [[0, 0], [0.01, 1], [0.6, 0, 3]], agita: { hz: 55, volumen: 1, filtro: 0.3 } });
      },
    },
  },

  'pantalla-de-viento': {
    lanzar: {
      largo: 1.4, db: -15,
      // El viento se teje: cintas que corren en los dos sentidos y una caña que se queda sonando.
      *hacer(t) {
        golpe(t, { hz: 120, fin: 70, caida: 0.05, nivel: 0.4 });
        for (let i = 0; i < 5; i++) rafaga(t, { t0: i * 0.09, largo: 0.6, nivel: 0.75, hz: 560 + i * 170, de: i % 2 ? 1 : -1, a: i % 2 ? -1 : 1, cima: i ? 0.4 : 0.1 });
        yield;
        soplo(t, { t0: 0.1, largo: 1.25, nivel: 0.75, hz: 820, q: 0.7, ancho: 1, env: [[0, 0], [0.4, 1], [1.25, 0, 1.4]], agita: { hz: 7, volumen: 0.5, filtro: 0.35 } });
        yield;
        silbo(t, { t0: 0.15, largo: 1.2, nivel: 0.4, env: [[0, 0], [0.35, 1], [1.2, 0, 1.5]], hz: [[0, nota(0)], [0.4, nota(3)]], pan: -0.6 });
        silbo(t, { t0: 0.25, largo: 1.1, nivel: 0.3, env: [[0, 0], [0.35, 1], [1.1, 0, 1.5]], hz: [[0, nota(3)], [0.4, nota(5)]], pan: 0.6 });
        hojas(t, { t0: 0.05, largo: 1.1, densidad: [[0, 40], [1.1, 10]], nivel: 0.12 });
      },
    },
    bucle: {
      largo: 3.2, db: -22,
      *hacer(t) {
        for (let i = 0; i < 6; i++) rafaga(t, { t0: i * 3.2 / 6, largo: 1.1, nivel: 0.7, hz: 620 + (i * 5 % 6) * 70, de: i % 2 ? 1 : -1, a: i % 2 ? -1 : 1, cima: 0.5 });
        yield;
        soplo(t, { nivel: 0.5, hz: 900, q: 0.7, ancho: 1, agita: { hz: 5, volumen: 0.5, filtro: 0.3 } });
        silbo(t, { nivel: 0.14, hz: [[0, nota(3)], [1.1, nota(1)], [2.2, nota(4)], [3.2, nota(3)], [3.7, nota(3)]], q: 13 });
      },
    },
    para: {
      largo: 0.6, db: -16.5, versiones: 2,
      // Lo desvía: un revoloteo que se lo lleva de lado.
      *hacer(t) {
        const { azar } = t;
        golpe(t, { hz: 170, fin: 100, caida: 0.03, nivel: 0.4 });
        soplo(t, { largo: 0.45, nivel: 1.1, hz: [[0, 1500], [0.45, 420]], q: 1, env: [[0, 0], [0.01, 1], [0.45, 0, 2]], agita: { hz: azar.entre(20, 30), volumen: 1, filtro: 0.4 } });
        yield;
        silbo(t, { t0: 0.02, largo: 0.4, nivel: 0.4, env: [[0, 0], [0.05, 1], [0.4, 0, 2]], hz: [[0, nota(3)], [0.4, nota(6)]] });
        hojas(t, { largo: 0.35, densidad: 60, nivel: 0.2 });
      },
    },
    rompe: {
      largo: 1.1, db: -17.5,
      *hacer(t) {
        for (let i = 0; i < 4; i++) rafaga(t, { t0: i * 0.13, largo: 0.5 + i * 0.08, nivel: 1 - i * 0.2, hz: 1000 - i * 190, cima: 0.15 });
        yield;
        silbo(t, { largo: 0.9, nivel: 0.35, env: [[0, 0], [0.04, 1], [0.9, 0, 2]], hz: [[0, nota(5)], [0.9, nota(-1)]] });
        hojas(t, { largo: 0.9, densidad: [[0, 90], [0.9, 8]], nivel: 0.2 });
      },
    },
  },

  contraviento: {
    lanzar: {
      largo: 0.85, db: -15.5,
      // Una turbina que arranca: las palas baten el aire y se paran en medio segundo.
      *hacer(t) {
        golpe(t, { hz: 140, fin: 80, caida: 0.04, nivel: 0.45 });
        let t0 = 0;
        for (let i = 0; t0 < 0.52; i++) {
          const cada = 0.062 - Math.min(i, 5) * 0.005;
          soplo(t, { t0, largo: 0.075, nivel: 1.05 * (t0 < 0.4 ? 1 : 0.55), hz: [[0, 480], [0.03, 1250], [0.075, 480]], q: 0.9, ancho: 0.4, pan: i % 2 ? 0.7 : -0.7, env: [[0, 0], [0.024, 1], [0.075, 0, 1.5]] });
          t0 += cada;
        }
        yield;
        soplo(t, { largo: 0.7, nivel: 0.7, hz: [[0, 380], [0.12, 900], [0.7, 350]], q: 0.8, ancho: 1, env: [[0, 0], [0.09, 1], [0.42, 0.8], [0.7, 0]] });
        silbo(t, { largo: 0.7, nivel: 0.35, env: [[0, 0], [0.1, 1], [0.4, 0.8], [0.7, 0]], hz: [[0, nota(0)], [0.15, nota(5)], [0.45, nota(5)], [0.7, nota(1)]] });
      },
    },
    para: {
      largo: 0.75, db: -14.5,
      // Lo pilla: aspira el disparo y lo escupe.
      *hacer(t) {
        soplo(t, { largo: 0.12, nivel: 1, hz: [[0, 500], [0.11, 2100]], q: 1, env: [[0, 0], [0.1, 1, -1.5], [0.12, 0]] });
        golpe(t, { t0: 0.1, hz: 210, fin: 80, caida: 0.055, nivel: 0.8, fuerza: 1.8 });
        yield;
        rafaga(t, { t0: 0.1, largo: 0.5, nivel: 1.3, hz: 950, cima: 0.08 });
        campanillas(t, { t0: 0.1, grados: [5, 8], cada: 0.05, nivel: 0.09, caida: 0.35 });
      },
    },
  },

  'vacio-de-impacto': {
    lanzar: {
      largo: 1.05, db: -16,
      // El aire se va hacia dentro y todo se queda sordo un momento.
      *hacer(t) {
        silbo(t, { largo: 0.3, nivel: 0.5, q: 7, env: [[0, 0], [0.015, 0.5], [0.24, 1, -1], [0.3, 0]], hz: [[0, nota(8)], [0.3, nota(0)]] });
        soplo(t, { largo: 0.32, nivel: 1, hz: [[0, 2300], [0.29, 260]], q: 1, ancho: 1, env: [[0, 0], [0.015, 0.4], [0.25, 1, -1.5], [0.32, 0]] });
        yield;
        golpe(t, { t0: 0.25, hz: 95, fin: 48, caida: 0.13, nivel: 0.95, ataque: 0.01 });
        golpe(t, { hz: 150, fin: 100, caida: 0.025, nivel: 0.3 });
        yield;
        coro(t, { t0: 0.22, largo: 0.8, grados: [-5, -3, 0], nivel: 0.16, vocal: 'u', env: [[0, 0], [0.12, 1], [0.45, 0.8], [0.8, 0]] });
      },
    },
    para: {
      largo: 0.9, db: -15.5,
      // El empujón cae en el vacío y rebota hacia arriba: ya puedes saltar más.
      *hacer(t) {
        golpe(t, { hz: 90, fin: 170, caida: 0.07, nivel: 0.85, baja: 0.05 });
        soplo(t, { largo: 0.5, nivel: 1, hz: [[0, 300], [0.4, 1700], [0.5, 1200]], q: 1.1, env: [[0, 0], [0.03, 0.8], [0.25, 1], [0.5, 0]] });
        yield;
        campanillas(t, { t0: 0.04, grados: [0, 3, 5, 8, 10], cada: 0.055, nivel: 0.09, caida: 0.35 });
      },
    },
  },

  'cuchilla-de-viento': {
    lanzar: {
      largo: 0.75, db: -15, versiones: 2,
      // Un tajo limpio, con dos ecos que se quedan atrás.
      *hacer(t, v) {
        const lado = v ? -1 : 1;
        golpe(t, { hz: 170, fin: 95, caida: 0.03, nivel: 0.45 });
        tajo(t, { largo: 0.26, nivel: 1.2, hz: 1850 * t.azar.entre(0.92, 1.08), de: -0.8 * lado, a: 0.7 * lado });
        yield;
        tajo(t, { t0: 0.09, largo: 0.24, nivel: 0.5, hz: 1800, de: -0.7 * lado, a: 0.8 * lado });
        tajo(t, { t0: 0.18, largo: 0.24, nivel: 0.25, hz: 1400, de: -0.5 * lado, a: 0.9 * lado });
        yield;
        silbo(t, { t0: 0.02, largo: 0.5, nivel: 0.25, env: [[0, 0], [0.04, 1], [0.5, 0, 2]], hz: [[0, nota(6)], [0.5, nota(3)]] });
      },
    },
    impacto: {
      largo: 0.5, db: -16.5, versiones: 2,
      // Corta: un tajo de ida, un hueco y el aire que se cierra detrás.
      *hacer(t) {
        tajo(t, { largo: 0.11, nivel: 1.3, hz: 2200 * t.azar.entre(0.88, 1.12) });
        golpe(t, { t0: 0.004, hz: 215, fin: 105, caida: 0.022, nivel: 0.5 });
        yield;
        tajo(t, { t0: 0.13, largo: 0.16, nivel: 0.75, hz: 1250, de: 0.6, a: -0.6 });
        silbo(t, { t0: 0.01, largo: 0.42, nivel: 0.35, env: [[0, 0], [0.02, 1], [0.42, 0, 2]], hz: [[0, nota(8)], [0.42, nota(5)]] });
      },
    },
  },

  vendaval: {
    lanzar: {
      largo: 1.7, db: -13,
      // Sopla un gigante.
      *hacer(t) {
        golpe(t, { hz: 130, fin: 50, caida: 0.13, nivel: 0.75, ataque: 0.006 });
        soplo(t, { largo: 1.5, nivel: 1.7, filtro: 'bajo', hz: [[0, 500], [0.1, 1700], [0.5, 900], [1.5, 200]], q: 0.8, ancho: 1, env: [[0, 0], [0.07, 1], [0.4, 0.75], [1.5, 0, 2]], agita: { hz: 11, volumen: 0.45, filtro: 0.4 }, fuerza: 1 });
        yield;
        rafaga(t, { largo: 0.9, nivel: 1.1, hz: 720, de: -1, a: -0.3, cima: 0.12 });
        rafaga(t, { t0: 0.05, largo: 0.9, nivel: 1.1, hz: 850, de: 1, a: 0.3, cima: 0.12 });
        yield;
        silbo(t, { t0: 0.03, largo: 1.2, nivel: 0.3, q: 10, env: [[0, 0], [0.15, 1], [1.2, 0, 2]], hz: [[0, nota(-2)], [0.2, nota(2)], [1.2, nota(-3)]] });
        hojas(t, { t0: 0.05, largo: 1.4, densidad: [[0, 160], [0.4, 90], [1.4, 8]], nivel: 0.2 });
        grava(t, { t0: 0.08, largo: 0.9, densidad: [[0, 35], [0.9, 4]], nivel: 0.14 });
      },
    },
    impacto: {
      largo: 0.7, db: -17,
      // Te levanta la ropa y te aparta.
      *hacer(t) {
        golpe(t, { hz: 120, fin: 62, caida: 0.07, nivel: 0.75, ataque: 0.008, medio: 0.6 });
        soplo(t, { largo: 0.6, nivel: 1.1, filtro: 'bajo', hz: [[0, 1300], [0.6, 260]], q: 0.8, env: [[0, 0], [0.02, 1], [0.6, 0, 2]], agita: { hz: 17, volumen: 1, filtro: 0.4 } });
      },
    },
  },

  'bumeran-de-viento': {
    lanzar: {
      largo: 1.1, db: -15.5,
      // Madera que se suelta y empieza a girar: «fup, fup, fup».
      *hacer(t) {
        roca(t, { hz: 480, nivel: 0.35, cuerpo: 1.4, roce: 0.003 });
        golpe(t, { hz: 160, fin: 90, caida: 0.035, nivel: 0.45 });
        for (let i = 0; i < 6; i++) {
          soplo(t, { t0: i * 0.155, largo: 0.17, nivel: 1.15 * 0.84 ** i, hz: [[0, 420], [0.06, 1350], [0.17, 420]], q: 1.2, ancho: 0.3, pan: [[0, -0.6 + i * 0.1], [0.17, 0.6]], env: [[0, 0], [0.05, 1], [0.17, 0, 1.5]] });
        }
        yield;
        silbo(t, { largo: 0.95, nivel: 0.35, q: 10, env: [[0, 0], [0.08, 1], [0.95, 0, 1.6]], hz: [[0, nota(1)], [0.3, nota(4)], [0.95, nota(3)]] });
        campanillas(t, { t0: 0.02, grados: [4, 7], cada: 0.155, nivel: 0.05, caida: 0.3 });
      },
    },
    impacto: {
      largo: 0.55, db: -16,
      // Madera que golpea y rebota girando.
      *hacer(t) {
        roca(t, { hz: 410, nivel: 1.1, cuerpo: 2.6, roce: 0.002 });
        for (let i = 0; i < 4; i++) roca(t, { t0: 0.07 + i * 0.062, hz: 520 + i * 45, nivel: 0.55 * 0.72 ** i, cuerpo: 2.2, roce: 0.0015 });
        golpe(t, { hz: 175, fin: 90, caida: 0.04, nivel: 0.7 });
        yield;
        for (let i = 0; i < 3; i++) soplo(t, { t0: 0.06 + i * 0.13, largo: 0.12, nivel: 0.35 * 0.7 ** i, hz: [[0, 380], [0.05, 900], [0.12, 380]], env: [[0, 0], [0.05, 1], [0.12, 0]] });
      },
    },
    bucle: {
      // Dos brazos a 19 radianes por segundo, como en el dibujo.
      largo: 2 * Math.PI / 19 * 6, db: -20, mono: true,
      *hacer(t) {
        for (let i = 0; i < 12; i++) {
          soplo(t, { t0: i * t.segundos / 12, largo: 0.17, nivel: i % 2 ? 1 : 1.25, hz: [[0, 480], [0.07, i % 2 ? 1250 : 1450], [0.17, 480]], q: 1.2, env: [[0, 0], [0.06, 1], [0.17, 0, 1.3]] });
        }
        yield;
        silbo(t, { nivel: 0.16, q: 10, hz: [[0, nota(3)], [0.9, nota(4)], [1.98, nota(3)], [2.5, nota(3)]] });
      },
    },
  },

  'agujas-de-cefiro': {
    lanzar: {
      largo: 0.7, db: -16.5, versiones: 2,
      // Tres silbidos de caña finísimos que se abren.
      *hacer(t, v) {
        const { azar } = t;
        const lado = v ? -1 : 1;
        golpe(t, { hz: 230, fin: 140, caida: 0.02, nivel: 0.35 });
        for (let i = 0; i < 3; i++) {
          const t0 = i * 0.028;
          const pan = lado * (i - 1) * 0.85;
          soplo(t, { t0, largo: 0.24, nivel: 0.8, color: 0, q: 5, ancho: 0.2, pan, env: [[0, 0], [0.012, 1], [0.24, 0, 3]], hz: [[0, nota(10 + i * 2) * azar.entre(0.98, 1.02)], [0.24, nota(7 + i * 2)]] });
          cuerda(t, { t0, hz: nota(5 + i * 2), nivel: 0.22, caida: 0.12, pan, blanda: 0.2 });
        }
        yield;
        soplo(t, { largo: 0.5, nivel: 0.55, hz: [[0, 1700], [0.5, 600]], q: 0.8, ancho: 1, env: [[0, 0], [0.02, 1], [0.5, 0, 2.5]] });
        hojas(t, { t0: 0.04, largo: 0.4, densidad: [[0, 45], [0.4, 5]], nivel: 0.12 });
      },
    },
    impacto: {
      largo: 0.35, db: -18, versiones: 3,
      // Un pinchazo.
      *hacer(t) {
        const { azar } = t;
        soplo(t, { largo: 0.05, nivel: 1.2, color: 0, q: 2, hz: [[0, 3000], [0.05, 1100]], env: [[0, 0], [0.001, 1], [0.05, 0, 3]] });
        roca(t, { hz: azar.entre(800, 1050), nivel: 0.8, cuerpo: 0.7, roce: 0.001 });
        yield;
        campanilla(t, 0.002, [7, 8, 9][Math.floor(azar.uno() * 3)], 0.16, 0.12);
        soplo(t, { t0: 0.01, largo: 0.14, nivel: 0.22, hz: [[0, 1600], [0.25, 500]], q: 0.8, env: [[0, 0], [0.02, 1], [0.25, 0, 2.5]] });
      },
    },
  },

  dash: {
    lanzar: {
      largo: 0.55, db: -17, versiones: 3,
      // Corto, mullido y pegado al cuerpo, como una capa que da un tirón: se usa sin parar.
      *hacer(t, v) {
        const lado = v % 2 ? 1 : -1;
        golpe(t, { hz: 118, fin: 72, caida: 0.04, nivel: 0.6, ataque: 0.006, medio: 0.35 });
        rafaga(t, { largo: 0.34, nivel: 1.3, hz: t.azar.entre(500, 620), de: -0.8 * lado, a: 0.8 * lado, cima: 0.3, q: 0.8 });
        yield;
        soplo(t, { t0: 0.01, largo: 0.2, nivel: 0.5, filtro: 'bajo', hz: 900, ancho: 0.6, env: [[0, 0], [0.03, 1], [0.2, 0, 1.6]], agita: { hz: 34, volumen: 0.9, filtro: 0.3 } });
      },
    },
  },

  'brinco-de-aire': {
    lanzar: {
      largo: 1, db: -16,
      // Un cojín de aire que se suelta de golpe y te lanza hacia arriba.
      *hacer(t) {
        golpe(t, { hz: 85, fin: 150, caida: 0.06, nivel: 0.7, baja: 0.05 });
        soplo(t, { largo: 0.12, nivel: 1.1, filtro: 'bajo', hz: [[0, 2600], [0.12, 500]], env: [[0, 0], [0.003, 1], [0.12, 0, 3]] });
        yield;
        soplo(t, { t0: 0.02, largo: 0.7, nivel: 1.1, hz: [[0, 330], [0.35, 1800], [0.7, 1100]], q: 1.1, ancho: 0.8, env: [[0, 0], [0.12, 1], [0.7, 0, 1.8]] });
        silbo(t, { t0: 0.03, largo: 0.7, nivel: 0.4, env: [[0, 0], [0.12, 1], [0.7, 0, 1.8]], hz: [[0, nota(0)], [0.4, nota(7)]] });
        yield;
        campanillas(t, { t0: 0.05, grados: [3, 5, 7, 10], cada: 0.06, nivel: 0.05, caida: 0.35 });
        grava(t, { t0: 0.02, largo: 0.3, densidad: [[0, 50], [0.3, 5]], nivel: 0.13 });
      },
    },
  },
};
