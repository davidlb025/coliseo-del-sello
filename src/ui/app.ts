// Del menú inicial a cada modo.
import { ponerCalidad } from '../render/calidad';
import { ajustes } from '../entrada/ajustes';
import { precargarEscenario } from '../render/escenario';
import type { Hechizo } from '../contratos';
import { borrarPartida, cargarPartida, cobrarAbandono, guardarPartida, nuevaPartida, type Partida } from '../progreso';
import { MODOS, type ModoColiseo } from '../datos/coliseo';
import { PERSONAJES } from '../datos/personajes';
import { abrirAjustes } from './ajustes';
import { abiertaEnOtra } from './candado';
import { muerte } from './capas';
import { h } from './dom';
import { modoColiseo } from './coliseo';
import { cargar, guardar } from './equipo';
import { modoOnline } from './online';
import { salaPedida } from './invitacion';
import { crearCliente } from '../red/cliente';
import { menuInicial } from './menu';
import { iniciarMando } from './menuMando';
import { elegirModo } from './modos';
import { jugar, type FabricasPartida } from './partida';
import { preparacion } from './preparacion';
import { iniciarSonido } from './sonido';

export interface Dependencias extends FabricasPartida {
  hechizos: Hechizo[];
}

export function iniciar(raiz: HTMLElement, deps: Dependencias): void {
  ponerCalidad(ajustes().graficos.calidad);
  let desmontar = () => {};
  let pantalla = 0; // para descartar respuestas que llegan cuando ya se está en otra cosa
  const cambiarA = (montar: () => () => void) => {
    pantalla++;
    desmontar();
    desmontar = montar();
  };

  const esHardcore = (p: Partida | null): p is Partida => !!p && MODOS[p.modo].reinicia;

  const avisar = (texto: string) => {
    raiz.querySelector('.aviso-menu')?.remove();
    raiz.querySelector('.menu')?.append(h('p', { class: 'aviso-menu', role: 'status' }, texto));
  };
  const OTRA_ABIERTA = 'Tu partida de Hardcore está abierta en otra pestaña.';

  /**
   * Hace `seguir` salvo que la partida de Hardcore esté abierta en otra pestaña: entonces solo lo dice.
   * En los demás modos sigue en el acto.
   */
  function siEsMia(seguir: () => void, ocupada: () => void = () => avisar(OTRA_ABIERTA)): void {
    if (!esHardcore(cargarPartida())) return seguir();
    const desde = pantalla;
    void abiertaEnOtra().then((otra) => {
      if (desde !== pantalla) return;
      if (otra) ocupada();
      else seguir();
    });
  }

  function menu(): void {
    // El escenario se monta a ratos libres para que los selectores salgan al instante.
    precargarEscenario(cargar(deps.hechizos));
    let quitarAviso = () => {};
    cambiarA(() => {
      const quitarMenu = menuInicial(raiz, cargarPartida(), {
        practica,
        coliseo,
        deNuevo: () => siEsMia(elegir),
        ajustes: () => abrirAjustes(raiz),
        online: () => online(),
      });
      return () => {
        quitarAviso();
        quitarMenu();
      };
    });
    // Una partida que se quedó en combate y que nadie tiene abierta es una muerte.
    siEsMia(() => {
      const abandonada = cobrarAbandono();
      if (!abandonada) return;
      const { partida, fase } = abandonada;
      quitarAviso = muerte(raiz, {
        ronda: partida.ronda, fase, segundos: partida.tiempo,
        motivo: 'Saliste a mitad de un combate.', deNuevo: elegir, alMenu: menu,
      });
    });
  }

  /** Otra pestaña ha cambiado la partida: esta vuelve al menú y lo dice. */
  function expulsar(): void {
    menu();
    avisar('La partida ha cambiado en otra pestaña. Aquí no se ha guardado nada.');
  }

  function practica(): void {
    const equipo = cargar(deps.hechizos);
    cambiarA(() => {
      let salirDePartida: (() => void) | null = null;
      let quitarPreparacion = () => {};
      const preparar = (pasoInicial = 0) => {
        quitarPreparacion = preparacion(raiz, {
          equipo,
          hechizos: deps.hechizos,
          guardar: () => guardar(equipo),
          alMenu: menu,
          pasoInicial,
          entrar: () => {
            // Una sola vez: desmontarla otra vez al salir guardaría el escenario que el combate ha destruido.
            quitarPreparacion();
            quitarPreparacion = () => {};
            const volver = () => {
              salirDePartida?.();
              salirDePartida = null;
            };
            salirDePartida = jugar(raiz, equipo, deps.hechizos, deps, () => {
              volver();
              preparar(3);
            }, {
              salidas: [
                { texto: 'Volver a la preparación', accion: () => { volver(); preparar(3); } },
                { texto: 'Volver al menú', accion: () => { volver(); menu(); } },
              ],
            });
          },
        });
      };
      preparar();
      return () => {
        salirDePartida?.();
        quitarPreparacion();
      };
    });
  }

  function online(cliente = crearCliente(), invitado: string | null = null): void {
    cambiarA(() => modoOnline(raiz, deps, cliente, menu, invitado));
  }

  function coliseo(): void {
    siEsMia(() => {
      const partida = cargarPartida();
      // Se quedó en combate y ya nadie la tiene: el menú la cobra y lo cuenta.
      if (esHardcore(partida) && partida.enCombate) return menu();
      if (partida) recorrer(partida);
      else elegir();
    });
  }

  /** La partida anterior no se borra hasta que se confirma la dificultad de la nueva. */
  function elegir(): void {
    cambiarA(() => elegirModo(raiz, { empezar, volver: menu }));
  }

  function empezar(modo: ModoColiseo): void {
    siEsMia(() => {
      borrarPartida();
      const partida = nuevaPartida(PERSONAJES[0].id, Math.floor(Math.random() * 2 ** 32), modo);
      guardarPartida(partida);
      recorrer(partida);
    }, () => {
      menu();
      avisar(OTRA_ABIERTA);
    });
  }

  function recorrer(partida: Partida): void {
    cambiarA(() => modoColiseo(raiz, deps, partida, menu, elegir, expulsar));
  }

  iniciarMando();
  iniciarSonido();
  // Recargar la página en pleno combate Online vuelve a él.
  const cliente = crearCliente();
  const invitado = salaPedida(globalThis.location?.search ?? '');
  if (cliente.hayDueloAMedias()) online(cliente);
  else if (invitado) online(cliente, invitado);
  else menu();
}
