// La vida de un contrincante: placa tallada con nombre, barra con el rastro de lo recién perdido, y los
// estados y la égida como iconos. Vale para la que flota sobre la cabeza y para las fijas de arriba.
import type { EstadosAlterados } from '../contratos';
import { h, marcado, ocultar } from './dom';

export interface DatosPlaca {
  pv: number;
  pvMax: number;
  estados?: Partial<EstadosAlterados>;
  escudo?: { pe: number; peMax: number } | null;
  armadura?: number;
}

type Estado = keyof EstadosAlterados;

/** Cada estado, con su forma: se distinguen sin mirar el color. */
const FIGURAS: Record<Estado | 'egida', { nombre: string; d: string }> = {
  mojado: { nombre: 'Mojado', d: 'M12 2C12 2 4.5 11 4.5 15.5a7.5 7.5 0 0 0 15 0C19.500 11 12 2 12 2Z' },
  marcado: { nombre: 'Marcado', d: 'M13 1c1 5 7 7 7 13.500a8 8 0 0 1-16 0c0-3.500 1.500-5.500 3.500-7 0 2.500 1 4 2.500 4C8.500 7 10 3.500 13 1Z' },
  ralentizado: { nombre: 'Ralentizado', d: 'M4 2h16v4l-5.500 6 5.500 6v4H4v-4l5.500-6L4 6Z' },
  atrapado: { nombre: 'Atrapado', d: 'M2 3h20v3.500H2ZM2 17.500h20V21H2ZM4 6.500h3.500v11H4ZM10.250 6.500h3.500v11h-3.500ZM16.500 6.500H20v11h-3.500Z' },
  egida: { nombre: 'Égida', d: 'M12 1.500 21 5v6.500c0 5.500-4 9.500-9 11-5-1.500-9-5.500-9-11V5Z' },
};
const ORDEN: Estado[] = ['mojado', 'marcado', 'ralentizado', 'atrapado'];

/** Los estados puestos, en orden fijo para que no bailen. */
export const estadosActivos = (estados: Partial<EstadosAlterados> = {}): Estado[] =>
  ORDEN.filter((e) => (estados[e] ?? 0) > 0);

/** Golpes menores no hacen destellar la placa: una quemadura la dejaría parpadeando. */
const GOLPE = 4;
export const esGolpe = (antes: number | null, ahora: number): boolean => antes !== null && antes - ahora >= GOLPE;

const figura = (cual: Estado | 'egida', dato = '') => h('i', { class: `estado-rival ${cual}`, title: FIGURAS[cual].nombre },
  marcado(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${FIGURAS[cual].d}"/></svg>`),
  dato ? h('b', {}, dato) : null);

export interface Placa {
  raiz: HTMLElement;
  /** Devuelve `true` si ha cambiado algo que altera su tamaño. */
  pintar(datos: DatosPlaca): boolean;
}

export interface OpcionesPlaca {
  nombre?: string;
  /** Enseña «vida / máxima»; sin él, solo la vida. */
  conMaxima?: boolean;
  /** Lo que acompaña a la marca, como el daño por segundo en Práctica. */
  marca?: string;
  /** Clases y atributos de la raíz. */
  clase: string;
  atributos?: Record<string, string>;
  /** Rayas sobre la barra, en porcentaje: las furias de un jefe. */
  rayas?: number[];
  /** Marca propia de este rival (0 a 2): la misma sobre su cabeza, arriba y en su flecha. */
  marcaRival?: number;
}

const poner = (el: HTMLElement, texto: string) => { if (el.textContent !== texto) el.textContent = texto; };

/** La marca de un rival: triángulo, cuadrado o círculo. */
export const marcaRival = (cual: number): HTMLElement => h('i', { class: `marca marca-${cual % 3}`, 'aria-hidden': 'true' });

export function crearPlaca({ nombre, conMaxima, marca = '', clase, atributos, rayas = [], marcaRival: suya }: OpcionesPlaca): Placa {
  const relleno = h('div', { class: 'relleno' });
  const rastro = h('div', { class: 'rastro' });
  const texto = h('span', { class: 'cuanto' });
  const rotulo = nombre === undefined ? null : h('em', {}, suya === undefined ? null : marcaRival(suya), nombre);
  const iconos = h('div', { class: 'estados-rival', hidden: true });
  const cuerpo = h('div', { class: 'placa-cuerpo' },
    rotulo,
    h('div', { class: 'surco' }, rastro, relleno, ...rayas.map((x) => h('i', { class: 'raya', style: `left:${x}%` })), texto));
  const raiz = h('div', { class: `placa ${clase}`, ...atributos }, cuerpo, iconos);
  let antes: number | null = null;
  let firma = '';
  return {
    raiz,
    pintar({ pv, pvMax, estados, escudo, armadura = 0 }) {
      const escala = `scaleX(${Math.max(0, Math.min(1, pv / pvMax))})`;
      if (relleno.style.transform !== escala) relleno.style.transform = rastro.style.transform = escala;
      const vida = String(Math.ceil(Math.max(0, pv)));
      poner(texto, pv <= 0 ? 'Caído' : `${conMaxima ? `${vida} / ${pvMax}` : vida}${armadura > 0 ? ` +${Math.ceil(armadura)}` : ''}`);
      raiz.classList.toggle('sin-vida', pv <= 0);
      if (esGolpe(antes, pv)) {
        // Quitar, forzar y poner: el destello vuelve a empezar aunque siga el anterior.
        cuerpo.classList.remove('recibe');
        void cuerpo.offsetWidth;
        cuerpo.classList.add('recibe');
      }
      antes = pv;
      const activos = estadosActivos(estados);
      const pe = escudo ? String(Math.ceil(escudo.pe)) : '';
      const nueva = `${activos.join()}|${pe}`;
      if (nueva === firma) return false;
      firma = nueva;
      iconos.replaceChildren(
        ...(escudo ? [figura('egida', pe)] : []),
        ...activos.map((e) => figura(e, e === 'marcado' ? marca : '')));
      ocultar(iconos, !iconos.childElementCount);
      return true;
    },
  };
}
