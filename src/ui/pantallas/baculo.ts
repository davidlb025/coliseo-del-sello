import './equipo.css';
import type { Baculo } from '../../contratos';
import { BACULOS, EJES_BACULO } from '../../datos/baculos';
import { nuevos } from '../../progreso';
import { arana } from '../arana';
import { h, marcado } from '../dom';
import { cambio, porcentaje } from '../textos';
import { listaCambios, type Diferencia } from './atuendo';
import { alSenalar, miniatura, sinPerderFoco } from './personaje';
import type { Pantalla } from './tipos';

let verCifras = false;

/** Qué sube y qué baja al cambiar de báculo, eje a eje. */
export function diferenciasBaculo(puesto: Baculo, otro: Baculo): Diferencia[] {
  return EJES_BACULO.flatMap(({ eje, nombre, estadistica, niveles }) => {
    const antes = niveles[puesto.ejes[eje] - 1];
    const despues = niveles[otro.ejes[eje] - 1];
    const efecto = cambio(estadistica, 1 + antes, 1 + despues);
    // El eje se llama «Precisión», que es lo contrario de la dispersión: la cifra cambia de signo.
    const signo = estadistica === 'dispersion' ? -1 : 1;
    return efecto === 'igual' ? [] : [{ que: nombre, antes: antes * signo, despues: despues * signo, efecto }];
  });
}

export const baculo: Pantalla = (panel, ctx) => {
  ctx.encuadrar('baculo');
  const puesto = BACULOS.find((b) => b.id === ctx.equipo.baculo) ?? BACULOS[0];
  const libres = ctx.partida?.desbloqueados.baculos;
  const recientes = ctx.partida ? nuevos(ctx.partida) : new Set<string>();

  const detalle = h('section', { class: 'detalle', 'aria-live': 'polite' });
  const mirar = (b: Baculo) => detalle.replaceChildren(
    h('header', {}, h('h3', {}, b.nombre), h('small', {}, b === puesto ? 'El que llevas' : `Frente a ${puesto.nombre}`)),
    marcado(arana(puesto, b === puesto ? undefined : b, 22), 'grafico'),
    h('p', {}, b.descripcion),
    ...(b === puesto ? [] : [listaCambios(diferenciasBaculo(puesto, b))]),
  );

  panel.append(
    h('div', { class: 'equipo armero' },
      h('div', { class: 'fila' },
        h('h2', {}, 'Báculo'),
        h('button', {
          class: 'ver-cifras',
          'aria-pressed': String(verCifras),
          onclick: (e: MouseEvent) => sinPerderFoco(e, () => {
            verCifras = !verCifras;
            ctx.cambiar();
          }),
        }, 'Ver cifras')),
      ...(verCifras ? [tabla(puesto)] : [
        h('div', { class: 'piezas' },
          ...BACULOS.filter((b) => !libres || libres.includes(b.id)).map((b) =>
            h('button', {
              class: 'pieza',
              'data-id': b.id,
              'aria-pressed': String(b === puesto),
              ...alSenalar(ctx, { baculo: b.id }, () => mirar(b), () => mirar(puesto)),
              onclick: (e: MouseEvent) => sinPerderFoco(e, () => {
                ctx.equipo.baculo = b.id;
                ctx.cambiar();
              }),
            },
            miniatura(ctx, 'baculo', b.id, 72),
            h('span', {}, b.nombre),
            recientes.has(b.id) ? h('em', { class: 'nuevo' }, 'Nuevo') : null))),
        detalle,
      ])),
  );
  mirar(puesto);
};

/** La letra pequeña: qué vale cada nivel, con el de tu báculo marcado. */
function tabla(puesto: Baculo): HTMLElement {
  return h('div', { class: 'cifras' },
    h('h3', {}, 'Qué significa cada nivel'),
    h('table', {},
      h('thead', {}, h('tr', {},
        h('th', {}, 'Atributo'), h('th', {}, 'Qué cambia'),
        ...[1, 2, 3, 4, 5].map((n) => h('th', {}, n)))),
      h('tbody', {}, ...EJES_BACULO.map((ficha) =>
        h('tr', {},
          h('th', {}, ficha.nombre),
          h('td', {}, ficha.queCambia),
          ...ficha.niveles.map((valor, i) =>
            h('td', { class: puesto.ejes[ficha.eje] === i + 1 ? 'elegido' : '' },
              valor === 0 ? 'Base' : porcentaje(valor))))))));
}
