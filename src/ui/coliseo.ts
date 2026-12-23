// El recorrido del Coliseo: preparación → cartel → combate → lo que toque (COLISEO.md §2).
import type { Combate } from '../contratos';
import { MODOS, combateDe, curaDe } from '../datos/coliseo';
import { REGLAS } from '../datos/hechizos';
import { equipados } from './equipo';
import {
  FASES, caer, entrarEnCombate, ganarFase, guardarPartida, vigente, volverAEmpezarRonda, type Partida,
} from '../progreso';
import type { Dependencias } from './app';
import { tomarCandado } from './candado';
import * as capas from './capas';
import { observar, preguntarAlSalir } from './combate';
import { memoriaDeGolpes } from './golpes';
import { anunciarFase } from './hudEnemigos';
import { jugar } from './partida';
import { preparacion } from './preparacion';
import { sonido } from './sonido';

const PASO_PERSONAJE = 0;
const PASO_HECHIZOS = 3;
const PASO_MEJORAS = 4;
/** La salida de la pausa en Hardcore: solo amenaza cuando salir cuesta algo. */
const SALIR = 'Volver al menú';
const ABANDONAR = 'Abandonar (cuenta como morir)';
/** Segundos del cartel de fase. */
const CARTEL = 2;

/** Lo que va a sonar en la fase: tus hechizos, los de los rivales y sus monstruos. */
function prepararSonido(combate: Combate, equipo: Partida['equipo']): void {
  const rivales = combate.enemigos.flatMap((e) =>
    e.tipo === 'mago' ? [...equipados(e.equipo), e.equipo.ataqueBasico, e.equipo.escudoBasico] : []);
  const monstruos = combate.enemigos.flatMap((e) => (e.tipo === 'monstruo' ? [e.monstruo] : []));
  // Sin esperar: el cartel tapa lo que falte.
  void sonido.preparar([...new Set([...equipados(equipo), ...rivales])], monstruos);
}

/** La fase actual, ya con la dificultad y la ayuda de la partida. */
const combateDePartida = (p: Partida): Combate => combateDe(p.ronda, p.fase, p.semilla, p.modo, p.caidasRonda);

/** Monta el modo en `raiz` y devuelve la función que lo desmonta. */
export function modoColiseo(
  raiz: HTMLElement, deps: Dependencias, partida: Partida, alMenu: () => void, deNuevo: () => void,
  expulsar: () => void,
): () => void {
  let fuera = false;
  // En Hardcore, que otra pestaña sepa que esta partida está abierta aquí.
  const soltarCandado = MODOS[partida.modo].reinicia ? tomarCandado() : () => {};
  const otraPestana = new AbortController();
  /** Otra pestaña manda: se sale al menú sin escribir nada. */
  const comprobar = () => {
    if (fuera || partida.perdida || (!partida.atrasada && vigente(partida))) return;
    fuera = true;
    partida.atrasada = true;
    queueMicrotask(expulsar);
  };
  addEventListener('storage', comprobar, { signal: otraPestana.signal });
  let quitar = () => {};
  let salirDePartida: (() => void) & { congelar?(): void } = () => {};
  /** En un combate de Hardcore empezado, el navegador pregunta antes de salir. */
  let dejarDePreguntar = () => {};

  const limpiar = () => {
    quitar();
    quitar = () => {};
  };
  const cerrarCombate = () => {
    dejarDePreguntar();
    salirDePartida();
    salirDePartida = () => {};
  };
  const guardar = () => {
    if (!guardarPartida(partida)) comprobar();
  };
  const enemigos = () => combateDePartida(partida).enemigos.map((e) => e.nombre);
  /** Dónde se cayó en Hardcore, para su pantalla. */
  let caidoEn = { ronda: 1, fase: 1 };
  /** «Te derribó…»: el último golpe recibido en el combate en curso. */
  let derribo: string | null = null;

  /** `seguir`: se sale sin perder la fase ni la vida (los gráficos no vuelven). */
  function preparar(pasoInicial: number, seguir = false): void {
    // Salir por la pausa justo al morir en Hardcore no devuelve la partida.
    if (partida.perdida) return muerte();
    // Unas recompensas sin ver (se salió justo al ganar) se enseñan antes que nada.
    if (partida.porVer && partida.ultima) return recompensas();
    // Hardcore a mitad de ronda: no hay vuelta a la fase 1.
    if (MODOS[partida.modo].reinicia && partida.fase > 1) return faseGanada();
    cerrarCombate();
    limpiar();
    // Entre fases no se cambia el equipo: preparar es volver a la fase 1. En Hardcore no se llega aquí
    // con la ronda a medias, y la vida que falte en la fase 1 no se regala.
    if (!seguir && !MODOS[partida.modo].reinicia) volverAEmpezarRonda(partida);
    guardar();
    const libres = new Set(partida.desbloqueados.hechizos);
    quitar = preparacion(raiz, {
      equipo: partida.equipo,
      hechizos: deps.hechizos.filter((x) => libres.has(x.id)),
      partida,
      guardar,
      alMenu,
      pasoInicial,
      entrar: combatir,
    });
  }

  function combatir(): void {
    cerrarCombate();
    limpiar();
    comprobar();
    if (fuera) return;
    let despues = () => {};
    derribo = null;
    const golpe = memoriaDeGolpes();
    const observadas: Dependencias = {
      ...deps,
      crearSimulacion: (...args) => {
        const sim = deps.crearSimulacion(...args);
        return observar(sim, {
          // «En combate» desde que de verdad se juega: recargar durante el cartel no cuesta nada.
          alEmpezar: () => {
            if (!entrarEnCombate(partida)) return comprobar();
            if (!partida.enCombate) return;
            dejarDePreguntar = preguntarAlSalir();
            rotularSalida(SALIR, ABANDONAR);
          },
          eventos: (eventos) => {
            derribo = golpe(eventos, sim.estado) ?? derribo;
          },
        });
      },
    };
    const combate: Combate = {
      ...combateDePartida(partida),
      pvInicial: partida.pv,
    };
    // Después de cerrar el combate anterior, que libera los sonidos de monstruo.
    prepararSonido(combate, partida.equipo);
    sonido.interfaz('cartel');
    anunciarFase(`Ronda ${partida.ronda} · Fase ${partida.fase} de ${FASES}`);
    salirDePartida = jugar(raiz, partida.equipo, deps.hechizos, observadas, alMenu, {
      combate,
      cartel: {
        segundos: CARTEL,
        nodo: capas.cartel(partida.ronda, partida.fase, combate.enemigos.map((e) => e.nombre)),
      },
      // El progreso se guarda en cuanto hay resultado; la pantalla llega cuando se ha visto el final.
      alResolver: ({ resultado, pv, segundos }) => {
        dejarDePreguntar();
        rotularSalida(ABANDONAR, SALIR);
        if (resultado === 'derrota') {
          caidoEn = { ronda: partida.ronda, fase: partida.fase };
          // `caer` guarda, o borra la partida, en este mismo instante.
          despues = caer(partida, segundos) ? muerte : caida;
          comprobar();
        } else {
          const fin = ganarFase(partida, pv, segundos);
          despues = fin === 'fase' ? faseGanada : fin === 'ronda' ? recompensas : final;
          guardar();
        }
      },
      alTerminar: () => despues(),
      salidas: MODOS[partida.modo].reinicia
        ? [{ texto: SALIR, accion: abandonar }]
        : [
          { texto: 'Volver a la preparación (fase 1)', accion: () => preparar(PASO_HECHIZOS) },
          { texto: 'Volver al menú', accion: alMenu },
        ],
      sinGraficos: salirSinGraficos,
    });
  }

  /** Ni caída ni abandono: se guarda la fase con la vida que quedaba. */
  function salirSinGraficos(pv: number): void {
    partida.pv = Math.min(REGLAS.pvMax, Math.max(1, pv));
    partida.enCombate = 0;
    guardar();
    if (fuera) return;
    cerrarCombate();
    preparar(PASO_HECHIZOS, true);
  }

  /** Hardcore, desde la pausa: con el combate sin decidir hay que confirmar, y es una muerte. */
  function abandonar(e?: Event): void {
    // Ya decidido (se está viendo el final): no queda nada que abandonar.
    if (!partida.enCombate) return alMenu();
    const pausa = (e?.currentTarget as HTMLElement).closest<HTMLElement>('.pausa')!;
    capas.abandono(pausa, () => {
      derribo = 'Abandonaste el combate.';
      caidoEn = { ronda: partida.ronda, fase: partida.fase };
      if (caer(partida, 0)) muerte();
      else comprobar();
    });
  }

  /** El botón lo crea la partida una vez: se cambia al empezar el combate y al decidirse. */
  function rotularSalida(antes: string, ahora: string): void {
    const boton = [...raiz.querySelectorAll('.pausa button')].find((b) => b.textContent === antes);
    if (boton) boton.textContent = ahora;
  }

  function faseGanada(): void {
    limpiar();
    sonido.interfaz('victoria');
    quitar = capas.faseGanada(raiz, {
      fase: partida.fase - 1, fases: FASES, pv: partida.pv, siguientes: enemigos(),
      seSigueAqui: MODOS[partida.modo].reinicia,
      cura: curaDe(partida.ronda),
      seguir: combatir, alMenu,
    });
  }

  function caida(): void {
    limpiar();
    sonido.interfaz('caida');
    quitar = capas.caida(raiz, partida, {
      derribo,
      reintentar: combatir,
      preparar: () => preparar(PASO_HECHIZOS),
      alMenu,
    });
  }

  function muerte(): void {
    // El combate se queda detrás, quieto: se cierra al salir de aquí.
    dejarDePreguntar();
    salirDePartida.congelar?.();
    limpiar();
    sonido.interfaz('caida');
    quitar = capas.muerte(raiz, { ...caidoEn, segundos: partida.tiempo, motivo: derribo, deNuevo, alMenu });
  }

  function recompensas(): void {
    cerrarCombate();
    limpiar();
    sonido.interfaz('ronda');
    // El de las recompensas, cuando ya han ido apareciendo las tarjetas.
    const premio = setTimeout(() => sonido.interfaz('recompensa'), 900);
    const quitarCapa = capas.recompensas(raiz, partida.ultima!, partida.equipo, {
      seguir: () => {
        partida.porVer = false;
        guardar();
        preparar(partida.ultima!.hechizos.length ? PASO_HECHIZOS : PASO_MEJORAS);
      },
    });
    quitar = () => {
      clearTimeout(premio);
      quitarCapa();
    };
  }

  function final(): void {
    cerrarCombate();
    limpiar();
    sonido.interfaz('final');
    quitar = capas.final(raiz, partida, alMenu);
  }

  if (partida.terminada) final();
  else if (partida.porVer && partida.ultima) recompensas();
  // Solo Hardcore se carga a mitad de ronda: sigue en la fase en la que iba.
  else if (partida.fase > 1) faseGanada();
  // Recién empezada: primero se elige personaje.
  else preparar(partida.ronda === 1 && !partida.tiempo && !partida.caidas ? PASO_PERSONAJE : PASO_HECHIZOS);

  return () => {
    otraPestana.abort();
    soltarCandado();
    cerrarCombate();
    limpiar();
  };
}
