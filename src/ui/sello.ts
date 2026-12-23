// El sello tallado: el hechizo, la prenda o el conjunto como medallón de piedra con su cristal.
// La forma dice el elemento; la muesca de abajo, la categoría. Los estilos están en sello.css.
import type { Categoria, ElementoHechizo, HechizoId } from '../contratos';
import { icono } from './iconos';
import { h, marcado } from './dom';
import './sello.css';

export type EstadoSello =
  'normal' | 'senalado' | 'elegido' | 'vacio' | 'recargando' | 'listo' | 'bloqueado' | 'mejorado';

export interface OpcionesSello {
  elemento: ElementoHechizo;
  /** Sin él, el sello no lleva icono. */
  id?: HechizoId | null;
  categoria?: Categoria;
  estado?: EstadoSello;
  /** En píxeles; sin él manda la variable `--lado` de quien lo contiene. */
  lado?: number;
  /** Mejoras: cuántas tiene y cuántas están encendidas. */
  muescas?: { total: number; encendidas: number };
  /** Para lectores de pantalla; sin él, el sello es decorativo. */
  nombre?: string;
}

export interface Sello {
  raiz: HTMLElement;
  estado(estado: EstadoSello): void;
  /** Recarga: `lleno` de 0 a 1 rellena el borde; `texto` es el número grande. Con 1 destella una vez. */
  recarga(lleno: number, texto?: string): void;
}

const punto = (angulo: number, radio: number): string =>
  `${(50 + Math.cos(angulo) * radio).toFixed(1)} ${(50 + Math.sin(angulo) * radio).toFixed(1)}`;

/** Borde de ola: diez crestas redondas. */
function ola(): string {
  let d = `M${punto(-Math.PI / 2, 43)}`;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    d += `Q${punto(a + Math.PI / 10, 52)} ${punto(a + Math.PI / 5, 43)}`;
  }
  return `${d}Z`;
}

export const FORMAS: Record<ElementoHechizo, string> = {
  fuego: 'M50 2C57 17 74 20 85 34C96 48 95 68 85 81C76 92 63 97 50 97S24 92 15 81C5 68 4 48 15 34C26 20 43 17 50 2Z',
  agua: ola(),
  aire: 'M50 2L71 24C83 27 93 35 99 47C90 48 85 52 83 60L50 98L17 60C15 52 10 48 1 47C7 35 17 27 29 24Z',
  tierra: 'M27 5H73L97 50L73 95H27L3 50Z',
  neutro: 'M50 1L63 20L85 15L80 37L99 50L80 63L85 85L63 80L50 99L37 80L15 85L20 63L1 50L20 37L15 15L37 20Z',
};

export const MUESCAS: Record<Categoria, string> = {
  ofensiva: 'M50 76L61 94H39Z',
  defensiva: 'M42 78H58V94H42Z',
  movimiento: 'M39 77L51 86L39 95ZM51 77L63 86L51 95Z',
};

const CANDADO = '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="c" d="M9 15V10a7 7 0 0 1 14 0v5h-4v-5a3 3 0 0 0-6 0v5Z"/><path class="b" d="M6 14h20v15H6Z"/><path class="c" d="M14 19h4v6h-4Z"/></svg>';

const dibujo = (forma: string, categoria?: Categoria): string => `<svg viewBox="0 0 100 100" aria-hidden="true">
<path class="piedra" d="${forma}"/>
<path class="talla" d="${forma}" transform="translate(50 50) scale(.81) translate(-50 -50)"/>
<path class="cristal" d="${forma}" transform="translate(50 50) scale(.67) translate(-50 -50)"/>
<path class="faceta" d="M50 19L73 36L50 47L27 36Z"/>
<path class="carril" d="${forma}" transform="translate(50 50) scale(.81) translate(-50 -50)"/>
<path class="luz" d="${forma}" pathLength="100" transform="translate(50 50) scale(.81) translate(-50 -50)"/>
<path class="velo" d="${forma}" transform="translate(50 50) scale(.67) translate(-50 -50)"/>
<path class="destello" d="${forma}"/>
${categoria ? `<circle class="chapa" cx="50" cy="86" r="15"/><path class="muesca" d="${MUESCAS[categoria]}"/>` : ''}
</svg>`;

export function sello(op: OpcionesSello): Sello {
  const numero = h('b', { class: 'sello-numero' });
  const raiz = h('span', {
    class: `sello ${op.elemento}`,
    role: op.nombre ? 'img' : undefined,
    'aria-label': op.nombre,
    'aria-hidden': op.nombre ? undefined : 'true',
  },
    marcado(dibujo(FORMAS[op.elemento], op.categoria), 'sello-forma'),
    op.id ? marcado(icono(op.id, op.elemento), 'sello-icono') : null,
    marcado(CANDADO, 'sello-candado'),
    numero,
    op.muescas
      ? h('span', { class: 'sello-muescas' },
        ...Array.from({ length: op.muescas.total }, (_, i) => h('i', { class: i < op.muescas!.encendidas ? 'encendida' : '' })))
      : null);
  if (op.lado) raiz.style.setProperty('--lado', `${op.lado}px`);
  const luz = raiz.querySelector?.<SVGPathElement>('.luz') ?? null;

  let actual: EstadoSello = 'normal';
  let pintado = -1;
  const estado = (nuevo: EstadoSello) => {
    actual = nuevo;
    raiz.dataset.estado = nuevo;
    if (nuevo !== 'recargando') {
      if (luz) luz.style.strokeDasharray = '';
      pintado = -1;
    }
  };
  estado(op.estado ?? 'normal');

  return {
    raiz,
    estado,
    recarga(lleno, texto = '') {
      if (numero.textContent !== texto) {
        // Se cambia la letra del nodo que ya está: quitarlo y poner otro rehace estilos en cada décima.
        const nodo = numero.firstChild as Text | null;
        if (nodo && texto) nodo.data = texto;
        else numero.textContent = texto;
      }
      if (lleno >= 1) {
        if (actual === 'recargando') estado('listo');
        return;
      }
      if (actual !== 'recargando') estado('recargando');
      // Solo se escribe cuando el borde cambia de verdad: se llama en cada fotograma.
      const paso = Math.round(Math.max(0, lleno) * 100);
      if (paso !== pintado) {
        pintado = paso;
        if (luz) luz.style.strokeDasharray = `${paso} 100`;
      }
    },
  };
}
