// La conexión de verdad: WebSocket, sesión que sobrevive a una recarga y vuelta automática al combate.
// La interfaz usa `Cliente`; la partida, además, `enlace`.
import type { Equipo } from '../contratos';
import { ENTRADAS_POR_MENSAJE, RUTA_WS, VERSION, escribir, type DelCliente, type DelServidor, type Numerada } from './protocolo';
import { MENSAJES } from './mensajes';
import type { Cliente, CodigoError, EstadoRed, Plazas, Situacion } from './tipos';

export type Foto = Extract<DelServidor, { t: 'foto' }>;
export type InicioRonda = Extract<DelServidor, { t: 'ronda' }>;

/** Lo que la partida necesita de la red. */
export interface Enlace {
  /** La ronda en curso; llega antes que sus fotos. */
  readonly ronda: InicioRonda | null;
  alEmpezarRonda(oyente: (ronda: InicioRonda) => void): () => void;
  alRecibirFoto(oyente: (foto: Foto) => void): () => void;
  enviar(entradas: Numerada[]): void;
  /** La arena está montada y a la vista; `false` si ha dejado de estarlo antes de empezar. */
  montado(si?: boolean): void;
  /** Ida y vuelta medida, en segundos. */
  readonly ping: number;
}

export interface ClienteRed extends Cliente { readonly enlace: Enlace }

/** Lo que se usa de un WebSocket: las pruebas ponen el suyo. */
export interface Enchufe {
  readyState: number;
  send(datos: string): void;
  close(): void;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: unknown) => void) | null;
}

export interface OpcionesCliente {
  url?: string;
  enchufe?: (url: string) => Enchufe;
  /** Dónde vive la ficha de sesión: por pestaña, para que recargar vuelva y otra pestaña sea otro jugador. */
  almacen?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

const FICHA = 'coliseo-del-sello.online.sesion';
/** Cada cuánto se manda un eco, y tras cuánto silencio se da la conexión por muerta (ms). */
const ECO = 1000;
const SILENCIO = 4000;
/** En la sala, con este silencio ya se avisa. El latido mira cuatro veces por segundo para no tardar de más. */
const AVISO = 3000;
const LATIDO = 250;
/** Reintento al volver a un combate, y hasta cuándo se intenta (ms). */
const REINTENTO = 1000;
const PLAZO = 40_000;
/** Lo que el servidor guarda un sitio: con menos silencio que esto, no se ha perdido por tardar. */
const SITIO = 20_000;
/** Sin oír al servidor en este tiempo, las entradas que se manden ya no servirán al llegar: se tiran. */
const ATASCADO = 1500;

const urlDeAqui = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${RUTA_WS}`;

function almacenDePestana(): OpcionesCliente['almacen'] {
  try {
    return sessionStorage;
  } catch {
    return undefined;
  }
}

export function crearCliente(opciones: OpcionesCliente = {}): ClienteRed {
  const almacen = opciones.almacen ?? almacenDePestana();
  const nuevoEnchufe = opciones.enchufe ?? ((url: string) => new WebSocket(url) as unknown as Enchufe);
  const oyentes = new Set<(e: EstadoRed) => void>();
  const deRonda = new Set<(r: InicioRonda) => void>();
  const deFoto = new Set<(f: Foto) => void>();
  let estado: EstadoRed = { situacion: { en: 'desconectado' }, error: null, acceso: null };
  /** La última búsqueda de partida rápida, para repetirla si se corta: el sitio en la cola no se guarda. */
  let busqueda: DelCliente | null = null;
  let enchufe: Enchufe | null = null;
  let ronda: InicioRonda | null = null;
  let ping = 0;
  let oido = 0;
  let latido: ReturnType<typeof setInterval> | undefined;
  let cita: ReturnType<typeof setTimeout> | undefined;
  /** Volviendo a un combate: desde cuándo. */
  let volviendo: number | null = null;
  /** Lo último que se oyó antes del corte. */
  let mudoDesde = 0;
  /** El arranque del servidor con el que se hablaba. */
  let instancia: string | undefined;
  /**
   * Lo que no puede perderse en un corte (lo elegido en un selector, salir de la sala): se repite al volver
   * mientras no conste que llegó, que es cuando vuelve un eco mandado después.
   */
  let pendiente: { m: DelCliente; t: number } | null = null;
  /** Saliendo de una sala sin conexión: lo que aún diga de ella el servidor no se enseña. */
  let saliendo = false;

  const leerFicha = () => {
    try {
      return almacen?.getItem(FICHA) ?? null;
    } catch {
      return null;
    }
  };
  const guardarFicha = (valor: string | null) => {
    try {
      if (valor === null) almacen?.removeItem(FICHA);
      else almacen?.setItem(FICHA, valor);
    } catch {
      // sin almacenamiento no se vuelve tras recargar
    }
  };
  /** La ficha guardada lleva delante si había un combate a medias. */
  const ficha = () => leerFicha()?.slice(2) || undefined;
  const aMedias = () => leerFicha()?.startsWith('1:') ?? false;

  const poner = (situacion: Situacion, error: EstadoRed['error'] = estado.error) => {
    estado = { situacion, error, acceso: estado.acceso };
    for (const o of oyentes) o(estado);
  };
  const fallo = (codigo: CodigoError, situacion: Situacion = estado.situacion) => poner(situacion, { codigo, mensaje: MENSAJES[codigo] });

  const mandar = (m: DelCliente) => {
    if (enchufe?.readyState === 1) enchufe.send(escribir(m));
  };

  function soltar(): void {
    clearInterval(latido);
    clearTimeout(cita);
    if (!enchufe) return;
    enchufe.onopen = enchufe.onmessage = enchufe.onclose = null;
    enchufe.close();
    enchufe = null;
  }

  function sinNoticias(si: boolean): void {
    const s = estado.situacion;
    if (s.en === 'esperando' && s.reconectando !== si) poner({ ...s, reconectando: si });
  }

  /** Se ha cortado sin pedirlo. */
  function cortado(): void {
    const s = estado.situacion;
    soltar();
    // Un corte no echa a nadie: se vuelve solo al combate, a la sala o a la cola.
    if (s.en === 'duelo' || s.en === 'presentacion' || s.en === 'esperando' || s.en === 'buscando') {
      if (volviendo === null) {
        volviendo = Date.now();
        mudoDesde = oido;
      }
      if (s.en === 'duelo') poner({ ...s, reconectando: true });
      else sinNoticias(true);
    }
    if (volviendo !== null) {
      if (Date.now() - volviendo < PLAZO) {
        cita = setTimeout(abrir, REINTENTO);
        return;
      }
    }
    const codigo = s.en === 'conectando' && volviendo === null ? 'servidor-apagado' : 'conexion-perdida';
    volviendo = null;
    ronda = null;
    fallo(codigo, { en: 'desconectado' });
  }

  /** Por qué no queda sitio al volver. Con un silencio corto no ha sido por tardar: no se sabe más. */
  function sinSitio(s: Situacion): CodigoError {
    if (Date.now() - mudoDesde < SITIO) return 'conexion-perdida';
    if (s.en === 'esperando') return s.codigo === null ? 'sitio-perdido-rapida' : 'sitio-perdido';
    return 'combate-perdido';
  }

  function recibir(m: DelServidor): void {
    switch (m.t) {
      case 'bienvenido': {
        const reiniciado = !!instancia && !!m.servidor && instancia !== m.servidor;
        instancia = m.servidor;
        estado = { ...estado, acceso: m.acceso ?? null };
        // Saliendo, que la sala ya no esté es lo que se quería.
        if (volviendo !== null && !m.vuelve && !saliendo) {
          if (estado.situacion.en === 'buscando' && busqueda) mandar(busqueda);
          // Ya no hay sitio: a la Entrada, diciendo por qué. El 'sala' que manda ahora el servidor no lo borra.
          else {
            ronda = null;
            fallo(reiniciado ? 'servidor-reiniciado' : sinSitio(estado.situacion), { en: 'sala' });
          }
        }
        volviendo = null;
        guardarFicha(`${m.vuelve ? 1 : 0}:${m.ficha}`);
        if (!m.vuelve) pendiente = null;
        else if (pendiente) {
          pendiente.t = Date.now();
          mandar(pendiente.m);
        }
        return;
      }
      case 'situacion': {
        if (m.s.en !== 'esperando') {
          saliendo = false;
          if (pendiente?.m.t === 'dejar') pendiente = null;
        } else if (saliendo) return;
        const enCombate = m.s.en === 'duelo' || m.s.en === 'presentacion';
        const propia = ficha();
        // Lo que sobrevive a una recarga: el combate y la sala.
        if (propia) guardarFicha(`${enCombate || m.s.en === 'esperando' ? 1 : 0}:${propia}`);
        if (!enCombate) ronda = null;
        // Al moverse de sitio, el aviso anterior ya no viene a cuento; el que acompaña a la llegada, sí.
        return poner(m.s, m.s.en === estado.situacion.en ? estado.error : estado.situacion.en === 'conectando' ? estado.error : null);
      }
      case 'error':
        if (m.codigo === 'version') {
          soltar();
          return fallo('version', { en: 'desconectado' });
        }
        if (m.codigo === 'otra-pestana' || m.codigo === 'servidor-reiniciado') {
          // No se reconecta solo: con dos pestañas se echarían sin fin (`conectar()` la recupera), y de un
          // servidor que se apaga no queda nada a lo que volver.
          if (m.codigo === 'servidor-reiniciado') {
            guardarFicha(null);
            pendiente = null;
            busqueda = null;
          }
          soltar();
          volviendo = null;
          ronda = null;
          return fallo(m.codigo, { en: 'desconectado' });
        }
        return fallo(m.codigo);
      case 'ronda':
        ronda = m;
        for (const o of deRonda) o(m);
        return;
      case 'foto':
        // Los equipos no viajan en cada foto: se ponen aquí.
        if (ronda) {
          m.v.jugador.equipo = ronda.equipos[m.de];
          for (const mago of m.v.magos) mago.equipo = ronda.equipos[Number(mago.id.slice(mago.id.indexOf('-') + 1))];
        }
        for (const o of deFoto) o(m);
        return;
      case 'eco':
        ping = (Date.now() - m.n) / 1000;
        if (pendiente && m.n > pendiente.t) pendiente = null;
    }
  }

  function abrir(): void {
    soltar();
    let nuevo: Enchufe;
    try {
      nuevo = nuevoEnchufe(opciones.url ?? urlDeAqui());
    } catch {
      return cortado();
    }
    enchufe = nuevo;
    oido = Date.now();
    nuevo.onopen = () => mandar({ t: 'hola', v: VERSION, ficha: ficha() });
    nuevo.onmessage = ({ data }) => {
      if (typeof data !== 'string') return;
      oido = Date.now();
      let m: DelServidor;
      try {
        m = JSON.parse(data) as DelServidor;
      } catch {
        return;
      }
      // Se vuelve a oír. Al reconectar no basta: se espera a que diga dónde estamos.
      if (volviendo === null) sinNoticias(false);
      recibir(m);
    };
    nuevo.onclose = () => cortado();
    let ecoEn = Date.now();
    latido = setInterval(() => {
      // Una red que se calla no cierra el enchufe: hay que darlo por perdido.
      const mudo = Date.now() - oido;
      if (mudo > SILENCIO) return cortado();
      if (mudo >= AVISO) sinNoticias(true);
      if (Date.now() - ecoEn < ECO) return;
      ecoEn = Date.now();
      mandar({ t: 'eco', n: ecoEn });
    }, LATIDO);
  }

  /** Cada acción deja atrás el aviso anterior. */
  const pedir = (m: DelCliente) => {
    if (estado.error) poner(estado.situacion, null);
    mandar(m);
  };

  const pedirSinPerder = (m: DelCliente) => {
    pendiente = { m, t: Date.now() };
    pedir(m);
  };

  /** Salir de la sala. Sin conexión no se espera: se abre otra y se dice allí. */
  function dejar(m: DelCliente): void {
    const s = estado.situacion;
    if (s.en !== 'esperando') return pedir(m);
    pedirSinPerder({ t: 'dejar' });
    if (!s.reconectando) return;
    saliendo = true;
    // Se reintenta como en cualquier corte: la red puede tardar en volver.
    volviendo = Date.now();
    soltar();
    poner({ en: 'conectando' }, null);
    abrir();
  }

  /** Buscar o entrar en otra sala deja sin sentido lo que quedara por decir de la anterior. */
  const entrar = (m: DelCliente) => {
    pendiente = null;
    pedir(m);
  };

  const enlace: Enlace = {
    get ronda() { return ronda; },
    get ping() { return ping; },
    montado: (si = true) => mandar({ t: 'montado', si, personas: ronda?.personas }),
    alEmpezarRonda(o) { deRonda.add(o); return () => { deRonda.delete(o); }; },
    alRecibirFoto(o) { deFoto.add(o); return () => { deFoto.delete(o); }; },
    enviar(entradas) {
      if (Date.now() - oido > ATASCADO) return;
      for (let i = 0; i < entradas.length; i += ENTRADAS_POR_MENSAJE) mandar({ t: 'entradas', e: entradas.slice(i, i + ENTRADAS_POR_MENSAJE) });
    },
  };

  return {
    enlace,
    get estado() { return estado; },
    suscribir(oyente) { oyentes.add(oyente); return () => { oyentes.delete(oyente); }; },
    conectar() {
      if (enchufe) return;
      volviendo = null;
      poner({ en: 'conectando' }, null);
      abrir();
    },
    hayDueloAMedias: aMedias,
    partidaRapida: (nombre: string, equipo: Equipo, plazas: Plazas) => entrar(busqueda = { t: 'rapida', nombre, equipo, plazas }),
    crearSala: (nombre: string, equipo: Equipo) => entrar({ t: 'crear', nombre, equipo }),
    unirse: (codigo, nombre, equipo) => entrar({ t: 'unirse', codigo, nombre, equipo }),
    empezar: () => pedir({ t: 'empezar' }),
    cancelar: () => dejar({ t: 'cancelar' }),
    estarListo: (si, equipo) => pedir({ t: 'listo', si, equipo }),
    editar: (si, equipo) => pedirSinPerder({ t: 'editar', si, equipo }),
    cambiarPlazas: (n) => pedir({ t: 'plazas', n }),
    abandonar: () => pedir({ t: 'abandonar' }),
    mirarSiguiente: () => pedir({ t: 'mirar' }),
    dejarSala: () => dejar({ t: 'dejar' }),
    salir() {
      mandar({ t: 'dejar' });
      soltar();
      guardarFicha(null);
      volviendo = null;
      ronda = null;
      busqueda = null;
      pendiente = null;
      saliendo = false;
      poner({ en: 'desconectado' }, null);
    },
    descartarError() { if (estado.error) poner(estado.situacion, null); },
  };
}
