import type { Categoria, Elemento, Equipo, Hechizo, LineaMejora } from '../../contratos';
import { BASICOS, hechizoPorId } from '../../datos/hechizos';
import type { Accion } from '../../entrada/ajustes';
import { botonDe, teclaDe } from '../teclas';
import { nuevos } from '../../progreso';
import { calcularStats, fijosDe } from '../../stats';
import { PARA_QUE, curaBasico } from '../basicos';
import { fichaDano } from '../dano';
import { h, marcado } from '../dom';
import { asignar, equipados, huecosDe, vaciar, type Hueco } from '../equipo';
import { FORMAS, MUESCAS, sello } from '../sello';
import { rellenar } from '../rellenar';
import { cambio, CATEGORIAS, cifra, ELEMENTOS, ESTADISTICAS, nombreElemento, numero, ORDEN_STATS } from '../textos';
import type { Contexto, Pantalla } from './tipos';
import './hechizos.css';

let filtroElemento: Elemento | 'todos' = 'todos';
let filtroCategoria: Categoria | 'todas' = 'todas';
let seleccion: Hueco = { inventario: 0, ranura: 0 };
let ficha: string | null = null;
let arrastrado: string | null = null;
let desplazamientoCatalogo = 0;
let cifrasAbiertas = false;
/** Lo que había antes de «Vaciar todo», durante unos segundos. */
let vaciado: { equipo: Equipo; inventarios: Equipo['inventarios'] } | null = null;
let olvidar: ReturnType<typeof setTimeout> | undefined;
const SEGUNDOS_DESHACER = 6;
const LINEAS: Record<LineaMejora, string> = { dano: 'Daño', recarga: 'Recarga', duracion: 'Duración', alcance: 'Alcance' };

export const hechizos: Pantalla = (panel, ctx) => {
  const porId = new Map(ctx.hechizos.map((x) => [x.id, x]));
  const visibles = ctx.hechizos.filter(
    (x) =>
      (filtroElemento === 'todos' || x.elemento === filtroElemento) &&
      (filtroCategoria === 'todas' || x.categoria === filtroCategoria),
  );
  const enFicha =
    porId.get(ficha ?? '') ??
    hechizoPorId(ficha ?? '') ??
    porId.get(ctx.equipo.inventarios[seleccion.inventario][seleccion.ranura] ?? '') ??
    visibles[0];

  const chip = <T extends string>(valor: T, texto: string | Node, activo: T, elegir: (v: T) => void, nombre?: string) =>
    h('button', {
      class: `chip ${valor}${nombre ? ' de-forma' : ''}`,
      'aria-label': nombre,
      title: nombre,
      'aria-pressed': String(valor === activo),
      onclick: () => {
        elegir(valor);
        ctx.cambiar();
      },
    }, texto);

  const panelFicha = h('aside', { class: 'ficha panel' }, ...(enFicha ? fichaCorta(enFicha, ctx) : []));
  // En el centro, el mago lanza de verdad lo que se señala.
  const lanzar = (id: string) => {
    ctx.encuadrar('lanzar');
    ctx.lanzarVista(id);
  };
  const mostrar = (x: Hechizo) => {
    panelFicha.replaceChildren(...fichaCorta(x, ctx));
    lanzar(x.id);
  };
  const recientes = ctx.partida ? nuevos(ctx.partida) : new Set<string>();

  const enElCatalogo = (x: Hechizo) => {
    const donde = huecosDe(ctx.equipo, x.id);
    return h('button', {
      class: `hechizo ${x.elemento}`,
      'data-id': x.id,
      draggable: 'true',
      'aria-pressed': String(donde.length > 0),
      onmouseenter: () => mostrar(x),
      onfocus: () => mostrar(x),
      ondragstart: (e: DragEvent) => {
        arrastrado = x.id;
        e.dataTransfer?.setData('text/plain', x.id);
      },
      onclick: () => {
        asignar(ctx.equipo, x.id, seleccion);
        ficha = x.id;
        seleccion = siguienteLibre(ctx, seleccion);
        ctx.cambiar();
      },
    },
    sello({ elemento: x.elemento, id: x.id, categoria: x.categoria, estado: donde.length ? 'elegido' : 'normal' }).raiz,
    h('span', {}, x.nombre),
    recientes.has(x.id) ? h('em', { class: 'nuevo' }, 'Nuevo') : null,
    // Inventario y la tecla (o el botón) que lanza ese hueco.
    donde.length
      ? h('span', { class: 'marcas-hueco' }, ...donde.map((d) =>
        h('small', {}, `${d.inventario + 1}·`, teclaDe(`hechizo${d.ranura + 1}` as Accion, 'span'))))
      : null);
  };

  const catalogo = h('div', { class: 'catalogo estante' },
    ...(Object.keys(ELEMENTOS) as Elemento[]).flatMap((elemento) => {
      const suyos = visibles.filter((x) => x.elemento === elemento);
      return suyos.length
        ? [h('h3', { class: elemento }, ELEMENTOS[elemento]), h('div', { class: 'balda' }, ...suyos.map(enElCatalogo))]
        : [];
    }),
  );

  // En cuanto se vuelve a equipar algo (u otro equipo), ya no hay nada que deshacer.
  if (vaciado && (vaciado.equipo !== ctx.equipo || equipados(ctx.equipo).length)) vaciado = null;

  const inventarios = ctx.equipo.inventarios.map((inventario, i) =>
    h('section', { class: `inventario${seleccion.inventario === i ? ' en-uso' : ''}` },
      h('h3', {}, `Inventario ${i + 1}`),
      h('div', { class: 'huecos' }, ...inventario.map((id, ranura) => {
        const x = id ? porId.get(id) : undefined;
        const hueco = { inventario: i, ranura };
        const activo = seleccion.inventario === i && seleccion.ranura === ranura;
        return h('div', { class: `hueco ${x?.elemento ?? 'libre'}${activo ? ' activo' : ''}` },
          h('button', {
            class: 'contenido',
            'data-hueco': `${i}-${ranura}`,
            draggable: x ? 'true' : undefined,
            title: x?.nombre ?? 'Vacío',
            onclick: () => {
              seleccion = hueco;
              ficha = x?.id ?? ficha;
              ctx.cambiar();
            },
            oncontextmenu: (e: Event) => {
              e.preventDefault();
              vaciar(ctx.equipo, hueco);
              seleccion = hueco;
              ctx.cambiar();
            },
            onmouseenter: () => x && mostrar(x),
            onfocus: () => x && mostrar(x),
            ondragstart: () => (arrastrado = x?.id ?? null),
            ondragover: (e: Event) => e.preventDefault(),
            ondrop: (e: Event) => {
              e.preventDefault();
              if (!arrastrado || !porId.has(arrastrado)) return;
              asignar(ctx.equipo, arrastrado, hueco);
              arrastrado = null;
              ctx.cambiar();
            },
          },
          teclaDe(`hechizo${ranura + 1}` as Accion),
          sello({ elemento: x?.elemento ?? 'neutro', id: x?.id, categoria: x?.categoria, estado: x ? 'normal' : 'vacio' }).raiz,
          h('span', { class: 'oculto' }, x?.nombre ?? 'Vacío')),
          x ? h('button', {
            class: 'quitar',
            title: 'Vaciar hueco',
            'aria-label': `Quitar ${x.nombre}`,
            onclick: () => {
              vaciar(ctx.equipo, hueco);
              seleccion = hueco;
              ctx.cambiar();
            },
          }, '×') : null);
      })),
    ),
  );

  panel.append(h('div', { class: 'libro' },
    h('section', { class: 'coleccion-hechizos panel' },
      h('h2', { class: 'oculto' }, 'Hechizos'),
      h('div', { class: 'fila filtros' },
        chip('todos', 'Todos', filtroElemento, (v) => (filtroElemento = v)),
        // Cada elemento, con la forma de su sello; el nombre, al señalar y para lectores de pantalla.
        ...(Object.keys(ELEMENTOS) as Elemento[]).map((e) =>
          chip<Elemento | 'todos'>(e, marcado(`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${FORMAS[e]}"/></svg>`),
            filtroElemento, (v) => (filtroElemento = v), ELEMENTOS[e])),
        h('span', { class: 'corte' }),
        chip('todas', 'Todas', filtroCategoria, (v) => (filtroCategoria = v)),
        ...(Object.keys(CATEGORIAS) as Categoria[]).map((c) =>
          chip<Categoria | 'todas'>(c, marcado(`<svg viewBox="34 72 32 26" aria-hidden="true"><path d="${MUESCAS[c]}"/></svg>`),
            filtroCategoria, (v) => (filtroCategoria = v), CATEGORIAS[c]))),
      catalogo),
    h('div', { class: 'hueco-escena', 'data-hueco': true }),
    panelFicha,
    h('section', { class: 'equipados panel' },
      ...inventarios,
      basicos(ctx, mostrar),
      h('div', { class: 'pie-equipados' },
        h('button', { class: 'chip', 'data-suena': 'equipar', title: 'Rellenar: defensa, movimiento y ataque en cada inventario, según tu ropa.', onclick: () => { rellenar(ctx.equipo, ctx.hechizos); ctx.cambiar(); } }, 'Rellenar huecos'),
        h('button', {
          class: 'chip vaciar-todo',
          onclick: () => {
            clearTimeout(olvidar);
            if (vaciado) {
              ctx.equipo.inventarios.forEach((inventario, i) => inventario.splice(0, 4, ...vaciado!.inventarios[i]));
              vaciado = null;
            } else {
              if (!equipados(ctx.equipo).length) return;
              vaciado = { equipo: ctx.equipo, inventarios: structuredClone(ctx.equipo.inventarios) };
              for (const inventario of ctx.equipo.inventarios) inventario.fill(null);
              seleccion = { inventario: 0, ranura: 0 };
              olvidar = setTimeout(() => {
                vaciado = null;
                const boton = document.querySelector('.vaciar-todo');
                if (boton) boton.textContent = 'Vaciar todo';
              }, SEGUNDOS_DESHACER * 1000);
            }
            ctx.cambiar();
          },
        }, vaciado ? 'Deshacer' : 'Vaciar todo'),
        h('span', { class: 'nota' }, `${equipados(ctx.equipo).length} de 12 equipados`),
        h('span', { class: 'nota solo-teclado' }, 'Elige un hueco y haz clic en un hechizo, o arrástralo. Clic derecho vacía.'),
        h('span', { class: 'nota solo-mando' },
          botonDe(0), ' elige un hueco y luego un hechizo; × lo vacía. ', botonDe(1), ' vuelve atrás.')))));

  catalogo.scrollTop = desplazamientoCatalogo;
  catalogo.addEventListener('scroll', () => (desplazamientoCatalogo = catalogo.scrollTop));
  if (enFicha) lanzar(enFicha.id);
};

/** Qué hace y las tres cifras que deciden; el resto, en «Ver cifras». */
function fichaCorta(x: Hechizo, ctx: Contexto): HTMLElement[] {
  const [nombre, tipo, ...resto] = contenidoFicha(x, ctx);
  const stats = calcularStats(x, ctx.equipo);
  const claves = (['dano', 'recarga', 'alcance'] as const).flatMap((estadistica) => {
    const base = x.base[estadistica];
    const puesto = stats[estadistica];
    if (base === undefined || puesto === undefined) return [];
    const marca = cambio(estadistica, base, puesto);
    const texto = estadistica === 'dano'
      ? fichaDano({ ...x, fijos: fijosDe(x, ctx.equipo) }, stats).celda
      : cifra(x.id, estadistica, puesto);
    return [h('div', { class: marca },
      h('dt', {}, ESTADISTICAS[estadistica].nombre),
      h('dd', {}, `${texto}${marca === 'mejor' ? ' ▲' : marca === 'peor' ? ' ▼' : ''}`))];
  });
  // Lo que va antes de la tabla es la explicación; la tabla y lo de después, las cifras.
  const corte = resto.findIndex((el) => (el as { tagName?: string; etiquetaHtml?: string }).tagName === 'TABLE'
    || (el as { etiquetaHtml?: string }).etiquetaHtml === 'table');
  // Las contras, a la vista: es lo último de la ficha completa.
  const contras = resto[resto.length - 1];
  const cifras = h('details', { class: 'cifras', open: cifrasAbiertas }, h('summary', {}, 'Ver cifras'), ...resto.slice(corte, -1));
  const mejorado = Object.entries(ctx.equipo.mejoras?.[x.id] ?? {}).filter(([, nivel]) => nivel);
  cifras.addEventListener('toggle', () => (cifrasAbiertas = cifras.open));
  return [
    h('header', { class: x.elemento },
      sello({ elemento: x.elemento, id: x.id, categoria: x.categoria, lado: 76 }).raiz,
      h('div', {}, nombre, tipo)),
    ...resto.slice(0, corte),
    ...(huecosDe(ctx.equipo, x.id).length > 1
      ? [h('p', { class: 'mejorado' }, 'Comparte recarga en todos los inventarios')] : []),
    h('dl', { class: 'claves' }, ...claves),
    ...(mejorado.length
      ? [h('p', { class: 'mejorado' }, 'Mejoras: ', mejorado.map(([linea, nivel]) => `${LINEAS[linea as LineaMejora]} ${'◆'.repeat(nivel!)}`).join(' · '))]
      : []),
    contras,
    cifras,
  ];
}

/** Los dos clics del ratón: un ataque y una égida a elegir. No ocupan huecos. */
function basicos(ctx: Contexto, mostrar: (x: Hechizo) => void): HTMLElement {
  const fila = (titulo: string, categoria: Categoria, accion: 'dardo' | 'egida', elegido: string, elegir: (id: string) => void) =>
    h('div', { class: 'opciones', role: 'group', 'aria-label': titulo },
      h('h4', {}, titulo, ' ', teclaDe(accion)),
      ...BASICOS.filter((x) => x.categoria === categoria
        && (!ctx.partida || ctx.partida.desbloqueados.basicos.includes(x.id))).map((x) =>
        h('button', {
          class: 'hechizo neutro',
          'data-id': x.id,
          'aria-pressed': String(x.id === elegido),
          title: x.nombre,
          onmouseenter: () => mostrar(x),
          onfocus: () => mostrar(x),
          onclick: () => {
            elegir(x.id);
            ficha = x.id;
            ctx.cambiar();
          },
        },
        sello({ elemento: x.elemento, id: x.id, categoria: x.categoria, estado: x.id === elegido ? 'elegido' : 'normal' }).raiz,
        h('span', { class: 'oculto' }, x.nombre),
        ctx.partida && nuevos(ctx.partida).has(x.id) ? h('em', { class: 'nuevo' }, 'Nuevo') : null)));

  return h('section', { class: 'basicos' },
    h('h3', {}, 'Básicos', h('small', {}, ' No ocupan huecos.')),
    fila('Ataque', 'ofensiva', 'dardo', ctx.equipo.ataqueBasico,
      (id) => (ctx.equipo.ataqueBasico = id as Equipo['ataqueBasico'])),
    fila('Égida', 'defensiva', 'egida', ctx.equipo.escudoBasico,
      (id) => (ctx.equipo.escudoBasico = id as Equipo['escudoBasico'])));
}

function siguienteLibre(ctx: Contexto, desde: Hueco): Hueco {
  const inicio = desde.inventario * 4 + desde.ranura;
  for (let paso = 1; paso <= 12; paso++) {
    const i = (inicio + paso) % 12;
    if (ctx.equipo.inventarios[Math.floor(i / 4)][i % 4] === null) {
      return { inventario: Math.floor(i / 4), ranura: i % 4 };
    }
  }
  return desde;
}

export function contenidoFicha(x: Hechizo, ctx: Contexto): HTMLElement[] {
  const stats = calcularStats(x, ctx.equipo);
  // Los `fijos` también suben con las mejoras del Coliseo.
  const puestos = fijosDe(x, ctx.equipo);
  const danoBase = fichaDano(x, x.base);
  const danoPuesto = fichaDano({ ...x, fijos: puestos }, stats);
  const filas = ORDEN_STATS.flatMap((estadistica) => {
    const base = x.base[estadistica];
    const efectivo = stats[estadistica];
    if (base === undefined || efectivo === undefined) return [];
    const marca = cambio(estadistica, base, efectivo);
    return [h('tr', { class: marca },
      h('th', {}, ESTADISTICAS[estadistica].nombre),
      h('td', { class: 'base' }, estadistica === 'dano' ? danoBase.celda : cifra(x.id, estadistica, base)),
      h('td', {}, `${estadistica === 'dano' ? danoPuesto.celda : cifra(x.id, estadistica, efectivo)}${marca === 'mejor' ? ' ▲' : marca === 'peor' ? ' ▼' : ''}`))];
  });
  // La protección del armado es fija: el equipo no la cambia.
  const pe = x.fijos.pe;
  if (pe !== undefined) {
    const texto = cifra(x.id, 'estructura', pe);
    filas.push(h('tr', { class: puestos.pe > pe ? 'mejor' : '' },
      h('th', {}, 'Protección'), h('td', { class: 'base' }, texto), h('td', {}, cifra(x.id, 'estructura', puestos.pe))));
  }
  const absorbe = x.fijos.absorbe;
  if (absorbe !== undefined) {
    const texto = `${numero(absorbe * 100)} % de cada golpe`;
    filas.push(h('tr', {}, h('th', {}, 'Absorbe'), h('td', { class: 'base' }, texto), h('td', {}, texto)));
  }
  danoPuesto.extras.forEach(([nombre, valor], i) =>
    filas.push(h('tr', {}, h('th', {}, nombre), h('td', { class: 'base' }, danoBase.extras[i][1]), h('td', {}, valor))));
  const cura = curaBasico(x);
  if (cura) filas.push(h('tr', {}, h('th', {}, 'Se cura'), h('td', { class: 'base' }, cura), h('td', {}, cura)));
  return [
    h('h3', { class: x.elemento }, x.nombre),
    h('small', {}, `${nombreElemento(x.elemento)} · ${CATEGORIAS[x.categoria]}`),
    ...(PARA_QUE[x.id] ? [h('p', {}, h('b', {}, PARA_QUE[x.id]))] : []),
    h('p', {}, x.descripcion),
    // Con qué se usa un básico, con lo que tenga asignado.
    ...(x.elemento === 'neutro'
      ? [h('p', { class: 'nota' }, 'Se usa con ', teclaDe(x.categoria === 'defensiva' ? 'egida' : 'dardo'),
          x.categoria === 'defensiva' ? '.' : '. Mantenlo para repetir.')]
      : []),
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Base'), h('th', {}, 'Con tu equipo'))),
      h('tbody', {}, ...filas)),
    ...(danoPuesto.aviso ? [h('p', { class: 'nota' }, danoPuesto.aviso)] : []),
    h('p', { class: 'nota' }, x.contrarrestes),
  ];
}
