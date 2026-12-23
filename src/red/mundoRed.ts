// De dónde sale el mundo en un duelo online: el mago propio se predice y se corrige con suavidad; todo
// lo demás se dibuja interpolado, un poco por detrás de la última foto. Sin DOM: también lo usan las pruebas.
import type { Entrada, EstadoMago, EstadoMundo, Evento, Prediccion, Vec3 } from '../contratos';
import { PEGADOS, crearInterpolador } from '../ui/interpolacion';
import type { Enlace, Foto, InicioRonda } from './cliente';
import { PASO, PASOS_POR_ENVIO, type Numerada } from './protocolo';

/** Retraso de dibujo, en pasos: el mínimo (~100 ms) y el máximo cuando la red va a tirones. */
const RETRASO = 6;
const RETRASO_MAXIMO = 15;
/** Sin fotos nuevas, se sigue con la última velocidad como mucho estos pasos (150 ms) y se para. */
const EXTRAPOLAR = 9;
/** Segundos en los que se deshace casi toda una corrección. */
const SUAVE = 0.1;
const SUAVE_INEVITABLE = 0.15;
/** Con un rival más cerca, el choque no se puede predecir. */
const CERCA = 1.2;
const PASO_MAXIMO = 0.15;
/** Una corrección mayor es una recolocación: se aplica de golpe. */
const SALTO = 3;
const FOTOS = 40;

export interface Visto { estado: EstadoMundo; eventos: Evento[] }

export interface MedidaRed {
  /** Correcciones de más de 0,3 m del mago propio, y la mayor. */
  correcciones: number;
  mayor: number;
  /** Las que no se pueden predecir (rival a menos de 1,2 m o empujón): número y metros. */
  inevitables: number;
  metrosInevitables: number;
  peorInevitable: number;
  /** Lo más que una corrección ha movido al mago dibujado en un fotograma, en metros. */
  mayorPorFotograma: number;
  /** Fotos propias, y en cuántas había un rival pegado en el tramo repetido. */
  propias: number;
  conContacto: number;
  fotos: number;
  /** Pasos en que no había foto para interpolar y se extrapoló. */
  secos: number;
  retraso: number;
}

export function crearMundoRed(enlace: Enlace, crearPrediccion: () => Prediccion) {
  let prediccion = crearPrediccion();
  let ronda: InicioRonda | null = null;
  let fotos: Foto[] = [];
  /** Eventos que aún no toca enseñar, con su paso, y los que ya tocan. */
  let pendientes: { n: number; e: Evento }[] = [];
  let listos: Evento[] = [];
  let seq = 0;
  let sinConfirmar: Numerada[] = [];
  let porEnviar: Numerada[] = [];
  let predicho: EstadoMago | null = null;
  /** Hacia dónde nace el mago en esta ronda: de su primera foto, antes de que llegue ninguna entrada. */
  let nacimiento: number | null = null;
  const desvio = { x: 0, y: 0, z: 0 };
  let dibujo = 0;
  let margen = RETRASO;
  let llegada = 0;
  let ahora = 0;
  /** En cuánto se deshace la corrección en curso, y si la última foto traía un empujón. */
  let suave = SUAVE;
  let empujado = false;
  let acabada = false;
  const medida: MedidaRed = { correcciones: 0, mayor: 0, inevitables: 0, metrosInevitables: 0, peorInevitable: 0, mayorPorFotograma: 0, propias: 0, conContacto: 0, fotos: 0, secos: 0, retraso: RETRASO };

  function reiniciar(r: InicioRonda): void {
    ronda = r;
    prediccion = crearPrediccion();
    fotos = [];
    pendientes = [];
    listos = [];
    sinConfirmar = [];
    porEnviar = [];
    predicho = null;
    nacimiento = null;
    desvio.x = desvio.y = desvio.z = 0;
    dibujo = 0;
    margen = RETRASO;
    llegada = 0;
    empujado = false;
    acabada = false;
  }

  function recibir(foto: Foto): void {
    if (!ronda) return;
    medida.fotos++;
    const previa = fotos.at(-1);
    // Otra ronda, o se mira desde otro: no se interpola entre los dos.
    if (previa && (foto.n <= previa.n || foto.de !== previa.de)) fotos = [];
    else if (previa) {
      // Cuánto se desvía la llegada de lo que tocaba: de ahí sale el retraso de dibujo.
      const desfase = Math.abs((ahora - llegada) / PASO - (foto.n - previa.n));
      const quiere = Math.min(RETRASO_MAXIMO, RETRASO + desfase);
      margen += (quiere - margen) * (quiere > margen ? 0.3 : 0.01);
    }
    llegada = ahora;
    fotos.push(foto);
    if (fotos.length > FOTOS) fotos.shift();

    const propia = foto.de === ronda.lado;
    if (propia) nacimiento ??= foto.v.jugador.yaw;
    // Lo que hace uno mismo se enseña en cuanto llega; lo demás, a su tiempo.
    for (const e of foto.ev) {
      if (propia && ((e.tipo === 'lanzar' && e.lanzador === 'jugador') || e.tipo === 'fallo' || e.tipo === 'inventario')) listos.push(e);
      else pendientes.push({ n: foto.n, e });
    }

    sinConfirmar = sinConfirmar.filter(([s]) => s > foto.ack);
    if (!propia || !foto.p) {
      predicho = null;
      return;
    }
    const empujon = empujado || foto.p.empuje !== null;
    empujado = foto.p.empuje !== null;
    const antes = predicho?.pos;
    prediccion.reiniciar(foto.v, foto.p);
    let mago: EstadoMago = foto.v.jugador;
    /** Un rival a menos de `CERCA` en algún paso del tramo que se repite. */
    const pegado = (pos: Vec3, pasos: number) => foto.v.magos.some((r) => r.pv > 0
      && Math.hypot(r.pos.x + r.vel.x * pasos * PASO - pos.x, r.pos.z + r.vel.z * pasos * PASO - pos.z) < CERCA);
    let cerca = pegado(mago.pos, 0);
    for (const [i, [, e]] of sinConfirmar.entries()) {
      mago = prediccion.paso(PASO, e);
      cerca ||= pegado(mago.pos, i + 1);
    }
    medida.propias++;
    if (cerca) medida.conContacto++;
    // La foto en que se acaba la ronda: el servidor para a todos y aquí aún se andaba.
    const fin = !acabada && foto.v.resultado !== 'en-curso';
    acabada = foto.v.resultado !== 'en-curso';
    predicho = structuredClone(mago);
    if (!antes) return;
    const dx = antes.x - predicho.pos.x;
    const dy = antes.y - predicho.pos.y;
    const dz = antes.z - predicho.pos.z;
    const salto = Math.hypot(dx, dy, dz);
    if (salto > 0.3 && !fin) {
      suave = cerca || empujon ? SUAVE_INEVITABLE : SUAVE;
      if (cerca || empujon) {
        medida.inevitables++;
        medida.metrosInevitables += salto;
        medida.peorInevitable = Math.max(medida.peorInevitable, salto);
      } else {
        medida.correcciones++;
        medida.mayor = Math.max(medida.mayor, salto);
      }
    }
    desvio.x += dx;
    desvio.y += dy;
    desvio.z += dz;
    // Una recolocación se aplica de golpe; un choque, nunca.
    if (!cerca && Math.hypot(desvio.x, desvio.y, desvio.z) > SALTO) desvio.x = desvio.y = desvio.z = 0;
  }

  const darDeBaja = [enlace.alEmpezarRonda(reiniciar), enlace.alRecibirFoto(recibir)];
  if (enlace.ronda) reiniciar(enlace.ronda);

  /** Un paso de 1/60: la entrada se numera, se predice y sale hacia el servidor. */
  function paso(entrada: Entrada, activo: boolean): void {
    // Si no se puede actuar se manda quieto: lo que viaje con retraso no debe mover nada después.
    const numerada: Numerada = [++seq, activo ? entrada : {
      ...entrada, mover: { x: 0, z: 0 }, saltar: false, lanzar: null, cambioInventario: 0, basico: null,
    }];
    porEnviar.push(numerada);
    if (porEnviar.length >= PASOS_POR_ENVIO) {
      enlace.enviar(porEnviar);
      porEnviar = [];
    }
    // Quieto o caído no se predice: manda la foto.
    if (!activo || !predicho) return;
    sinConfirmar.push(numerada);
    if (sinConfirmar.length > 120) sinConfirmar.shift();
    predicho = structuredClone(prediccion.paso(PASO, entrada));
  }

  /** El mundo sin el mago propio, en el instante `dibujo`. */
  function interpolado(): EstadoMundo {
    const ultima = fotos.at(-1)!;
    let i = fotos.length - 1;
    while (i > 0 && fotos[i].n > dibujo) i--;
    const a = fotos[i];
    const b = fotos[i + 1];
    if (!b) return extrapolado(ultima.v, Math.max(0, dibujo - ultima.n));
    const alfa = Math.min(1, Math.max(0, (dibujo - a.n) / (b.n - a.n)));
    const interpolador = crearInterpolador();
    interpolador.guardar(a.v);
    const v = interpolador.ver(b.v, alfa, PASO * (b.n - a.n));
    const entre = (x: number, y: number) => x + (y - x) * alfa;
    return {
      ...v,
      tiempo: entre(a.v.tiempo, b.v.tiempo),
      magos: v.magos.map((m) => {
        const x = a.v.magos.find((o) => o.id === m.id);
        if (!x) return m;
        const antes = x.preparando;
        return {
          ...m,
          pitch: entre(x.pitch, m.pitch),
          vel: { x: entre(x.vel.x, m.vel.x), y: entre(x.vel.y, m.vel.y), z: entre(x.vel.z, m.vel.z) },
          preparando: m.preparando && antes?.hechizo === m.preparando.hechizo
            ? { ...m.preparando, restante: entre(antes.restante, m.preparando.restante) } : m.preparando,
        };
      }),
    };
  }

  function extrapolado(v: EstadoMundo, pasos: number): EstadoMundo {
    if (pasos <= 0) return v;
    medida.secos++;
    const t = Math.min(pasos, EXTRAPOLAR) * PASO;
    const freno = pasos <= EXTRAPOLAR ? 1 : Math.max(0, 1 - (pasos - EXTRAPOLAR) / EXTRAPOLAR);
    const seguir = (pos: Vec3, vel: Vec3): Vec3 => ({ x: pos.x + vel.x * t, y: pos.y + vel.y * t, z: pos.z + vel.z * t });
    return {
      ...v,
      magos: v.magos.map((m) => ({
        ...m, pos: seguir(m.pos, m.vel), vel: { x: m.vel.x * freno, y: m.vel.y * freno, z: m.vel.z * freno },
      })),
      proyectiles: v.proyectiles.map((p) => ({ ...p, pos: seguir(p.pos, p.vel) })),
    };
  }

  /**
   * Lo que se pinta tras `dt` segundos, o null si aún no ha llegado nada de la ronda. `giro` es el del
   * ratón: se aplica sin esperar al servidor.
   */
  function ver(dt: number, giro?: { yaw: number; pitch: number }): Visto | null {
    ahora += dt;
    const ultima = fotos.at(-1);
    if (!ultima) return null;
    // El reloj de dibujo persigue a la última foto menos el retraso, sin saltos si puede.
    const meta = ultima.n + Math.min((ahora - llegada) / PASO, margen + EXTRAPOLAR) - margen;
    dibujo += dt / PASO;
    const error = meta - dibujo;
    if (Math.abs(error) > 30) dibujo = meta;
    else dibujo += Math.max(-0.1, Math.min(0.1, error * 0.02)) * (dt / PASO);
    medida.retraso = margen;

    const mundo = interpolado();
    const eventos = [...listos, ...pendientes.filter((p) => p.n <= dibujo).map((p) => p.e)];
    pendientes = pendientes.filter((p) => p.n > dibujo);
    listos = [];

    if (!predicho || !ronda || ultima.de !== ronda.lado) return { estado: mundo, eventos };

    // Se deshace poco a poco y nunca más de `PASO_MAXIMO` de una vez.
    const largo = Math.hypot(desvio.x, desvio.y, desvio.z);
    const quita = Math.min(largo * (1 - Math.exp((-3 * dt) / suave)), PASO_MAXIMO);
    const queda = largo > 0 ? 1 - quita / largo : 0;
    medida.mayorPorFotograma = Math.max(medida.mayorPorFotograma, quita);
    desvio.x *= queda;
    desvio.y *= queda;
    desvio.z *= queda;
    const real = ultima.v.jugador;
    const pos = { x: predicho.pos.x + desvio.x, y: predicho.pos.y + desvio.y, z: predicho.pos.z + desvio.z };
    const jugador: EstadoMago = {
      ...real,
      pos,
      vel: predicho.vel,
      enSuelo: predicho.enSuelo,
      preparando: predicho.preparando,
      inventarioActivo: predicho.inventarioActivo,
      yaw: giro && real.pv > 0 ? giro.yaw : predicho.yaw,
      pitch: giro && real.pv > 0 ? giro.pitch : predicho.pitch,
    };
    // Lo pegado al cuerpo va donde se dibuja el mago, no donde lo vio la foto.
    const pegar = <T extends { hechizo: string; dueno: string; pos: Vec3; id: number }>(lista: T[], suyas: T[]): T[] =>
      lista.map((c) => {
        const suya = c.dueno === 'jugador' && PEGADOS.has(c.hechizo) ? suyas.find((o) => o.id === c.id) : undefined;
        return suya ? { ...c, pos: { x: pos.x + suya.pos.x - real.pos.x, y: pos.y + suya.pos.y - real.pos.y, z: pos.z + suya.pos.z - real.pos.z } } : c;
      });
    return {
      estado: { ...mundo, jugador, zonas: pegar(mundo.zonas, ultima.v.zonas), estructuras: pegar(mundo.estructuras, ultima.v.estructuras) },
      eventos,
    };
  }

  return {
    paso,
    ver,
    medida,
    get ronda() { return ronda; },
    get nacimiento() { return nacimiento; },
    /** Desde qué lado se está viendo. */
    get de() { return fotos.at(-1)?.de ?? ronda?.lado ?? 0; },
    destruir() { darDeBaja.forEach((f) => f()); },
  };
}

export type MundoRed = ReturnType<typeof crearMundoRed>;
