// Ataques de jefe con id de hechizo. Cómo se lanzan lo cuenta la acción del jefe (`sintesis/jefes.ts`).
import { burbujas, masa, salpicar } from '../materia/agua';
import { chispas, rafaga, restallido, silbo, trueno } from '../materia/aire';
import { crepitar, llamarada, rugido } from '../materia/fuego';
import { campanillas, coro, nota } from '../materia/magia';
import { grava, mazazo, partir, retumbo, roca } from '../materia/tierra';
import { golpe, soplo } from '../taller';
import type { Conjuro } from './tipos';

export const ATAQUES: Record<string, Conjuro> = {
  'roca-del-coloso': {
    impacto: {
      largo: 1.4, db: -12,
      *hacer(t) {
        const { azar } = t;
        mazazo(t, { nivel: 1, hz: 47, caida: 0.13, piedra: 110 });
        partir(t, { t0: 0.004, nivel: 0.8, hz: 230, esquirlas: 45 });
        yield;
        for (let i = 0; i < 5; i++) roca(t, { t0: 0.13 + i * 0.11 + azar.entre(0, 0.05), hz: azar.entre(150, 360), nivel: 0.55 * 0.8 ** i });
        grava(t, { t0: 0.05, largo: 1.1, densidad: [[0, 80], [1.1, 5]], nivel: 0.3 });
      },
    },
  },
  'lluvia-del-coloso': {
    impacto: {
      largo: 0.9, db: -14, versiones: 3,
      *hacer(t) {
        const { azar } = t;
        golpe(t, { hz: azar.entre(130, 165), fin: 54, caida: 0.085, nivel: 0.9, fuerza: 2, medio: 0.5 });
        partir(t, { nivel: 0.75, hz: azar.entre(200, 330), esquirlas: 35 });
        yield;
        grava(t, { t0: 0.05, largo: 0.7, densidad: [[0, 60], [0.7, 5]], nivel: 0.28 });
      },
    },
  },
  'bola-de-dragon': {
    impacto: {
      largo: 1.2, db: -13, versiones: 2,
      *hacer(t) {
        golpe(t, { hz: t.azar.entre(145, 188), fin: t.azar.entre(45, 57), caida: 0.12, nivel: 1, fuerza: 2.3, medio: 0.45 });
        llamarada(t, { largo: 0.65, nivel: 1.1, brillo: t.azar.entre(2300, 3100), grave: 0 });
        yield;
        rugido(t, { largo: 0.9, nivel: 0.9, env: [[0, 0], [0.02, 1], [0.9, 0, 2.3]], hz: [[0, 1000], [0.9, 160]] });
        crepitar(t, { t0: 0.03, largo: 1.1, densidad: [[0, 160], [1.1, 5]], nivel: 0.55 });
      },
    },
  },
  'poza-de-dragon': {
    brota: { largo: 0.7, db: -17, *hacer(t) { llamarada(t, { largo: 0.45, nivel: 0.9, brillo: 1700, grave: 0.8 }); yield; burbujas(t, { largo: 0.5, densidad: 30, hz: [120, 380], nivel: 0.5 }); } },
    bucle: { largo: 2.5, db: -22, mono: true, *hacer(t) { rugido(t, { nivel: 0.8, hz: 380, aleteo: 8 }); yield; burbujas(t, { densidad: 16, hz: [110, 360], nivel: 0.6, sube: 0.12 }); crepitar(t, { densidad: 30, nivel: 0.45 }); } },
  },
  'bola-de-tormenta': {
    impacto: {
      largo: 1, db: -13.5, versiones: 2,
      *hacer(t) {
        golpe(t, { hz: 150, fin: 58, caida: 0.09, nivel: 0.85, fuerza: 2 });
        rafaga(t, { largo: 0.7, nivel: 1.4, hz: t.azar.entre(800, 1000), cima: 0.07 });
        yield;
        soplo(t, { largo: 0.8, nivel: 0.8, filtro: 'bajo', hz: [[0, 1700], [0.8, 260]], env: [[0, 0], [0.01, 1], [0.8, 0, 2.3]], agita: { hz: 19, volumen: 0.8, filtro: 0.4 } });
        chispas(t, { t0: 0.01, largo: 0.5, densidad: [[0, 70], [0.5, 5]], nivel: 0.35 });
      },
    },
  },
  'rayo-del-cielo': {
    impacto: {
      largo: 1.8, db: -11.5, versiones: 2,
      *hacer(t) {
        restallido(t, { nivel: 1.7, descargas: [0, 0.024, 0.06] });
        golpe(t, { hz: 200, fin: 52, caida: 0.1, nivel: 0.95, fuerza: 2.4, ataque: 0.001 });
        yield;
        trueno(t, { t0: 0.02, largo: 1.7, nivel: 1.2, brillo: 2500 });
        yield;
        partir(t, { t0: 0.004, nivel: 0.5, hz: 300, esquirlas: 30 });
        chispas(t, { t0: 0.05, largo: 0.6, densidad: [[0, 80], [0.6, 5]], nivel: 0.35 });
      },
    },
  },
  'tornado-de-tormenta': {
    brota: { largo: 1, db: -16, *hacer(t) { for (let i = 0; i < 3; i++) rafaga(t, { t0: i * 0.18, largo: 0.5, nivel: 0.8 + i * 0.15, hz: 520 + i * 130, cima: i ? 0.4 : 0.1 }); yield; chispas(t, { largo: 0.8, densidad: 30, nivel: 0.3 }); } },
    // El tornado de los magos pero cargado: más hondo y con chispas dentro.
    bucle: {
      largo: 3, db: -20, mono: true,
      *hacer(t) {
        const vuelta = t.segundos / 6;
        for (let i = 0; i < 6; i++) rafaga(t, { t0: i * vuelta, largo: vuelta * 1.4, nivel: 1, hz: 540 + 90 * Math.sin(i * Math.PI / 3), cima: 0.5 });
        yield;
        retumbo(t, { nivel: 0.6, hz: 170, tiembla: 6 });
        chispas(t, { densidad: 14, nivel: 0.4 });
        silbo(t, { nivel: 0.16, q: 10, hz: [[0, nota(-2)], [1.5, nota(0)], [3, nota(-2)], [3.5, nota(-2)]] });
      },
    },
  },
  'ola-de-la-archimaga': {
    lanzar: {
      largo: 2.2, db: -13,
      // El mar entero se recoge en un extremo del Coliseo.
      *hacer(t) {
        retumbo(t, { largo: 1.6, nivel: 0.9, env: [[0, 0], [0.05, 0.3], [1.15, 1, -1], [1.6, 0]], hz: [[0, 110], [1.6, 210]], tiembla: 7 });
        masa(t, { largo: 2, nivel: 1.8, env: [[0, 0], [0.05, 0.2], [1.2, 1, -1], [2, 0, 1.5]], hz: [[0, 200], [1.2, 1100], [2, 300]] });
        yield;
        burbujas(t, { largo: 1.8, densidad: [[0, 40], [1.2, 170], [1.8, 20]], hz: [170, 900], nivel: 0.45 });
        yield;
        coro(t, { largo: 2.1, grados: [-10, -5, -2, 0], nivel: 0.14, vocal: 'a', env: [[0, 0], [1.1, 1, -0.8], [2.1, 0, 1.6]] });
        campanillas(t, { t0: 0.3, grados: [0, 3, 5, 8, 10], cada: 0.17, nivel: 0.06, caida: 0.6 });
      },
    },
    impacto: {
      largo: 1.7, db: -11.5,
      *hacer(t) {
        golpe(t, { hz: 155, fin: 46, caida: 0.15, nivel: 1.05, fuerza: 2.2 });
        salpicar(t, { largo: 0.9, nivel: 1.1 });
        yield;
        masa(t, { largo: 1.2, nivel: 1.6, env: [[0, 0], [0.03, 1], [1.2, 0, 2]], hz: [[0, 1500], [1.2, 170]] });
        burbujas(t, { t0: 0.05, largo: 1.5, densidad: [[0, 200], [1.5, 10]], hz: [250, 1900], nivel: 0.4 });
      },
    },
    bucle: {
      largo: 3, db: -18,
      *hacer(t) {
        masa(t, { nivel: 1.7, hz: 620 });
        yield;
        soplo(t, { nivel: 0.8, hz: 1500, q: 0.6, ancho: 1, agita: { hz: 8, volumen: 0.6, filtro: 0.5 } });
        yield;
        burbujas(t, { densidad: 120, hz: [220, 1400], nivel: 0.34 });
        retumbo(t, { nivel: 0.45, hz: 150, tiembla: 6 });
      },
    },
  },
};
