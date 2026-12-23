import './equipo.css';
import type { Equipo } from '../../contratos';
import { PERSONAJES } from '../../datos/personajes';
import { h } from '../dom';
import type { Contexto, Pantalla, TipoMiniatura } from './tipos';

/** La imagen 3D de una pieza: reserva su sitio y se rellena cuando llega. */
export function miniatura(ctx: Contexto, tipo: TipoMiniatura, id: string, lado: number): HTMLImageElement {
  const img = h('img', { class: 'mini', alt: '', width: lado, height: lado, draggable: 'false' });
  void ctx.miniatura(tipo, id, lado).then((url) => { img.src = url; });
  return img;
}

let espera: ReturnType<typeof setTimeout> | undefined;

/** A los 120 ms el mago se prueba `cambio` (sin guardarlo); `null` lo devuelve a lo suyo. */
function probar(ctx: Contexto, cambio: Partial<Equipo> | null, desde: EventTarget | null, despues?: () => void): void {
  clearTimeout(espera);
  espera = setTimeout(() => {
    // Si la pantalla se ha repintado entretanto, el escenario ya enseña lo que toca.
    if (!(desde as Element).isConnected) return;
    ctx.probar(cambio);
    despues?.();
  }, 120);
}

/**
 * Lo que se señala (ratón, teclado o mando, que mueve el foco): se explica y el mago se lo prueba. Al
 * salir, `volver` deja la explicación en lo puesto; con la misma espera, para no parpadear entre tarjetas.
 */
export function alSenalar(ctx: Contexto, cambio: Partial<Equipo>, accion: () => void, volver: () => void) {
  const entrar = (e: Event) => {
    accion();
    probar(ctx, cambio, e.currentTarget);
  };
  const salir = (e: Event) => probar(ctx, null, e.currentTarget, volver);
  return { onpointerenter: entrar, onfocus: entrar, onpointerleave: salir, onblur: salir };
}

/** Aplica un clic que repinta sin que el teclado pierda el sitio. */
export function sinPerderFoco(e: MouseEvent, repintar: () => void): void {
  const boton = e.currentTarget as HTMLElement;
  const panel = boton.closest('main');
  const botones = () => [...(panel?.querySelectorAll('button') ?? [])];
  const i = botones().indexOf(boton as HTMLButtonElement);
  repintar();
  // `detail` 0: el clic no viene del ratón.
  if (e.detail === 0) botones()[i]?.focus();
}

export const personaje: Pantalla = (panel, ctx) => {
  ctx.encuadrar('cuerpo');
  const descripcion = h('p', { class: 'ficha-personaje', 'aria-live': 'polite' });
  const mirar = (id: string) => {
    descripcion.textContent = PERSONAJES.find((p) => p.id === id)?.descripcion ?? '';
  };

  panel.append(
    h('div', { class: 'equipo personajes' },
      h('h2', {}, 'Elige tu mago'),
      h('p', { class: 'nota' }, 'Solo cambia el aspecto: todos tienen la misma vida y los mismos atributos.'),
      h('div', { class: 'bustos' },
        ...PERSONAJES.map((p) =>
          h('button', {
            class: 'pieza busto',
            'data-id': p.id,
            'aria-pressed': String(p.id === ctx.equipo.personaje),
            ...alSenalar(ctx, { personaje: p.id }, () => mirar(p.id), () => mirar(ctx.equipo.personaje)),
            onclick: (e: MouseEvent) => sinPerderFoco(e, () => {
              ctx.equipo.personaje = p.id;
              ctx.cambiar();
            }),
          }, miniatura(ctx, 'personaje', p.id, 180), h('span', {}, p.nombre)),
        ),
      ),
      descripcion,
    ),
  );
  mirar(ctx.equipo.personaje);
};
