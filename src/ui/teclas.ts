/**
 * La única forma de escribir una tecla reasignable en pantalla. Cada etiqueta recuerda su acción y se
 * reescribe cuando cambian los ajustes, el dispositivo o el mando, sin repintar la pantalla.
 */
import { versionAjustes, type Accion } from '../entrada/ajustes';
import { dispositivo } from '../entrada/dispositivo';
import { etiqueta, nombreBoton, versionNombres } from '../entrada/nombres';
import { h } from './dom';

export const teclaDe = (accion: Accion, elemento: 'kbd' | 'span' = 'kbd') =>
  h(elemento, { 'data-tecla': accion }, etiqueta(accion));

/** Botones fijos de los menús (A, B): cambian de nombre entre Xbox y PlayStation. */
export const botonDe = (boton: number) => h('kbd', { 'data-boton': boton }, nombreBoton(boton));

let escrito = '';

/** Se llama en cada fotograma: solo toca el documento cuando algo ha cambiado. */
export function refrescarTeclas(raiz: ParentNode): void {
  const clave = `${dispositivo()} ${versionAjustes()} ${versionNombres()}`;
  if (clave === escrito) return;
  escrito = clave;
  for (const el of raiz.querySelectorAll('[data-tecla]')) el.textContent = etiqueta(el.getAttribute('data-tecla') as Accion);
  for (const el of raiz.querySelectorAll('[data-boton]')) el.textContent = nombreBoton(Number(el.getAttribute('data-boton')));
}
