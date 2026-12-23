// Básicos de los clics: el ataque y la Égida elegidos. No ocupan huecos.
import type { Entrada } from '../contratos';
import { hechizoPorId } from '../datos/hechizos';
import { calcularStats } from '../stats';
import { normaliza } from './geometria';
import { avisar, type Mago, type Mundo } from './mundo';
import { abanico, puntaBaculo } from './piezas';

const disparo = abanico();

/** Égida viva: tras un rato sin recibir golpes se cura sola. */
export function curarEscudo(m: Mundo, quien: Mago, dt: number): void {
  const { escudo } = quien.estado;
  if (!escudo) return;
  const { cura, espera } = hechizoPorId(escudo.hechizo)!.fijos;
  if (!cura) return;
  // Solo cuenta la parte del paso que cae después de la espera: no depende de los fotogramas.
  const tiempo = Math.min(dt, m.estado.tiempo - quien.ultimoGolpe - espera);
  if (tiempo > 0) escudo.pe = Math.min(escudo.peMax, escudo.pe + cura * tiempo);
}

export function pasoBasico(m: Mundo, quien: Mago, entrada: Entrada): void {
  if (!entrada.basico) return;
  const j = quien.estado;
  const escudo = entrada.basico === 'escudo';
  const hechizo = hechizoPorId(escudo
    ? (j.equipo.escudoBasico ?? 'egida-arcana')
    : (j.equipo.ataqueBasico ?? 'dardo-arcano'))!;
  // El ataque se repite mientras se mantiene el clic: sus esperas no avisan.
  const fallo = (motivo: 'recarga' | 'ocupado') => {
    if (escudo) avisar(m, j, { tipo: 'fallo', ranura: 'escudo', motivo });
  };
  if (j.preparando || m.estado.estructuras.some((e) => e.dueno === j.id && e.hechizo === 'cupula-de-terra')) {
    return fallo('ocupado');
  }
  if (escudo && j.escudo) return fallo('ocupado');
  if (j.recargas[hechizo.id]) return fallo('recarga');

  const stats = calcularStats(hechizo, j.equipo);
  m.eventos.push({
    tipo: 'lanzar', hechizo: hechizo.id, lanzador: j.id, pos: puntaBaculo(j.pos, j.yaw, j.escala),
    dir: normaliza(entrada.direccionMira),
  });
  if (escudo) {
    // Su recarga empieza cuando se rompe.
    j.escudo = { hechizo: hechizo.id, pe: stats.estructura!, peMax: stats.estructura! };
    return;
  }
  j.recargas[hechizo.id] = { restante: stats.recarga, total: stats.recarga };
  disparo(m, quien, hechizo, stats, entrada);
}
