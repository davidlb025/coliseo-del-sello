import { burbujas, masa } from '../materia/agua';
import { rafaga } from '../materia/aire';
import { arrastrar, grava, mazazo, partir, retumbo, roca } from '../materia/tierra';
import { campanilla, campanillas, coro } from '../materia/magia';
import { bestia } from '../materia/seres';
import { golpe, resonar, soplo, type Toma } from '../taller';
import type { Conjuro } from './tipos';

/** Barro cocido: más hueco y agudo que la roca. */
function vasija(t: Toma, v: { t0?: number; hz: number; nivel: number; pan?: number }): void {
  resonar(t, { ...v, roce: 0.001, crudo: 0.5, desorden: 0.06, modos: [[1, 1, 0.035], [1.55, 0.8, 0.028], [2.2, 0.5, 0.02], [3.4, 0.3, 0.012]] });
}

/** Un bloque grande que sube rozando y encaja. */
function encajar(t: Toma, e: { t0: number; hz: number; nivel: number; pan?: number; sube?: number }): void {
  const sube = e.sube ?? 0.09;
  arrastrar(t, { t0: e.t0, largo: sube, cada: 150, nivel: e.nivel * 0.4, hz: e.hz * 1.6, env: u => 0.4 + u * 0.6 });
  golpe(t, { t0: e.t0 + sube, hz: 125, fin: 62, caida: 0.045, nivel: e.nivel * 0.6, pan: e.pan });
  roca(t, { t0: e.t0 + sube, hz: e.hz, nivel: e.nivel, pan: e.pan, roce: 0.003, cuerpo: 1.3 });
}

export const TIERRA: Record<string, Conjuro> = {
  'fractura-sismica': {
    lanzar: {
      largo: 1.3, db: -13.5,
      // Pisotón y, durante el aviso (0,6 s), el suelo que se va rajando cada vez más deprisa.
      *hacer(t) {
        const { azar } = t;
        mazazo(t, { nivel: 0.95, hz: 48, caida: 0.1 });
        yield;
        retumbo(t, { largo: 1.15, nivel: 0.9, env: [[0, 0], [0.08, 0.45], [0.6, 1, -1.2], [0.72, 0.8], [1.15, 0, 1.5]], hz: [[0, 120], [0.6, 240], [1.15, 110]], tiembla: 15 });
        yield;
        let cuando = 0.13;
        for (let i = 0; cuando < 0.64; i++) {
          partir(t, { t0: cuando, nivel: 0.38 + i * 0.08, hz: azar.entre(260, 520), pan: azar.signo() * 0.6, esquirlas: 14 });
          cuando += 0.125 * 0.83 ** i + azar.entre(0, 0.02);
          yield;
        }
        arrastrar(t, { t0: 0.1, largo: 0.6, cada: [[0, 30], [0.6, 110]], nivel: 0.3, hz: 210, env: u => 0.3 + u * 0.7 });
        coro(t, { largo: 1.2, grados: [-10, -8], nivel: 0.07, vocal: 'o', env: [[0, 0], [0.6, 1], [1.2, 0, 2]] });
      },
    },
    impacto: {
      largo: 2.1, db: -11,
      // Las púas brotan de cerca a lejos en una décima y media; luego llueve grava.
      *hacer(t) {
        const { azar } = t;
        mazazo(t, { nivel: 0.75, hz: 50, caida: 0.12, piedra: 170 });
        yield;
        for (let i = 0; i < 9; i++) {
          const lejos = i / 8;
          partir(t, { t0: 0.004 + i * 0.03 + azar.entre(0, 0.012), nivel: 1.15 - lejos * 0.65, hz: azar.entre(280, 720), pan: azar.signo() * (0.8 - lejos * 0.6), esquirlas: 18 });
          yield;
        }
        golpe(t, { t0: 0.09, hz: 120, fin: 50, caida: 0.12, nivel: 0.6, fuerza: 2 });
        retumbo(t, { largo: 1.8, nivel: 0.7, env: [[0, 0], [0.02, 1], [0.4, 0.7], [1.8, 0, 2]], hz: [[0, 330], [1.8, 95]], tiembla: 14 });
        yield;
        grava(t, { t0: 0.18, largo: 1.6, densidad: [[0, 30], [0.25, 95], [1.6, 5, 1.5]], nivel: 0.5, hz: [450, 1900] });
        campanillas(t, { t0: 0.12, grados: [0, 2, 3], cada: 0.09, nivel: 0.05, caida: 0.5 });
      },
    },
  },

  'penasco-rodante': {
    lanzar: {
      largo: 1.7, db: -13.5,
      // La roca se arranca del suelo, cae con todo su peso y echa a rodar.
      *hacer(t) {
        const { azar } = t;
        roca(t, { hz: 210, nivel: 0.7, roce: 0.004 });
        golpe(t, { hz: 130, fin: 66, caida: 0.05, nivel: 0.55 });
        arrastrar(t, { t0: 0.01, largo: 0.17, cada: [[0, 130], [0.17, 60]], nivel: 0.55, hz: 170, env: u => 1 - u * 0.5 });
        yield;
        mazazo(t, { t0: 0.17, nivel: 1.05, hz: 52, piedra: 105 });
        yield;
        let cuando = 0.42;
        for (let i = 0; i < 6; i++) {
          golpe(t, { t0: cuando, hz: 120, fin: 62, caida: 0.05, nivel: 0.95 - i * 0.12, pan: azar.signo() * 0.3, ataque: 0.007 });
          roca(t, { t0: cuando, hz: azar.entre(105, 160), nivel: 0.72 - i * 0.09, pan: azar.signo() * 0.3, roce: 0.007, crudo: 0.2 });
          cuando += 0.21 - i * 0.012;
        }
        yield;
        retumbo(t, { t0: 0.17, largo: 1.45, nivel: 0.5, env: [[0, 0], [0.04, 1], [1.45, 0, 1.5]], hz: [[0, 220], [1.45, 120]], tiembla: 9 });
        grava(t, { t0: 0.02, largo: 1.4, densidad: [[0, 45], [0.18, 90], [1.4, 6]], nivel: 0.27, hz: [330, 1400] });
        campanillas(t, { t0: 0.2, grados: [-3, 0], cada: 0.12, nivel: 0.06, caida: 0.5 });
      },
    },
    impacto: {
      largo: 2.2, db: -10.5,
      // El golpe más grande del juego: revienta en bloques que siguen rebotando.
      *hacer(t) {
        const { azar } = t;
        mazazo(t, { nivel: 1.35, hz: 40, caida: 0.2, piedra: 92 });
        partir(t, { t0: 0.003, nivel: 0.95, hz: 190, esquirlas: 60 });
        partir(t, { t0: 0.055, nivel: 0.6, hz: 280, pan: -0.5, esquirlas: 30 });
        yield;
        for (let i = 0; i < 8; i++) {
          const t0 = 0.16 + i * 0.11 + azar.entre(0, 0.07);
          const hz = azar.entre(130, 330);
          roca(t, { t0, hz, nivel: 0.6 * 0.82 ** i, pan: azar.signo() * 0.85, roce: 0.004 });
          golpe(t, { t0, hz: 125, fin: 72, caida: 0.035, nivel: 0.34 * 0.82 ** i, pan: azar.signo() * 0.4 });
        }
        yield;
        retumbo(t, { largo: 1.5, nivel: 1.1, env: [[0, 0], [0.02, 1], [1.5, 0, 2.2]], hz: [[0, 300], [1.5, 90]] });
        yield;
        grava(t, { t0: 0.05, largo: 1.8, densidad: [[0, 110], [0.4, 60], [1.8, 5]], nivel: 0.36, hz: [320, 1500] });
        soplo(t, { t0: 0.03, largo: 1.4, nivel: 0.2, color: 1, hz: [[0, 1800], [1.4, 700]], q: 0.6, ancho: 1, env: [[0, 0], [0.1, 1], [1.4, 0, 2.5]] });
      },
    },
    bucle: {
      largo: 3.4, db: -17.5,
      // Una piedra que no es redonda: cada vuelta cojea igual, con el suelo crujiendo debajo.
      *hacer(t) {
        const { azar } = t;
        const vueltas = 7;
        const lados = [[0, 1, 118], [0.21, 0.5, 165], [0.46, 0.8, 132], [0.74, 0.42, 190]];
        for (let v = 0; v < vueltas; v++) {
          for (const [u, fuerza, hz] of lados) {
            const t0 = 0.05 + (v + u) / vueltas * t.segundos + azar.signo() * 0.008;
            const k = fuerza * azar.entre(0.75, 1.1);
            golpe(t, { t0, hz: hz * 0.95, fin: 60, caida: 0.045, nivel: 0.62 * k, pan: azar.signo() * 0.25, ataque: 0.007 });
            roca(t, { t0, hz: hz * azar.entre(0.95, 1.08), nivel: 0.9 * k, pan: azar.signo() * 0.3, roce: 0.007, crudo: 0.25 });
            roca(t, { t0: t0 + 0.006, hz: hz * azar.entre(2.1, 2.7), nivel: 0.62 * k, pan: azar.signo() * 0.5, roce: 0.004, cuerpo: 1.4, crudo: 0.3 });
          }
        }
        yield;
        retumbo(t, { nivel: 0.34, hz: 200, tiembla: 5 });
        yield;
        grava(t, { densidad: 75, nivel: 0.24, hz: [330, 1300] });
      },
    },
  },

  'cupula-de-terra': {
    lanzar: {
      largo: 1.7, db: -13,
      // Los gajos salen a tu alrededor y se cierran encima: el último golpe apaga el mundo.
      *hacer(t) {
        mazazo(t, { nivel: 0.5, hz: 55, caida: 0.06 });
        for (let i = 0; i < 6; i++) {
          encajar(t, { t0: 0.02 + i * 0.045, hz: 150 + i * 17, nivel: 0.6, pan: Math.sin(i * 1.05 + 0.5) * 0.95, sube: 0.07 });
          if (i % 2) yield;
        }
        mazazo(t, { t0: 0.38, nivel: 1.2, hz: 44, caida: 0.17, piedra: 125 });
        roca(t, { t0: 0.385, hz: 290, nivel: 1, cuerpo: 2.2, roce: 0.003 });
        yield;
        retumbo(t, { t0: 0.38, largo: 1.2, nivel: 0.9, env: [[0, 0], [0.01, 1], [1.2, 0, 1.8]], hz: [[0, 210], [1.2, 95]], tiembla: 7 });
        coro(t, { t0: 0.38, largo: 1.2, grados: [-10, -7], nivel: 0.12, vocal: 'o', env: [[0, 0], [0.03, 1], [1.2, 0, 1.6]] });
        grava(t, { t0: 0.42, largo: 0.8, densidad: [[0, 50], [0.8, 5]], nivel: 0.2, hz: [350, 1300] });
      },
    },
    para: {
      largo: 0.8, db: -14.5, versiones: 2,
      // Desde dentro: el golpe retumba en la cámara.
      *hacer(t) {
        const { azar } = t;
        golpe(t, { hz: azar.entre(122, 162), fin: azar.entre(50, 61), caida: 0.11, nivel: 0.95, fuerza: 2, medio: 0.7 });
        roca(t, { hz: azar.entre(120, 160), nivel: 0.8, cuerpo: 2.4, roce: 0.004 });
        yield;
        retumbo(t, { largo: 0.7, nivel: 0.7, env: [[0, 0], [0.01, 1], [0.7, 0, 2]], hz: [[0, 260], [0.7, 110]] });
        grava(t, { t0: 0.05, largo: 0.5, densidad: [[0, 45], [0.5, 5]], nivel: 0.25, hz: [400, 1500] });
      },
    },
    rompe: {
      largo: 1.6, db: -13,
      // Se abre como una flor de piedra: los gajos caen hacia fuera.
      *hacer(t) {
        const { azar } = t;
        partir(t, { nivel: 0.95, hz: 210, esquirlas: 40 });
        yield;
        for (let i = 0; i < 6; i++) {
          const t0 = 0.17 + i * 0.055 + azar.entre(0, 0.03);
          golpe(t, { t0, hz: 120, fin: 55, caida: 0.06, nivel: 0.6, pan: Math.sin(i * 1.05) * 0.9 });
          roca(t, { t0, hz: azar.entre(130, 230), nivel: 0.75, cuerpo: 1.4, roce: 0.004 });
        }
        yield;
        grava(t, { t0: 0.1, largo: 1.4, densidad: [[0, 60], [0.35, 100], [1.4, 5]], nivel: 0.32, hz: [350, 1700] });
        soplo(t, { t0: 0.15, largo: 1.1, nivel: 0.35, hz: [[0, 1500], [1.1, 500]], q: 0.6, env: [[0, 0], [0.15, 1], [1.1, 0, 2]] });
      },
    },
  },

  'muro-de-terra': {
    lanzar: {
      largo: 1.5, db: -13,
      // Cinco monolitos que brotan del centro hacia los lados.
      *hacer(t) {
        [[0, 0], [0.06, -0.5], [0.09, 0.5], [0.15, -0.95], [0.18, 0.95]].forEach(([t0, pan], i) =>
          encajar(t, { t0, hz: 135 + i * 26, nivel: 1 - i * 0.09, pan, sube: i ? 0.12 : 0.03 }));
        yield;
        mazazo(t, { t0: 0.02, nivel: 0.75, hz: 46, caida: 0.12, piedra: 120 });
        yield;
        retumbo(t, { largo: 1.2, nivel: 0.9, env: [[0, 0], [0.2, 1], [1.2, 0, 1.8]], hz: [[0, 150], [0.25, 260], [1.2, 100]], tiembla: 16 });
        grava(t, { t0: 0.12, largo: 1.2, densidad: [[0, 60], [0.2, 100], [1.2, 5]], nivel: 0.33, hz: [380, 1700] });
        campanillas(t, { t0: 0.1, grados: [-5, -2, 0], cada: 0.08, nivel: 0.07, caida: 0.45 });
      },
    },
    para: {
      largo: 0.6, db: -15.5, versiones: 3,
      // Piedra contra la que se estrella algo. La comparten muro, pilar, escalera y gólem: es la misma roca.
      *hacer(t) {
        const { azar } = t;
        golpe(t, { hz: azar.entre(150, 185), fin: 72, caida: 0.045, nivel: 0.75, fuerza: 1.8, medio: 0.4 });
        partir(t, { nivel: 0.7, hz: azar.entre(260, 420), esquirlas: 28 });
        yield;
        grava(t, { t0: 0.05, largo: 0.45, densidad: [[0, 55], [0.45, 5]], nivel: 0.26, hz: [450, 1900] });
      },
    },
    rompe: {
      largo: 1.9, db: -12.5,
      // Se cae a plomo, de arriba abajo.
      *hacer(t) {
        const { azar } = t;
        partir(t, { nivel: 0.95, hz: 240, esquirlas: 50 });
        yield;
        for (let i = 0; i < 9; i++) {
          const t0 = 0.06 + 0.5 * (i / 8) ** 0.8 + azar.entre(0, 0.04);
          golpe(t, { t0, hz: 135, fin: 58, caida: 0.05, nivel: 0.55 + (i === 8 ? 0.35 : 0) });
          roca(t, { t0, hz: azar.entre(110, 280), nivel: 0.8, cuerpo: 1.3, roce: 0.004 });
        }
        yield;
        retumbo(t, { t0: 0.05, largo: 1.5, nivel: 1, env: [[0, 0], [0.45, 1], [1.5, 0, 2]], hz: [[0, 200], [0.5, 280], [1.5, 95]], tiembla: 17 });
        yield;
        grava(t, { t0: 0.08, largo: 1.7, densidad: [[0, 90], [0.5, 110], [1.7, 5]], nivel: 0.36, hz: [330, 1700] });
      },
    },
  },

  'armado-de-arcilla': {
    lanzar: {
      largo: 1.2, db: -15.5,
      // Barro que trepa por el cuerpo a palmadas y se endurece en placas.
      *hacer(t) {
        const { azar } = t;
        for (let i = 0; i < 5; i++) {
          const t0 = i * 0.085;
          golpe(t, { t0, hz: 150 + i * 14, fin: 85, caida: 0.026, nivel: 0.6, pan: i % 2 ? 0.5 : -0.5, ataque: 0.005 });
          soplo(t, { t0, largo: 0.1, nivel: 0.8, filtro: 'bajo', hz: [[0, 1300], [0.1, 350]], q: 1.2, pan: i % 2 ? 0.5 : -0.5, env: [[0, 0], [0.006, 1], [0.1, 0, 3]] });
          burbujas(t, { t0: t0 + 0.01, largo: 0.06, densidad: 110, hz: [180, 600], nivel: 0.4 });
        }
        yield;
        masa(t, { largo: 0.6, nivel: 0.8, env: [[0, 0], [0.08, 1], [0.6, 0, 1.5]], hz: [[0, 260], [0.45, 520]] });
        [0.5, 0.56, 0.6].forEach((t0, i) => vasija(t, { t0, hz: 330 + i * 95, nivel: 0.5 - i * 0.07, pan: azar.signo() * 0.6 }));
        yield;
        campanillas(t, { t0: 0.5, grados: [-5, -2], cada: 0.07, nivel: 0.1, caida: 0.4 });
        coro(t, { t0: 0.1, largo: 1, grados: [-10, -5], nivel: 0.07, vocal: 'o', env: [[0, 0], [0.4, 1], [1, 0, 2]] });
      },
    },
    para: {
      largo: 0.5, db: -16, versiones: 2,
      *hacer(t) {
        vasija(t, { hz: t.azar.entre(280, 380), nivel: 0.8 });
        golpe(t, { hz: 160, fin: 85, caida: 0.035, nivel: 0.6 });
        yield;
        grava(t, { t0: 0.02, largo: 0.35, densidad: [[0, 60], [0.35, 5]], nivel: 0.2, hz: [600, 2000] });
      },
    },
    rompe: {
      largo: 1, db: -15.5,
      // Una vasija que cae al suelo.
      *hacer(t) {
        const { azar } = t;
        vasija(t, { hz: 250, nivel: 0.9 });
        partir(t, { nivel: 0.45, hz: 380, esquirlas: 0 });
        golpe(t, { hz: 140, fin: 75, caida: 0.04, nivel: 0.5 });
        yield;
        for (let i = 0; i < 14; i++) vasija(t, { t0: 0.03 + 0.7 * (i / 14) ** 1.5 + azar.entre(0, 0.02), hz: azar.hz(420, 1500), nivel: 0.5 * 0.87 ** i });
      },
    },
  },

  'golem-de-piedra': {
    lanzar: {
      largo: 1.7, db: -13.5,
      // Las piedras se buscan unas a otras, encajan y aquello gruñe.
      *hacer(t) {
        const { azar } = t;
        mazazo(t, { nivel: 0.6, hz: 52, caida: 0.09 });
        let t0 = 0.06;
        for (let i = 0; i < 7; i++) {
          roca(t, { t0, hz: azar.entre(150, 330), nivel: 0.55 + i * 0.05, pan: azar.signo() * 0.8, cuerpo: 1.2 });
          golpe(t, { t0, hz: 135, fin: 70, caida: 0.03, nivel: 0.35, pan: azar.signo() * 0.5 });
          t0 += 0.095 - i * 0.008;
        }
        yield;
        arrastrar(t, { t0: 0.04, largo: 0.5, cada: 90, nivel: 0.25, hz: 230, env: u => 0.5 + u * 0.5 });
        yield;
        bestia(t, { t0: 0.52, largo: 0.95, nivel: 0.6, hz: [[0, 58], [0.25, 82], [0.95, 50]], boca: [[0, 260], [0.3, 560], [0.95, 240]], env: [[0, 0], [0.12, 1], [0.45, 0.8], [0.95, 0, 1.5]], aspera: 1.2 });
        grava(t, { t0: 0.1, largo: 1.4, densidad: [[0, 50], [0.5, 60], [1.4, 4]], nivel: 0.22, hz: [350, 1500] });
        coro(t, { t0: 0.45, largo: 1.1, grados: [-10, -8], nivel: 0.07, vocal: 'o', env: [[0, 0], [0.2, 1], [1.1, 0, 2]] });
      },
    },
    tiro: {
      largo: 0.75, db: -16.5, versiones: 2,
      // Un esfuerzo corto y la piedra que sale.
      *hacer(t) {
        const { azar } = t;
        bestia(t, { largo: 0.28, nivel: 0.55, hz: [[0, 70], [0.08, azar.entre(92, 108)], [0.28, 62]], boca: [[0, 350], [0.09, 720], [0.28, 300]], env: [[0, 0], [0.05, 1], [0.28, 0, 2]] });
        roca(t, { t0: 0.05, hz: azar.entre(280, 360), nivel: 0.6 });
        yield;
        rafaga(t, { t0: 0.05, largo: 0.4, nivel: 0.9, hz: 620, cima: 0.15 });
        grava(t, { t0: 0.06, largo: 0.4, densidad: [[0, 45], [0.4, 4]], nivel: 0.2 });
      },
    },
    impacto: {
      largo: 0.55, db: -16.5, versiones: 2,
      *hacer(t) {
        const { azar } = t;
        golpe(t, { hz: 170, fin: 78, caida: 0.04, nivel: 0.7 });
        roca(t, { hz: azar.entre(190, 260), nivel: 0.9, cuerpo: 1.4 });
        yield;
        for (let i = 0; i < 4; i++) roca(t, { t0: 0.07 + i * 0.07 + azar.entre(0, 0.03), hz: azar.entre(300, 620), nivel: 0.4 * 0.75 ** i });
      },
    },
    rompe: {
      largo: 1.7, db: -13.5,
      // Se queda sin fuerzas y se desmorona.
      *hacer(t) {
        const { azar } = t;
        bestia(t, { largo: 0.85, nivel: 0.55, hz: [[0, 84], [0.85, 36]], boca: [[0, 520], [0.85, 190]], env: [[0, 0], [0.03, 1], [0.85, 0, 1.4]], aspera: 1.4 });
        partir(t, { nivel: 0.7, hz: 260, esquirlas: 25 });
        yield;
        for (let i = 0; i < 10; i++) {
          const t0 = 0.2 + i * 0.062 + azar.entre(0, 0.04);
          roca(t, { t0, hz: azar.entre(140, 380), nivel: 0.75 * 0.93 ** i, cuerpo: 1.2 });
          if (i % 2) golpe(t, { t0, hz: 130, fin: 65, caida: 0.04, nivel: 0.5 });
        }
        yield;
        grava(t, { t0: 0.2, largo: 1.4, densidad: [[0, 70], [0.4, 90], [1.4, 5]], nivel: 0.3, hz: [350, 1700] });
      },
    },
  },

  'estaca-de-roca': {
    lanzar: {
      largo: 1.1, db: -14,
      // La arranca del suelo de un tirón y la lanza: se oye el peso.
      *hacer(t) {
        partir(t, { nivel: 0.95, hz: 250, esquirlas: 35 });
        golpe(t, { hz: 145, fin: 56, caida: 0.07, nivel: 0.85, fuerza: 2 });
        yield;
        soplo(t, { t0: 0.05, largo: 0.65, nivel: 1.3, filtro: 'bajo', hz: [[0, 260], [0.12, 850], [0.65, 180]], q: 1.1, ancho: 0.5, env: [[0, 0], [0.1, 1], [0.65, 0, 2]], fuerza: 1 });
        arrastrar(t, { t0: 0.015, largo: 0.14, cada: 150, nivel: 0.4, hz: 330, env: u => 1 - u * 0.6 });
        yield;
        grava(t, { t0: 0.08, largo: 0.85, densidad: [[0, 80], [0.85, 4]], nivel: 0.26, hz: [400, 1600] });
        campanilla(t, 0.01, -5, 0.12, 0.35);
      },
    },
    impacto: {
      largo: 1.2, db: -13,
      // Se clava y se raja a lo largo.
      *hacer(t) {
        const { azar } = t;
        golpe(t, { hz: 190, fin: 50, caida: 0.1, nivel: 1.05, fuerza: 2.5, medio: 0.45 });
        roca(t, { hz: 175, nivel: 1, cuerpo: 1.7, roce: 0.002 });
        yield;
        [0.03, 0.075, 0.13].forEach((t0, i) => partir(t, { t0, nivel: 0.65 - i * 0.12, hz: 330 + i * 110, esquirlas: 15 }));
        yield;
        grava(t, { t0: 0.12, largo: 0.95, densidad: [[0, 80], [0.95, 5]], nivel: 0.34, hz: [380, 1700] });
        for (let i = 0; i < 3; i++) roca(t, { t0: 0.28 + i * 0.13 + azar.entre(0, 0.04), hz: azar.entre(200, 340), nivel: 0.38 * 0.8 ** i });
      },
    },
  },

  'derrumbe-dirigido': {
    lanzar: {
      largo: 1.05, db: -15,
      // La pared cruje y se inclina durante el aviso: cada quejido, más grave.
      *hacer(t) {
        partir(t, { nivel: 0.6, hz: 340, esquirlas: 14 });
        golpe(t, { hz: 105, fin: 58, caida: 0.05, nivel: 0.45 });
        yield;
        [[0.08, 0.13, 420], [0.22, 0.14, 330], [0.35, 0.14, 250]].forEach(([t0, largo, hz], i) =>
          arrastrar(t, { t0, largo, cada: [[0, 90], [largo, 190]], nivel: 0.45 + i * 0.12, hz, env: u => 0.4 + u * 0.6 }));
        yield;
        retumbo(t, { largo: 0.75, nivel: 0.95, env: [[0, 0], [0.45, 1, -1.5], [0.75, 0]], hz: [[0, 110], [0.45, 230], [0.75, 140]], tiembla: 11 });
        grava(t, { t0: 0.05, largo: 0.8, densidad: [[0, 20], [0.4, 90], [0.8, 8]], nivel: 0.25, hz: [400, 1700] });
      },
    },
    impacto: {
      largo: 2, db: -11.5,
      // Avalancha: no es un golpe, es una masa que se te echa encima.
      *hacer(t) {
        const { azar } = t;
        mazazo(t, { nivel: 0.85, hz: 44, caida: 0.13, piedra: 125 });
        soplo(t, { largo: 1.2, nivel: 1.5, filtro: 'bajo', hz: [[0, 500], [0.2, 1300], [1.2, 200]], q: 0.7, ancho: 0.9, env: [[0, 0], [0.18, 1], [1.2, 0, 2]], agita: { hz: 23, volumen: 0.7, filtro: 0.4 }, fuerza: 1.8 });
        yield;
        for (let i = 0; i < 14; i++) {
          const t0 = 0.05 + i * 0.045 + azar.entre(0, 0.035);
          roca(t, { t0, hz: azar.entre(110, 330), nivel: 0.8 * 0.95 ** i, cuerpo: 1.2, roce: 0.003 });
          if (i % 3 === 0) golpe(t, { t0, hz: 130, fin: 55, caida: 0.06, nivel: 0.6 });
        }
        yield;
        grava(t, { t0: 0.03, largo: 1.9, densidad: [[0, 90], [0.4, 150], [1.9, 5]], nivel: 0.4, hz: [330, 1900] });
        retumbo(t, { t0: 0.02, largo: 1.6, nivel: 0.9, env: [[0, 0], [0.25, 1], [1.6, 0, 2]], hz: [[0, 250], [1.6, 90]], tiembla: 15 });
      },
    },
  },

  'metralla-de-guijarros': {
    lanzar: {
      largo: 1, db: -15.5, versiones: 2,
      // Cuatro piedras en medio segundo, una cada 0,17 s como en el juego.
      *hacer(t, v) {
        const { azar } = t;
        for (let i = 0; i < 4; i++) {
          const t0 = i * 0.5 / 3;
          const pan = (i % 2 === v ? -0.5 : 0.5) * azar.entre(0.5, 1);
          roca(t, { t0, hz: azar.entre(430, 640), nivel: 0.9, pan, roce: 0.0015 });
          golpe(t, { t0, hz: 190, fin: 100, caida: 0.026, nivel: 0.55, pan });
          rafaga(t, { t0: t0 + 0.004, largo: 0.24, nivel: 0.8, hz: 720 * azar.entre(0.85, 1.2), de: pan * 0.4, a: pan * 1.6, cima: 0.14, q: 1 });
        }
        yield;
        grava(t, { t0: 0.01, largo: 0.85, densidad: [[0, 60], [0.5, 50], [0.85, 4]], nivel: 0.2, hz: [700, 2300] });
        campanilla(t, 0.01, 0, 0.07, 0.25);
      },
    },
    impacto: {
      largo: 0.45, db: -17, versiones: 3,
      *hacer(t) {
        const { azar } = t;
        partir(t, { nivel: 0.8, hz: azar.entre(420, 720), esquirlas: 30 });
        golpe(t, { hz: azar.entre(190, 240), fin: 105, caida: 0.028, nivel: 0.6 });
      },
    },
  },

  'escalera-de-piedra': {
    lanzar: {
      largo: 1.35, db: -14.5,
      // Cinco peldaños, cada uno una nota más arriba.
      *hacer(t) {
        [-5, -3, -2, 0, 2].forEach((g, i) => {
          const t0 = i * 0.085;
          encajar(t, { t0, hz: 150 * 1.16 ** i, nivel: 0.95 - i * 0.05, pan: (i % 2 ? 0.4 : -0.4), sube: i ? 0.05 : 0.012 });
          campanilla(t, t0 + (i ? 0.05 : 0.012), g, 0.2, 0.4, i % 2 ? 0.5 : -0.5);
        });
        yield;
        retumbo(t, { largo: 0.8, nivel: 0.6, env: [[0, 0], [0.1, 1], [0.8, 0, 1.6]], hz: [[0, 130], [0.45, 280], [0.8, 150]], tiembla: 14 });
        grava(t, { t0: 0.05, largo: 1, densidad: [[0, 60], [0.45, 60], [1, 4]], nivel: 0.25, hz: [450, 1900] });
      },
    },
    rompe: {
      largo: 1.5, db: -14,
      // Se cae desde abajo, peldaño a peldaño.
      *hacer(t) {
        const { azar } = t;
        partir(t, { nivel: 0.75, hz: 290, esquirlas: 25 });
        for (let i = 0; i < 5; i++) {
          const t0 = 0.08 + i * 0.1;
          roca(t, { t0, hz: 300 * 0.83 ** i, nivel: 0.9, cuerpo: 1.3 });
          golpe(t, { t0, hz: 150 - i * 10, fin: 62, caida: 0.05, nivel: 0.55 + i * 0.05 });
          roca(t, { t0: t0 + azar.entre(0.03, 0.06), hz: azar.entre(280, 480), nivel: 0.4 });
        }
        yield;
        grava(t, { t0: 0.1, largo: 1.25, densidad: [[0, 70], [0.5, 80], [1.25, 5]], nivel: 0.3, hz: [380, 1700] });
      },
    },
  },

  'pilar-ascendente': {
    lanzar: {
      largo: 1.25, db: -14,
      // Una sola columna que sube de un tirón: el roce se afina según asciende.
      *hacer(t) {
        mazazo(t, { nivel: 0.7, hz: 50, caida: 0.08, piedra: 130 });
        yield;
        for (let i = 0; i < 4; i++) arrastrar(t, { t0: 0.015 + i * 0.06, largo: 0.07, cada: 220, nivel: 0.55, hz: 170 * 1.35 ** i, env: () => 1 });
        soplo(t, { largo: 0.5, nivel: 0.9, hz: [[0, 200], [0.26, 900], [0.5, 350]], q: 1.4, ancho: 0.5, env: [[0, 0], [0.22, 1], [0.5, 0, 2]] });
        yield;
        roca(t, { t0: 0.27, hz: 210, nivel: 0.85, cuerpo: 1.6 });
        golpe(t, { t0: 0.27, hz: 150, fin: 80, caida: 0.05, nivel: 0.6 });
        campanillas(t, { t0: 0.05, grados: [-5, 0, 3, 5], cada: 0.07, nivel: 0.07, caida: 0.45 });
        grava(t, { t0: 0.1, largo: 0.95, densidad: [[0, 60], [0.95, 4]], nivel: 0.24, hz: [400, 1600] });
      },
    },
    rompe: {
      largo: 1.5, db: -13.5,
      // La columna se parte por la mitad y se vuelca.
      *hacer(t) {
        const { azar } = t;
        partir(t, { nivel: 0.8, hz: 230, esquirlas: 25 });
        partir(t, { t0: 0.07, nivel: 0.6, hz: 310, esquirlas: 20 });
        yield;
        soplo(t, { t0: 0.1, largo: 0.35, nivel: 0.7, hz: [[0, 600], [0.35, 230]], q: 1, env: [[0, 0], [0.28, 1, -1.5], [0.35, 0]] });
        mazazo(t, { t0: 0.4, nivel: 1, hz: 46, caida: 0.13, piedra: 150 });
        roca(t, { t0: 0.403, hz: 280, nivel: 0.8, cuerpo: 1.8 });
        yield;
        for (let i = 0; i < 4; i++) roca(t, { t0: 0.52 + i * 0.12 + azar.entre(0, 0.04), hz: azar.entre(170, 340), nivel: 0.55 * 0.78 ** i });
        grava(t, { t0: 0.1, largo: 1.3, densidad: [[0, 40], [0.35, 100], [1.3, 5]], nivel: 0.3, hz: [380, 1600] });
      },
    },
  },
};
