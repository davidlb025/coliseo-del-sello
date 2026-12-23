// La IA de los magos (docs/plan/COLISEO.md §6). Solo produce una `Entrada`, como un jugador: no toca el
// estado ni ve entradas ajenas, y lo que hacen los demás le llega con `reaccion` segundos de retraso.
import type {
  Dificultad, Entrada, EstadoMago, EstadoMundo, EstadoProyectil, EstadoZona, HechizoId, Vec3,
} from '../contratos';
import { ARENA, type Arena } from '../datos/arena';
import { generador, type DificultadColiseo } from '../datos/coliseo';
import { REGLAS, hechizoPorId } from '../datos/hechizos';
import { PIEDRAS, ROCA } from '../sim/barreras';
import { ATAQUES_MONSTRUO } from '../sim/monstruos/fichas';
import { derecha, escala, frente, giraY, longitud, normaliza, punto, resta, suma, vec } from '../sim/geometria';
import { puntaBaculo } from '../sim/piezas';
import { calcularStats, fijosDe } from '../stats';
import { ATAQUES, DEFENSAS, ESCAPES, INOFENSIVAS, SALTOS, type Ataque } from './fichas';
import { encerrado, hayTiro, hayTiroA, sitioConTiro, obstaculos, rodear } from './navegacion';

export interface Cerebro {
  decidir(estado: EstadoMundo, dt: number): Entrada;
}

/** Lo que se ve de un rival, mago o monstruo. */
interface Cuerpo {
  id: string; pos: Vec3; vel: Vec3; radio: number; alto: number;
  mojado: number; marcado: number; preparando: HechizoId | null;
  /** Cargando, frenado, en el aire o empujado: le cuesta quitarse de en medio. */
  ocupado: boolean;
  pv: number;
}

/** Algo que se viene encima y de lo que ya se ha decidido si librarse. */
interface Aviso { visto: number; decidido: boolean; esquiva: boolean }

const GIRO = 14; // rad/s
/** Lo de los jefes también es fuerte: merece gastar una buena defensa o un Dash. */
const DE_JEFE = new Set(ATAQUES_MONSTRUO.map((a) => a.id));
const fuerte = (id: HechizoId): boolean => !!ATAQUES[id]?.fuerte || DE_JEFE.has(id);
const ATURDIR = 0.25;
/** Segundos sin hacer daño antes de empezar a acercarse, y metros por segundo que recorta. */
const PACIENCIA = 8;
/** Segundos que dura el turno de ataque en un grupo. */
const TURNO = 2.5;
/** Las pausas largas de una ronda frenan los hechizos, no el básico: un mago callado parece roto. */
const PAUSA_BASICO = 2;
/**
 * Un enemigo no se queda pasmado, ni en grupo ni esperando su turno. Segundos sin lanzar a partir de
 * los cuales busca tiro, suelta el básico aunque no le toque y, al final, dispara aunque no vea.
 */
const BUSCA_TIRO = 4;
const SIN_TURNO = 5;
const A_CIEGAS = 6.5;
/** Segundos sin moverse del sitio antes de cambiar de puesto. */
const PLANTADO = 2.5;
const APRIETA = 0.6;
/** Lentos o con carga y todo o nada: se apuntan con más cuidado y se guardan para cuando cuesta esquivarlos. */
const PRECISOS = new Set(['lanza-solar', 'prision-de-burbuja']);
const A_OCUPADOS = new Set([...PRECISOS, 'lluvia-de-ascuas']);

function cuerpos(estado: EstadoMundo, yo: string): Cuerpo[] {
  const deMago = (m: EstadoMago): Cuerpo & { vivo: boolean } => ({
    id: m.id, pos: { ...m.pos }, vel: { ...m.vel },
    radio: REGLAS.mago.radio * (m.escala || 1), alto: REGLAS.mago.alto * (m.escala || 1),
    mojado: m.estados.mojado, marcado: m.estados.marcado, preparando: m.preparando?.hechizo ?? null,
    pv: m.pv,
    ocupado: !!m.preparando || !m.enSuelo || m.estados.atrapado > 0 || m.estados.ralentizado > 0 ||
      Math.hypot(m.vel.x, m.vel.z) > REGLAS.mago.velocidad * 1.3,
    vivo: m.reaparece === 0,
  });
  if (yo !== estado.jugador.id) return estado.jugador.reaparece === 0 ? [deMago(estado.jugador)] : [];
  return [
    ...estado.magos.map(deMago).filter((c) => c.vivo),
    ...estado.monstruos.filter((c) => c.reaparece === 0).map((c) => ({
      id: c.id, pos: { ...c.pos }, vel: { ...c.vel }, radio: c.radio, alto: c.alto,
      mojado: c.estados.mojado, marcado: c.estados.marcado, preparando: null,
      pv: c.pv,
      ocupado: c.estados.ralentizado > 0 || (!!c.accion && c.accion.id !== 'embestida' && c.accion.id !== 'vuelo'),
    })),
  ];
}

const plano = (v: Vec3): Vec3 => vec(v.x, 0, v.z);
const yawDe = (v: Vec3): number => Math.atan2(v.x, v.z);
const angulo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export function crearCerebro(id: string, dificultad: Dificultad, semilla: number, arena: Arena = ARENA): Cerebro {
  const azar = generador(semilla);
  const entre = (a: number, b: number) => a + (b - a) * azar();
  const { reaccion, errorPunteria, anticipa, nivel } = dificultad;
  let { esquiva, defiende, espera } = dificultad;
  const { impaciencia = Infinity } = dificultad as DificultadColiseo;
  /** Pasado su aguante, en 45 s deja de pausar y de guardarse. */
  const impacientarse = (combate: number) => {
    const calma = Math.max(0, Math.min(1, 1 - (combate - impaciencia) / 45));
    esquiva = dificultad.esquiva * calma;
    defiende = dificultad.defiende * calma;
    espera = dificultad.espera * calma;
    // Lo que ya estaba esperando también se acorta.
    siguienteHechizo = Math.min(siguienteHechizo, reloj + espera * 1.3 + 0.15);
  };
  const aLaVez = (dificultad as DificultadColiseo).aLaVez ?? Infinity;

  let reloj = 0;
  const memoria: { t: number; rivales: Cuerpo[] }[] = [];
  const avisos = new Map<string, Aviso>();
  let yaw: number | null = null;
  let lado = azar() < 0.5 ? -1 : 1;
  let cambioPaso = 0;
  let quieto = false;
  let atascado = 0;
  let huida: { dir: Vec3; hasta: number } | null = null;
  let esquive: { dir: Vec3; hasta: number; salto: boolean } | null = null;
  /** El primer hechizo no sale de golpe, y cada mago empieza a su ritmo. */
  let siguienteHechizo = reaccion + entre(0.3, 1) * espera;
  let siguienteBasico = reaccion + entre(0.2, 0.8) * Math.min(espera, PAUSA_BASICO);
  let ultimoFuerte = -10;
  /** Hechizo que aún se está soltando (carga o ráfaga): hay que seguir apuntando. */
  let soltando: { hechizo: HechizoId; hasta: number } | null = null;
  /** Lanzamiento ya decidido, a la espera de encarar al rival. */
  let pendiente: { ranura: 0 | 1 | 2 | 3 | 'proyectil'; hechizo: HechizoId; caduca: number } | null = null;
  let desvio = { yaw: 0, pitch: 0 };
  const nuevoDesvio = () => ({ yaw: entre(-1, 1) * errorPunteria, pitch: entre(-0.5, 0.5) * errorPunteria });
  let pulsarEscudo: { mirando: Vec3; hasta: number } | null = null;

  function percibido(ahora: Cuerpo[]): Cuerpo[] {
    memoria.push({ t: reloj, rivales: ahora });
    while (memoria.length > 1 && memoria[1].t <= reloj - reaccion) memoria.shift();
    // Los que ya han caído se ven al instante: no tiene gracia rematar al aire.
    const vivos = new Set(ahora.map((c) => c.id));
    return memoria[0].rivales.filter((c) => vivos.has(c.id));
  }

  const listo = (yo: EstadoMago, hechizo: HechizoId): boolean => !yo.recargas[hechizo];

  /** Ranura del inventario activo con un hechizo disponible de la lista, por orden de preferencia. */
  function ranuraDe(yo: EstadoMago, lista: HechizoId[]): { ranura: 0 | 1 | 2 | 3; hechizo: HechizoId } | null {
    const inventario = yo.equipo.inventarios[yo.inventarioActivo];
    for (const hechizo of lista) {
      const i = inventario.indexOf(hechizo);
      if (i >= 0 && listo(yo, hechizo) && !(hechizoPorId(hechizo)!.fijos.requiereSuelo && !yo.enSuelo)) {
        return { ranura: i as 0 | 1 | 2 | 3, hechizo };
      }
    }
    return null;
  }

  /** Qué defensa sirve contra lo que viene. */
  function sirve(defensa: HechizoId, amenaza: HechizoId): boolean {
    const elemento = hechizoPorId(amenaza)?.elemento;
    const ligero = elemento === 'fuego' || elemento === 'aire' || elemento === 'neutro';
    switch (defensa) {
      case 'contraviento': case 'fuego-fatuo': return !ROCA.has(amenaza) && amenaza !== 'rayo-de-tormenta';
      case 'cortina-ignea': return ligero;
      case 'pantalla-de-viento': return ligero || PIEDRAS.has(amenaza);
      case 'corriente-de-retorno': return elemento === 'fuego';
      case 'vacio-de-impacto': return amenaza === 'vendaval' || amenaza === 'ola-rasante';
      case 'espejo-de-marea': return amenaza !== 'lanza-solar' && !ROCA.has(amenaza);
      default: return true;
    }
  }

  /** ¿Caigo dentro de la zona (con margen)? */
  function dentro(z: EstadoZona, pos: Vec3, radio: number): boolean {
    const d = plano(resta(pos, z.pos));
    if (z.forma === 'circulo') return longitud(d) < z.radio + radio + 0.2;
    const delante = punto(d, frente(z.yaw));
    const costado = Math.abs(punto(d, derecha(z.yaw)));
    if (delante < -radio) return false;
    if (z.forma === 'linea') return delante < z.largo + radio && costado < z.ancho / 2 + radio + 0.2;
    const alcance = z.radio || z.largo;
    const medio = Math.asin(Math.min(1, z.ancho / (2 * alcance || 1)));
    return longitud(d) < alcance + radio && Math.abs(Math.atan2(costado, delante)) < medio + 0.15;
  }

  /** Por dónde se sale antes: del centro en los círculos, de costado en líneas y conos. */
  function salida(z: EstadoZona, pos: Vec3): Vec3 {
    const d = plano(resta(pos, z.pos));
    if (z.forma === 'circulo') return longitud(d) > 0.2 ? normaliza(d) : escala(derecha(yawDe(d)), lado);
    const u = derecha(z.yaw);
    const k = punto(d, u);
    return escala(u, Math.abs(k) > 0.15 ? Math.sign(k) : lado);
  }

  /** Decide, una sola vez y tras el tiempo de reacción, qué hacer ante una amenaza nueva. */
  function reaccionar(clave: string): Aviso | null {
    let aviso = avisos.get(clave);
    if (!aviso) avisos.set(clave, (aviso = { visto: reloj, decidido: false, esquiva: false }));
    return reloj - aviso.visto >= reaccion - 1e-9 ? aviso : null;
  }

  function defender(yo: EstadoMago, amenaza: HechizoId, desde: Vec3): void {
    if (azar() >= defiende) return;
    const mirando = vec(desde.x, 0, desde.z);
    const defensa = ranuraDe(yo, DEFENSAS.filter((d) => sirve(d, amenaza)));
    // Las defensas buenas se guardan para lo gordo; para lo demás basta la Égida.
    if (defensa && (fuerte(amenaza) || azar() < 0.35 || yo.escudo)) {
      pendiente = { ranura: defensa.ranura, hechizo: defensa.hechizo, caduca: reloj + 0.4 };
      pulsarEscudo = { mirando, hasta: reloj + 0.4 };
    } else if (!yo.escudo && listo(yo, yo.equipo.escudoBasico)) {
      pulsarEscudo = { mirando, hasta: reloj + 0.4 };
    }
  }

  function esquivar(yo: EstadoMago, dir: Vec3, salto: boolean, amenaza: HechizoId): void {
    esquive = { dir, hasta: reloj + 0.45, salto };
    if (!fuerte(amenaza) && azar() > 0.3) return;
    const impulso = ranuraDe(yo, salto ? SALTOS : ESCAPES);
    if (impulso) pendiente = { ranura: impulso.ranura, hechizo: impulso.hechizo, caduca: reloj + 0.3 };
  }

  function vigilarProyectil(yo: EstadoMago, p: EstadoProyectil): void {
    const aviso = reaccionar(`p${p.id}`);
    if (!aviso || aviso.decidido) return;
    const v = plano(p.vel);
    const rapidez = longitud(v);
    if (rapidez < 0.5) return;
    const hacia = plano(resta(yo.pos, p.pos));
    const t = punto(hacia, v) / (rapidez * rapidez);
    if (t < 0 || t > 1.6) return; // se aleja o aún está lejos
    const fallo = resta(hacia, escala(v, t));
    if (longitud(fallo) > REGLAS.mago.radio + p.radio + 0.5) return;
    aviso.decidido = true;
    if (azar() < esquiva) {
      const u = normaliza(vec(v.z, 0, -v.x));
      const s = Math.sign(punto(fallo, u)) || lado;
      esquivar(yo, escala(u, s), p.hechizo === 'penasco-rodante', p.hechizo);
    } else {
      defender(yo, p.hechizo, p.pos);
    }
  }

  function vigilarZona(estado: EstadoMundo, yo: EstadoMago, z: EstadoZona, radio: number): Vec3 | null {
    if (INOFENSIVAS.has(z.hechizo) || !dentro(z, yo.pos, radio)) return null;
    const aviso = reaccionar(`z${z.id}`);
    if (!aviso) return null;
    if (!aviso.decidido) {
      aviso.decidido = true;
      // Salir de un aviso es más fácil que esquivar un disparo.
      aviso.esquiva = azar() < esquiva + ATURDIR;
      if (!aviso.esquiva) defender(yo, z.hechizo, z.pos);
      else if (z.fase === 'aviso' && fuerte(z.hechizo) && z.hechizo !== 'onda-del-coloso') esquivar(yo, salida(z, yo.pos), false, z.hechizo);
    }
    if (!aviso.esquiva) return null;
    // El pisotón se salta cuando llega el frente; correr no sirve.
    if (z.hechizo === 'onda-del-coloso') {
      const falta = longitud(plano(resta(yo.pos, z.pos))) - z.radio;
      if (z.fase === 'activa' && falta > -0.2 && falta < 1.6 && yo.enSuelo) {
        esquive = { dir: vec(0, 0, 0), hasta: reloj + 0.2, salto: true };
      }
      return null;
    }
    // La gran ola: hacia el hueco, que está entre sus dos mitades.
    if (z.hechizo === 'ola-de-la-archimaga') {
      const otra = estado.zonas.find((o) => o.hechizo === z.hechizo && o.dueno === z.dueno && o.id !== z.id);
      const u = derecha(z.yaw);
      return otra ? escala(u, Math.sign(punto(resta(otra.pos, z.pos), u)) || 1) : salida(z, yo.pos);
    }
    // La ola no se rodea: se salta cuando llega.
    if (z.hechizo === 'ola-rasante') {
      const avance = z.largo * (1 - z.restante / z.total);
      const yoAlli = punto(plano(resta(yo.pos, z.pos)), frente(z.yaw));
      if (yoAlli - avance < 3 && yoAlli > avance - 0.5 && yo.enSuelo) {
        esquive = { dir: salida(z, yo.pos), hasta: reloj + 0.2, salto: true };
      }
    }
    return salida(z, yo.pos);
  }

  /** Segundos que hay que seguir apuntando: lo que dura la carga o la ráfaga. */
  function tardaEnSalir(yo: EstadoMago, id: HechizoId): number {
    const hechizo = hechizoPorId(id)!;
    if (hechizo.fijos.carga) return calcularStats(hechizo, yo.equipo).preparacion!;
    // En los que salen seguidos, `duracion` es la de la ráfaga.
    return (hechizo.fijos.golpes > 1 && hechizo.fijos.duracion) || 0.05;
  }

  function preferida(yo: EstadoMago): number {
    let total = 0;
    let n = 0;
    for (const id of yo.equipo.inventarios.flat()) {
      const a = id ? ATAQUES[id] : undefined;
      if (a && a.uso !== 'suelo') { total += Math.min(a.max * 0.65, 14); n++; }
    }
    return n ? Math.max(6, total / n) : 10;
  }

  /** El Derrumbe cae desde mi muro o pilar hacia donde apunto: basta con que el rival quede a su alcance. */
  function bajoElMuro(estado: EstadoMundo, yo: EstadoMago, objetivo: Cuerpo): boolean {
    const { radio } = fijosDe(hechizoPorId('derrumbe-dirigido')!, yo.equipo);
    return estado.estructuras.some((e) => e.dueno === yo.id &&
      (e.hechizo === 'muro-de-terra' || e.hechizo === 'pilar-ascendente') &&
      longitud(plano(resta(e.pos, yo.pos))) <= ATAQUES['derrumbe-dirigido'].max &&
      longitud(plano(resta(objetivo.pos, e.pos))) <= radio + objetivo.radio);
  }

  /** El Gólem invocado del rival, si está a tiro y toca romperlo. */
  function golemRival(estado: EstadoMundo, yo: EstadoMago): Cuerpo | null {
    if (nivel < 3 || azar() > 0.6) return null;
    for (const e of estado.estructuras) {
      if (e.hechizo !== 'golem-de-piedra' || e.forma.tipo !== 'cilindro' || (e.dueno === 'jugador') === (yo.id === 'jugador')) continue;
      const desde = suma(yo.pos, vec(0, 1.3, 0));
      if (!hayTiroA(estado, desde, suma(e.pos, vec(0, 1.1, 0)), yo, e.id, arena)) continue;
      return {
        id: 'golem', pos: { ...e.pos }, vel: vec(0, 0, 0), radio: e.forma.radio, alto: e.forma.alto,
        mojado: 0, marcado: 0, preparando: null, ocupado: true, pv: e.pe,
      };
    }
    return null;
  }

  function puntuar(estado: EstadoMundo, yo: EstadoMago, objetivo: Cuerpo, id: HechizoId, a: Ataque, dist: number): number {
    if (dist > a.max || dist < (a.min ?? 0)) return 0;
    const hechizo = hechizoPorId(id)!;
    if (a.uso === 'proyectil' || a.uso === 'directo' || a.uso === 'frente') {
      const desde = suma(yo.pos, vec(0, 1.3, 0));
      const hasta = suma(objetivo.pos, vec(0, objetivo.alto * 0.55, 0));
      if (!hayTiro(estado, desde, hasta, id, yo.id, arena)) return 0;
    }
    if (id === 'golem-de-piedra' && estado.estructuras.some((e) => e.dueno === yo.id && e.hechizo === id)) return 0;
    if (id === 'semilla-volcanica' && estado.zonas.some((z) => z.dueno === yo.id && z.hechizo === id)) return 0;
    if (id === 'derrumbe-dirigido' && !bajoElMuro(estado, yo, objetivo)) return 0;
    let nota = a.peso * entre(0.5, 1.5);
    if (nivel < 3) return nota;
    if (A_OCUPADOS.has(id)) nota *= objetivo.ocupado ? 3 : 0.3;
    // Combinar y contrarrestar.
    if (objetivo.mojado > 0 && id === 'rayo-de-tormenta') nota *= 4;
    if (objetivo.mojado > 0.3 && hechizo.elemento === 'agua') nota *= 1.3;
    if (objetivo.mojado === 0 && (id === 'chorro-a-presion' || id === 'prision-de-burbuja') &&
        yo.equipo.inventarios.flat().includes('rayo-de-tormenta') && listo(yo, 'rayo-de-tormenta')) nota *= 2;
    if (hechizo.elemento === 'fuego') {
      if (objetivo.marcado > 0 && id !== 'marca-de-combustion') nota *= 3;
      if (objetivo.mojado > 0) nota *= 0.5;
      if (id === 'marca-de-combustion') nota *= objetivo.marcado > 0 || objetivo.mojado > 0 ? 0.1 : 1.8;
    }
    if (id === 'chorro-a-presion' && estado.estructuras.some((e) => e.dueno !== yo.id && e.hechizo === 'cortina-ignea')) nota *= 4;
    return nota;
  }

  /** En grupo solo atacan `aLaVez`, y se van pasando el turno. */
  function miTurno(estado: EstadoMundo, yo: EstadoMago): boolean {
    if (yo.id === estado.jugador.id) return true;
    const grupo = estado.magos.filter((m) => m.reaparece === 0);
    if (grupo.length <= aLaVez) return true;
    const mio = grupo.findIndex((m) => m.id === yo.id) - Math.floor(estado.tiempo / TURNO);
    return ((mio % grupo.length) + grupo.length) % grupo.length < aLaVez;
  }

  function elegirHechizo(estado: EstadoMundo, yo: EstadoMago, objetivo: Cuerpo, dist: number): void {
    const enBurbuja = estado.estructuras.some((e) => e.dueno === yo.id && e.hechizo === 'cupula-de-agua');
    // Además, los ataques fuertes se reparten por segundos: nunca más de 2 en el mismo.
    const grupo = yo.id === estado.jugador.id ? [] : estado.magos.filter((m) => m.reaparece === 0);
    const meToca = grupo.length < 2 || Math.floor(estado.tiempo) % grupo.length === grupo.findIndex((m) => m.id === yo.id);
    const puedeFuerte = meToca && reloj - ultimoFuerte >= 1;

    let mejor: { inventario: number; ranura: 0 | 1 | 2 | 3; id: HechizoId; nota: number } | null = null;
    for (let k = 0; k < 3; k++) {
      const inventario = (yo.inventarioActivo + k) % 3;
      for (let ranura = 0; ranura < 4; ranura++) {
        const id = yo.equipo.inventarios[inventario][ranura];
        const a = id ? ATAQUES[id] : undefined;
        if (!id || !a || !listo(yo, id) || (a.fuerte && !puedeFuerte)) continue;
        const elemento = hechizoPorId(id)!.elemento;
        if (enBurbuja && elemento !== 'agua' && elemento !== 'tierra') continue;
        const nota = puntuar(estado, yo, objetivo, id, a, dist) * (k ? 0.8 : 1);
        if (nota > 0 && (!mejor || nota > mejor.nota)) mejor = { inventario, ranura: ranura as 0 | 1 | 2 | 3, id, nota };
      }
    }
    if (!mejor) return;
    if (mejor.inventario !== yo.inventarioActivo) {
      cambiar = ((mejor.inventario - yo.inventarioActivo + 3) % 3) === 1 ? 1 : -1;
      return;
    }
    desvio = nuevoDesvio();
    pendiente = { ranura: mejor.ranura, hechizo: mejor.id, caduca: reloj + 0.6 };
  }

  let cambiar: -1 | 0 | 1 = 0;
  const enemigo = id !== 'jugador';
  /** Cuándo lanzó algo por última vez: se nota en que sube alguna recarga. */
  let atacado = 0;
  let recargando = 0;
  /** Dónde estaba la última vez que se movió de verdad. */
  let puesto = { x: 0, z: 0, desde: 0 };
  /** Adónde va para volver a tener tiro. */
  let asomo: { pos: Vec3; hasta: number } | null = null;
  let mudanza: { dir: Vec3; hasta: number } | null = null;
  /** Vida vista en cada rival y cuándo bajó por última vez: si no acierta, se acerca. */
  const vidas = new Map<string, number>();
  let ultimoAcierto = 0;
  /** A qué se dispara el básico si no es al rival. */
  let estorbo: Cuerpo | null = null;

  /** Rayo de mira que lleva `hechizo` hasta el rival, con su anticipación y su error. */
  function apuntar(yo: EstadoMago, objetivo: Cuerpo, hechizo: HechizoId): { origen: Vec3; dir: Vec3 } {
    const datos = hechizoPorId(hechizo)!;
    const stats = calcularStats(datos, yo.equipo);
    const uso = ATAQUES[hechizo]?.uso ?? 'proyectil';
    const dist = longitud(plano(resta(objetivo.pos, yo.pos)));
    const rapidez = stats.velocidadProyectil ?? datos.fijos.velocidad ?? 0;
    const vuelo = rapidez ? dist / rapidez : (stats.preparacion ?? 0);
    const preciso = PRECISOS.has(hechizo);
    const adelanto = (preciso ? Math.min(1, anticipa * 2) : anticipa) * (reaccion + vuelo);
    const meta = suma(objetivo.pos, escala(plano(objetivo.vel), adelanto));
    let origen: Vec3;
    if (uso === 'suelo') {
      origen = suma(yo.pos, vec(0, 2.4, 0));
      meta.y = 0.02;
    } else {
      origen = puntaBaculo(yo.pos, yawDe(resta(meta, yo.pos)));
      meta.y += objetivo.alto * 0.55;
    }
    const recto = normaliza(resta(meta, origen));
    const pulso = preciso && nivel >= 3 ? 0.5 : 1;
    const torcido = giraY(recto, desvio.yaw * pulso);
    torcido.y += uso === 'suelo' ? 0 : desvio.pitch * pulso;
    return { origen, dir: normaliza(torcido) };
  }

  function caminar(
    estado: EstadoMundo, yo: EstadoMago, objetivo: Cuerpo, peligro: Vec3 | null, visible: boolean, dt: number,
  ): Vec3 {
    const radio = REGLAS.mago.radio * (yo.escala || 1);
    const hacia = plano(resta(objetivo.pos, yo.pos));
    const dist = longitud(hacia);
    const delante = normaliza(hacia);
    if (reloj >= cambioPaso) {
      cambioPaso = reloj + entre(0.6, 1.8);
      if (azar() < 0.55) lado = -lado;
      // Los novatos se quedan plantados a ratos.
      quieto = azar() < [0.4, 0.2, 0.07, 0, 0][nivel - 1];
    }
    // Plantado demasiado rato (atascado, a gusto o entre dos empujes): a otro puesto.
    if (enemigo) {
      if (yo.estados.atrapado > 0 || Math.hypot(yo.pos.x - puesto.x, yo.pos.z - puesto.z) > 0.6) {
        puesto = { x: yo.pos.x, z: yo.pos.z, desde: reloj };
      } else if (reloj - puesto.desde > PLANTADO) {
        puesto.desde = reloj;
        mudanza = { dir: giraY(normaliza(vec(-yo.pos.x, 0, -yo.pos.z - 0.1)), entre(-2, 2)), hasta: reloj + 0.9 };
      }
    }
    let dir: Vec3;
    if (esquive && reloj < esquive.hasta) dir = esquive.dir;
    else if (peligro) dir = peligro;
    else if (mudanza && reloj < mudanza.hasta) dir = mudanza.dir;
    else if (huida && reloj < huida.hasta) dir = huida.dir;
    else if (asomo) dir = plano(resta(asomo.pos, yo.pos));
    else {
      const ideal = Math.max(3.5, preferida(yo) - Math.max(0, reloj - ultimoAcierto - PACIENCIA) * APRIETA);
      const radial = Math.max(-1, Math.min(1, (dist - ideal) / 3));
      const costado = escala(vec(delante.z, 0, -delante.x), lado * (visible ? 0.8 : 1));
      dir = suma(escala(delante, visible ? radial : Math.max(0.3, radial)), costado);
      if (quieto && visible && Math.abs(dist - ideal) < 4) dir = vec(0, 0, 0);
      // En grupo no se amontonan.
      for (const otro of estado.magos) {
        if (otro.id === yo.id || otro.reaparece > 0 || yo.id === estado.jugador.id) continue;
        const aparte = plano(resta(yo.pos, otro.pos));
        const d = longitud(aparte);
        if (d < 5) dir = suma(dir, escala(normaliza(aparte), (5 - d) / 2.5));
      }
      // Lejos de la pared, que acorrala.
      const k = Math.hypot(yo.pos.x / arena.semiejeX, yo.pos.z / arena.semiejeZ);
      if (k > 0.8) dir = suma(dir, escala(normaliza(vec(-yo.pos.x, 0, -yo.pos.z)), (k - 0.8) * 8));
    }
    if (longitud(dir) < 0.2) { atascado = 0; return vec(0, 0, 0); }
    dir = rodear(yo.pos, normaliza(dir), radio, lado, obstaculos(estado, yo.id, arena), arena);

    // Si quiere andar y no avanza, prueba por otro lado.
    const frenado = yo.estados.atrapado > 0 || longitud(plano(yo.vel)) >= 1;
    atascado = frenado ? 0 : atascado + dt;
    if (atascado > 0.5) {
      atascado = 0;
      lado = -lado;
      huida = { dir: giraY(dir, lado * entre(1.6, 2.8)), hasta: reloj + 0.6 };
    }
    return dir;
  }

  return {
    decidir(estado, dt) {
      reloj += dt;
      if (estado.tiempo - REGLAS.esperaCombate > impaciencia) impacientarse(estado.tiempo - REGLAS.esperaCombate);
      const yo = id === estado.jugador.id ? estado.jugador : estado.magos.find((m) => m.id === id);
      const entrada: Entrada = {
        mover: { x: 0, z: 0 }, yaw: yo?.yaw ?? 0, pitch: 0,
        origenMira: yo ? suma(yo.pos, vec(0, 1.7, 0)) : vec(0, 0, 0), direccionMira: frente(yo?.yaw ?? 0),
        saltar: false, lanzar: null, cambioInventario: 0, alternarLanzador: false, basico: null,
      };
      if (!yo || yo.reaparece > 0 || estado.resultado !== 'en-curso') return entrada;
      if (yaw === null) yaw = yo.yaw;
      cambiar = 0;
      const enRecarga = Object.values(yo.recargas).reduce((s, r) => s + r.restante, 0);
      if (enRecarga > recargando + 0.01) atacado = reloj;
      recargando = enRecarga;
      const callado = enemigo ? reloj - atacado : 0;

      const vistos = percibido(cuerpos(estado, yo.id));
      for (const c of vistos) {
        if (c.pv < (vidas.get(c.id) ?? c.pv)) ultimoAcierto = reloj;
        vidas.set(c.id, c.pv);
      }
      let objetivo: Cuerpo | null = null;
      for (const c of vistos) {
        if (!objetivo || longitud(resta(c.pos, yo.pos)) < longitud(resta(objetivo.pos, yo.pos))) objetivo = c;
      }
      if (!objetivo) return entrada;
      const dist = longitud(plano(resta(objetivo.pos, yo.pos)));
      const visible = hayTiro(estado, suma(yo.pos, vec(0, 1.3, 0)),
        suma(objetivo.pos, vec(0, objetivo.alto * 0.55, 0)), yo.equipo.ataqueBasico, yo.id, arena);

      // ── Amenazas ──
      const rival = (dueno: string) => vistos.some((c) => c.id === dueno);
      for (const p of estado.proyectiles) if (rival(p.dueno)) vigilarProyectil(yo, p);
      let peligro: Vec3 | null = null;
      for (const z of estado.zonas) {
        if (!rival(z.dueno)) continue;
        const fuera = vigilarZona(estado, yo, z, REGLAS.mago.radio * (yo.escala || 1));
        // Pisando varias, se suman las salidas; manda la que antes revienta.
        if (fuera) peligro = suma(peligro ?? vec(0, 0, 0), escala(fuera, 1 / (0.2 + z.restante)));
      }
      for (const c of vistos) {
        if (!c.preparando) { avisos.delete(`c${c.id}`); continue; }
        const aviso = avisos.get(`c${c.id}`) ?? { visto: reloj, decidido: false, esquiva: false };
        avisos.set(`c${c.id}`, aviso);
        if (aviso.decidido) continue;
        aviso.decidido = true;
        if (azar() < esquiva) esquivar(yo, escala(derecha(yawDe(resta(c.pos, yo.pos))), lado), false, c.preparando);
        else defender(yo, c.preparando, c.pos);
      }

      // ── Ataque ──
      const encierro = estado.estructuras.find((e) => e.dueno === yo.id && e.hechizo === 'cupula-de-terra');
      if (encierro && encerrado(encierro, yo.pos)) {
        const i = yo.equipo.inventarios[yo.inventarioActivo].indexOf(encierro.hechizo);
        if (encierro.edad > 2 && i >= 0) entrada.lanzar = i as 0 | 1 | 2 | 3;
        return entrada;
      }
      if (pendiente && reloj > pendiente.caduca) pendiente = null;
      if (soltando && reloj > soltando.hasta) soltando = null;
      const basico = hechizoPorId(yo.equipo.ataqueBasico)!;
      const alcance = calcularStats(basico, yo.equipo).alcance!;
      // Sin tiro y callado: primero se mueve para tenerlo.
      if (callado > BUSCA_TIRO && !(visible && dist < alcance * 0.9)) {
        if (!asomo || reloj > asomo.hasta) {
          const sitio = sitioConTiro(estado, yo.pos, suma(objetivo.pos, vec(0, objetivo.alto * 0.55, 0)),
            basico.id, yo.id, REGLAS.mago.radio * (yo.escala || 1), arena);
          asomo = { pos: sitio ?? objetivo.pos, hasta: reloj + 0.7 };
        }
      } else asomo = null;
      const turno = miTurno(estado, yo);
      if (!pendiente && !soltando && !yo.preparando && (turno || callado > SIN_TURNO)) {
        if (turno && reloj >= siguienteHechizo) elegirHechizo(estado, yo, objetivo, dist);
        if (!pendiente && !cambiar && reloj >= siguienteBasico && visible && dist < alcance && listo(yo, basico.id)) {
          estorbo = golemRival(estado, yo);
          desvio = nuevoDesvio();
          pendiente = { ranura: 'proyectil', hechizo: basico.id, caduca: reloj + 0.3 };
        }
      }
      // Lleva demasiado sin lanzar: el básico, aunque no vea ni le toque.
      if (callado > A_CIEGAS && !pendiente && !yo.preparando && listo(yo, basico.id)) {
        desvio = nuevoDesvio();
        soltando = null;
        pendiente = { ranura: 'proyectil', hechizo: basico.id, caduca: reloj + 0.6 };
      }

      // ── Mirada ──
      const apuntado = yo.preparando?.hechizo ?? soltando?.hechizo ?? pendiente?.hechizo;
      const paraEscudo = pulsarEscudo && reloj < pulsarEscudo.hasta ? pulsarEscudo : null;
      let mira = apuntado && ATAQUES[apuntado] ? apuntar(yo, objetivo, apuntado) : null;
      if (!mira && apuntado === yo.equipo.ataqueBasico) mira = apuntar(yo, estorbo ?? objetivo, apuntado);
      const meta = paraEscudo
        ? yawDe(resta(paraEscudo.mirando, yo.pos))
        : mira ? yawDe(mira.dir) : yawDe(resta(objetivo.pos, yo.pos));
      const resto = angulo(meta - yaw);
      yaw += Math.max(-GIRO * dt, Math.min(GIRO * dt, resto));
      const encarado = Math.abs(angulo(meta - yaw)) < 0.12;
      entrada.yaw = yaw;
      if (mira && encarado) {
        entrada.origenMira = mira.origen;
        entrada.direccionMira = mira.dir;
      } else {
        entrada.direccionMira = frente(yaw);
      }
      entrada.pitch = Math.asin(Math.max(-1, Math.min(1, entrada.direccionMira.y)));

      // ── Acciones ──
      if (paraEscudo && encarado && !yo.escudo && !pendiente && listo(yo, yo.equipo.escudoBasico)) {
        entrada.basico = 'escudo';
        pulsarEscudo = null;
      } else if (pendiente && encarado) {
        const { ranura, hechizo } = pendiente;
        const a = ATAQUES[hechizo];
        if (ranura === 'proyectil') {
          entrada.basico = 'proyectil';
          siguienteBasico = reloj + hechizoPorId(hechizo)!.base.recarga + entre(0.1, 0.7) * Math.min(espera, PAUSA_BASICO);
        } else {
          entrada.lanzar = ranura;
          if (a) {
            siguienteHechizo = reloj + espera * entre(0.8, 1.3) + 0.15;
            if (a.fuerte) ultimoFuerte = reloj;
            soltando = { hechizo, hasta: reloj + tardaEnSalir(yo, hechizo) };
          }
        }
        pendiente = null;
      }
      entrada.cambioInventario = cambiar;

      // ── Pies ──
      const dir = caminar(estado, yo, objetivo, peligro, visible, dt);
      entrada.mover = { x: punto(dir, derecha(yaw)), z: punto(dir, frente(yaw)) };
      entrada.saltar = !!esquive?.salto && reloj < esquive.hasta && yo.enSuelo;
      return entrada;
    },
  };
}
