// La armazón de un monstruo: moverse, elegir ataque y pasar por aviso → activa → recupera.
// Cada especie pone sus ataques (golem.ts, dragon.ts).
import type { AccionMonstruo, EstadoMago, EstadoMonstruo, EstadoZona, Vec3 } from '../../contratos';
import { generador } from '../../datos/coliseo';
import { REGLAS, hechizoPorId } from '../../datos/hechizos';
import { hayTiro, obstaculos, rodear } from '../../ia/navegacion';
import { frente, longitud, normaliza, resta, vec } from '../geometria';
import { caer, desplazar } from '../movimiento';
import { danar, empujar, freno, mojar, ponerZona, type Mundo, type Zona } from '../mundo';
import { pulso } from '../zonas';
import type { FichaMonstruo, Monstruo } from '../enemigos';

/** Delante y alto de la cabeza, en ejes del monstruo (acordado con quien lo dibuja). */
export type Cuello = [delante: number, alto: number];

export interface Accion {
  id: AccionMonstruo;
  /** Segundos de cada fase. */
  aviso: number;
  activa: number;
  recupera: number;
  /** Al empezar el aviso: aquí se pintan las zonas. */
  preparar?(c: Cuerpo): void;
  /** Cada paso de aviso (`k` de 0 a 1). */
  avisando?(c: Cuerpo, dt: number, k: number): void;
  /** Al pasar de aviso a activa: el golpe. */
  golpear?(c: Cuerpo): void;
  durante?(c: Cuerpo, dt: number, k: number): void;
  /** Al terminar la fase activa. */
  soltar?(c: Cuerpo): void;
}

export interface Especie {
  radio: number;
  alto: number;
  /** m/s andando. */
  paso: number;
  /** Distancia a la que le gusta pelear. */
  distancia: number;
  /** Multiplica el descanso entre ataques: menos de 1 es más agresivo. */
  ritmo?: number;
  /** null si no tiene cabeza aparte. */
  cuello: Partial<Record<AccionMonstruo | 'reposo', { aviso: Cuello; activa: Cuello }>> | null;
  /** El que cae desde arriba cuando el jugador se guarece: ver `ACORRALADO`. */
  desdeArriba: Accion;
  /** El siguiente ataque, según la distancia y la furia. */
  elegir(c: Cuerpo, dist: number): Accion;
}

/** Segundos entre ataques y cuánto más deprisa anda, por furia. */
const DESCANSO = [1.6, 1.2, 0.8];
const BRIO = [1, 1.15, 1.3];
const GIRO = 2.5; // rad/s
/** Segundos sin línea de tiro, o con el jugador subido, antes de atacar desde arriba. */
const ACORRALADO = 4;
/** Por encima de esto el jugador está subido a algo. */
const SUBIDO = 1.2;
const DESDE_ARRIBA = { aviso: 1, radio: 1.8 };

/**
 * Un golpe marcado donde está el jugador, a su altura. Cae del cielo: ni la piedra ni el escudo lo tapan;
 * solo salirse del círculo.
 */
export function desdeArriba(id: AccionMonstruo, hechizo: string, dano?: number): Accion {
  return {
    id,
    aviso: 0.4,
    activa: DESDE_ARRIBA.aviso,
    recupera: 0.4,
    golpear(c) {
      const j = c.jugador.pos;
      const centro = vec(j.x, j.y > SUBIDO ? c.m.arena.pedestalAlto : 0, j.z);
      c.marcar(hechizo, centro, DESDE_ARRIBA.radio, DESDE_ARRIBA.aviso, 0.25, () => {
        const q = c.jugador.pos;
        if (Math.hypot(q.x - centro.x, q.z - centro.z) < DESDE_ARRIBA.radio + 0.1) c.herir(hechizo, undefined, true, dano);
      });
    },
  };
}

export class Cuerpo {
  readonly estado: EstadoMonstruo;
  readonly azar: () => number;
  m!: Mundo;
  private accion: Accion | null = null;
  private descanso = 1.5;
  private zonas: Zona[] = [];
  private lado = 1;
  /** El de la ronda: multiplica el descanso. */
  private readonly ritmo: number;
  private guarecido = 0;
  private sinTiro = false;
  /** La anterior, para no repetir sin parar. */
  ultima: AccionMonstruo | null = null;
  /** Desplazamiento lateral de la cabeza, en metros (el aliento que barre). */
  ladeo = 0;

  constructor(ficha: FichaMonstruo, id: string, pos: Vec3, semilla: number, private readonly especie: Especie, yaw: number) {
    this.azar = generador(semilla);
    this.ritmo = (ficha as { ritmo?: number }).ritmo ?? 1;
    this.estado = {
      id, tipo: ficha.monstruo, nombre: ficha.nombre, pos: { ...pos }, vel: vec(0, 0, 0), yaw, enSuelo: true,
      radio: especie.radio, alto: especie.alto, pv: ficha.pv, pvMax: ficha.pv, reaparece: 0,
      estados: { mojado: 0, ralentizado: 0, marcado: 0, atrapado: 0 }, furia: 0, cabeza: null, accion: null,
    };
  }

  get jugador(): EstadoMago {
    return this.m.estado.jugador;
  }

  /** Hacia el jugador, en planta. */
  haciaJugador(): { dir: Vec3; dist: number; yaw: number } {
    const d = resta(this.jugador.pos, this.estado.pos);
    d.y = 0;
    return { dir: normaliza(d), dist: longitud(d), yaw: Math.atan2(d.x, d.z) };
  }

  girar(yaw: number, dt: number, ritmo = GIRO): void {
    const resto = Math.atan2(Math.sin(yaw - this.estado.yaw), Math.cos(yaw - this.estado.yaw));
    this.estado.yaw += Math.max(-ritmo * dt, Math.min(ritmo * dt, resto));
  }

  /** Daña al jugador; `desde` solo si la Égida puede pararlo. */
  herir(hechizo: string, desde?: Vec3, golpe = true, dano = hechizoPorId(hechizo)!.base.dano!): boolean {
    return danar(this.m, this.jugador, dano, hechizo, { de: this.estado.id, desde, golpe });
  }

  /** Área de este monstruo: respeta barreras y coberturas. */
  area(
    hechizo: string, origen: Vec3, dentro: (pos: Vec3) => boolean, desde?: Vec3,
    despues?: () => void, golpe = true,
  ): boolean {
    let dado = false;
    pulso(this.m, { hechizo, dueno: this.estado.id, proyectil: false }, origen, hechizoPorId(hechizo)!.base.dano!,
      (a) => dentro(a.pos), () => {
        dado = true;
        if (this.herir(hechizo, desde, golpe)) despues?.();
      });
    return dado;
  }

  empujar(dir: Vec3, metros: number): void {
    empujar(this.m, this.jugador, dir, metros);
  }

  mojar(segundos: number): void {
    mojar(this.jugador, segundos);
  }

  /** Zona de este ataque. Si la furia lo corta, se apaga con él. */
  zona(
    datos: { hechizo: string; pos: Vec3; forma: EstadoZona['forma']; total: number } & Partial<EstadoZona>,
    logica: Omit<Zona, 'estado'> = {},
  ): Zona {
    const zona = ponerZona(this.m, { dueno: this.estado.id, ...datos }, logica);
    this.zonas.push(zona);
    return zona;
  }

  /** Aviso en el suelo que al agotarse golpea y queda `activa` segundos a la vista. */
  marcar(
    hechizo: string, pos: Vec3, radio: number, aviso: number, activa: number,
    golpe: (z: Zona) => void, paso?: (z: Zona, dt: number) => void,
  ): void {
    const zona: Zona = this.zona({ hechizo, pos, forma: 'circulo', radio, fase: 'aviso', total: aviso }, {
      paso: (_, dt) => { if (zona.estado.fase === 'activa') paso?.(zona, dt); },
      fin: () => {
        if (zona.estado.fase === 'activa') return;
        Object.assign(zona.estado, { fase: 'activa', restante: activa, total: activa });
        golpe(zona);
      },
    });
  }

  /** Sustituye lo que hacía (aturdirse, rugir). */
  empezar(accion: Accion): void {
    this.accion = accion;
    this.ladeo = 0;
    this.fase('aviso', accion.aviso);
    accion.preparar?.(this);
    if (accion.aviso <= 0) this.avanzar();
  }

  private fase(fase: 'aviso' | 'activa' | 'recupera', total: number): void {
    const id = this.accion!.id;
    this.estado.accion = { id, fase, restante: total, total };
    this.m.eventos.push({ tipo: 'accion', monstruo: this.estado.id, accion: id, fase, pos: { ...this.estado.pos } });
  }

  private avanzar(): void {
    const accion = this.accion!;
    const { fase } = this.estado.accion!;
    if (fase === 'aviso') {
      this.fase('activa', accion.activa);
      accion.golpear?.(this);
    } else if (fase === 'activa') {
      this.fase('recupera', accion.recupera);
      this.ladeo = 0;
      accion.soltar?.(this);
    } else {
      this.ultima = accion.id;
      this.accion = this.estado.accion = null;
      this.zonas = [];
      this.descanso = DESCANSO[this.estado.furia] * (this.especie.ritmo ?? 1) * this.ritmo;
    }
  }

  private furia(): void {
    const e = this.estado;
    if (e.furia >= 2 || e.pv > e.pvMax * REGLAS.jefe.furias[e.furia] + 1e-9) return;
    e.furia = (e.furia + 1) as 1 | 2;
    this.m.eventos.push({ tipo: 'furia', objetivo: e.id, furia: e.furia, pos: { ...e.pos } });
    // Corta lo que estaba preparando; lo que ya ha soltado sigue.
    for (const z of this.zonas) {
      if (z.estado.fase !== 'aviso') continue;
      z.estado.restante = 0;
      z.fin = undefined;
    }
    this.zonas = [];
    this.empezar({ id: 'rugido', aviso: 0.4, activa: 0.8, recupera: 0.3 });
  }

  /** Cuánto lleva el jugador donde los ataques de siempre no le llegan. */
  private vigilar(dt: number): void {
    const e = this.estado;
    const j = this.jugador.pos;
    // A ras de suelo, que es por donde van el aliento, las ondas y las embestidas.
    this.sinTiro = !hayTiro(this.m.estado, vec(e.pos.x, 1, e.pos.z), vec(j.x, j.y + 1, j.z), 'roca-del-coloso', e.id);
    const mal = this.sinTiro || j.y > SUBIDO;
    this.guarecido = mal ? this.guarecido + dt : Math.max(0, this.guarecido - dt);
  }

  private andar(dt: number): void {
    const e = this.estado;
    const { dir, dist, yaw } = this.haciaJugador();
    this.girar(yaw, dt);
    const falta = dist - this.especie.distancia;
    // Sin línea de tiro no se queda a su distancia: va a por él rodeando.
    if (Math.abs(falta) < 1 && !this.sinTiro) return;
    const meta = falta > 0 || this.sinTiro ? dir : vec(-dir.x, 0, -dir.z);
    const rumbo = rodear(e.pos, meta, e.radio, this.lado, obstaculos(this.m.estado, e.id));
    const v = this.especie.paso * BRIO[e.furia] * freno(this.m, e) * (falta > 0 || this.sinTiro ? 1 : 0.6);
    const antes = { x: e.pos.x, z: e.pos.z };
    desplazar(this.m, e, rumbo.x * v * dt, rumbo.z * v * dt);
    // Atascado contra algo: a rodearlo por el otro lado.
    if (Math.hypot(e.pos.x - antes.x, e.pos.z - antes.z) < v * dt * 0.3 && this.azar() < dt * 3) this.lado = -this.lado;
  }

  private cabeza(dt: number): void {
    const tabla = this.especie.cuello;
    if (!tabla) return;
    const e = this.estado;
    const a = e.accion;
    const reposo = tabla.reposo!;
    const [delante, alto] = a && a.fase !== 'recupera' ? (tabla[a.id] ?? reposo)[a.fase] : reposo.aviso;
    const f = frente(e.yaw);
    // derecha = (−cos, 0, sin)
    const meta = vec(
      e.pos.x + f.x * delante - f.z * this.ladeo, e.pos.y + alto, e.pos.z + f.z * delante + f.x * this.ladeo,
    );
    if (!e.cabeza) {
      e.cabeza = { pos: meta, radio: 0.8 };
      return;
    }
    const k = 1 - Math.exp(-dt / 0.1);
    const p = e.cabeza.pos;
    e.cabeza.pos = { x: p.x + (meta.x - p.x) * k, y: p.y + (meta.y - p.y) * k, z: p.z + (meta.z - p.z) * k };
  }

  paso(m: Mundo, dt: number): void {
    this.m = m;
    const e = this.estado;
    const antes = { ...e.pos };
    this.furia();
    this.vigilar(dt);
    if (this.jugador.reaparece > 0) {
      // Nada que hacer.
    } else if (this.accion) {
      const fase = e.accion!;
      fase.restante = Math.max(0, fase.restante - dt);
      const k = fase.total > 0 ? 1 - fase.restante / fase.total : 1;
      if (fase.fase === 'aviso') this.accion.avisando?.(this, dt, k);
      else if (fase.fase === 'activa') this.accion.durante?.(this, dt, k);
      // `durante` puede haber cambiado de acción (estrellarse).
      if (e.accion === fase && fase.restante <= 1e-9) this.avanzar();
    } else {
      this.andar(dt);
      this.descanso -= dt;
      if (this.guarecido >= ACORRALADO) {
        this.guarecido = 0;
        this.empezar(this.especie.desdeArriba);
      } else if (this.descanso <= 0) this.empezar(this.especie.elegir(this, this.haciaJugador().dist));
    }
    // En vuelo no pesa; al recuperarse, cae.
    if (e.accion?.id !== 'vuelo' || e.accion.fase === 'recupera') {
      const caida = caer(m, e, e.vel.y, dt);
      e.vel.y = caida.vy;
      e.enSuelo = caida.enSuelo;
    }
    e.vel = vec((e.pos.x - antes.x) / dt, e.vel.y, (e.pos.z - antes.z) / dt);
    this.cabeza(dt);
  }
}

export function monstruoDe(
  especie: Especie, ficha: FichaMonstruo, id: string, pos: Vec3, semilla: number, yaw: number,
): Monstruo {
  const cuerpo = new Cuerpo(ficha, id, pos, semilla, especie, yaw);
  return { estado: cuerpo.estado, paso: (m, dt) => cuerpo.paso(m, dt) };
}
