// Lo que no es de ningún hechizo: acierto, daño recibido, derribo, peligro, público y los sonidos base que
// tapan el hueco cuando el propio de un hechizo todavía no está hecho.
import type { ElementoHechizo } from '../../contratos';
import type { Pieza } from './conjuros/tipos';
import { burbujas, salpicar } from './materia/agua';
import { chispas, rafaga } from './materia/aire';
import { crepitar, llamarada } from './materia/fuego';
import { campanilla, campanillas, coro, cristal, cuerda, nota } from './materia/magia';
import { multitud, palmas } from './materia/seres';
import { grava, mazazo, partir, retumbo, roca } from './materia/tierra';
import { golpe, onda, soplo, tocar, type Toma } from './taller';

export const ELEMENTOS = ['fuego', 'agua', 'aire', 'tierra', 'neutro'] as const;

/** Una pizca de cada materia, para lo genérico. */
const MATERIA: Record<ElementoHechizo, (t: Toma, nivel: number) => void> = {
  fuego: (t, nivel) => { llamarada(t, { largo: 0.22, nivel, brillo: 2300, grave: 0 }); crepitar(t, { t0: 0.01, largo: 0.25, densidad: [[0, 120], [0.25, 8]], nivel: nivel * 0.5 }); },
  agua: (t, nivel) => { salpicar(t, { largo: 0.24, nivel: nivel * 0.9 }); burbujas(t, { t0: 0.01, largo: 0.3, densidad: [[0, 110], [0.3, 10]], hz: [420, 1700], nivel: nivel * 0.4 }); },
  aire: (t, nivel) => { rafaga(t, { largo: 0.28, nivel: nivel * 1.2, hz: 1100, cima: 0.1 }); chispas(t, { largo: 0.12, densidad: 25, nivel: nivel * 0.12 }); },
  tierra: (t, nivel) => { partir(t, { nivel: nivel * 0.8, hz: 340, esquirlas: 22 }); },
  neutro: (t, nivel) => { cristal(t, { hz: nota(5), nivel: nivel * 0.5, caida: 0.09, crudo: 0.5 }); soplo(t, { largo: 0.18, nivel: nivel * 0.6, hz: [[0, 1700], [0.18, 600]], env: [[0, 0], [0.004, 1], [0.18, 0, 3]] }); },
};

export const GENERALES: Record<string, Pieza> = {
  herida: {
    largo: 0.5, db: -11, mono: true, versiones: 3,
    // Te han dado: un golpe en el pecho y el aire que se te va. Sin campanillas: nunca se confunde con acertar.
    *hacer(t, v) {
      const { azar } = t;
      golpe(t, { hz: [160, 186, 136][v % 3], fin: [58, 66, 51][v % 3], caida: 0.085, nivel: 1.1, fuerza: 2.8, medio: 0.75 });
      soplo(t, { largo: 0.05, nivel: 0.9, filtro: 'bajo', hz: [[0, 3000], [0.05, 600]], env: [[0, 0], [0.0012, 1], [0.05, 0, 3]] });
      yield;
      roca(t, { hz: azar.entre(130, 165), nivel: 0.55, roce: 0.006, cuerpo: 1.6 });
      soplo(t, { t0: 0.015, largo: 0.28, nivel: 0.75, hz: [[0, 850], [0.28, 330]], q: 1.3, env: [[0, 0], [0.03, 1], [0.28, 0, 2.2]] });
    },
  },
  // Quemarse o pisar algo que daña poco a poco: se nota sin tapar nada.
  pulso: {
    largo: 0.3, db: -18, mono: true, versiones: 2,
    *hacer(t, v) {
      golpe(t, { hz: v ? 172 : 140, fin: v ? 96 : 74, caida: 0.04, nivel: 0.8, ataque: 0.006, medio: 0.8 });
      yield;
      soplo(t, { largo: 0.16, nivel: 0.4, hz: [[0, 1000], [0.16, 400]], q: 0.9, env: [[0, 0], [0.012, 1], [0.16, 0, 2.5]] });
    },
  },
  'estructura-rota': {
    largo: 1, db: -14, mono: true,
    *hacer(t) {
      partir(t, { nivel: 0.8, hz: 270, esquirlas: 40 });
      golpe(t, { hz: 140, fin: 60, caida: 0.06, nivel: 0.6 });
      yield;
      grava(t, { t0: 0.05, largo: 0.8, densidad: [[0, 90], [0.8, 5]], nivel: 0.35 });
    },
  },
  // Has derribado a alguien: cae el cuerpo y su magia se escapa hacia arriba.
  muerte: {
    largo: 1.9, db: -11.5, mono: true,
    *hacer(t) {
      mazazo(t, { nivel: 0.9, hz: 47, caida: 0.13, piedra: 150 });
      soplo(t, { t0: 0.02, largo: 0.9, nivel: 0.75, hz: [[0, 400], [0.5, 1500], [0.9, 2200]], q: 1.1, env: [[0, 0], [0.12, 1], [0.9, 0, 1.8]] });
      yield;
      for (const [i, g] of [0, 3, 5, 8, 10, 13].entries()) cristal(t, { t0: 0.09 + i * 0.065, hz: nota(g), nivel: 0.36 - i * 0.03, caida: 0.5 });
      yield;
      coro(t, { t0: 0.05, largo: 1.7, grados: [-5, 0, 3], nivel: 0.16, env: [[0, 0], [0.12, 1], [1.7, 0, 1.7]] });
      grava(t, { t0: 0.04, largo: 0.5, densidad: [[0, 60], [0.5, 5]], nivel: 0.2 });
    },
  },
  // Has caído tú: todo se hunde.
  derribado: {
    largo: 2, db: -11.5, mono: true,
    *hacer(t) {
      mazazo(t, { nivel: 1, hz: 42, caida: 0.2, piedra: 120 });
      golpe(t, { t0: 0.24, hz: 100, fin: 46, caida: 0.12, nivel: 0.6, ataque: 0.01 });
      yield;
      soplo(t, { largo: 1.4, nivel: 0.9, filtro: 'bajo', hz: [[0, 1500], [1.4, 130]], q: 1, ancho: 1, env: [[0, 0], [0.03, 1], [1.4, 0, 1.6]] });
      yield;
      for (const [i, g] of [3, 1, -2, -5].entries()) campanilla(t, 0.06 + i * 0.17, g, 0.2 - i * 0.015, 0.7, i % 2 ? 0.4 : -0.4);
      coro(t, { t0: 0.05, largo: 1.8, grados: [-10, -7, -5], nivel: 0.15, vocal: 'o', env: [[0, 0], [0.15, 1], [1.8, 0, 1.5]] });
    },
  },
  reaparece: {
    largo: 1.4, db: -15, mono: true,
    // La magia vuelve a juntarse.
    *hacer(t) {
      soplo(t, { largo: 0.5, nivel: 0.8, hz: [[0, 500], [0.42, 2000], [0.5, 1200]], q: 1, env: [[0, 0], [0.02, 0.2], [0.4, 1, -1.5], [0.5, 0]] });
      for (const [i, g] of [-5, 0, 3, 5, 8].entries()) cuerda(t, { t0: 0.02 + i * 0.075, hz: nota(g), nivel: 0.45, caida: 0.35, blanda: 0.5 });
      yield;
      coro(t, { t0: 0.1, largo: 1.2, grados: [0, 3, 5], nivel: 0.13, env: [[0, 0], [0.3, 1], [1.2, 0, 1.6]] });
      golpe(t, { t0: 0.4, hz: 110, fin: 68, caida: 0.06, nivel: 0.5, ataque: 0.008 });
    },
  },
  // Algo va a caer o a brotar cerca: dos avisos de cuerno, graves y sin alarma.
  peligro: {
    largo: 0.6, db: -14.5, mono: true, versiones: 2,
    *hacer(t) {
      for (const [t0, g] of [[0, -4], [0.13, -5]] as const) {
        cuerda(t, { t0, hz: nota(g), nivel: 0.8, caida: 0.14, blanda: 0.8 });
        golpe(t, { t0, hz: 185, fin: 120, caida: 0.05, nivel: 0.65 });
        soplo(t, { t0, largo: 0.17, nivel: 0.55, hz: [[0, 800], [0.17, 500]], q: 2, env: [[0, 0], [0.012, 1], [0.17, 0, 2]] });
      }
      yield;
    },
  },
  // Aún no está listo: un toque seco y sordo.
  recarga: {
    largo: 0.16, db: -24, mono: true,
    *hacer(t) {
      roca(t, { hz: 330, nivel: 0.6, roce: 0.003, crudo: 0.2 });
      golpe(t, { hz: 170, fin: 110, caida: 0.02, nivel: 0.5 });
      yield;
    },
  },
  // Las gradas saltan cuando alguien cae.
  'publico:vitor': {
    largo: 3.2, db: -18, mono: true,
    *hacer(t) {
      multitud(t, { largo: 3.1, nivel: 1.2, boca: [[0, 520], [0.35, 940], [1.4, 820], [3.1, 520]], anima: 6, env: [[0, 0], [0.3, 1], [1.2, 0.8], [3.1, 0, 1.4]] });
      yield;
      palmas(t, { t0: 0.35, largo: 2.7, densidad: [[0, 20], [0.5, 130], [2.7, 10]], nivel: 0.45 });
    },
  },
  'publico:lamento': {
    largo: 2.6, db: -18, mono: true,
    *hacer(t) {
      multitud(t, { largo: 2.5, nivel: 1.2, boca: [[0, 640], [0.25, 700], [2.5, 330]], anima: 3, env: [[0, 0], [0.22, 1], [2.5, 0, 1.5]] });
      yield;
    },
  },
  'bucle:publico': {
    largo: 4.3, db: -24,
    *hacer(t) {
      multitud(t, { nivel: 1, boca: 480, anima: 2.5 });
      yield;
      multitud(t, { nivel: 0.5, boca: 640, anima: 5 });
      palmas(t, { densidad: 1.6, nivel: 0.12 });
      yield;
      soplo(t, { nivel: 0.4, hz: 210, q: 0.7, ancho: 1, agita: { hz: 1.5, volumen: 0.5, filtro: 0.4 } });
    },
  },
};

for (const [i, elemento] of ELEMENTOS.entries()) {
  const materia = MATERIA[elemento];
  // Acertar: un golpe con peso, la materia de lo que has lanzado y dos campanas que suben. Es la firma del juego.
  GENERALES[`acierto:${elemento}`] = {
    largo: 0.65, db: -12, mono: true, versiones: 3,
    *hacer(t, v) {
      golpe(t, { hz: [200, 222, 181][v % 3], fin: [82, 90, 75][v % 3], caida: 0.045, nivel: 0.9, fuerza: 2, medio: 0.3 });
      materia(t, 0.85);
      yield;
      const g = [0, 1, 2][v % 3] + (i % 2 ? 2 : 0);
      campanilla(t, 0.002, g, 0.32, 0.17);
      campanilla(t, 0.05, g + 3, 0.28, 0.2);
    },
  };
  // Los tres que siguen solo suenan si el propio aún no está listo.
  GENERALES[`base:${elemento}`] = {
    largo: 0.45, db: -16, mono: true,
    *hacer(t) {
      golpe(t, { hz: 160, fin: 85, caida: 0.035, nivel: 0.6 });
      materia(t, 0.9);
      yield;
      rafaga(t, { t0: 0.01, largo: 0.35, nivel: 0.4, hz: 900, cima: 0.15 });
    },
  };
  GENERALES[`impacto:${elemento}`] = {
    largo: 0.5, db: -16.5, mono: true,
    *hacer(t) {
      golpe(t, { hz: 175, fin: 78, caida: 0.045, nivel: 0.8, fuerza: 1.8, medio: 0.5 });
      materia(t, 0.95);
      yield;
    },
  };
  GENERALES[`bloqueo:${elemento}`] = {
    largo: 0.5, db: -16, mono: true,
    *hacer(t) {
      golpe(t, { hz: 165, fin: 85, caida: 0.04, nivel: 0.75, medio: 0.45 });
      materia(t, 0.7);
      yield;
      cristal(t, { hz: nota(-2), nivel: 0.3, caida: 0.12, crudo: 0.4 });
    },
  };
}

// ───── Interfaz ─────

/** Una frase en la escala, con arpa y campana. */
function frase(t: Toma, notas: readonly (readonly [number, number, number?])[], nivel: number, caida = 0.35): void {
  notas.forEach(([t0, g, k = 1], i) => {
    const pan = notas.length > 2 ? Math.sin(i * 1.9) * 0.5 : 0;
    cuerda(t, { t0, hz: nota(g), nivel: nivel * k, caida, pan, blanda: 0.5 });
    campanilla(t, t0 + 0.002, g + 5, nivel * 0.28 * k, caida * 0.9, -pan);
  });
}

/** La cuenta atrás de cada ronda: tambor grave y cristal, un escalón más arriba en cada número. */
const tambor = (grado: number): Pieza => ({
  largo: 0.95, db: -13.5, mono: true,
  *hacer(t) {
    golpe(t, { hz: nota(grado - 5), fin: nota(grado - 10), caida: 0.11, nivel: 0.95, fuerza: 2, medio: 0.75 });
    roca(t, { hz: 175, nivel: 0.7, roce: 0.006, cuerpo: 2 });
    yield;
    cristal(t, { t0: 0.004, hz: nota(grado + 5), nivel: 0.42, caida: 0.32, crudo: 0.3 });
    campanilla(t, 0.004, grado + 5, 0.12, 0.35);
  },
});

export const INTERFAZ = {
  // Se oye al pasar por cada botón: apenas un roce de madera.
  mover: { largo: 0.1, db: -28, mono: true, *hacer(t) { roca(t, { hz: 620, nivel: 0.5, roce: 0.002, crudo: 0.1 }); yield; } },
  aceptar: { largo: 0.4, db: -21, mono: true, *hacer(t) { roca(t, { hz: 420, nivel: 0.3, crudo: 0.2 }); frase(t, [[0, 0], [0.055, 3]], 0.5, 0.14); yield; } },
  volver: { largo: 0.36, db: -22.5, mono: true, *hacer(t) { roca(t, { hz: 360, nivel: 0.3, crudo: 0.2 }); frase(t, [[0, 0, 0.9], [0.055, -3]], 0.5, 0.12); yield; } },
  equipar: {
    largo: 0.55, db: -20, mono: true,
    // La runa encaja en su hueco.
    *hacer(t) { roca(t, { hz: 300, nivel: 0.6, cuerpo: 1.4 }); golpe(t, { hz: 160, fin: 95, caida: 0.03, nivel: 0.45 }); yield; cristal(t, { t0: 0.03, hz: nota(3), nivel: 0.35, caida: 0.2 }); campanilla(t, 0.035, 5, 0.14, 0.25); },
  },
  error: { largo: 0.32, db: -21, mono: true, *hacer(t) { cuerda(t, { hz: nota(-5), nivel: 0.6, caida: 0.06, blanda: 0.9 }); cuerda(t, { t0: 0.09, hz: nota(-6), nivel: 0.6, caida: 0.07, blanda: 0.9 }); roca(t, { hz: 250, nivel: 0.3 }); yield; } },
  inventario: {
    largo: 0.45, db: -20, mono: true,
    // Pasar una página de hechizos.
    *hacer(t) { soplo(t, { largo: 0.17, nivel: 0.8, color: 0, hz: [[0, 900], [0.09, 2600], [0.17, 1200]], q: 0.9, env: [[0, 0], [0.06, 1], [0.17, 0]], agita: { hz: 50, volumen: 0.5, filtro: 0.3 } }); yield; frase(t, [[0.05, 2], [0.09, 5]], 0.35, 0.12); },
  },
  // Alguien llega a la sala: dos golpes en la puerta.
  entra: { largo: 0.6, db: -18, mono: true, *hacer(t) { for (const [t0, hz] of [[0, 210], [0.15, 235]] as const) { roca(t, { t0, hz, nivel: 0.8, cuerpo: 2, roce: 0.004 }); golpe(t, { t0, hz: 130, fin: 85, caida: 0.04, nivel: 0.55 }); } yield; campanilla(t, 0.17, 0, 0.12, 0.3); } },
  // El báculo golpea el suelo y se enciende el sello.
  listo: { largo: 0.95, db: -16, *hacer(t) { mazazo(t, { nivel: 0.5, hz: 62, caida: 0.05, piedra: 210 }); yield; frase(t, [[0.03, 0], [0.09, 3], [0.15, 5]], 0.4, 0.35); coro(t, { t0: 0.04, largo: 0.85, grados: [0, 3], nivel: 0.1, env: [[0, 0], [0.12, 1], [0.85, 0, 2]] }); } },
  todos: { largo: 1.7, db: -14.5, *hacer(t) { mazazo(t, { nivel: 0.7, hz: 52, caida: 0.09, piedra: 170 }); yield; frase(t, [[0.03, -5], [0.1, 0], [0.17, 3], [0.24, 5], [0.31, 8]], 0.42, 0.55); yield; coro(t, { t0: 0.1, largo: 1.5, grados: [-5, 0, 3, 5], nivel: 0.13, env: [[0, 0], [0.25, 1], [1.5, 0, 1.6]] }); } },
  victoria: { largo: 1.6, db: -14.5, *hacer(t) { frase(t, [[0, 0], [0.1, 3], [0.2, 5], [0.34, 8, 1.1]], 0.5, 0.5); golpe(t, { hz: 110, fin: 68, caida: 0.07, nivel: 0.5 }); yield; coro(t, { t0: 0.18, largo: 1.3, grados: [0, 3, 5], nivel: 0.13, env: [[0, 0], [0.18, 1], [1.3, 0, 1.6]] }); } },
  // Ronda ganada: la frase entera, con las gradas detrás.
  ronda: {
    largo: 2.9, db: -13.5, mono: true,
    *hacer(t) {
      mazazo(t, { nivel: 0.6, hz: 50, caida: 0.1, piedra: 160 });
      frase(t, [[0, 0], [0.13, 3], [0.26, 5], [0.45, 7], [0.62, 8, 1.15], [0.62, 3, 0.7]], 0.5, 0.7);
      yield;
      coro(t, { t0: 0.4, largo: 2.3, grados: [-5, 0, 3, 5], nivel: 0.15, env: [[0, 0], [0.3, 1], [2.3, 0, 1.4]] });
      yield;
      multitud(t, { t0: 0.35, largo: 2.4, nivel: 0.5, boca: [[0, 600], [0.5, 900], [2.4, 560]], env: [[0, 0], [0.5, 1], [2.4, 0, 1.4]] });
    },
  },
  caida: { largo: 2.6, db: -14.5, mono: true, *hacer(t) { golpe(t, { hz: 95, fin: 46, caida: 0.18, nivel: 0.8, ataque: 0.008 }); frase(t, [[0, 3], [0.24, 1], [0.5, -2], [0.82, -5]], 0.5, 0.75); yield; coro(t, { t0: 0.2, largo: 2.3, grados: [-10, -7, -5], nivel: 0.15, vocal: 'o', env: [[0, 0], [0.5, 1], [2.3, 0, 1.4]] }); yield; retumbo(t, { largo: 1.8, nivel: 0.4, env: [[0, 0], [0.1, 1], [1.8, 0, 1.6]], hz: [[0, 160], [1.8, 80]] }); } },
  recompensa: { largo: 1.4, db: -16, *hacer(t) { campanillas(t, { t0: 0, grados: [5, 8, 10, 7, 13], cada: 0.07, nivel: 0.17, caida: 0.5, ancho: 0.8 }); frase(t, [[0, 0], [0.14, 3], [0.28, 5]], 0.35, 0.4); yield; soplo(t, { largo: 0.7, nivel: 0.35, hz: [[0, 900], [0.35, 2600], [0.7, 1700]], ancho: 1, env: [[0, 0], [0.25, 1], [0.7, 0, 2]] }); } },
  mejora: { largo: 0.85, db: -17.5, mono: true, *hacer(t) { roca(t, { hz: 330, nivel: 0.4 }); frase(t, [[0, 0], [0.06, 3], [0.12, 5], [0.18, 10, 0.7]], 0.42, 0.28); yield; } },
  devolver: { largo: 0.6, db: -19, mono: true, *hacer(t) { roca(t, { hz: 280, nivel: 0.4 }); frase(t, [[0, 5, 0.8], [0.07, 2], [0.14, -2]], 0.42, 0.2); yield; } },
  // Empieza el combate: tres tambores de guerra y un cuerno de coro.
  cartel: {
    largo: 2.1, db: -13.5,
    *hacer(t) {
      for (const [t0, k] of [[0, 0.75], [0.22, 0.6], [0.44, 1]] as const) {
        golpe(t, { t0, hz: 125, fin: 62, caida: 0.11, nivel: 0.95 * k, fuerza: 2, medio: 0.5 });
        roca(t, { t0, hz: 170, nivel: 0.4 * k, roce: 0.006, cuerpo: 1.8 });
        yield;
      }
      coro(t, { t0: 0.44, largo: 1.6, grados: [-10, -7, -5, 0], nivel: 0.17, vocal: 'o', env: [[0, 0], [0.09, 1], [0.7, 0.7], [1.6, 0, 1.6]] });
      frase(t, [[0.44, -5], [0.45, 0, 0.7]], 0.45, 0.6);
    },
  },
  'cuenta-3': tambor(-5),
  'cuenta-2': tambor(-3),
  'cuenta-1': tambor(-2),
  // ¡Ya!: un cuerno corto en la nota a la que subía la cuenta, y las gradas detrás.
  empieza: {
    largo: 1.9, db: -12.5, mono: true,
    *hacer(t) {
      golpe(t, { hz: 146.8, fin: 73.4, caida: 0.1, nivel: 0.65, fuerza: 2, medio: 0.6 });
      const cuerno = onda(n => (n < 13 ? 1 / n ** 0.75 / (1 + (n / 7) ** 4) : 0), 13);
      for (const [g, nivel, pan] of [[0, 0.5, -0.15], [-5, 0.42, 0.15], [-2, 0.2, 0]] as const) {
        tocar(t, { onda: cuerno, largo: 0.75, hz: [[0, nota(g) * 0.965], [0.045, nota(g)], [0.75, nota(g)]], nivel: nivel * 0.8, pan, env: [[0, 0], [0.03, 1], [0.1, 0.8], [0.45, 0.75], [0.75, 0, 1.8]] });
      }
      yield;
      soplo(t, { largo: 0.12, nivel: 0.3, hz: 900, q: 0.8, env: [[0, 0], [0.012, 1], [0.12, 0, 2]] });
      yield;
      multitud(t, { t0: 0.08, largo: 1.8, nivel: 0.55, boca: [[0, 560], [0.35, 900], [1.8, 540]], anima: 6, env: [[0, 0], [0.3, 1], [1.8, 0, 1.4]] });
    },
  },
  final: {
    largo: 4.4, db: -12.5,
    // Se acabó: la frase completa, el sello que se abre y el Coliseo en pie.
    *hacer(t) {
      mazazo(t, { nivel: 0.8, hz: 46, caida: 0.14, piedra: 140 });
      frase(t, [[0, 0], [0.15, 3], [0.3, 5], [0.5, 8], [0.92, 5], [1.07, 7], [1.32, 10, 1.15], [1.32, 0, 0.8], [1.34, 3, 0.7]], 0.5, 0.95);
      yield;
      mazazo(t, { t0: 1.32, nivel: 0.7, hz: 46, caida: 0.16, piedra: 140 });
      coro(t, { t0: 0.45, largo: 3.7, grados: [-5, 0, 3, 5], nivel: 0.17, env: [[0, 0], [0.8, 1], [1.8, 0.9], [3.7, 0, 1.3]] });
      yield;
      campanillas(t, { t0: 1.35, grados: [15, 13, 10, 12, 8, 10, 5], cada: 0.12, nivel: 0.08, caida: 0.7, ancho: 0.9 });
      multitud(t, { t0: 1, largo: 3.3, nivel: 0.65, boca: [[0, 600], [0.6, 960], [3.3, 560]], anima: 6, env: [[0, 0], [0.7, 1], [3.3, 0, 1.4]] });
      yield;
      palmas(t, { t0: 1.4, largo: 2.7, densidad: [[0, 40], [0.5, 120], [2.7, 8]], nivel: 0.2 });
    },
  },
} satisfies Record<string, Pieza>;
