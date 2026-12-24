// Salas de 2 a 4, partida rápida, combates, vuelta a la sala y reconexión. No sabe de sockets ni de relojes:
// se le dan mensajes y pasos de 1/60 s, así las pruebas van tan rápido como quieran.
import type { Duelo, Entrada, Equipo, EstadoMago, EstadoMundo, Evento, HechizoId, Lado, Vec3 } from '../src/contratos';
import { arenaPara } from '../src/datos/arena';
import { HECHIZOS } from '../src/datos/hechizos';
import {
  LARGO_CODIGO, LETRAS_CODIGO, PASO, PASOS_POR_ENVIO, VERSION, escribir, leerDelCliente,
  type DelCliente, type DelServidor, type Numerada,
} from '../src/red/protocolo';
import { limpiarNombre } from '../src/red/nombre';
import type { Acceso, CodigoError, Miembro, MotivoFinal, Participante, Plazas, ResultadoCombate, Ronda, Situacion } from '../src/red/tipos';
import { DUELO, crearDuelo, ganadorDelCombate } from '../src/sim/duelo';
import { corteArena, corteEstructura } from '../src/sim/geometria';
import { equipados, validar } from '../src/ui/equipo';

const SEG = 60;
export const TIEMPOS = {
  presentacion: 3 * SEG,
  resultado: 3 * SEG,
  /** Lo que se espera cada vez a quien se cae, y el total por combate. */
  espera: 20 * SEG,
  presupuesto: 40 * SEG,
  /** Partida rápida: cuándo se ofrece empezar con los que haya. */
  oferta: 30 * SEG,
  /** Sala de partida rápida: lo que hay para prepararse. */
  preparacion: 60 * SEG,
  /** Presentación: con alguien sin estar listo, cuándo se cancela y cuándo se puede empezar sin él. */
  listos: 30 * SEG,
  sinEl: 10 * SEG,
  /** Cuenta al reanudar tras un corte. */
  reanuda: 3 * SEG,
  /** Lo mínimo que un corte que para el duelo le cuesta a quien lo causa. */
  parada: 5 * SEG,
  /** Sala de espera: lo que se guarda el sitio a quien se desconecta. */
  sitio: 20 * SEG,
  /** Lo que tiene una conexión para saludar. */
  saludo: 5 * SEG,
  salaQuieta: 10 * 60 * SEG,
};
/** Entradas en cola como mucho, y las que caben sin deberse: lo demás se tira. */
const COLA_MAXIMA = 30;
const HOLGURA = 12;
/**
 * La holgura es sitio, no retraso fijo: si en este tiempo la cola nunca ha bajado de `COLCHON`, sobra una
 * entrada y se quita (unos centímetros, que no se ven).
 */
const COLCHON = 2;
const VACIAR_CADA = 30;
/** Si falta una entrada el mago espera: 0,25 s seguidos y 2 s cada 10 s como mucho. */
const ESPERA_ENTRADA = 15;
const ESPERA_TOTAL = 2 * SEG;
const VENTANA_ESPERA = 10 * SEG;
/** Lo esperado se recupera jugando dos entradas en un paso; pasado medio segundo se pierde. */
const PLAZO_RECUPERAR = 30;
const MIRA_MAXIMA = 6;
/** Dos cortes con menos de esto de diferencia son el mismo: el servidor tarda hasta 2,5 s en notar uno. */
const A_LA_VEZ = 3 * SEG;

export interface Limites {
  conexionesPorDireccion: number;
  /** Media sostenida, y lo que cabe de golpe: un atasco suelta todo junto y eso no es una riada. */
  mensajesPorSegundo: number;
  rafaga: number;
  /** Conexiones abiertas en total. */
  conexiones: number;
  mensajesMalos: number;
  intentosPorMinuto: number;
  salas: number;
}
export const LIMITES: Limites = { conexionesPorDireccion: 8, mensajesPorSegundo: 90, rafaga: 600, conexiones: 500, mensajesMalos: 10, intentosPorMinuto: 10, salas: 100 };

export type FabricaDuelo = typeof crearDuelo;

export interface Opciones {
  duelo?: FabricaDuelo;
  limites?: Partial<Limites>;
  /** Para pruebas: acorta los tiempos. */
  tiempos?: Partial<typeof TIEMPOS>;
  azar?: () => number;
  /** Ficha secreta de sesión. */
  ficha?: () => string;
  /** Lo que se cuenta a cada cliente sobre desde dónde se entra. */
  acceso?: Acceso;
}

export interface Conexion {
  recibir(datos: string): void;
  cerrada(): void;
}

interface Jugador {
  ficha: string;
  nombre: string;
  equipo: Equipo;
  enviar: ((datos: string) => void) | null;
  cerrar: () => void;
  sala: Sala | null;
  /** En qué cola de partida rápida está, y si ha aceptado empezar con los que haya. */
  cola: Plazas | null;
  acepta: boolean;
  /** Para cuántos pidió la partida rápida. */
  pedidas: Plazas;
  entradas: Numerada[];
  ultimaSeq: number;
  ack: number;
  ultima: Entrada | null;
  /** Pasos seguidos esperando su entrada, y en qué pasos de los últimos 10 s se le ha esperado. */
  sinEntrada: number;
  esperas: number[];
  /** Pasos esperados y aún sin recuperar. */
  deudas: number[];
  /** La cola más corta vista desde el último vaciado. */
  colaMinima: number;
  /** Tiene la arena montada y a la vista. */
  montado: boolean;
  /** En la sala: su número en ella, Listo, en un selector y los combates que lleva ganados. */
  id: number;
  listo: boolean;
  editando: boolean;
  victorias: number;
  /** Pasos de desconexión que le quedan en este combate, y en la caída en curso. */
  presupuesto: number;
  espera: number;
  dicho: string;
}

/** Una plaza del combate: sigue en la lista aunque se vaya. */
interface Plaza {
  j: Jugador | null;
  /** El número de miembro, que sigue valiendo si se va. */
  id: number;
  nombre: string;
  equipo: Equipo;
  puntos: number;
  fuera: boolean;
  /** Su sitio en el combate: no cambia; las apariciones las rota el duelo. */
  lado: Lado;
  caido: boolean;
  mirando: Plaza | null;
}

interface Sala {
  codigo: string;
  plazas: Plazas;
  /** Con código y anfitrión; si no, salida de la partida rápida: sin ninguno y con cuenta. */
  deCodigo: boolean;
  anfitrion: Jugador | null;
  ultimoId: number;
  /** Partida rápida: pasos que quedan para prepararse. */
  cuenta: number;
  combates: number;
  ultimo: Ultimo | null;
  /** De la partida rápida: desde cuándo esperaba el primero. */
  desde: number;
  /** Pasos de presentación esperando a alguien, y los que quedan de la cuenta al reanudar. */
  sinListos: number;
  reanuda: number;
  /** El parón en curso: quién lo ha causado y cuánto lleva pagado. Vacío con el duelo en marcha. */
  paron: Map<Plaza, number>;
  /** El ganador del combate en cuanto está decidido (null: empate); firme pase lo que pase. */
  decidido: Plaza | null | undefined;
  /** Quien está ahora, en orden de llegada: el primero es quien manda. */
  dentro: Jugador[];
  magos: Plaza[];
  fase: 'esperando' | 'presentacion' | 'duelo';
  /** Pasos en la fase (o desde que se decidió la ronda). */
  t: number;
  paso: number;
  numero: number;
  parte: Ronda['fase'];
  ganadorRonda: Plaza | null;
  duelo: Duelo | null;
  resultados: Duelo['resultado'][];
  eventos: Evento[][];
}

/** El resultado guardado: quién es «yo» se pone al contarlo. */
type Ultimo = Omit<ResultadoCombate, 'magos'> & { magos: Omit<ResultadoCombate['magos'][number], 'yo'>[] };

const IDS = new Set<HechizoId>(HECHIZOS.map((h) => h.id));

/** El equipo que se admite: ids que existen, sin repetidos en un inventario y sin mejoras. */
function equipoDe(datos: unknown): Equipo | null {
  const equipo = validar(datos, IDS);
  delete equipo.mejoras;
  return equipados(equipo).length ? equipo : null;
}

const sinInventarios = (e: Equipo): Equipo => ({
  ...e, inventarios: [[null, null, null, null], [null, null, null, null], [null, null, null, null]],
});

const quieta = (e: Entrada | null, pos: Vec3, yaw: number): Entrada => ({
  mover: { x: 0, z: 0 }, yaw: e?.yaw ?? yaw, pitch: e?.pitch ?? 0, saltar: false, lanzar: null, cambioInventario: 0,
  alternarLanzador: false, basico: null,
  origenMira: e?.origenMira ?? { x: pos.x, y: pos.y + 1.6, z: pos.z },
  direccionMira: e?.direccionMira ?? { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) },
});

export function crearServidor(opciones: Opciones = {}) {
  const fabrica = opciones.duelo ?? crearDuelo;
  const limites = { ...LIMITES, ...opciones.limites };
  const T = { ...TIEMPOS, ...opciones.tiempos };
  const azar = opciones.azar ?? Math.random;
  /** Cambia en cada arranque. */
  const instancia = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
  const nuevaFicha = opciones.ficha
    ?? (() => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join(''));
  const sesiones = new Map<string, Jugador>();
  const salas = new Map<string, Sala>();
  const direcciones = new Map<string, { abiertas: number; fallos: number; desde: number }>();
  /** Partida rápida: una cola por tamaño y desde cuándo hay alguien en ella. */
  const colas: Record<Plazas, { jugadores: Jugador[]; desde: number }> = {
    2: { jugadores: [], desde: 0 }, 3: { jugadores: [], desde: 0 }, 4: { jugadores: [], desde: 0 },
  };
  let reloj = 0;
  /** Entradas que esperan turno cada vez que se juega una: el retraso añadido, en pasos. */
  const cola = { suma: 0, veces: 0 };

  const decir = (j: Jugador, mensaje: DelServidor) => j.enviar?.(escribir(mensaje));
  const error = (j: Jugador, codigo: CodigoError) => decir(j, { t: 'error', codigo });

  // ───── Lo que ve cada uno ─────

  const plazaDe = (sala: Sala, j: Jugador) => sala.magos.find((m) => m.j === j);
  const activos = (sala: Sala) => sala.magos.filter((m) => !m.fuera);
  const segundos = (pasos: number) => Math.max(0, Math.ceil(pasos / SEG));

  const presente = (j: Jugador) => !!j.enviar && j.montado;
  /** Lo que hace falta para empezar desde la sala. */
  const todosListos = (sala: Sala) => sala.dentro.length >= 2 && sala.dentro.every((j) => j.enviar && j.listo);
  /** Alguien del combate no está conectado, con la arena montada y a la vista: nadie empieza. */
  const faltan = (sala: Sala) => activos(sala).some((m) => m.j && !presente(m.j));
  /** A quién se espera en el combate: con dos, a quien aún no está listo, y todo se para. */
  function ausentes(sala: Sala): Plaza[] {
    if (sala.decidido !== undefined) return [];
    const dos = activos(sala).length === 2;
    return activos(sala).filter((m) => m.j && (!m.j.enviar || (dos && !m.j.montado)));
  }
  const puedeSinEl = (sala: Sala, j: Jugador) => sala.fase === 'presentacion' && activos(sala).length > 2 && sala.sinListos >= T.sinEl
    && faltan(sala) && presente(j) && sala.dentro.filter(presente).length >= 2;

  function participantes(sala: Sala, j: Jugador): Participante[] {
    const yo = plazaDe(sala, j);
    const de = (yo?.mirando ?? yo)?.lado ?? 0;
    const esperados = sala.fase === 'duelo' ? ausentes(sala) : [];
    return sala.magos.map((m) => ({
      nombre: m.nombre,
      equipo: m === yo ? m.equipo : sinInventarios(m.equipo),
      yo: m === yo,
      id: m.lado === de ? 'jugador' : `rival-${m.lado}`,
      puntos: m.puntos,
      montado: m.j?.montado ?? false,
      caido: m.caido,
      fuera: m.fuera,
      ausente: esperados.includes(m) ? segundos(Math.min(m.j!.espera, m.j!.presupuesto))
        : sala.fase === 'presentacion' && !m.fuera && m.j && !m.j.enviar ? segundos(T.listos - sala.sinListos) : null,
    }));
  }

  function situacion(j: Jugador): Situacion {
    const sala = j.sala;
    if (!sala) {
      if (j.cola === null) return { en: 'sala' };
      const juntos = grupo();
      const oferta = juntos.includes(j) ? { con: juntos.length, aceptada: j.acepta } : null;
      return { en: 'buscando', plazas: j.cola, hay: colas[j.cola].jugadores.length, oferta };
    }
    if (sala.fase === 'esperando') return enSala(sala, j);
    const magos = participantes(sala, j);
    if (sala.fase === 'presentacion') {
      const cargando = faltan(sala);
      return {
        en: 'presentacion', magos, quedan: Math.max(1, segundos(T.presentacion - sala.t)), cargando,
        plazo: cargando ? segundos(T.listos - sala.sinListos) : null, puedoEmpezarSin: puedeSinEl(sala, j),
      };
    }
    const numeroDe = (m: Plaza | null) => (m ? sala.magos.indexOf(m) : -1);
    const tiempo = sala.duelo!.tiempo;
    const fin = DUELO.cartel + DUELO.limite[sala.magos.length as Plazas];
    const ronda: Ronda = sala.reanuda > 0 && sala.parte !== 'resultado' ? { fase: 'cartel', quedan: segundos(sala.reanuda) }
      : sala.parte === 'cartel' ? { fase: 'cartel', quedan: Math.max(1, Math.ceil(DUELO.cartel - tiempo)) }
      : sala.parte === 'jugando' ? { fase: 'jugando', quedan: Math.max(0, Math.ceil(fin - tiempo)) }
        : { fase: 'resultado', ganador: sala.ganadorRonda ? numeroDe(sala.ganadorRonda) : 'empate' };
    const mirando = plazaDe(sala, j)?.mirando;
    return { en: 'duelo', magos, numero: sala.numero, ronda, mirando: mirando ? numeroDe(mirando) : null, reconectando: false };
  }

  function enSala(sala: Sala, j: Jugador): Situacion {
    const miembros: Miembro[] = sala.dentro.map((x) => ({
      id: x.id, nombre: x.nombre, yo: x === j, anfitrion: x === sala.anfitrion,
      equipo: x === j ? x.equipo : sinInventarios(x.equipo),
      listo: x.listo, editando: x.editando, ausente: !x.enviar, victorias: x.victorias,
    }));
    const u = sala.ultimo;
    return {
      en: 'esperando', codigo: sala.deCodigo ? sala.codigo : null, reconectando: false,
      // Solo en una de partida rápida, las que pidió: es con lo que se vuelve a buscar.
      plazas: sala.deCodigo ? sala.plazas : sala.dentro.length > 1 ? (sala.dentro.length as Plazas) : j.pedidas,
      miembros, puedoEmpezar: j === sala.anfitrion && todosListos(sala),
      quedan: conCuenta(sala) ? segundos(sala.cuenta) : null,
      ultimo: u && {
        ...u,
        magos: u.magos.map((m) => ({ ...m, yo: m.id === j.id, equipo: m.id === j.id ? m.equipo : sinInventarios(m.equipo) })),
      },
    };
  }

  /** Los 60 s corren en una sala de partida rápida con rivales: quien se queda solo no tiene nada que preparar. */
  const conCuenta = (sala: Sala) => !sala.deCodigo && sala.dentro.length > 1;

  /** Solo se manda lo que cambia. */
  function contar(j: Jugador): void {
    if (!j.enviar) return;
    const s = situacion(j);
    const clave = JSON.stringify(s);
    if (clave === j.dicho) return;
    j.dicho = clave;
    decir(j, { t: 'situacion', s });
  }
  const contarSala = (sala: Sala) => sala.dentro.forEach(contar);

  // ───── Colas y salas ─────

  function codigo(): string {
    for (;;) {
      const c = Array.from({ length: LARGO_CODIGO }, () => LETRAS_CODIGO[Math.floor(azar() * LETRAS_CODIGO.length)]).join('');
      if (!salas.has(c)) return c;
    }
  }

  function crearSala(plazas: Plazas, dentro: Jugador[], deCodigo: boolean): Sala | null {
    if (salas.size >= limites.salas) {
      dentro.forEach((j) => { error(j, 'servidor-lleno'); contar(j); });
      return null;
    }
    const sala: Sala = {
      codigo: codigo(), plazas, dentro: [], deCodigo, anfitrion: null, ultimoId: 0, cuenta: T.preparacion, combates: 0, ultimo: null,
      desde: reloj, sinListos: 0, reanuda: 0, paron: new Map(), decidido: undefined, magos: [], fase: 'esperando', t: 0, paso: 0,
      numero: 0, parte: 'cartel', ganadorRonda: null, duelo: null, resultados: [], eventos: [],
    };
    salas.set(sala.codigo, sala);
    for (const j of dentro) entrar(sala, j);
    if (deCodigo) sala.anfitrion = dentro[0];
    return sala;
  }

  /** Se entra en No listo y sin victorias. */
  function entrar(sala: Sala, j: Jugador): void {
    Object.assign(j, { sala, id: ++sala.ultimoId, listo: false, editando: false, victorias: 0 });
    sala.dentro.push(j);
    sala.t = 0;
  }

  /** Sala de espera: la de partida rápida empieza sola en cuanto todos están listos. */
  function revisarSala(sala: Sala): void {
    if (sala.fase !== 'esperando') return contarSala(sala);
    if (!sala.deCodigo && todosListos(sala)) empezarCombate(sala);
    else contarSala(sala);
  }

  /** De vuelta a la sala, todos en No listo. Quien sigue desconectado conserva lo que le quede de su sitio. */
  function aEsperar(sala: Sala): void {
    Object.assign(sala, {
      fase: 'esperando', t: 0, magos: [], duelo: null, decidido: undefined, paron: new Map(), reanuda: 0, cuenta: T.preparacion,
    });
    for (const j of sala.dentro) Object.assign(j, { listo: false, editando: false, montado: false, entradas: [] });
  }

  /** Sale de la sala de partida rápida y vuelve a la cola, delante, con la espera que traía. */
  function aLaCola(sala: Sala, j: Jugador): void {
    const desde = sala.combates ? reloj : sala.desde;
    sacar(sala, j);
    const cola = colas[j.pedidas];
    cola.desde = cola.jugadores.length ? Math.min(cola.desde, desde) : desde;
    cola.jugadores.unshift(j);
    j.cola = j.pedidas;
    tocarCola();
  }

  function llenarColas(): void {
    for (const [plazas, cola] of Object.entries(colas)) {
      if (cola.jugadores.length >= Number(plazas)) empezarDeCola(cola.jugadores.slice(0, Number(plazas)));
    }
  }

  /**
   * Con quién se puede empezar ya: en cuanto alguna cola lleva 30 s, los que esperan en cualquiera (hasta 4,
   * primero quienes llevan más).
   */
  function grupo(): Jugador[] {
    const conGente = Object.values(colas).filter((c) => c.jugadores.length).sort((a, b) => a.desde - b.desde);
    if (!conGente.length || reloj - conGente[0].desde < T.oferta) return [];
    const juntos = conGente.flatMap((c) => c.jugadores).slice(0, 4);
    return juntos.length >= 2 ? juntos : [];
  }

  const enCola = () => Object.values(colas).flatMap((c) => c.jugadores);

  /** Cambian las colas: quien había aceptado tiene que volver a hacerlo. */
  function tocarCola(): void {
    for (const j of enCola()) j.acepta = false;
    enCola().forEach(contar);
  }

  function salirDeCola(j: Jugador): void {
    if (j.cola === null) return;
    const plazas = j.cola;
    const cola = colas[plazas];
    cola.jugadores.splice(cola.jugadores.indexOf(j), 1);
    j.cola = null;
    tocarCola();
  }

  /** «Ana» y «Ana» no se distinguen: la segunda pasa a «Ana 2». */
  function sinRepetir(j: Jugador, otros: Jugador[]): void {
    const hay = (nombre: string) => otros.some((o) => o !== j && o.nombre.toLowerCase() === nombre.toLowerCase());
    const base = j.nombre;
    for (let n = 2; hay(j.nombre); n++) j.nombre = `${base.slice(0, 15 - String(n).length).trimEnd()} ${n}`;
  }

  function empezarDeCola(dentro: Jugador[]): void {
    const desde = Math.min(...dentro.map((j) => colas[j.cola!].desde));
    for (const j of dentro) {
      const cola = colas[j.cola!];
      cola.jugadores.splice(cola.jugadores.indexOf(j), 1);
      cola.desde = reloj;
      j.cola = null;
      j.acepta = false;
    }
    dentro.forEach((j, i) => sinRepetir(j, dentro.slice(0, i)));
    tocarCola();
    const sala = crearSala(dentro.length as Plazas, dentro, false);
    if (!sala) return;
    sala.desde = desde;
    contarSala(sala);
  }

  function empezarCombate(sala: Sala): void {
    Object.assign(sala, {
      fase: 'presentacion', t: 0, paso: 0, sinListos: 0, reanuda: 0, paron: new Map(), decidido: undefined,
      numero: 0, duelo: null, resultados: [],
    });
    sala.magos = sala.dentro.map((j, i) => {
      Object.assign(j, { presupuesto: T.presupuesto, espera: T.espera, montado: false });
      return { j, id: j.id, nombre: j.nombre, equipo: j.equipo, puntos: 0, fuera: false, lado: i as Lado, caido: false, mirando: null };
    });
    // La primera ronda se manda ya: cada navegador monta su arena antes de la presentación.
    prepararRonda(sala);
    contarSala(sala);
    enviarFotos(sala, sala.magos.map((m) => sala.duelo!.vista(m.lado)));
  }

  /** Crea la ronda siguiente y se la manda a todos, sin ponerla todavía en juego. */
  function prepararRonda(sala: Sala): void {
    sala.numero++;
    for (const m of sala.magos) Object.assign(m, { caido: m.fuera, mirando: null });
    sala.duelo = fabrica(sala.magos.map((m) => m.equipo), sala.magos.map((m) => m.nombre), Math.floor(azar() * 2 ** 31), sala.numero - 1);
    for (const m of sala.magos) if (m.fuera) sala.duelo!.retirar(m.lado);
    Object.assign(sala, { parte: 'cartel', t: 0, paso: 0, reanuda: 0, ganadorRonda: null, eventos: sala.magos.map(() => []) });
    for (const j of sala.dentro) {
      Object.assign(j, { entradas: [], ultima: null, sinEntrada: 0, esperas: [], deudas: [] });
      contarRonda(sala, j);
    }
  }

  function empezarRonda(sala: Sala): void {
    prepararRonda(sala);
    sala.fase = 'duelo';
    contarSala(sala);
    enviarFotos(sala, sala.magos.map((m) => sala.duelo!.vista(m.lado)));
  }

  function contarRonda(sala: Sala, j: Jugador): void {
    const yo = plazaDe(sala, j)!;
    const equipos = sala.magos.map((m) => (m === yo ? m.equipo : sinInventarios(m.equipo)));
    decir(j, { t: 'ronda', personas: sala.magos.length as Plazas, lado: yo.lado, equipos });
  }

  /** Decidido el combate, se vuelve a la sala con el resultado. */
  function acabarCombate(sala: Sala, ganador: Plaza | null, motivo: MotivoFinal): void {
    sala.ultimo = {
      id: Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''),
      numero: ++sala.combates, ganador: ganador ? sala.magos.indexOf(ganador) : 'empate', motivo,
      magos: sala.magos.map((m) => ({ id: m.id, nombre: m.nombre, equipo: m.equipo, puntos: m.puntos, fuera: m.fuera })),
    };
    if (ganador?.j) ganador.j.victorias++;
    // Quien se cortó estrena su sitio en la sala.
    for (const j of sala.dentro) if (!j.enviar) j.espera = T.sitio;
    aEsperar(sala);
    contarSala(sala);
  }

  /** Saca a alguien de la sala sin tocar el combate. Si era el anfitrión, pasa al siguiente conectado. */
  function sacar(sala: Sala, j: Jugador): void {
    const m = plazaDe(sala, j);
    if (m) m.j = null;
    sala.dentro.splice(sala.dentro.indexOf(j), 1);
    j.sala = null;
    if (sala.anfitrion === j) sala.anfitrion = sala.dentro.find((x) => x.enviar) ?? sala.dentro[0] ?? null;
    if (!sala.dentro.length) salas.delete(sala.codigo);
  }

  /** Abandona o no vuelve: si quedan dos o más, siguen sin él. */
  function retirar(sala: Sala, m: Plaza, motivo: MotivoFinal): void {
    if (m.fuera || sala.fase === 'esperando') return;
    m.fuera = true;
    m.caido = true;
    sala.duelo?.retirar(m.lado);
    const quedan = activos(sala);
    const j = m.j;
    const ultimo = quedan.length < 2;
    // Quien abandona sale a la Entrada; a quien se le agota el corte, pierde el sitio.
    if (j && (!ultimo || motivo === 'abandono' || !j.enviar)) {
      sacar(sala, j);
      if (j.enviar) contar(j);
      else sesiones.delete(j.ficha);
    }
    if (!ultimo) return contarSala(sala);
    // Decidido ya por rondas, irse no le da el combate a otro.
    if (sala.decidido !== undefined) return acabarCombate(sala, sala.decidido, 'rondas');
    acabarCombate(sala, quedan[0] ?? null, motivo);
  }

  /** Se va de donde esté: cola, sala o combate. */
  function irse(j: Jugador): void {
    salirDeCola(j);
    const sala = j.sala;
    if (!sala) return;
    if (sala.fase !== 'esperando') retirar(sala, plazaDe(sala, j)!, 'abandono');
    if (j.sala !== sala) return;
    sacar(sala, j);
    if (salas.has(sala.codigo)) revisarSala(sala);
  }

  /**
   * No estaban todos a tiempo para el combate: sin ganador, y de vuelta a la sala. Sale quien lleva fuera tanto
   * como su sitio.
   */
  function cancelarPresentacion(sala: Sala): void {
    aEsperar(sala);
    for (const j of sala.dentro.filter((x) => !x.enviar && x.espera <= 0)) {
      sacar(sala, j);
      sesiones.delete(j.ficha);
    }
    contarSala(sala);
    sala.dentro.forEach((j) => error(j, 'rival-no-llego'));
  }

  /** Se acaban los 60 s de una sala de partida rápida: se empieza con quienes estén listos. */
  function vencerPreparacion(sala: Sala): void {
    const listos = sala.dentro.filter((j) => j.enviar && j.listo);
    for (const j of sala.dentro.filter((x) => !listos.includes(x))) {
      sacar(sala, j);
      if (!j.enviar) sesiones.delete(j.ficha);
      else {
        contar(j);
        error(j, 'no-estabas-listo');
      }
    }
    if (listos.length >= 2) empezarCombate(sala);
    else if (listos.length) {
      aLaCola(sala, listos[0]);
      error(listos[0], 'rival-no-se-preparo');
      llenarColas();
    }
  }

  /** Fuera de una presentación que arranca sin él. */
  function echar(sala: Sala, j: Jugador): void {
    sacar(sala, j);
    if (!j.enviar) return void sesiones.delete(j.ficha);
    contar(j);
    error(j, 'empezo-sin-ti');
  }

  // ───── Mensajes ─────

  /** El equipo se cambia solo si es válido. */
  function vestir(j: Jugador, datos: unknown): boolean {
    const equipo = equipoDe(datos);
    if (!equipo) { error(j, 'equipo'); return false; }
    j.equipo = equipo;
    return true;
  }

  function identificar(j: Jugador, nombre: string, datos: unknown): boolean {
    const limpio = limpiarNombre(nombre);
    if (!limpio) { error(j, 'nombre'); return false; }
    if (!vestir(j, datos)) return false;
    j.nombre = limpio;
    return true;
  }

  function encolar(j: Jugador, entradas: Numerada[]): void {
    for (const [seq, e] of entradas) {
      if (seq <= j.ultimaSeq) continue;
      j.ultimaSeq = seq;
      j.entradas.push([seq, e]);
    }
    while (j.entradas.length > COLA_MAXIMA) gastarSinJugar(j);
  }

  /** Quita la primera de la cola sin perder sus pulsaciones: nunca adelanta nada. */
  function gastarSinJugar(j: Jugador): void {
    const [seq, vieja] = j.entradas.shift()!;
    j.ack = seq;
    const siguiente = j.entradas[0][1];
    siguiente.saltar ||= vieja.saltar;
    siguiente.lanzar ??= vieja.lanzar;
    siguiente.cambioInventario ||= vieja.cambioInventario;
    siguiente.basico ??= vieja.basico;
  }

  function atender(j: Jugador, m: Exclude<DelCliente, { t: 'hola' }>, direccion: string): void {
    const sala = j.sala;
    const libre = !sala && j.cola === null;
    switch (m.t) {
      case 'eco':
        return void decir(j, { t: 'eco', n: m.n });
      case 'montado':
        // Dejar de estarlo solo cuenta antes de empezar: en pleno duelo no se para a nadie con eso.
        // Uno de la arena anterior (cambió el número de magos) no vale para esta.
        if (m.si !== false) j.montado = !sala?.magos.length || !m.personas || m.personas === sala.magos.length;
        else if (sala?.fase === 'presentacion') j.montado = false;
        return;
      case 'listo': {
        if (sala?.fase !== 'esperando') return;
        if (m.si && m.equipo !== undefined && !vestir(j, m.equipo)) return;
        j.listo = m.si;
        if (m.si) j.editando = false;
        sala.t = 0;
        return revisarSala(sala);
      }
      case 'editar': {
        if (sala?.fase !== 'esperando') return;
        j.editando = m.si;
        if (m.si) j.listo = false;
        // Estando listo no se cambia nada. Al volver de un corte ya no constaba que editaba: vale igual.
        else if (!j.listo && m.equipo !== undefined) vestir(j, m.equipo);
        sala.t = 0;
        return contarSala(sala);
      }
      case 'plazas':
        if (sala?.fase !== 'esperando' || sala.anfitrion !== j || m.n < sala.dentro.length) return;
        sala.plazas = m.n;
        sala.t = 0;
        return contarSala(sala);
      case 'entradas':
        if (sala?.fase === 'duelo') encolar(j, m.e);
        return;
      case 'rapida': {
        if (!libre || !identificar(j, m.nombre, m.equipo)) return;
        const cola = colas[m.plazas];
        if (!cola.jugadores.length) cola.desde = reloj;
        cola.jugadores.push(j);
        j.cola = j.pedidas = m.plazas;
        if (cola.jugadores.length >= m.plazas) return empezarDeCola(cola.jugadores.slice(0, m.plazas));
        return tocarCola();
      }
      case 'crear': {
        if (!libre || !identificar(j, m.nombre, m.equipo)) return;
        if (crearSala(4, [j], true)) contar(j);
        return;
      }
      case 'unirse': {
        if (!libre || !identificar(j, m.nombre, m.equipo)) return;
        const d = direcciones.get(direccion)!;
        if (reloj - d.desde >= 60 * SEG) Object.assign(d, { fallos: 0, desde: reloj });
        if (d.fallos >= limites.intentosPorMinuto) return void error(j, 'demasiados-intentos');
        const destino = salas.get(m.codigo.trim().toUpperCase());
        // A una sala de partida rápida no se entra con código, ni se dice que existe.
        if (!destino?.deCodigo) {
          d.fallos++;
          return void error(j, 'codigo-no-valido');
        }
        if (destino.fase !== 'esperando') return void error(j, 'sala-en-combate');
        if (destino.dentro.length >= destino.plazas) return void error(j, 'sala-llena');
        sinRepetir(j, destino.dentro);
        entrar(destino, j);
        return revisarSala(destino);
      }
      case 'empezar': {
        if (sala) {
          if (sala.fase === 'esperando' && sala.anfitrion === j && todosListos(sala)) {
            empezarCombate(sala);
          } else if (puedeSinEl(sala, j)) {
            for (const x of sala.dentro.filter((o) => !presente(o))) echar(sala, x);
            empezarCombate(sala);
          }
          return;
        }
        const juntos = grupo();
        if (!juntos.includes(j)) return;
        j.acepta = true;
        if (juntos.every((x) => x.acepta)) return empezarDeCola(juntos);
        return juntos.forEach(contar);
      }
      case 'cancelar':
        if (sala && sala.fase !== 'esperando') return;
        irse(j);
        return contar(j);
      case 'dejar':
        irse(j);
        return contar(j);
      case 'abandonar':
        if (sala && (sala.fase === 'duelo' || sala.fase === 'presentacion')) retirar(sala, plazaDe(sala, j)!, 'abandono');
        return;
      case 'mirar': {
        const yo = sala && plazaDe(sala, j);
        if (!yo?.mirando) return;
        yo.mirando = siguienteEnPie(sala!, yo.mirando);
        return contar(j);
      }
    }
  }

  /** Conexiones que aún no han saludado, con el paso en que se cortan. */
  const sinSaludar = new Map<() => void, number>();
  let abiertas = 0;

  function conectar(enviar: (datos: string) => void, cerrar: () => void, direccion: string): Conexion | null {
    const d = direcciones.get(direccion) ?? { abiertas: 0, fallos: 0, desde: reloj };
    if (d.abiertas >= limites.conexionesPorDireccion || abiertas >= limites.conexiones) {
      enviar(escribir({ t: 'error', codigo: 'servidor-lleno' }));
      cerrar();
      return null;
    }
    d.abiertas++;
    abiertas++;
    direcciones.set(direccion, d);
    let jugador: Jugador | null = null;
    let cerrado = false;
    let malos = 0;
    let quedan = limites.rafaga;
    let visto = reloj;

    const cortar = () => {
      cerrar();
      conexion.cerrada();
    };
    sinSaludar.set(cortar, reloj + T.saludo);

    /** Un fallo al atender cierra la sala en la que pase (o esa conexión), no el servidor. */
    const aSalvo = (hacer: () => void) => {
      try {
        hacer();
      } catch (e) {
        const sala = jugador?.sala;
        console.error(sala ? `Sala ${sala.codigo}:` : 'Conexión:', e);
        if (sala) cerrarSala(sala);
        else cortar();
      }
    };

    const conexion: Conexion = {
      recibir: (datos) => aSalvo(() => {
        if (cerrado) return;
        quedan = Math.min(limites.rafaga, quedan + ((reloj - visto) * limites.mensajesPorSegundo) / SEG);
        visto = reloj;
        if (--quedan < 0) return cortar();
        const m = leerDelCliente(datos);
        if (!m) {
          if (++malos > limites.mensajesMalos || datos.length > 65536) cortar();
          return;
        }
        if (m.t === 'hola') {
          if (jugador) return;
          if (m.v !== VERSION) {
            enviar(escribir({ t: 'error', codigo: 'version' }));
            return cortar();
          }
          const antes = m.ficha ? sesiones.get(m.ficha) : undefined;
          sinSaludar.delete(cortar);
          if (antes) {
            // La misma sesión en otra pestaña o tras recargar: manda la nueva. La vieja se suelta sin que
            // cuente como marcharse, y se le dice por qué para que no vuelva sola.
            const cortarVieja = antes.cerrar;
            antes.enviar?.(escribir({ t: 'error', codigo: 'otra-pestana' }));
            antes.enviar = null;
            antes.cerrar = () => {};
            cortarVieja();
            jugador = antes;
          } else {
            jugador = {
              ficha: nuevaFicha(), nombre: '', equipo: validar(null, IDS), enviar: null, cerrar: () => {}, sala: null,
              cola: null, acepta: false, pedidas: 2, entradas: [], ultimaSeq: 0, ack: 0, ultima: null, sinEntrada: 0, esperas: [], deudas: [], colaMinima: Infinity, montado: false, id: 0, listo: false, editando: false, victorias: 0,
              presupuesto: T.presupuesto, espera: T.espera, dicho: '',
            };
            sesiones.set(jugador.ficha, jugador);
          }
          // Quien vuelve tiene que montar la arena otra vez y, en la sala, está en No listo.
          Object.assign(jugador, { enviar, cerrar: cortar, dicho: '', ultimaSeq: 0, ack: 0, entradas: [], montado: false, listo: false, editando: false });
          // En el duelo, volver no le pone los 20 s a cero: le siguen contando hasta que tenga la arena montada.
          if (jugador.sala?.fase !== 'duelo') jugador.espera = T.espera;
          decir(jugador, { t: 'bienvenido', ficha: jugador.ficha, vuelve: !!jugador.sala, acceso: opciones.acceso, servidor: instancia });
          const sala = jugador.sala;
          if (sala?.fase === 'duelo' || sala?.fase === 'presentacion') contarRonda(sala, jugador);
          if (sala?.fase === 'esperando') revisarSala(sala);
          else if (sala) contarSala(sala);
          else contar(jugador);
          return;
        }
        if (!jugador) return cortar();
        atender(jugador, m, direccion);
      }),
      cerrada: () => aSalvo(() => {
        if (cerrado) return;
        cerrado = true;
        sinSaludar.delete(cortar);
        d.abiertas--;
        abiertas--;
        const j = jugador;
        // Si la sesión ya la lleva otra conexión, esta no dice nada.
        if (!j || j.cerrar !== cortar) return;
        j.enviar = null;
        j.cerrar = () => {};
        const sala = j.sala;
        // En la cola no se guarda el sitio: el cliente vuelve a pedirlo. En una sala, sí.
        if (!sala) {
          irse(j);
          sesiones.delete(j.ficha);
        } else {
          // Un corte nuevo estrena sus 20 s; si aún no había vuelto del anterior, siguen los que quedaban.
          if (sala.fase !== 'duelo' || j.montado) j.espera = sala.fase === 'esperando' ? T.sitio : T.espera;
          j.montado = false;
          j.listo = false;
          j.editando = false;
          contarSala(sala);
        }
      }),
    };
    return conexion;
  }

  // ───── El paso ─────

  function siguienteEnPie(sala: Sala, desde: Plaza): Plaza | null {
    const i = sala.magos.indexOf(desde);
    for (let k = 1; k <= sala.magos.length; k++) {
      const m = sala.magos[(i + k) % sala.magos.length];
      if (!m.caido && !m.fuera) return m;
    }
    return null;
  }

  function entradaDe(sala: Sala, m: Plaza, { jugador: yo, estructuras }: EstadoMundo): Entrada | Entrada[] | null {
    const j = m.j;
    if (!j) return quieta(null, yo.pos, yo.yaw);
    if (sala.parte !== 'jugando' || m.caido) {
      // Fuera de juego las entradas se gastan sin actuar.
      const ultima = j.entradas.at(-1);
      if (ultima) { [j.ack, j.ultima] = ultima; j.entradas = []; }
      j.deudas = [];
      return quieta(j.ultima, yo.pos, yo.yaw);
    }
    while (j.deudas.length && j.deudas[0] <= reloj - PLAZO_RECUPERAR) j.deudas.shift();
    // Lo que sobra y no se debe es retraso, o alguien mandando de más: no se juega.
    while (j.entradas.length > HOLGURA + j.deudas.length) gastarSinJugar(j);
    j.colaMinima = Math.min(j.colaMinima, j.entradas.length);
    if (sala.paso % VACIAR_CADA === 0) {
      if (j.colaMinima > COLCHON && !j.deudas.length) gastarSinJugar(j);
      j.colaMinima = Infinity;
    }
    if (!j.entradas.length) {
      if (!j.ultima) return quieta(null, yo.pos, yo.yaw);
      // Espera sin actuar (el mundo sí actúa sobre él). Agotado, entrada neutra: cae y se frena.
      while (j.esperas.length && j.esperas[0] <= reloj - VENTANA_ESPERA) j.esperas.shift();
      if (++j.sinEntrada <= ESPERA_ENTRADA && j.esperas.length < ESPERA_TOTAL) {
        j.esperas.push(reloj);
        j.deudas.push(reloj);
        return null;
      }
      return quieta(j.ultima, yo.pos, yo.yaw);
    }
    j.sinEntrada = 0;
    cola.suma += j.entradas.length - 1;
    cola.veces++;
    const arena = arenaPara(sala.magos.length as Plazas);
    /** Entre el mago y donde dice que mira no puede haber una piedra: se miraría desde detrás de ella. */
    const tapada = (a: Vec3, b: Vec3) => (corteArena(a, b, 0, arena) ?? 1) < 1
      || estructuras.some((e) => (corteEstructura(a, b, 0, e) ?? 1) < 1);
    const primera = siguiente(j, yo, tapada);
    // Ponerse al día, sin comerse el par que acaba de llegar (dejaría la cola vacía otra vez).
    // El duelo también lleva la cuenta: sin alcance suyo ignoraría la segunda.
    if (!j.deudas.length || j.entradas.length < 2 || !sala.duelo!.alcance(m.lado)) return primera;
    j.deudas.shift();
    return [primera, siguiente(j, yo, tapada)];
  }

  function siguiente(j: Jugador, yo: EstadoMago, tapada: (a: Vec3, b: Vec3) => boolean): Entrada {
    const [seq, e] = j.entradas.shift()!;
    j.ack = seq;
    // El origen de la mira no puede estar lejos del mago ni al otro lado de una piedra.
    const o = e.origenMira;
    const ojo = { x: yo.pos.x, y: yo.pos.y + 1.6, z: yo.pos.z };
    if (Math.hypot(o.x - yo.pos.x, o.y - yo.pos.y, o.z - yo.pos.z) > MIRA_MAXIMA) e.origenMira = ojo;
    else if (tapada(ojo, o)) {
      // Desde los ojos, hacia el mismo sitio: una cámara honrada detrás de un pedestal no pierde la puntería.
      const d = e.direccionMira;
      const a = { x: o.x + d.x * 30 - ojo.x, y: o.y + d.y * 30 - ojo.y, z: o.z + d.z * 30 - ojo.z };
      const n = Math.hypot(a.x, a.y, a.z) || 1;
      e.origenMira = ojo;
      e.direccionMira = { x: a.x / n, y: a.y / n, z: a.z / n };
    }
    return (j.ultima = e);
  }

  /** `vistas`: por lado, del paso en curso. */
  function enviarFotos(sala: Sala, vistas: EstadoMundo[]): void {
    for (const j of sala.dentro) {
      if (!j.enviar) continue;
      const yo = plazaDe(sala, j)!;
      const de = (yo.mirando ?? yo).lado;
      const v = vistas[de];
      const ajena = de !== yo.lado;
      // Lo que no debe saber no sale del servidor. Los equipos van aparte, una vez por ronda.
      const fuera = { equipo: undefined as unknown as Equipo };
      const oculto = (m: EstadoMago) => ({ ...m, ...fuera, recargas: {}, inventarioActivo: 0 as const });
      decir(j, {
        t: 'foto', n: sala.paso, de, ack: j.ack, p: ajena ? null : sala.duelo!.privado(de),
        v: { ...v, jugador: ajena ? oculto(v.jugador) : { ...v.jugador, ...fuera }, magos: v.magos.map(oculto) },
        ev: ajena ? sala.eventos[de].filter((e) => e.tipo !== 'fallo' && e.tipo !== 'inventario') : sala.eventos[de],
      });
    }
    sala.eventos = sala.eventos.map(() => []);
  }

  function pasoCombate(sala: Sala): void {
    if (sala.fase === 'presentacion') {
      // Antes de empezar no se le da a nadie por perdido: se espera o se cancela.
      for (const j of sala.dentro) if (!j.enviar) j.espera--;
      if (faltan(sala)) {
        sala.t = 0;
        // Tampoco se alarga sin fin apareciendo y desapareciendo: hay un tope contando las cuentas a medias.
        if (++sala.sinListos >= T.listos || sala.paso >= T.listos + T.sinEl) return cancelarPresentacion(sala);
      } else sala.t++;
      if (sala.t >= T.presentacion) {
        Object.assign(sala, { fase: 'duelo', t: 0 });
        for (const j of sala.dentro) Object.assign(j, { entradas: [], ultima: null, sinEntrada: 0, esperas: [], deudas: [] });
      }
      return parada(sala);
    }
    const caidos = ausentes(sala);
    // De dos, todo se para mientras se espera; con más, se sigue sin él.
    const parado = caidos.length > 0 && activos(sala).length === 2;
    const acabado = () => (sala.fase as Sala['fase']) === 'esperando' || !salas.has(sala.codigo);
    for (const m of caidos) {
      if (parado) sala.paron.set(m, sala.paron.get(m) ?? 0);
      // Sus 20 s de cada corte; los 40 s del combate se cobran aparte.
      m.j!.espera--;
      cobrar(sala, m, 1);
    }
    vencer(sala, caidos);
    if (acabado()) return;
    if (parado) {
      sala.reanuda = T.reanuda;
      return parada(sala);
    }
    if (sala.reanuda > 0) {
      // La cuenta también la paga quien paró; si vuelve a caer en ella, es el mismo parón.
      sala.reanuda--;
      for (const [m, pagado] of sala.paron) cobrar(sala, m, sala.reanuda ? 1 : Math.max(1, T.parada - pagado));
      vencer(sala, []);
      if (acabado()) return;
      if (!sala.reanuda) sala.paron.clear();
      return parada(sala);
    }
    const duelo = sala.duelo!;
    let vistas = sala.magos.map((m) => duelo.vista(m.lado));
    const entradas = sala.magos.map((m) => entradaDe(sala, m, vistas[m.lado]));
    duelo.paso(PASO, entradas);
    duelo.drenarEventos().forEach((lista, lado) => sala.eventos[lado]?.push(...lista));
    vistas = sala.magos.map((m) => duelo.vista(m.lado));
    sala.t++;
    sala.paso++;
    for (const m of sala.magos) m.caido = m.fuera || vistas[m.lado].jugador.pv <= 0;
    if (sala.parte === 'resultado') {
      if (sala.t >= T.resultado) {
        if (sala.decidido !== undefined) return acabarCombate(sala, sala.decidido, 'rondas');
        return empezarRonda(sala);
      }
    } else {
      sala.parte = duelo.tiempo <= DUELO.cartel ? 'cartel' : 'jugando';
      const vivos = sala.magos.filter((m) => !m.caido);
      // Quien cae mira a los que quedan.
      for (const m of sala.magos) {
        if (m.caido && !m.fuera && vivos.length > 1 && (!m.mirando || m.mirando.caido)) m.mirando = siguienteEnPie(sala, m.mirando ?? m);
      }
      const resultado = duelo.resultado;
      if (resultado !== 'en-curso') decidirRonda(sala, resultado === 'empate' ? null : sala.magos[resultado]);
    }
    contarSala(sala);
    if (sala.paso % PASOS_POR_ENVIO === 0) enviarFotos(sala, vistas);
  }

  function decidirRonda(sala: Sala, ganador: Plaza | null): void {
    sala.parte = 'resultado';
    sala.t = 0;
    sala.ganadorRonda = ganador;
    sala.resultados.push(sala.duelo!.resultado);
    if (ganador) ganador.puntos++;
    const fin = ganadorDelCombate(sala.resultados, activos(sala).map((m) => m.lado));
    sala.decidido = fin === null ? undefined : fin === 'empate' ? null : sala.magos[fin];
  }

  /**
   * Retira a quien haya agotado sus 40 s, o los 20 s del corte. De dos, si el otro tampoco está y le quedan
   * segundos contados, se han cortado a la vez: no gana nadie.
   */
  function vencer(sala: Sala, caidos: Plaza[]): void {
    const agotados = activos(sala).filter((m) => m.j && (m.j.presupuesto <= 0 || (caidos.includes(m) && m.j.espera <= 0)));
    if (!agotados.length) return;
    // Si se agotan todos a la vez, no gana nadie.
    if (agotados.length === activos(sala).length) return acabarCombate(sala, null, 'desconexion');
    if (activos(sala).length === 2) {
      const otro = activos(sala).find((m) => !agotados.includes(m));
      if (!otro || (otro.j && !presente(otro.j) && Math.min(otro.j.espera, otro.j.presupuesto) <= A_LA_VEZ)) {
        return acabarCombate(sala, null, 'desconexion');
      }
    }
    for (const m of agotados) retirar(sala, m, 'desconexion');
  }

  /** Descuenta de sus 40 s. */
  function cobrar(sala: Sala, m: Plaza, pasos: number): void {
    if (m.fuera || !m.j) return;
    m.j.presupuesto -= pasos;
    const pagado = sala.paron.get(m);
    if (pagado !== undefined) sala.paron.set(m, pagado + pasos);
  }

  /** El mundo quieto (presentación, espera o cuenta al reanudar): se mandan fotos para quien esté montando. */
  function parada(sala: Sala): void {
    for (const j of sala.dentro) {
      const ultima = j.entradas.at(-1);
      if (ultima) j.ack = ultima[0];
      Object.assign(j, { entradas: [], ultima: null, sinEntrada: 0, esperas: [], deudas: [] });
    }
    contarSala(sala);
    if (++sala.paso % PASOS_POR_ENVIO === 0) enviarFotos(sala, sala.magos.map((m) => sala.duelo!.vista(m.lado)));
  }

  function cerrarSala(sala: Sala): void {
    salas.delete(sala.codigo);
    sala.anfitrion = null;
    for (const j of sala.dentro) {
      j.sala = null;
      if (!j.enviar) sesiones.delete(j.ficha);
      else {
        error(j, 'sala-cerrada');
        contar(j);
      }
    }
    sala.dentro = [];
  }

  function pasoEspera(sala: Sala): void {
    sala.t++;
    for (const j of [...sala.dentro]) {
      if (!j.enviar && --j.espera <= 0) { irse(j); sesiones.delete(j.ficha); }
    }
    // Al irse alguien, una de partida rápida puede haber empezado o haberse quedado vacía.
    if (!salas.has(sala.codigo) || (sala.fase as Sala['fase']) !== 'esperando') return;
    if (sala.deCodigo) {
      if (sala.t >= T.salaQuieta) cerrarSala(sala);
    } else if (conCuenta(sala) && --sala.cuenta <= 0) vencerPreparacion(sala);
    else contarSala(sala);
  }

  function paso(): void {
    reloj++;
    // La oferta de la partida rápida aparece sola.
    if (reloj % SEG === 0) enCola().forEach(contar);
    for (const [cortar, plazo] of [...sinSaludar]) if (reloj >= plazo) cortar();
    if (reloj % (60 * SEG) === 0) {
      for (const [direccion, d] of direcciones) if (!d.abiertas && reloj - d.desde >= 60 * SEG) direcciones.delete(direccion);
    }
    for (const sala of [...salas.values()]) {
      try {
        if (sala.fase !== 'esperando') pasoCombate(sala);
        else pasoEspera(sala);
      } catch (e) {
        // Una sala rota no tumba las demás.
        console.error(`Sala ${sala.codigo}:`, e);
        cerrarSala(sala);
      }
    }
  }

  return {
    conectar,
    paso,
    /** El proceso se va a apagar: se le dice a quien esté. */
    avisarCierre() {
      for (const j of sesiones.values()) error(j, 'servidor-reiniciado');
    },
    cola,
    get salas() { return salas.size; },
    get direcciones() { return direcciones.size; },
    get sesiones() { return sesiones.size; },
  };
}
