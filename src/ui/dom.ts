type Hijo = Node | string | number | false | null | undefined;

/** Crea un elemento: h('button', { class: 'x', onclick: f }, 'texto', otro). */
export function h<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  props: Record<string, unknown> = {},
  ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(props)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (clave.startsWith('on') && typeof valor === 'function') {
      el.addEventListener(clave.slice(2), valor as EventListener);
    } else if (clave === 'class') el.className = String(valor);
    else el.setAttribute(clave, valor === true ? '' : String(valor));
  }
  for (const hijo of hijos) {
    if (hijo === false || hijo === null || hijo === undefined) continue;
    el.append(hijo instanceof Node ? hijo : String(hijo));
  }
  return el;
}

/** Elemento a partir de marcado propio (iconos y gráficos SVG). */
export function marcado(html: string, clase = ''): HTMLSpanElement {
  const span = h('span', { class: clase });
  span.innerHTML = html;
  return span;
}

/** Esconde o enseña solo si cambia: reescribir `hidden` en cada fotograma rehace estilos aunque valga lo mismo. */
export function ocultar(el: HTMLElement, oculto: boolean): void {
  if (el.hidden !== oculto) el.hidden = oculto;
}
