import './equipo.css';
import './atuendo.css';
import type { Elemento, Equipo, Modificador, Prenda, Ranura } from '../../contratos';
import { EJES_BACULO, LIMITES, baculoPorId } from '../../datos/baculos';
import { CONJUNTO, PRENDAS, conjuntoActivo, piezasPorElemento, prendaPorId } from '../../datos/prendas';
import { hechizoPorId } from '../../datos/hechizos';
import { nuevos } from '../../progreso';
import { h, marcado } from '../dom';
import { FORMAS, sello } from '../sello';
import { alcanceModificador, cambio, type Cambio, ELEMENTOS, ESTADISTICAS, porcentaje, RANURAS } from '../textos';
import { alSenalar, miniatura, sinPerderFoco } from './personaje';
import type { Contexto, Pantalla } from './tipos';

let ranuraActiva: Ranura = 'sombrero';
let verCifras = false;
/** El conjunto que ya estaba completo al pintar por última vez. */
let completado: Elemento | null = null;

const LAS_RANURAS = Object.keys(RANURAS) as Ranura[];
const LOS_ELEMENTOS = Object.keys(ELEMENTOS) as Elemento[];
const LISAS = { sombrero: 'sombrero-liso', ropaje: 'ropaje-liso', botas: 'botas-lisas' } as const;
const nombreHechizo = (id: string) => hechizoPorId(id)?.nombre ?? id;

/** Suma, con su tope, de todo lo que alcanza por igual a lo que dice `donde` (prendas y báculo). */
function total(equipo: Equipo, donde: Modificador): number {
  const baculo = baculoPorId(equipo.baculo);
  const modificadores: Modificador[] = [
    ...LAS_RANURAS.flatMap((r) => prendaPorId(equipo[r])?.modificadores ?? []),
    ...(baculo ? EJES_BACULO.map(({ eje, estadistica, niveles }) => ({ estadistica, porcentaje: niveles[baculo.ejes[eje] - 1] })) : []),
  ];
  const suma = modificadores
    .filter((m) => m.estadistica === donde.estadistica
      && (!m.elemento || m.elemento === donde.elemento)
      && (!m.categoria || m.categoria === donde.categoria)
      && (!m.hechizo || m.hechizo === donde.hechizo))
    .reduce((t, m) => t + m.porcentaje, 0);
  const [minimo, maximo] = LIMITES[donde.estadistica];
  return Math.min(maximo, Math.max(minimo, suma));
}

export interface Diferencia { que: string; antes: number; despues: number; efecto: Cambio; elemento?: Elemento }

/** Qué sube y qué baja si se cambia `equipo` por `otro` (solo prendas; el conjunto va aparte). */
export function diferencias(equipo: Equipo, otro: Equipo): Diferencia[] {
  const alcances = new Map<string, Modificador>();
  for (const e of [equipo, otro]) {
    for (const r of LAS_RANURAS) {
      for (const m of prendaPorId(e[r])?.modificadores ?? []) alcances.set(alcanceModificador(m, nombreHechizo), m);
    }
  }
  return [...alcances].flatMap(([que, m]) => {
    const antes = total(equipo, m);
    const despues = total(otro, m);
    const efecto = cambio(m.estadistica, 1 + antes, 1 + despues);
    const elemento = m.elemento ?? (m.hechizo ? hechizoPorId(m.hechizo)?.elemento : undefined);
    return efecto === 'igual' ? [] : [{ que, antes, despues, efecto, elemento: elemento === 'neutro' ? undefined : elemento }];
  });
}

/** ✓ o ✗ según convenga; el signo de la cifra dice solo si sube o baja. */
export const marcaDe = (efecto: Cambio): string => (efecto === 'peor' ? '✗' : '✓');
const juicio = (efecto: Cambio) => h('span', { class: 'oculto' }, efecto === 'peor' ? 'peor: ' : 'mejor: ');

/** Lista de cambios. */
export function listaCambios(cambios: Diferencia[]): HTMLElement {
  if (!cambios.length) return h('p', { class: 'nota' }, 'Sin cambios en las cifras.');
  return h('ul', { class: 'cambios' }, ...cambios.map((c) =>
    h('li', { class: c.efecto },
      h('b', {}, h('i', { 'aria-hidden': 'true' }, marcaDe(c.efecto)), juicio(c.efecto), ` ${porcentaje(c.despues - c.antes)}`),
      h('span', {}, c.que))));
}

export const atuendo: Pantalla = (panel, ctx) => {
  ctx.encuadrar(ranuraActiva);
  const recientes = ctx.partida ? nuevos(ctx.partida) : new Set<string>();
  const tiene = (p: Prenda) => !ctx.partida || ctx.partida.desbloqueados.prendas.includes(p.id);
  const deRanura = PRENDAS.filter((p) => p.ranura === ranuraActiva);

  // La única línea de resumen del pie.
  const linea = h('p', { class: 'linea', 'aria-live': 'polite' });
  // El detalle se ve en «Ver cifras»; aquí queda para quien usa lector de pantalla.
  const titulo = h('h4', {});
  const totales = h('div', {});
  const premio = h('p', {});
  const comparar = (equipo: Equipo, nombre: string | null) => {
    const { columnas, ganas, pierdes } = resumen(ctx.equipo, equipo);
    titulo.textContent = nombre === null ? 'Tu atuendo'
      : `Si te pones ${nombre}: ${ganas || pierdes ? `ganas ${ganas}, pierdes ${pierdes}` : 'sin cambios'}`;
    totales.replaceChildren(...columnas);
    const completo = conjuntoActivo(equipo);
    premio.textContent = completo ? textoPremio(completo) : '';
  };
  const dice = (texto: string, clase = '') => {
    linea.className = `linea ${clase}`.trim();
    linea.textContent = texto;
  };
  /** Al señalar una prenda: lo que da y quita ya está en su tarjeta; la línea solo avisa del conjunto. */
  const mirar = (equipo: Equipo, prenda: Prenda) => {
    ctx.encuadrar(ranuraActiva);
    const antes = conjuntoActivo(ctx.equipo);
    const despues = conjuntoActivo(equipo);
    if (antes === despues) dice('');
    else if (antes) dice(`Pierdes el conjunto de ${ELEMENTOS[antes]}`, 'peor');
    else dice(`Completas el conjunto de ${ELEMENTOS[despues!]}`, 'mejor');
    comparar(equipo, equipo[prenda.ranura] === ctx.equipo[prenda.ranura] ? null : prenda.nombre);
  };
  /** En reposo: lo puesto. */
  const volver = () => {
    ctx.encuadrar(ranuraActiva);
    const completo = conjuntoActivo(ctx.equipo);
    dice(completo ? `Conjunto de ${ELEMENTOS[completo]} completo: ${saldo(completo)}` : '');
    comparar(ctx.equipo, null);
  };
  /** Al señalar un sello de «vestir»: el mago entero, para que no se le corte el sombrero, y lo que te pones. */
  const mirarConjunto = (equipo: Equipo, elemento: Elemento) => {
    ctx.encuadrar('cuerpo');
    const nombre = ELEMENTOS[elemento];
    const cambia = LAS_RANURAS.some((r) => equipo[r] !== ctx.equipo[r]);
    const antes = conjuntoActivo(ctx.equipo);
    const completo = conjuntoActivo(equipo);
    const piezas = piezasPorElemento(equipo)[elemento]?.length ?? 0;
    if (!cambia) dice(completo ? `Conjunto de ${nombre} completo: ${saldo(completo)}` : `Ya llevas tus prendas de ${nombre}`);
    else if (completo === elemento) dice(`Te pones las 3 prendas de ${nombre}: ${saldo(elemento)}`);
    else {
      const que = piezas === 1 ? `la prenda de ${nombre} que tienes` : `las ${piezas} prendas de ${nombre} que tienes`;
      dice(`Te pones ${que}${antes && antes !== completo ? ` y pierdes el conjunto de ${ELEMENTOS[antes]}` : ''}`);
    }
    comparar(equipo, cambia ? `lo de ${nombre}` : null);
  };
  const vestir = (cambio: Partial<Equipo>) => (e: MouseEvent) => sinPerderFoco(e, () => {
    Object.assign(ctx.equipo, cambio);
    ctx.cambiar();
  });

  const carta = (p: Prenda) => h('button', {
    class: `carta ${p.elemento ?? 'lisa entera'}${tiene(p) ? '' : ' sin-ganar'}`,
    'data-id': p.id,
    // Las tarjetas abrevian: al lector de pantalla se le dan los textos enteros.
    'aria-label': `${p.nombre}${p.elemento ? `, ${ELEMENTOS[p.elemento]}. ${p.textoBonificacion} ${p.textoPenalizacion}` : '. Sin ventajas ni desventajas.'}${tiene(p) ? '' : ' Por ganar.'}`,
    'aria-pressed': String(ctx.equipo[p.ranura] === p.id),
    'aria-disabled': tiene(p) ? undefined : 'true',
    ...alSenalar(ctx, { [p.ranura]: p.id }, () => mirar({ ...ctx.equipo, [p.ranura]: p.id }, p), volver),
    onclick: tiene(p) ? vestir({ [p.ranura]: p.id }) : undefined,
  },
  miniatura(ctx, p.ranura, p.id, 120),
  p.elemento ? sello({ elemento: p.elemento, lado: 26, nombre: ELEMENTOS[p.elemento] }).raiz : null,
  // El texto va junto: las tarjetas de una fila reparten el alto igual entre miniatura y texto.
  h('span', { class: 'texto' },
    h('b', { class: 'nombre' }, p.nombre),
    p.elemento ? null : h('span', { class: 'sin-nada' }, 'Sin ventajas ni desventajas'),
    ...p.modificadores.map((m) => {
      const efecto = cambio(m.estadistica, 1, 1 + m.porcentaje);
      return h('span', { class: `efecto ${efecto}` },
        h('b', {}, `${marcaDe(efecto)} ${porcentaje(m.porcentaje)}`), marca(m), ` ${corto(m)}`);
    }),
    tiene(p) ? (recientes.has(p.id) ? h('em', { class: 'nuevo' }, 'Nuevo') : null) : h('em', { class: 'falta' }, 'Por ganar')));

  /** El sello del conjunto de un elemento: cuántas llevas y, al pulsarlo, vestirte entero con las que tengas. */
  const conjuntoDe = (elemento: Elemento) => {
    const cambios: Partial<Equipo> = {};
    for (const r of LAS_RANURAS) {
      const suyas = PRENDAS.filter((p) => p.ranura === r && p.elemento === elemento && tiene(p));
      if (suyas.length && !suyas.some((p) => p.id === ctx.equipo[r])) cambios[r] = suyas[0].id;
    }
    const llevas = piezasPorElemento(ctx.equipo)[elemento] ?? [];
    const tienes = PRENDAS.filter((p) => p.elemento === elemento && tiene(p)).length;
    const otro = { ...ctx.equipo, ...cambios };
    const completo = llevas.length === 3;
    const vestible = Object.keys(cambios).length > 0;
    // El momento de celebrar: solo la primera vez que se pinta completo.
    const estrena = completo && completado !== elemento;
    const estado = completo ? 'Conjunto completo'
      : !tienes ? 'No tienes piezas'
        : tienes < 3 ? `Tienes ${tienes} de 3`
          : llevas.length ? `Llevas ${llevas.length} de 3` : '';
    return h('button', {
      class: `conjunto ${elemento}${completo ? ' completo' : ''}${estrena ? ' estrena' : ''}`,
      disabled: tienes ? undefined : true,
      // Ya puesto lo que hay: no hace nada, pero conserva el foco del teclado y del mando.
      'aria-disabled': tienes && !vestible ? 'true' : undefined,
      'aria-pressed': String(completo),
      'aria-label': `${ELEMENTOS[elemento]}: ${estado || 'tienes las 3'}. ${vestible ? 'Vestir' : tienes ? 'Ya puesto' : ''}`,
      ...alSenalar(ctx, cambios, () => mirarConjunto(otro, elemento), volver),
      onclick: vestible ? vestir(cambios) : undefined,
    }, trozos(elemento, llevas),
    h('span', {}, h('b', {}, ELEMENTOS[elemento]), estado ? h('small', {}, estado) : null,
      !tienes || completo ? null : h('i', { class: vestible ? 'vestir' : 'puesto' }, vestible ? 'Vestir' : 'Puesto')));
  };

  const lisa = deRanura.find((p) => !p.elemento)!;
  const hueco = h('div', { class: 'lienzo-mago', 'data-hueco': true });
  const huecos = LAS_RANURAS.map((ranura) => {
    const prenda = prendaPorId(ctx.equipo[ranura]);
    return h('button', {
      class: `ranura ${ranura} ${prenda?.elemento ?? 'lisa'}`,
      'aria-pressed': String(ranura === ranuraActiva),
      onclick: (e: MouseEvent) => sinPerderFoco(e, () => {
        ranuraActiva = ranura;
        ctx.cambiar();
      }),
    },
    miniatura(ctx, ranura, ctx.equipo[ranura], 64),
    h('span', {}, h('small', {}, RANURAS[ranura]), h('b', {}, prenda?.nombre ?? '')),
    prenda?.elemento ? sello({ elemento: prenda.elemento, lado: 24, nombre: ELEMENTOS[prenda.elemento] }).raiz : null);
  });

  const escenario = h('div', { class: 'vestidor' }, hueco, ...huecos);
  /** Entra y sale de las cifras con el mismo botón; dentro, además, con B y con Esc (`data-volver`). */
  const alternar = h('button', {
    class: 'ver-cifras',
    'data-volver': verCifras ? true : undefined,
    onclick: (e: MouseEvent) => {
      sinPerderFoco(e, () => {
        verCifras = !verCifras;
        ctx.cambiar();
      });
      // Las dos vistas no tienen los mismos botones: el foco se busca por nombre.
      if (e.detail === 0) panel.querySelector<HTMLButtonElement>('.ver-cifras')?.focus();
    },
  }, verCifras ? '◀ Volver a las prendas' : 'Ver cifras');
  /** Desde las cifras, a la ranura de la prenda elegida. */
  const irA = (ranura: Ranura) => (e: MouseEvent) => {
    ranuraActiva = ranura;
    verCifras = false;
    ctx.cambiar();
    if (e.detail === 0) panel.querySelector<HTMLButtonElement>('.carta[aria-pressed=true]')?.focus();
  };
  panel.append(
    h('div', { class: 'equipo atuendo' },
      escenario,
      h('section', { class: `guardarropa panel${verCifras ? ' detalle' : ''}` },
        h('div', { class: 'fila' },
          h('h2', {}, verCifras ? 'Cifras' : RANURAS[ranuraActiva]),
          alternar),
        ...(verCifras ? [cifras(ctx, irA)] : [
          // Una columna por elemento: el sello del conjunto y sus dos prendas.
          h('div', { class: 'columnas' }, ...LOS_ELEMENTOS.map(conjuntoDe)),
          h('div', { class: 'cartas' }, ...LOS_ELEMENTOS.flatMap((e) => deRanura.filter((p) => p.elemento === e)
            .map((p, fila) => {
              const c = carta(p);
              c.style.gridColumn = String(LOS_ELEMENTOS.indexOf(e) + 1);
              c.style.gridRow = `${fila * 2 + 1} / span 2`;
              return c;
            }))),
          // La lisa no es de ningún elemento: fila propia, a todo el ancho.
          carta(lisa),
          linea,
          h('div', { class: 'oculto' }, titulo, totales, premio),
        ]))),
  );
  if (!verCifras) volver();
  completado = conjuntoActivo(ctx.equipo);
};

/** En las tarjetas y en los totales el sitio es poco. */
const abreviar = (texto: string): string => texto
  .replace('Duración del estado', 'Mojado').replace('Desplazamiento', 'Desplaz.')
  .replace(' · ofensiva', '').replace(/( ·)? defensiva| defensas/, ' def.').replace(/( ·)? movimiento/, ' mov.');

/** El alcance de un efecto en pocas palabras; el elemento lo dice su sello. */
function corto(m: Modificador): string {
  if (m.hechizo) return nombreHechizo(m.hechizo);
  const nombre = ESTADISTICAS[m.estadistica].nombre;
  return abreviar(m.categoria ? `${nombre} · ${m.categoria}` : nombre);
}

/** El sello diminuto del elemento al que afecta. */
function marca(m: Modificador): HTMLElement | null {
  const elemento = m.elemento ?? (m.hechizo ? hechizoPorId(m.hechizo)?.elemento : undefined);
  if (!elemento || elemento === 'neutro') return null;
  return marcado(`<svg viewBox="0 0 100 100" role="img" aria-label="${ELEMENTOS[elemento]}"><title>${ELEMENTOS[elemento]}</title><path d="${FORMAS[elemento]}"/></svg>`,
    `marca ${elemento}`);
}

/**
 * Lo que suman tus prendas a cada elemento, una columna por elemento. Si `visto` cambia algo, la fila
 * dice «antes → después» y si sales ganando.
 */
function resumen(puesto: Equipo, visto: Equipo, enteras = false): { columnas: HTMLElement[]; ganas: number; pierdes: number } {
  const lisas = { ...puesto, ...LISAS };
  let ganas = 0;
  let pierdes = 0;
  // Al comparar solo se enseña lo que cambia: es lo que hay que ver de un vistazo.
  const comparando = LAS_RANURAS.some((r) => puesto[r] !== visto[r]);
  const columnas = LOS_ELEMENTOS.map((elemento) => {
    const alcances = new Map<string, Modificador>();
    for (const equipo of [puesto, visto]) {
      for (const r of LAS_RANURAS) {
        for (const m of prendaPorId(equipo[r])?.modificadores ?? []) {
          const suyo = m.elemento ?? (m.hechizo ? hechizoPorId(m.hechizo)?.elemento : undefined);
          if (suyo === elemento) alcances.set(alcanceModificador(m, nombreHechizo), m);
        }
      }
    }
    const filas = [...alcances].flatMap(([que, m]) => {
      const base = total(lisas, m);
      const antes = total(puesto, m);
      const despues = total(visto, m);
      const va = (a: number, b: number) => cambio(m.estadistica, 1 + a, 1 + b);
      const paso = va(antes, despues);
      if (paso === 'igual' && (comparando || va(base, antes) === 'igual')) return [];
      if (paso === 'mejor') ganas++;
      if (paso === 'peor') pierdes++;
      const efecto = paso === 'igual' ? va(base, antes) : paso;
      const entero = que.replace(` · ${ELEMENTOS[elemento]}`, '');
      const breve = m.hechizo
        ? `${nombreHechizo(m.hechizo)} (${ESTADISTICAS[m.estadistica].nombre.toLowerCase()})`
        : abreviar(entero);
      return [h('li', { class: `${efecto}${paso === 'igual' ? '' : ' cambia'}` },
        ...(enteras ? [h('span', {}, m.hechizo ? breve : entero)]
          : [h('span', { 'aria-hidden': 'true' }, breve), h('span', { class: 'oculto' }, entero)]),
        h('b', {}, h('i', { 'aria-hidden': 'true' }, `${marcaDe(efecto)} `), juicio(efecto),
          paso === 'igual' ? porcentaje(antes) : `${porcentaje(antes)} → ${porcentaje(despues)}`))];
    });
    return h('section', { class: elemento, 'aria-label': ELEMENTOS[elemento] },
      h('h5', {}, marcado(`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${FORMAS[elemento]}"/></svg>`), ELEMENTOS[elemento]),
      h('ul', {}, ...(filas.length ? filas : [h('li', { class: 'nada' }, comparando ? 'Sin cambios' : 'Sin efectos')])));
  });
  return { columnas, ganas, pierdes };
}

const conjuntoEn = (c: (typeof CONJUNTO)[number]) =>
  // Desplazamiento y elevación cambian lo mismo: un solo nombre, «Movimiento».
  (c.estadistica === 'desplazamiento' ? 'Movimiento' : ESTADISTICAS[c.estadistica].nombre);
const DEL_CONJUNTO = CONJUNTO.filter((c) => c.estadistica !== 'elevacion');
const losOtros = (elemento: Elemento) =>
  new Intl.ListFormat('es').format(LOS_ELEMENTOS.filter((e) => e !== elemento).map((e) => ELEMENTOS[e]));
const saldo = (elemento: Elemento) => `tu ${ELEMENTOS[elemento]} mejora, el resto empeora`;

/** Lo que da un conjunto completo, dicho entero. */
function textoPremio(elemento: Elemento): string {
  const fila = (valor: (c: (typeof CONJUNTO)[number]) => number) => DEL_CONJUNTO
    .map((c) => `${conjuntoEn(c)} ${cambio(c.estadistica, 1, 1 + valor(c)) === 'peor' ? 'peor' : 'mejor'} ${porcentaje(valor(c))}`)
    .join(', ');
  return `Conjunto completo. Tu ${ELEMENTOS[elemento]}: ${fila((c) => c.propio)}. ${losOtros(elemento)}: ${fila((c) => c.otros)}.`;
}

/** Sello de tres trozos (sombrero, ropaje y botas), con la forma del elemento: se llena al completarlo. */
function trozos(elemento: Elemento | null, puestas: Ranura[]): HTMLElement {
  const forma = FORMAS[elemento ?? 'neutro'];
  const cunas: Record<Ranura, string> = {
    sombrero: 'M50 50L-19 10V-40H119V10Z',
    ropaje: 'M50 50L119 10V140H50Z',
    botas: 'M50 50V140H-19V10Z',
  };
  return marcado(`<svg viewBox="0 0 100 100" aria-hidden="true">
<clipPath id="forma-conjunto"><path d="${forma}"/></clipPath>
<g clip-path="url(#forma-conjunto)">${LAS_RANURAS.map((r) =>
    `<path class="trozo${puestas.includes(r) ? ' lleno' : ''}" d="${cunas[r]}"/>`).join('')}</g>
<path class="borde" d="${forma}"/></svg>`, `sello-conjunto ${elemento ?? 'neutro'}`);
}

/** La letra pequeña: lo que suman tus prendas, lo que da un conjunto y cada prenda que llevas. */
function cifras(ctx: Contexto, irA: (ranura: Ranura) => (e: MouseEvent) => void): HTMLElement {
  const completo = conjuntoActivo(ctx.equipo);
  const fila = (titulo: string, valor: (c: (typeof CONJUNTO)[number]) => number) =>
    h('tr', {},
      h('th', { scope: 'row' }, titulo),
      ...DEL_CONJUNTO.map((c) => {
        const efecto = cambio(c.estadistica, 1, 1 + valor(c));
        return h('td', { class: efecto },
          h('i', { 'aria-hidden': 'true' }, `${marcaDe(efecto)} `), juicio(efecto), porcentaje(valor(c)));
      }));
  return h('div', { class: 'cifras' },
    h('h3', {}, 'Tu atuendo'),
    h('div', { class: 'totales' }, ...resumen(ctx.equipo, ctx.equipo, true).columnas),
    h('p', { class: 'nota' }, 'El báculo suma sus propios porcentajes antes de aplicar los topes.'),
    h('h3', {}, completo ? `Conjunto de ${ELEMENTOS[completo]}, completo` : 'Conjunto de elemento'),
    h('table', {},
      h('thead', {}, h('tr', {},
        h('th', {}, completo ? 'Lo que te da' : 'Al completarlo'),
        ...DEL_CONJUNTO.map((c) => h('th', { scope: 'col' }, conjuntoEn(c))))),
      h('tbody', {},
        fila(completo ? `Tu ${ELEMENTOS[completo]}` : 'El elemento del conjunto', (c) => c.propio),
        fila(completo ? losOtros(completo) : 'Los otros tres', (c) => c.otros))),
    h('h3', {}, 'Las prendas que llevas'),
    h('div', { class: 'llevas' }, ...LAS_RANURAS.map((ranura) => {
      const p = prendaPorId(ctx.equipo[ranura]);
      return h('button', { class: p?.elemento ?? 'lisa', onclick: irA(ranura) },
        h('small', {}, RANURAS[ranura]),
        h('b', {}, p?.nombre ?? ''),
        ...(p?.elemento
          ? [h('span', { class: 'mejor' }, `✓ ${p.textoBonificacion}`), h('span', { class: 'peor' }, `✗ ${p.textoPenalizacion}`)]
          : [h('span', {}, 'Sin ventajas ni desventajas')]));
    })));
}
