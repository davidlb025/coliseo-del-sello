// El armazón de la preparación, común a Práctica y Coliseo: escenario a pantalla completa, pestañas y paneles.
import type { Enfoque, Equipo, Hechizo } from '../contratos';
import { tomarEscenario } from '../render/escenario';
import { liberarMiniaturas, miniatura } from '../render/miniaturas';
import { MODOS } from '../datos/coliseo';
import type { Partida } from '../progreso';
import { nuevos, sellosLibres } from '../progreso';
import { abrirAjustes } from './ajustes';
import { equipados } from './equipo';
import { crearColocador } from './colocador';
import { vigilarEscenario } from './escenaViva';
import { escenario as coliseoDibujado } from './menuArte';
import { h, marcado } from './dom';
import { sonido } from './sonido';
import { atuendo } from './pantallas/atuendo';
import { baculo } from './pantallas/baculo';
import { hechizos as pantallaHechizos } from './pantallas/hechizos';
import { mejoras } from './pantallas/mejoras';
import { personaje } from './pantallas/personaje';
import type { Contexto, Pantalla, ParteEscena } from './pantallas/tipos';

export interface ConfigPreparacion {
  equipo: Equipo;
  /** Los que se pueden equipar. */
  hechizos: Hechizo[];
  /** Solo en el Coliseo: limita lo que se ofrece y añade la pestaña de mejoras. */
  partida?: Partida;
  guardar(): void;
  entrar(): void;
  alMenu(): void;
  pasoInicial?: number;
  /** Otros rótulos para la barra de abajo: el del modo y el del botón que entra. */
  rotulos?: { modo: string; entrar: string };
  /** Desde la sala del Online: de cualquier pestaña se vuelve con `entrar`, y abajo va cómo están los demás. */
  sala?: { franja: HTMLElement };
}

/** `lado`: el mago a la izquierda y el panel a la derecha. `completo`: la pantalla reparte todo el cuerpo. */
interface Paso { nombre: string; pantalla: Pantalla; diseno: 'lado' | 'completo' }

const PASOS: Paso[] = [
  { nombre: 'Personaje', pantalla: personaje, diseno: 'lado' },
  { nombre: 'Atuendo', pantalla: atuendo, diseno: 'lado' },
  { nombre: 'Báculo', pantalla: baculo, diseno: 'lado' },
  { nombre: 'Hechizos', pantalla: pantallaHechizos, diseno: 'completo' },
];
const MEJORAS: Paso = { nombre: 'Mejoras', pantalla: mejoras, diseno: 'completo' };

/** Monta la preparación en `raiz` y devuelve la función que la desmonta. */
export function preparacion(raiz: HTMLElement, config: ConfigPreparacion): () => void {
  const { equipo, partida } = config;
  const pasos = partida ? [...PASOS, MEJORAS] : PASOS;
  let paso = Math.min(pasos.length - 1, config.pasoInicial ?? 0);

  const pestanas = h('nav', { class: 'pestanas' });
  const escena = h('div', { class: 'escena', 'aria-hidden': 'true' });
  const huecoArmazon = h('div', { class: 'hueco-escena', 'data-hueco': true });
  const panel = h('main', {});
  const nota = h('span', { class: 'nota' });
  const atras = h('button', { 'data-volver': true, onclick: () => (paso === 0 ? config.alMenu() : ir(paso - 1)) });
  // A combatir se entra solo desde Hechizos; desde las mejoras se vuelve allí.
  const HECHIZOS_EN = PASOS.length - 1;
  const siguiente = h('button', {
    class: 'principal',
    'data-volver': Boolean(config.sala),
    onclick: () => (config.sala || paso === HECHIZOS_EN ? entrar() : ir(paso < HECHIZOS_EN ? paso + 1 : HECHIZOS_EN)),
  });
  const pantalla = h('div', { class: `preparar${partida ? ' coliseo' : ''}` },
    h('header', {}, h('h1', {}, 'Coliseo del Sello'), pestanas,
      h('div', { class: 'fila' },
        config.sala ? null : h('button', { onclick: config.alMenu }, 'Menú'),
        h('button', { onclick: () => abrirAjustes(raiz, pintar) }, 'Ajustes'))),
    h('div', { class: 'cuerpo' }, huecoArmazon, panel),
    h('footer', {}, ...(config.sala ? [config.sala.franja] : [atras, nota]), siguiente));
  pantalla.prepend(escena);
  raiz.append(pantalla);

  let parte: ParteEscena = 'cuerpo';
  let pintando = false;
  // Un solo escenario para todos los selectores: vive hasta entrar en combate o salir al menú.
  let escenario: ReturnType<typeof tomarEscenario> | null = null;
  let dibujo: HTMLElement | null = null;
  const situar = crearColocador();
  const colocar = () => {
    if (!escenario) return;
    const { lienzo } = escenario;
    const hueco = panel.querySelector<HTMLElement>('[data-hueco=""]') ?? (huecoArmazon.hidden ? null : huecoArmazon);
    const r = hueco?.getBoundingClientRect();
    lienzo.hidden = !r?.width || !r.height;
    if (lienzo.hidden) return;
    const base = escena.getBoundingClientRect();
    situar(escenario, base.width, base.height, parte, { x: r!.left - base.left, y: r!.top - base.top, ancho: r!.width, alto: r!.height });
  };
  const encuadrar = (nueva: ParteEscena) => {
    parte = nueva;
    // Durante el pintado la pantalla aún no está montada entera: se mide al terminar.
    if (!pintando) colocar();
  };
  const observador = new ResizeObserver(colocar);
  observador.observe(pantalla);
  // Arrastrar en la arena gira al mago; los paneles y las barras se quedan con lo suyo.
  let arrastre: number | null = null;
  pantalla.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    // Lo que se pulsa o se arrastra por sí mismo se queda con su puntero. El escenario es el hueco sin valor:
    // los huecos del inventario llevan `data-hueco="1-0"`.
    if (t.closest('button, a, input, summary, [draggable=true]')) return;
    if (t.closest('header, main, footer') && !t.closest('[data-hueco=""]')) return;
    arrastre = e.clientX;
    pantalla.setPointerCapture(e.pointerId);
  });
  pantalla.addEventListener('pointermove', (e) => {
    if (arrastre === null) return;
    escenario?.girar((e.clientX - arrastre) * 0.01);
    arrastre = e.clientX;
  });
  for (const fin of ['pointerup', 'pointercancel']) pantalla.addEventListener(fin, () => { arrastre = null; });

  // Se prepara mientras se elige; lo que falte al entrar se incorpora al terminar.
  const prepararSonido = () => void sonido.preparar(equipados(equipo));

  const ctx: Contexto = {
    equipo,
    hechizos: config.hechizos,
    partida,
    cambiar: () => {
      config.guardar();
      prepararSonido();
      pintar();
    },
    encuadrar,
    probar: (cambio) => escenario?.mostrar(cambio ? { ...equipo, ...cambio } : equipo),
    ancla: (nombre) => {
      const p = escenario?.ancla(nombre);
      if (!p) return null;
      const r = escenario!.lienzo.getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    },
    enfocar: (enfoque: Enfoque) => encuadrar(enfoque),
    miniatura,
    lanzarVista: (hechizo) => escenario?.lanzarVista(hechizo),
  };

  function pintar(): void {
    const actual = pasos[paso];
    const conHechizos = equipados(equipo).length > 0;
    // Una marca en la pestaña que tiene algo recién ganado.
    const recientes = partida ? nuevos(partida) : new Set<string>();
    const conNovedad: Record<string, boolean> = {
      Atuendo: [...recientes].some((id) => id === partida?.ultima?.prenda),
      'Báculo': partida?.desbloqueados.baculos.includes(partida.ultima?.extra ?? '') ?? false,
      Hechizos: config.hechizos.some((x) => recientes.has(x.id))
        || (partida?.desbloqueados.basicos.includes(partida.ultima?.extra ?? '') ?? false),
      Mejoras: partida ? sellosLibres(partida) > 0 : false,
    };
    pestanas.replaceChildren(
      ...pasos.map(({ nombre }, i) =>
        h('button', { 'aria-current': i === paso ? 'step' : undefined, onclick: () => ir(i) }, `${i + 1} ${nombre}`,
          conNovedad[nombre] ? h('span', { class: 'punto', 'aria-label': 'novedades' }) : null)));
    huecoArmazon.hidden = actual.diseno !== 'lado';
    pantalla.dataset.diseno = actual.diseno;
    atras.textContent = paso === 0 ? '◀ Menú' : '◀ Atrás';
    nota.textContent = partida
      ? `Coliseo · ${MODOS[partida.modo].nombre} · ronda ${partida.ronda} de 10 · Sellos libres: ${sellosLibres(partida)}`
      : (config.rotulos?.modo ?? 'Modo Práctica');
    const combatir = Boolean(config.sala) || paso === HECHIZOS_EN;
    siguiente.textContent = config.sala
      ? (conHechizos ? '◀ Volver a la sala' : 'Equipa al menos un hechizo')
      : combatir
      ? (conHechizos ? (partida ? `Combatir: ronda ${partida.ronda} ▶` : (config.rotulos?.entrar ?? 'Entrar a la arena ▶')) : 'Equipa al menos un hechizo')
      : paso < HECHIZOS_EN ? 'Siguiente ▶' : 'Ir a Hechizos ▶';
    siguiente.toggleAttribute('disabled', combatir && !conHechizos);

    const desplazamiento = panel.scrollTop;
    panel.className = `paso-${paso}${actual === MEJORAS ? ' mejoras' : ''}`;
    panel.replaceChildren();
    pintando = true;
    actual.pantalla(panel, ctx);
    pintando = false;
    panel.scrollTop = desplazamiento;
    vestir();
    colocar();
  }

  function vestir(): void {
    // En Personaje, sin sombrero para que se vea el pelo. Solo en la vista: el equipo no cambia.
    escenario?.sombrero(pasos[paso].pantalla !== personaje);
    escenario?.mostrar(equipo);
  }

  function ir(destino: number): void {
    paso = Math.min(pasos.length - 1, Math.max(0, destino));
    escenario?.lanzarVista(null);
    parte = 'cuerpo';
    pintar();
    panel.scrollTop = 0;
  }

  function entrar(): void {
    if (!equipados(equipo).length) return;
    config.guardar();
    prepararSonido();
    // Sin foco en los botones de la preparación: Espacio y 1-4 son del juego.
    (document.activeElement as HTMLElement | null)?.blur();
    config.entrar();
  }

  // Sin contexto gráfico se enseña el coliseo dibujado mientras se rehace: el fondo nunca queda en negro.
  const soltarEscenario = vigilarEscenario(tomarEscenario, (nuevo, seVe) => {
    const estrena = nuevo !== escenario;
    escenario = nuevo;
    if (!seVe) return escena.replaceChildren(dibujo ??= marcado(coliseoDibujado(), 'decorado'));
    const { lienzo } = nuevo!;
    escena.replaceChildren(lienzo, ...(dibujo ? [dibujo] : []));
    if (estrena && panel.childElementCount) { vestir(); colocar(); }
    // El dibujo se queda encima hasta que el lienzo ha pintado: recién creado es negro.
    if (dibujo) requestAnimationFrame(() => requestAnimationFrame(() => { if (lienzo.isConnected) dibujo?.remove(); }));
  });

  pintar();
  prepararSonido();

  return () => {
    observador.disconnect();
    escenario?.lanzarVista(null);
    // Se guarda montado para volver al instante; si empieza un combate, el juego lo libera.
    soltarEscenario();
    liberarMiniaturas();
    pantalla.remove();
  };
}
