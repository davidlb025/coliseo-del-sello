import { golpe, resonar, soplo, sucesos, type Curva, type Modo, type Toma } from '../taller';

/** La piedra apenas canta: modos muy juntos que mueren en centésimas. */
const PIEDRA: readonly Modo[] = [[1, 1, 0.03], [1.37, 0.8, 0.025], [1.93, 0.65, 0.019], [2.71, 0.5, 0.013], [3.83, 0.34, 0.009], [5.6, 0.2, 0.006]];

/** Bloque de roca golpeado. `hz` es su tamaño: 90 un peñasco, 400 un canto. */
export function roca(t: Toma, r: { t0?: number; hz: number; nivel: number; pan?: number; roce?: number; cuerpo?: number; crudo?: number }): void {
  const cuerpo = (r.cuerpo ?? 1) * Math.min(1.6, (260 / r.hz) ** 0.5);
  resonar(t, { t0: r.t0, hz: r.hz, nivel: r.nivel, pan: r.pan, roce: r.roce ?? 0.0022, crudo: r.crudo ?? 0.4, desorden: 0.09,
    modos: PIEDRA.map(([a, b, c]) => [a, b, c * cuerpo] as const) });
}

/** Grava: cantos que ruedan y chocan, cada uno de su tamaño. */
export function grava(t: Toma, g: {
  t0?: number; largo?: number; densidad: Curva; hz?: readonly [number, number]; nivel: number; ancho?: number;
}): void {
  const { azar } = t;
  sucesos(t, g.t0 ?? 0, g.largo ?? t.segundos, g.densidad, cuando => roca(t, {
    t0: cuando, hz: azar.hz(...(g.hz ?? [380, 1700])), nivel: g.nivel * (0.15 + 0.85 * azar.uno() ** 2.5),
    pan: azar.signo() * (g.ancho ?? 0.8), roce: 0.0009, cuerpo: 0.7, crudo: 0.3,
  }));
}

/** Roca que se parte: chasquido seco, cuerpo grave debajo y esquirlas que saltan. */
export function partir(t: Toma, p: { t0?: number; nivel: number; hz?: number; pan?: number; esquirlas?: number }): void {
  const { azar } = t;
  const t0 = p.t0 ?? 0;
  const hz = p.hz ?? 300;
  soplo(t, { t0, largo: 0.07, nivel: p.nivel * 0.9, pan: p.pan, color: 0, filtro: 'bajo', q: 0.6, ancho: 0.3,
    env: [[0, 0], [0.0009, 1], [0.012, 0.3, 2], [0.07, 0, 4]], hz: [[0, 5200], [0.07, 700]] });
  roca(t, { t0: t0 + 0.001, hz, nivel: p.nivel, pan: p.pan, cuerpo: 1.2, crudo: 0.6 });
  // El segundo chasquido es lo que hace que suene a romperse y no a golpear.
  roca(t, { t0: t0 + azar.entre(0.014, 0.03), hz: hz * azar.entre(1.3, 1.8), nivel: p.nivel * 0.6, pan: p.pan });
  if (p.esquirlas !== 0) grava(t, { t0: t0 + 0.03, largo: 0.3, densidad: [[0, p.esquirlas ?? 45], [0.3, 2, 2]], nivel: p.nivel * 0.35 });
}

/** Retumbo del suelo: se nota más que se oye, y tiembla de forma irregular. */
export function retumbo(t: Toma, r: { t0?: number; largo?: number; env?: Curva; nivel: number; hz?: Curva; tiembla?: number }): void {
  soplo(t, { t0: r.t0, largo: r.largo, env: r.env, nivel: r.nivel, hz: r.hz ?? 150, filtro: 'banda', color: 1, q: 0.8, ancho: 0.4,
    agita: { hz: r.tiembla ?? 13, volumen: 0.7, filtro: 0.45 }, fuerza: 2.6 });
}

/** Piedra contra piedra a la fuerza: se agarra y resbala muchas veces por segundo. */
export function arrastrar(t: Toma, a: { t0: number; largo: number; nivel: number; cada: Curva; hz: number; env: (u: number) => number }): void {
  const { azar } = t;
  sucesos(t, a.t0, a.largo, a.cada, (cuando, u) => roca(t, { t0: cuando, hz: a.hz * azar.entre(0.7, 1.7), nivel: a.nivel * a.env(u) * azar.entre(0.3, 1),
    pan: azar.signo() * 0.35, roce: 0.004, cuerpo: 0.8, crudo: 0.5 }));
}

/** Masa enorme que cae: el golpe del pecho, el de la piedra y el polvo que levanta. */
export function mazazo(t: Toma, m: { t0?: number; nivel: number; hz?: number; caida?: number; pan?: number; piedra?: number }): void {
  const t0 = m.t0 ?? 0;
  const hz = m.hz ?? 46;
  golpe(t, { t0, hz: hz * 2.7, fin: hz, caida: m.caida ?? 0.13, nivel: m.nivel * 0.7, fuerza: 2.6, baja: 0.04, pan: m.pan });
  roca(t, { t0, hz: m.piedra ?? 135, nivel: m.nivel, pan: m.pan, roce: 0.004, cuerpo: 1.7, crudo: 0.5 });
  // El cuerpo de la roca, por encima de lo que solo dan los altavoces grandes.
  roca(t, { t0: t0 + 0.004, hz: (m.piedra ?? 135) * 2.2, nivel: m.nivel * 0.7, pan: m.pan, roce: 0.003, cuerpo: 1.8, crudo: 0.5 });
  soplo(t, { t0, largo: 0.35, nivel: m.nivel * 0.9, color: 1, filtro: 'bajo', q: 0.7, ancho: 0.8,
    env: [[0, 0], [0.004, 1], [0.35, 0, 4]], hz: [[0, 1700], [0.35, 200]] });
}
