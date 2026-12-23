import type { Combate, Equipo, Hechizo, RenderPartida, Simulacion, Vec3 } from '../contratos';
import { ARENA } from '../datos/arena';
import { BOTON_PAUSA } from '../entrada/ajustes';
import { Controles } from '../entrada/controles';
import { dispositivo, pideCaptura } from '../entrada/dispositivo';
import { leerMando } from '../entrada/mando';
import { h, marcado } from './dom';
import { Hud } from './hud';
import { crearInterpolador } from './interpolacion';
import { abrirAjustes, ajustesAbiertos } from './ajustes';
import { sonido } from './sonido';
import { escenario as coliseoDibujado } from './menuArte';
import { vigilarEscenario } from './escenaViva';
import { anunciarRondas } from './hudEnemigos';
import { puedeDecirMontado } from '../red/montado';
import { arenaPara } from '../datos/arena';
import type { RivalesRender } from '../render/partida';
import type { ClienteRed } from '../red/cliente';
import { crearMundoRed, type MundoRed } from '../red/mundoRed';
import type { Cliente, Situacion } from '../red/tipos';
import { crearPrediccion } from '../sim/prediccion';

const PASO = 1 / 60;
/** Tras una pausa larga no se intenta recuperar más que esto. */
const SALTO_MAXIMO = 0.25;
/** Antes de avisar: el navegador puede tardar en capturar el ratón, sobre todo al volver de la pausa. */
const MARGEN_CAPTURA = 0.6;

/**
 * Con ratón y teclado no se juega sin captura: la partida se para (`parada`) y, si la captura no
 * llega, se pide un clic (`aviso`). Con el mando no hace falta.
 */
export function esperaClic(conRaton: boolean, capturado: boolean, segundos: number) {
  const parada = conRaton && !capturado;
  return { parada, aviso: parada && segundos >= MARGEN_CAPTURA };
}

export interface FabricasPartida {
  crearSimulacion(equipo: Equipo, combate?: Combate): Simulacion;
  crearRenderPartida(canvas: HTMLCanvasElement, equipo: Equipo, combate?: Combate, duelo?: RivalesRender): RenderPartida;
}

export interface FinPartida { resultado: 'victoria' | 'derrota'; pv: number; segundos: number }

/** Lo que añade el Coliseo. Sin opciones, Práctica. */
export interface OpcionesPartida {
  combate?: Combate;
  /** Cartel encima de la partida al empezar: mientras dura nadie actúa (la pausa lo detiene). */
  cartel?: { nodo: HTMLElement; segundos: number };
  /** Una vez, en cuanto el combate se decide: para guardarlo aunque se cierre o se salga antes del aviso. */
  alResolver?: (fin: FinPartida) => void;
  /** Una vez, tras dejar ver el final. Suelta el ratón; la partida sigue montada. */
  alTerminar?: (fin: FinPartida) => void;
  /** Botones de la pausa en lugar de «Volver a la preparación». */
  salidas?: { texto: string; accion: () => void }[];
  /** Los gráficos no vuelven: salir sin que cuente como nada. Recibe la vida que quedaba. Sin él, `salir`. */
  sinGraficos?: (pv: number) => void;
}

/** Segundos que se ve el final antes de avisar. */
const VER_FINAL = 1.5;
/** Segundos sin gráficos antes de ofrecer la salida. */
const ESPERA_SALIDA = 5;

/** Monta el coliseo dentro de `raiz` y devuelve la función que lo desmonta. */
export function jugar(
  raiz: HTMLElement,
  equipo: Equipo,
  hechizos: Hechizo[],
  fabricas: FabricasPartida,
  salir: () => void,
  opciones: OpcionesPartida = {},
): (() => void) & { congelar(): void } {
  const { combate, cartel, alResolver, alTerminar } = opciones;
  let canvas = h('canvas', { class: 'arena' });
  const pausa = h('div', { class: 'pausa', hidden: true });
  const contenedor = h('div', { class: 'partida' });
  raiz.append(contenedor);

  // Copia: la partida no debe ver los cambios que se hagan después en la preparación.
  const sim = fabricas.crearSimulacion(structuredClone(equipo), combate);
  // Sin contexto gráfico no hay 3D o está perdido: el combate se detiene hasta que vuelve.
  let render: RenderPartida | null = null;
  let sinGraficos = false;
  let tiempoSinGraficos = 0;
  const hud = new Hud(hechizos, (pos) => render!.proyectar(pos));
  const controles = new Controles();
  controles.yaw = sim.estado.jugador.yaw;
  controles.pitch = sim.estado.jugador.pitch;

  let enPausa = false;
  let acumulado = 0;
  let anterior = performance.now();
  let cuadro = 0;
  let menuPulsado = false;
  let sinCaptura = 0;
  let espera = cartel?.segundos ?? 0;
  let segundos = 0;
  let desdeElFinal = 0;
  let terminada = false;
  let fin: FinPartida | null = null;
  const clic = h('div', {
    class: 'clic-para-jugar', hidden: true, onclick: () => capturar(),
    style: 'position:absolute;inset:0;place-content:center;text-align:center;cursor:pointer;background:rgb(8 13 30 / .55)',
  }, h('h2', {}, 'Haz clic para jugar'), h('p', {}, 'Esc: pausa'));
  const parada = (segundos = 0) => esperaClic(pideCaptura(), document.pointerLockElement === canvas, segundos).parada;
  const interpolador = crearInterpolador();
  // Lo que se ve: entre los dos últimos pasos, con el giro del ratón de este mismo fotograma.
  const ver = () => interpolador.ver(sim.estado, acumulado / PASO, PASO, controles);
  let vista = sim.estado;

  const capturar = () => {
    if (!pideCaptura()) return;
    // Puede rechazarse (p. ej. justo después de Esc): el clic en el coliseo lo reintenta.
    // Sin la aceleración del sistema; si el navegador no lo admite, captura normal.
    Promise.resolve(canvas.requestPointerLock({ unadjustedMovement: true }))
      .catch(() => canvas.requestPointerLock())
      .catch(() => {});
  };
  const pausar = (valor: boolean) => {
    if (terminada && valor) return;
    // Sin gráficos no se continúa, y el aviso sustituye a la pausa.
    if (sinGraficos && !valor && !terminada) return;
    enPausa = valor;
    pausa.hidden = !valor || sinGraficos;
    // Aquí y no solo en el bucle: al perder el foco los fotogramas pueden no llegar.
    if (valor) sonido.pausa(true);
    sinCaptura = 0;
    clic.hidden = true;
    clic.style.display = 'none';
    controles.limpiar();
    if (valor && document.pointerLockElement === canvas) document.exitPointerLock();
  };
  const continuar = () => {
    if (sinGraficos) return;
    pausar(false);
    capturar();
  };

  pausa.append(h('div', {},
    h('h2', {}, 'Pausa'),
    h('button', { class: 'principal', 'data-volver': true, onclick: continuar }, 'Continuar'),
    h('button', { onclick: () => abrirAjustes(contenedor) }, 'Ajustes'),
    ...(opciones.salidas ?? [{ texto: 'Volver a la preparación', accion: salir }])
      .map(({ texto, accion }) => h('button', { onclick: accion }, texto)),
    hud.controles));
  clic.style.display = 'none';
  const salida = h('button', {
    class: 'principal', hidden: true, onclick: () => (opciones.sinGraficos ?? salir)(sim.estado.jugador.pv),
  }, 'Salir a la preparación');
  const notaSalida = h('p', { class: 'nota', hidden: true },
    'Conservas la fase y la vida. No cuenta como caída ni como abandono.');
  const aviso = h('div', { class: 'sin-graficos', hidden: true, role: 'alert' },
    h('div', { class: 'panel' },
      h('h2', {}, 'Recuperando los gráficos…'),
      h('p', {}, 'El combate está en pausa: no corre el tiempo ni recibes daño.'),
      salida, notaSalida));
  contenedor.append(hud.raiz, ...(cartel ? [cartel.nodo] : []), clic, pausa, aviso);

  const cancelar = new AbortController();
  const { signal } = cancelar;
  addEventListener('keydown', (e) => {
    if (ajustesAbiertos() || terminada) return;
    if (e.code === 'Escape') {
      if (!e.repeat) pausar(!enPausa);
    } else if (!enPausa && !parada() && controles.pulsar(e.code, e.repeat)) {
      e.preventDefault();
    }
  }, { signal });
  addEventListener('keyup', (e) => controles.soltar(e.code), { signal });
  addEventListener('gamepaddisconnected', () => pausar(true), { signal });
  addEventListener('blur', () => pausar(true), { signal });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && !enPausa) controles.raton(e.movementX, e.movementY);
  }, { signal });
  // El clic que captura el ratón llega sin captura todavía: no dispara.
  addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas || enPausa) return;
    // El central no desplaza la página y los laterales no vuelven atrás.
    if (controles.pulsarBoton(e.button)) e.preventDefault();
  }, { signal });
  addEventListener('mouseup', (e) => {
    if (e.button > 2) e.preventDefault();
    controles.soltarBoton(e.button);
  }, { signal });
  // El navegador se queda con Esc mientras el ratón está capturado: se detecta al perder la captura.
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas && !enPausa && !terminada && pideCaptura()) pausar(true);
  }, { signal });
  const ajustar = () => render?.redimensionar(contenedor.clientWidth, contenedor.clientHeight);
  addEventListener('resize', ajustar, { signal });

  const fotograma = (ahora: number) => {
    cuadro = requestAnimationFrame(fotograma);
    const dt = Math.min(SALTO_MAXIMO, Math.max(0, (ahora - anterior) / 1000));
    anterior = ahora;

    // Menú (Options) pausa y continúa; con los ajustes delante no hace nada.
    const lectura = leerMando();
    const menu = Boolean(lectura?.botones[BOTON_PAUSA]);
    if (menu && !menuPulsado && !ajustesAbiertos() && !terminada && !sinGraficos) {
      if (enPausa) continuar();
      else pausar(true);
    }
    menuPulsado = menu;
    canvas.classList.toggle('sin-puntero', !enPausa && dispositivo() === 'mando');

    const sinRaton = !enPausa && !terminada && parada();
    sinCaptura = sinRaton ? sinCaptura + dt : 0;
    const avisar = esperaClic(sinRaton, false, sinCaptura).aviso;
    if (clic.hidden === avisar) {
      clic.hidden = !avisar;
      clic.style.display = avisar ? 'grid' : 'none';
    }
    // El aviso del navegador llega con retraso: se mira también aquí.
    if (!sinGraficos && canvas.getContext('webgl2')?.isContextLost()) perderGraficos();
    const quieta = enPausa || sinRaton || sinGraficos;
    // Lo que se pulse mientras tanto no se dispara al capturar.
    if (sinRaton) controles.limpiar();
    if (sinGraficos) {
      sonido.pausa(true);
      if (!terminada && salida.hidden && (tiempoSinGraficos += dt) >= ESPERA_SALIDA) {
        salida.hidden = notaSalida.hidden = false;
        salida.focus({ preventScroll: true });
      }
      return;
    }
    const escena = render!;

    if (terminada) {
      // Quien avisó pone su pantalla encima: aquí ya no se juega.
    } else if (!quieta && espera > 0) {
      espera -= dt;
      if (espera <= 0) cartel?.nodo.remove();
      controles.consumir();
    } else if (!quieta) {
      controles.mando(lectura, dt);
      acumulado += dt;
      // La simulación apunta con la mira de lo último que se ha visto en pantalla.
      const apuntado = escena.mira(vista.jugador.pos, controles.yaw, controles.pitch);
      let entrada = controles.entrada(apuntado.origen, apuntado.direccion);
      while (acumulado >= PASO) {
        interpolador.guardar(sim.estado);
        sim.paso(PASO, entrada);
        acumulado -= PASO;
        if (sim.estado.resultado === 'en-curso') segundos += PASO;
        controles.consumir();
        entrada = controles.entrada(apuntado.origen, apuntado.direccion);
      }
    }
    const eventos = sim.drenarEventos();
    for (const evento of eventos) {
      // Al reaparecer, la cámara mira hacia donde nace el mago.
      if (evento.tipo === 'reaparece' && evento.objetivo === sim.estado.jugador.id) {
        // La simulación ya copió el yaw antiguo en este paso: manda el de la puerta.
        controles.yaw = ARENA.apariciones[0].yaw;
        controles.pitch = 0;
      }
    }
    vista = ver();
    const rayo = escena.mira(vista.jugador.pos, controles.yaw, controles.pitch);
    escena.actualizar(vista, eventos, quieta ? 0 : dt);
    hud.actualizar(vista, eventos, quieta ? 0 : dt, rayo.origen);
    sonido.pausa(quieta);
    sonido.fotograma(vista, eventos, { pos: rayo.origen, yaw: controles.yaw }, dt);

    const { resultado } = sim.estado;
    if (!fin && resultado !== 'en-curso') {
      fin = { resultado, pv: sim.estado.jugador.pv, segundos };
      alResolver?.(fin);
    }
    if (!terminada && !quieta && fin && (desdeElFinal += dt) >= VER_FINAL) terminar();
  };

  const terminar = () => {
    terminada = true;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    alTerminar?.(fin!);
  };
  /** El coliseo dibujado tapa el lienzo perdido (sin contexto se ve negro o blanco). */
  const dibujo = marcado(coliseoDibujado(), 'decorado');
  const perderGraficos = () => {
    if (sinGraficos) return;
    sinGraficos = true;
    tiempoSinGraficos = 0;
    canvas.after(dibujo);
    if (!dibujo.isConnected) contenedor.prepend(dibujo);
    // Con el combate ya decidido (y guardado) no hay nada que pausar: se pasa a su pantalla.
    if (terminada) return;
    if (fin) return terminar();
    salida.hidden = notaSalida.hidden = true;
    aviso.hidden = false;
    pausar(true);
  };
  const recuperarGraficos = () => {
    if (!sinGraficos) return;
    sinGraficos = false;
    // Hasta que el lienzo pinta, sigue el dibujo.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!sinGraficos) dibujo.remove(); }));
    aviso.hidden = true;
    if (terminada) return;
    // La pausa se queda puesta: continúa el jugador cuando quiera.
    pausar(true);
    pausa.querySelector<HTMLElement>('[data-volver]')?.focus({ preventScroll: true });
  };
  // El mismo vigilante que los selectores: si el contexto no vuelve, monta otro 3D sobre el mismo combate.
  const soltarRender = vigilarEscenario(() => {
    const lienzo = h('canvas', { class: 'arena' });
    contenedor.prepend(lienzo);
    let nuevo: RenderPartida;
    try {
      nuevo = fabricas.crearRenderPartida(lienzo, equipo, combate);
    } catch (e) {
      lienzo.remove();
      throw e;
    }
    lienzo.addEventListener('click', () => { if (!terminada && !sinGraficos) capturar(); }, { signal });
    const destruir = () => { nuevo.destruir(); lienzo.remove(); };
    return { lienzo, render: nuevo, guardar: destruir, destruir };
  }, (escena, seVe) => {
    if (escena) {
      canvas = escena.lienzo;
      render = escena.render;
      ajustar();
    }
    if (seVe) recuperarGraficos();
    else perderGraficos();
  });
  cuadro = requestAnimationFrame(fotograma);
  capturar();

  /** Deja el combate a la vista y sin juego: lo que venga se pone encima. */
  const congelar = () => {
    terminada = true;
    aviso.hidden = true;
    pausar(false);
    cartel?.nodo.remove();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };
  return Object.assign(() => {
    cancelAnimationFrame(cuadro);
    cancelar.abort();
    sonido.terminar();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    soltarRender();
    contenedor.remove();
  }, { congelar });
}

// ───── Duelo online ─────

/** Rondas que hay que ganar. */
const PARA_GANAR = 2;

type EnDuelo = Extract<Situacion, { en: 'duelo' }>;

/**
 * El contexto del 3D montado se ha perdido. Sin 3D no se pregunta: `getContext` en un lienzo vacío crearía un
 * contexto que nadie suelta, y el navegador limita los que puede haber vivos.
 */
export const contextoPerdido = (render: object | null, lienzo: HTMLCanvasElement): boolean =>
  render !== null && (lienzo.getContext('webgl2')?.isContextLost() ?? false);

/**
 * El combate online: el mundo llega de la red (`mundoRed`) y aquí solo se pinta y se recogen los mandos.
 * No hay pausa: el menú de Esc y la pérdida de los gráficos dejan al mago quieto y el combate sigue.
 * Llamar al entrar en `presentacion` y desmontar al salir de `duelo`: el 3D se monta tapado (lo tapa quien
 * llama, con lo suyo delante) y la cuenta atrás espera a que esté. `encima` es lo que pinta la interfaz.
 */
export function jugarDuelo(
  raiz: HTMLElement,
  cliente: Cliente,
  hechizos: Hechizo[],
  fabricas: Pick<FabricasPartida, 'crearRenderPartida'>,
  opciones: { encima?: HTMLElement } = {},
): () => void {
  // El cliente de mentira no trae mundo: se ven el menú y lo de encima.
  const enlace = 'enlace' in cliente ? (cliente as ClienteRed).enlace : null;
  const mundo: MundoRed | null = enlace && crearMundoRed(enlace, crearPrediccion);
  const contenedor = h('div', { class: 'partida' });
  const menu = h('div', { class: 'pausa', hidden: true });
  const mirando = h('div', {
    class: 'mirando', hidden: true, role: 'status',
    style: 'position:absolute;left:0;right:0;bottom:1rem;z-index:5;text-align:center;pointer-events:none',
  });
  const clic = h('div', {
    class: 'clic-para-jugar', hidden: true, onclick: () => capturar(),
    style: 'position:absolute;inset:0;place-content:center;text-align:center;cursor:pointer;background:rgb(8 13 30 / .55)',
  }, h('h2', {}, 'Haz clic para jugar'), h('p', {}, 'Esc: menú'));
  clic.style.display = 'none';
  raiz.append(contenedor);

  let canvas = h('canvas', { class: 'arena' });
  let render: RenderPartida | null = null;
  let soltarRender: (() => void) | null = null;
  let sinGraficos = false;
  let hud: Hud | null = null;
  const controles = new Controles();
  let enMenu = false;
  let acumulado = 0;
  let anterior = performance.now();
  let cuadro = 0;
  let menuPulsado = false;
  let sinCaptura = 0;
  let rondaVista: unknown = null;
  /** La última ronda de la que ya se ha dicho «listo», y con cuántos magos y de qué lado se montó el 3D. */
  let avisada: unknown = null;
  let montadoPara = '';
  let vista: Vec3 = { x: 0, y: 0, z: 0 };

  const situacion = (): EnDuelo | null => (cliente.estado.situacion.en === 'duelo' ? cliente.estado.situacion : null);
  const capturar = () => {
    if (!pideCaptura() || sinGraficos) return;
    Promise.resolve(canvas.requestPointerLock({ unadjustedMovement: true }))
      .catch(() => canvas.requestPointerLock())
      .catch(() => {});
  };
  const abrirMenu = (valor: boolean) => {
    enMenu = valor;
    menu.hidden = !valor;
    confirmacion.hidden = true;
    botones.hidden = false;
    sinCaptura = 0;
    controles.limpiar();
    if (valor && document.pointerLockElement === canvas) document.exitPointerLock();
  };
  const continuar = () => {
    abrirMenu(false);
    capturar();
  };
  const confirmar = (valor: boolean) => {
    confirmacion.hidden = !valor;
    botones.hidden = valor;
    (valor ? confirmacion : botones).querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  };
  const controlesTexto = h('div', {});
  const botones = h('div', {},
    h('h2', {}, 'Menú'),
    h('p', { class: 'nota' }, 'El combate sigue: tu mago se queda quieto.'),
    h('button', { class: 'principal', 'data-volver': true, onclick: continuar }, 'Continuar'),
    h('button', { onclick: () => abrirAjustes(contenedor) }, 'Ajustes'),
    h('button', { onclick: () => confirmar(true) }, 'Abandonar el combate'),
    controlesTexto);
  const confirmacion = h('div', { hidden: true, role: 'alertdialog' },
    h('h2', {}, '¿Abandonar el combate?'),
    h('p', {}, 'Lo das por perdido y no se puede deshacer.'),
    h('button', { class: 'principal', onclick: () => confirmar(false) }, 'Seguir jugando'),
    h('button', { onclick: () => cliente.abandonar() }, 'Abandonar'));
  menu.append(botones, confirmacion);
  const aviso = h('div', { class: 'sin-graficos', hidden: true, role: 'alert' },
    h('div', { class: 'panel' },
      h('h2', {}, 'Recuperando los gráficos…'),
      h('p', {}, 'El combate sigue: tu mago está quieto y puede recibir daño.'),
      h('button', { onclick: () => cliente.abandonar() }, 'Abandonar el combate')));
  contenedor.append(mirando, ...(opciones.encima ? [opciones.encima] : []), clic, menu, aviso);

  const cancelar = new AbortController();
  const { signal } = cancelar;
  const caido = () => Boolean(situacion()?.magos.find((m) => m.yo)?.caido);
  addEventListener('keydown', (e) => {
    if (ajustesAbiertos()) return;
    if (e.code === 'Escape') {
      if (!e.repeat) abrirMenu(!enMenu);
    } else if (enMenu) {
      return;
    } else if (controles.pulsar(e.code, e.repeat)) {
      e.preventDefault();
    }
  }, { signal });
  addEventListener('keyup', (e) => controles.soltar(e.code), { signal });
  addEventListener('blur', () => abrirMenu(true), { signal });
  addEventListener('gamepaddisconnected', () => abrirMenu(true), { signal });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && !enMenu) controles.raton(e.movementX, e.movementY);
  }, { signal });
  addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas || enMenu) return;
    if (caido()) return cliente.mirarSiguiente();
    if (controles.pulsarBoton(e.button)) e.preventDefault();
  }, { signal });
  addEventListener('mouseup', (e) => {
    if (e.button > 2) e.preventDefault();
    controles.soltarBoton(e.button);
  }, { signal });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas && !enMenu && pideCaptura() && !sinGraficos) abrirMenu(true);
  }, { signal });
  const ajustar = () => render?.redimensionar(contenedor.clientWidth, contenedor.clientHeight);
  addEventListener('resize', ajustar, { signal });

  const dibujo = marcado(coliseoDibujado(), 'decorado');
  const graficos = (hay: boolean) => {
    if (sinGraficos !== hay) return;
    sinGraficos = !hay;
    aviso.hidden = hay;
    if (hay) requestAnimationFrame(() => requestAnimationFrame(() => { if (!sinGraficos) dibujo.remove(); }));
    else {
      contenedor.prepend(dibujo);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
  };

  /** El 3D se monta a ratos para no parar la página. */
  const montando = () => render?.montado === false;

  /**
   * Monta el 3D y el HUD, una vez por combate: el mago propio y, como rivales, los demás en orden de lado.
   * Al mirar a otro basta con pasarles su vista.
   */
  function montar(): void {
    const { equipos, personas, lado } = mundo!.ronda!;
    montadoPara = `${personas}:${lado}`;
    const rivales: RivalesRender = { aTrozos: true, arena: arenaPara(personas), rivales: equipos.filter((_, i) => i !== lado) };
    hud = new Hud(hechizos, (pos) => render!.proyectar(pos), rivales.arena);
    controlesTexto.replaceChildren(hud.controles);
    contenedor.prepend(hud.raiz);
    soltarRender = vigilarEscenario(() => {
      const lienzo = h('canvas', { class: 'arena' });
      contenedor.prepend(lienzo);
      let nuevo: RenderPartida;
      try {
        nuevo = fabricas.crearRenderPartida(lienzo, structuredClone(equipos[lado]), undefined, rivales);
      } catch (e) {
        lienzo.remove();
        throw e;
      }
      lienzo.addEventListener('click', capturar, { signal });
      const destruir = () => { nuevo.destruir(); lienzo.remove(); };
      return { lienzo, render: nuevo, guardar: destruir, destruir };
    }, (escena, seVe) => {
      if (escena) {
        canvas = escena.lienzo;
        render = escena.render;
        ajustar();
      }
      graficos(seVe);
    });
  }

  /**
   * «Montado»: pintado y a la vista. Uno por cada ronda que llega (también al volver de un corte), y
   * mientras el servidor siga esperando.
   */
  const decirMontado = () => {
    const { ronda } = enlace!;
    const montada = render !== null && !montando() && !!ronda && montadoPara === `${ronda.personas}:${ronda.lado}`;
    if (ronda === avisada || !puedeDecirMontado(cliente.estado.situacion.en, montada, document.visibilityState === 'visible')) return;
    avisada = ronda;
    enlace!.montado();
  };
  // Al volver de un corte sin recargar llega la ronda otra vez, y con la pestaña escondida no hay fotogramas.
  const soltarAviso = enlace?.alEmpezarRonda(() => { if (situacion() && !sinGraficos) decirMontado(); });
  // Esconderse antes de empezar deja de estar montado; al volver se dice otra vez.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' || cliente.estado.situacion.en !== 'presentacion') return;
    enlace?.montado(false);
    avisada = null;
  }, { signal });
  /** Empezar sin quien faltaba cambia el número de magos: hay que montar otra vez. */
  const desmontar = () => {
    const { ronda } = mundo!;
    if (!soltarRender || !ronda || montadoPara === `${ronda.personas}:${ronda.lado}`) return;
    soltarRender();
    soltarRender = null;
    render = null;
    hud?.raiz.remove();
  };

  const marcador = () => {
    const s = situacion();
    if (!s) return;
    const yo = s.magos.find((m) => m.yo);
    anunciarRondas({
      mias: yo?.puntos ?? 0, paraGanar: PARA_GANAR,
      suyas: Object.fromEntries(s.magos.filter((m) => !m.yo).map((m) => [m.id, m.puntos])),
    });
    const visto = s.mirando === null ? null : s.magos[s.mirando];
    mirando.hidden = !visto;
    if (visto) mirando.textContent = `Has caído. Miras a ${visto.nombre} · Salta o haz clic para mirar a otro`;
  };
  const darDeBaja = cliente.suscribir(marcador);
  marcador();

  const fotograma = (ahora: number) => {
    cuadro = requestAnimationFrame(fotograma);
    // Tras estar en segundo plano no se intenta recuperar: el servidor no ha esperado.
    const dt = Math.min(SALTO_MAXIMO, Math.max(0, (ahora - anterior) / 1000));
    anterior = ahora;

    const lectura = leerMando();
    const botonMenu = Boolean(lectura?.botones[BOTON_PAUSA]);
    if (botonMenu && !menuPulsado && !ajustesAbiertos()) {
      if (enMenu) continuar();
      else abrirMenu(true);
    }
    menuPulsado = botonMenu;
    canvas.classList.toggle('sin-puntero', !enMenu && dispositivo() === 'mando');

    const sinRaton = !enMenu && !sinGraficos && render !== null
      && esperaClic(pideCaptura(), document.pointerLockElement === canvas, 0).parada;
    sinCaptura = sinRaton ? sinCaptura + dt : 0;
    const avisar = esperaClic(sinRaton, false, sinCaptura).aviso;
    if (clic.hidden === avisar) {
      clic.hidden = !avisar;
      clic.style.display = avisar ? 'grid' : 'none';
    }
    sonido.pausa(false);
    if (!mundo?.ronda) return;
    if (!sinGraficos && contextoPerdido(render, canvas)) graficos(false);

    const s = situacion();
    if (!s) {
      // Presentación: se monta y se pinta la primera vista (compila y sube todo), y se avisa.
      if (cliente.estado.situacion.en !== 'presentacion') return;
      const primera = mundo.ver(dt);
      if (!primera) return;
      vista = primera.estado.jugador.pos;
      desmontar();
      if (!soltarRender) montar();
      // No basta con pedirlo: tiene que estar montado.
      if (!render || montando()) return;
      render.actualizar(primera.estado, primera.eventos, dt);
      decirMontado();
      return;
    }
    const quieto = enMenu || sinRaton || sinGraficos;
    if (quieto) controles.limpiar();
    else controles.mando(lectura, dt);
    const yo = s.magos.find((m) => m.yo)!;
    const parado = s.magos.filter((m) => !m.fuera).length === 2 && s.magos.some((m) => m.ausente !== null);
    const activo = s.ronda.fase === 'jugando' && !yo.caido && !s.reconectando && !parado;
    // Al empezar cada ronda se mira hacia donde nace el mago. Hasta saberlo no se manda nada: el servidor
    // copiaría el giro de antes.
    if (mundo.nacimiento !== null && rondaVista !== mundo.ronda) {
      rondaVista = mundo.ronda;
      controles.yaw = mundo.nacimiento;
      controles.pitch = 0;
    }
    const apuntado = render?.mira(vista, controles.yaw, controles.pitch)
      ?? { origen: vista, direccion: { x: Math.sin(controles.yaw), y: 0, z: Math.cos(controles.yaw) } };
    acumulado = rondaVista === mundo.ronda ? acumulado + dt : 0;
    while (acumulado >= PASO) {
      const entrada = controles.entrada(apuntado.origen, apuntado.direccion);
      // Caído, el salto (tecla o mando, la que se tenga puesta) pasa a mirar a otro.
      if (yo.caido && entrada.saltar) cliente.mirarSiguiente();
      mundo.paso(entrada, activo);
      controles.consumir();
      acumulado -= PASO;
    }

    const visto = mundo.ver(dt, controles);
    if (!visto) return;
    const { estado, eventos } = visto;
    // Tras recargar a mitad de combate no ha habido presentación.
    desmontar();
    if (!soltarRender) montar();
    vista = estado.jugador.pos;
    // Tras recargar a mitad de combate no hay presentación que tape el montaje: queda el coliseo dibujado.
    if (!sinGraficos) {
      if (!montando()) dibujo.remove();
      else if (!dibujo.isConnected) contenedor.prepend(dibujo);
    }
    if (sinGraficos || !render) return;
    const giro = s.mirando === null ? controles : estado.jugador;
    const rayo = render.mira(vista, giro.yaw, giro.pitch);
    render.actualizar(estado, eventos, dt);
    if (!montando()) decirMontado();
    hud!.actualizar(estado, eventos, dt, rayo.origen);
    sonido.fotograma(estado, eventos, { pos: rayo.origen, yaw: giro.yaw }, dt);
  };
  cuadro = requestAnimationFrame(fotograma);

  return () => {
    cancelAnimationFrame(cuadro);
    cancelar.abort();
    soltarAviso?.();
    darDeBaja();
    anunciarRondas(null);
    mundo?.destruir();
    sonido.terminar();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    soltarRender?.();
    contenedor.remove();
  };
}
