// Quién te pega: la frase de la caída. El arco de la pantalla está en hudEnemigos.
import type { EstadoMundo, Evento, HechizoId } from '../contratos';
import { hechizoPorId } from '../datos/hechizos';
import { ATAQUES_MONSTRUO } from '../sim/monstruos/fichas';

const nombreDe = (id: HechizoId): string | undefined =>
  (hechizoPorId(id) ?? ATAQUES_MONSTRUO.find((a) => a.id === id))?.nombre;

/** Cuánto atrás se mira para decir quién te ha derribado, en segundos. */
const MEMORIA = 3;

/**
 * Se le pasa cada tanda de eventos. Si trae golpes al jugador devuelve la frase que nombra la fuente
 * (autor y hechizo) que más daño le ha hecho en los últimos 3 s; si no trae ninguno, null.
 */
export function memoriaDeGolpes() {
  let golpes: { t: number; fuente: string; cantidad: number; frase: string }[] = [];
  return (eventos: Evento[], estado: EstadoMundo): string | null => {
    let nuevos = false;
    for (const e of eventos) {
      if (e.tipo !== 'dano' || e.objetivo !== estado.jugador.id) continue;
      const con = nombreDe(e.hechizo);
      const quien = [...estado.magos, ...estado.monstruos].find((x) => x.id === e.autor)?.nombre;
      let frase = con ? `Te derribó ${con}.` : '';
      if (e.autor === estado.jugador.id) frase = con ? `Caíste por tu propio ${con}.` : '';
      else if (quien) frase = `Te derribó ${quien}${con ? ` con ${con}` : ''}.`;
      golpes.push({ t: estado.tiempo, fuente: `${e.autor}|${e.hechizo}`, cantidad: e.cantidad, frase });
      nuevos = true;
    }
    if (!nuevos) return null;
    golpes = golpes.filter((g) => g.t >= estado.tiempo - MEMORIA);
    const suma = new Map<string, number>();
    for (const g of golpes) suma.set(g.fuente, (suma.get(g.fuente) ?? 0) + g.cantidad);
    let peor = golpes[0];
    for (const g of golpes) if (suma.get(g.fuente)! > suma.get(peor.fuente)!) peor = g;
    return peor.frase || null;
  };
}
