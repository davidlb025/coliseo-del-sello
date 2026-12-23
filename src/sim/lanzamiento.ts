// Ranuras, recargas, preparación y reparto a la pieza de cada hechizo.
import type { Entrada, Hechizo, StatsHechizo } from '../contratos';
import { REGLAS, hechizoPorId } from '../datos/hechizos';
import { calcularStats } from '../stats';
import { pasoBasico } from './basicos';
import { normaliza } from './geometria';
import { AGUA } from './hechizos/agua';
import { AIRE } from './hechizos/aire';
import { FUEGO } from './hechizos/fuego';
import { TIERRA, derribable } from './hechizos/tierra';
import { inventarioVecino } from './inventarios';
import { avisar, romperEstructura, type Mago, type Mundo } from './mundo';
import { puntaBaculo, type Pieza } from './piezas';

/** Hechizos con lógica. */
export const PIEZAS: Record<string, Pieza> = {
  ...FUEGO,
  ...AGUA,
  ...AIRE,
  ...TIERRA,
};

function lanzar(m: Mundo, quien: Mago, ranura: 0 | 1 | 2 | 3, entrada: Entrada): void {
  const j = quien.estado;
  const fallo = (motivo: 'recarga' | 'vacio' | 'suelo' | 'ocupado' | 'sin-objetivo') =>
    avisar(m, j, { tipo: 'fallo', ranura, motivo });

  const id = j.equipo.inventarios[j.inventarioActivo][ranura];
  // Dentro de la Cúpula de Terra solo se puede abrirla, con su mismo botón.
  const encierro = m.estado.estructuras.find((e) => e.dueno === j.id && e.hechizo === 'cupula-de-terra');
  if (encierro) {
    if (id !== encierro.hechizo || encierro.edad < hechizoPorId(id)!.fijos.esperaAbrir) return fallo('ocupado');
    return romperEstructura(m, encierro);
  }
  if (j.preparando) return fallo('ocupado');
  const hechizo = id ? hechizoPorId(id) : undefined;
  if (!hechizo) return fallo('vacio');
  const enBurbuja = m.estado.estructuras.some((e) => e.dueno === j.id && e.hechizo === 'cupula-de-agua');
  if (enBurbuja && hechizo.elemento !== 'agua' && hechizo.elemento !== 'tierra' && hechizo.id !== 'dash') {
    return fallo('ocupado');
  }
  if (j.recargas[hechizo.id]) return fallo('recarga');
  const movimiento = hechizo.categoria === 'movimiento';
  if (movimiento && (quien.pausaMovimiento > 0 || j.estados.atrapado > 0)) return fallo('ocupado');
  if (hechizo.fijos.requiereSuelo && !j.enSuelo) return fallo('suelo');
  if (!PIEZAS[hechizo.id]) return fallo('sin-objetivo'); // aún sin lógica: no gasta recarga

  const stats = calcularStats(hechizo, j.equipo);
  if (hechizo.id === 'derrumbe-dirigido' && !derribable(m, j.id, stats.alcance!, j.pos)) return fallo('sin-objetivo');
  j.recargas[hechizo.id] = { restante: stats.recarga, total: stats.recarga };
  if (movimiento) quien.pausaMovimiento = REGLAS.pausaMovimiento;
  if (hechizo.fijos.carga) {
    j.preparando = { hechizo: hechizo.id, restante: stats.preparacion!, total: stats.preparacion! };
  } else {
    soltar(m, quien, hechizo, stats, entrada);
  }
}

function soltar(m: Mundo, quien: Mago, hechizo: Hechizo, stats: StatsHechizo, entrada: Entrada): void {
  const j = quien.estado;
  const pos = puntaBaculo(j.pos, j.yaw, j.escala);
  m.eventos.push({ tipo: 'lanzar', hechizo: hechizo.id, lanzador: j.id, pos, dir: normaliza(entrada.direccionMira) });
  PIEZAS[hechizo.id](m, quien, hechizo, stats, entrada);
}

export function pasoInventario(m: Mundo, quien: Mago, entrada: Entrada): void {
  const j = quien.estado;
  if (entrada.cambioInventario !== 0) {
    const otro = inventarioVecino(j.equipo, j.inventarioActivo, entrada.cambioInventario);
    if (otro !== j.inventarioActivo) {
      j.inventarioActivo = otro;
      avisar(m, j, { tipo: 'inventario', activo: otro });
    }
  }
}

export function pasoLanzamiento(m: Mundo, quien: Mago, dt: number, entrada: Entrada): void {
  const j = quien.estado;
  pasoInventario(m, quien, entrada);
  if (j.preparando) {
    j.preparando.restante -= dt;
    if (j.preparando.restante <= 1e-9) {
      const hechizo = hechizoPorId(j.preparando.hechizo)!;
      j.preparando = null;
      soltar(m, quien, hechizo, calcularStats(hechizo, j.equipo), entrada);
    }
  }
  if (entrada.lanzar !== null) lanzar(m, quien, entrada.lanzar, entrada);
  pasoBasico(m, quien, entrada);
}
