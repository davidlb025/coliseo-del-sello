// La conexión tal como la ve la interfaz: un estado que se pinta y unas acciones. Nada de WebSocket aquí.
// Combates de 2 a 4 personas, todos contra todos.
import type { Equipo } from '../contratos';

export type Plazas = 2 | 3 | 4;

/** Alguien de la sala, en orden de llegada. */
export interface Miembro {
  /** No cambia mientras esté en la sala. */
  id: number;
  nombre: string; yo: boolean;
  /** Quien empieza el combate y cambia las plazas. En partida rápida no hay. */
  anfitrion: boolean;
  /** El de los demás llega con los inventarios vacíos. */
  equipo: Equipo;
  listo: boolean;
  /** Está en un selector: cambiando sus cosas. */
  editando: boolean;
  /** Se ha desconectado: se le guarda el sitio 20 s. */
  ausente: boolean;
  /** Combates ganados en esta sala. */
  victorias: number;
}

/** El último combate jugado en la sala. */
export interface ResultadoCombate {
  /** Único por combate en todo el servidor: la interfaz recuerda por él los que ya ha enseñado. */
  id: string;
  /** Sube con cada combate de la sala. */
  numero: number;
  magos: { id: number; nombre: string; equipo: Equipo; yo: boolean; puntos: number; fuera: boolean }[];
  /** Posición en `magos`. */
  ganador: number | 'empate';
  motivo: MotivoFinal;
}

/** Alguien del combate. El orden de la lista no cambia mientras dura; las posiciones sirven de identificador. */
export interface Participante {
  nombre: string;
  /** El de los demás llega con los inventarios vacíos: lo que llevan no se sabe. */
  equipo: Equipo;
  yo: boolean;
  /** Su mago en el mundo de esta ronda: 'jugador' (el que sigue la cámara) o 'rival-<n>'. */
  id: string;
  /** Rondas ganadas. */
  puntos: number;
  /** Tiene la arena montada y la pestaña a la vista (importa en la presentación y al reanudar). */
  montado: boolean;
  /** Ha caído en la ronda en curso. */
  caido: boolean;
  /** Ha abandonado o no volvió: ya no juega este combate. */
  fuera: boolean;
  /** Se ha caído su conexión: segundos que se le esperan. */
  ausente: number | null;
}

export type Ronda =
  /** Cartel de 3 s: nadie actúa. `quedan` en segundos enteros. */
  | { fase: 'cartel'; quedan: number }
  /** `quedan`: segundos enteros para el límite de la ronda. */
  | { fase: 'jugando'; quedan: number }
  /** `ganador`: posición en `magos`. */
  | { fase: 'resultado'; ganador: number | 'empate' };

export type MotivoFinal = 'rondas' | 'abandono' | 'desconexion';

export type Situacion =
  /** Sin conexión y sin haberla pedido. */
  | { en: 'desconectado' }
  | { en: 'conectando' }
  /** Conectado y sin sala (la Entrada): nombre, crear, unirse o partida rápida. */
  | { en: 'sala' }
  /**
   * Partida rápida. `hay` cuenta a quienes esperan, tú incluido. A los 30 s, si hay 2 o más, llega
   * `oferta` de empezar con los que haya: empieza cuando la aceptan todos (`empezar()`).
   */
  | { en: 'buscando'; plazas: Plazas; hay: number; oferta: { con: number; aceptada: boolean } | null }
  /**
   * En la sala. Se entra en No listo, y se vuelve en No listo tras cada combate. El anfitrión puede `empezar()`
   * cuando `puedoEmpezar`: 2 o más, todos conectados y listos.
   */
  | {
      en: 'esperando';
      /** null: sala de partida rápida, sin código ni anfitrión; empieza sola. */
      codigo: string | null;
      plazas: Plazas; miembros: Miembro[]; puedoEmpezar: boolean;
      /** 3 s sin noticias del servidor: lo que se ve puede no ser verdad y no se puede pedir Listo ni empezar. */
      reconectando: boolean;
      /** Partida rápida: segundos para prepararse; null si queda uno solo (su rival se ha ido). */
      quedan: number | null;
      /** El del último combate; null si aún no hay. */
      ultimo: ResultadoCombate | null;
    }
  /** Presentación y cuenta atrás. */
  /**
   * `cargando`: falta alguien por estar listo (la cuenta no corre) y `plazo` son los segundos para cancelar sin
   * ganador. `puedoEmpezarSin`: con 3 o 4, `empezar()` arranca sin quien falta.
   */
  | {
      en: 'presentacion'; magos: Participante[]; quedan: number; cargando: boolean;
      plazo: number | null; puedoEmpezarSin: boolean;
    }
  | {
      en: 'duelo'; magos: Participante[]; numero: number; ronda: Ronda;
      /** Has caído y la cámara sigue a otro (posición en `magos`); `mirarSiguiente()` cambia. */
      mirando: number | null;
      /** Se ha caído nuestra conexión y se está volviendo. */
      reconectando: boolean;
    }
;

export type CodigoError =
  | 'servidor-apagado' | 'version' | 'conexion-perdida' | 'servidor-lleno'
  | 'codigo-no-valido' | 'sala-llena' | 'sala-en-combate' | 'demasiados-intentos'
  | 'nombre' | 'equipo' | 'sala-cerrada' | 'otra-pestana' | 'rival-no-llego' | 'no-estabas-listo' | 'rival-no-se-preparo'
  | 'empezo-sin-ti' | 'sitio-perdido' | 'sitio-perdido-rapida' | 'combate-perdido' | 'servidor-reiniciado';

export interface ErrorRed { codigo: CodigoError; /** Texto listo para enseñar, en español. */ mensaje: string }

/**
 * Desde dónde se puede entrar en este servidor. `publico`: está alojado, se invita con la dirección de la propia
 * página y `direcciones` va vacía. Si no, sin `red` solo se entra desde este ordenador.
 */
export interface Acceso { red: boolean; direcciones: string[]; publico: boolean }

export interface EstadoRed {
  /** Lo que dice el servidor de sí mismo, o null sin haber hablado con él. */
  acceso: Acceso | null;
  situacion: Situacion;
  /** El último problema, hasta que se descarte o se haga otra cosa. La situación dice dónde se está. */
  error: ErrorRed | null;
}

export interface Cliente {
  readonly estado: EstadoRed;
  /** Avisa en cada cambio (también de las cuentas atrás, una vez por segundo). Devuelve cómo darse de baja. */
  suscribir(oyente: (estado: EstadoRed) => void): () => void;
  /** Conecta. Si hay un combate a medias de esta pestaña, vuelve a él. */
  conectar(): void;
  /** Hay un combate o una sala a medias (tras recargar): la interfaz puede entrar directa en Online. */
  hayDueloAMedias(): boolean;
  partidaRapida(nombre: string, equipo: Equipo, plazas: Plazas): void;
  /** Nace con 4 plazas. */
  crearSala(nombre: string, equipo: Equipo): void;
  unirse(codigo: string, nombre: string, equipo: Equipo): void;
  /** En la sala, el anfitrión empieza; buscando partida rápida, aceptar la oferta. */
  empezar(): void;
  /** Deja de buscar o sale de la sala de espera: vuelve a `sala`. */
  cancelar(): void;
  /** En la sala. Con `si`, manda el equipo con el que se juega. */
  estarListo(si: boolean, equipo?: Equipo): void;
  /** En la sala: al abrir un selector (deja de estar listo) y, con el equipo nuevo, al volver. */
  editar(si: boolean, equipo?: Equipo): void;
  /** El anfitrión, en la sala: nunca menos de los que hay. */
  cambiarPlazas(plazas: Plazas): void;
  /** En el combate: perderlo. La interfaz pide confirmación antes. */
  abandonar(): void;
  /** Tras caer: la cámara pasa al siguiente que sigue en pie. */
  mirarSiguiente(): void;
  /** Sale de la sala y vuelve a `sala`. */
  dejarSala(): void;
  /** Cierra la conexión: `desconectado`. Al salir de Online. */
  salir(): void;
  descartarError(): void;
}
