// Lo que hace cada paso, compartido por Práctica y Coliseo, el duelo y la predicción.
import type { Entrada, Equipo, EstadoMago } from '../contratos';
import type { Arena } from '../datos/arena';
import { REGLAS, hechizoPorId } from '../datos/hechizos';
import { SOLIDAS } from './barreras';
import { corteArena, corteEstructura, derecha, escala, frente, giraY, longitud, suma } from './geometria';
import { inventariosConHechizos } from './inventarios';
import { pasoInventario, pasoLanzamiento } from './lanzamiento';
import { caer, desplazar, flotar } from './movimiento';
import {
  actores, alto, danar, fijosDelDueno, magoDe, romperEstructura, type Actor, type Impulso, type Mago, type Mundo,
} from './mundo';
import { pasoSalvas } from './piezas';

export function crearJugador(equipo: Equipo, aparicion: Arena['apariciones'][number]): EstadoMago {
  const { x, y, z, yaw } = aparicion;
  return {
    id: 'jugador', pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, yaw, pitch: 0, enSuelo: true,
    pv: REGLAS.pvMax, pvMax: REGLAS.pvMax, armadura: 0, reaparece: 0,
    estados: { mojado: 0, ralentizado: 0, marcado: 0, atrapado: 0 }, preparando: null,
    inventarioActivo: inventariosConHechizos(equipo)[0] ?? 0,
    escudo: null, nombre: '', escala: 1, furia: 0, jefe: false,
    recargas: {}, equipo: structuredClone(equipo),
  };
}

/** La entrada sin nada que sea actuar: solo se sigue mirando. */
export function quieta(entrada: Entrada): Entrada {
  return {
    ...entrada, mover: { x: 0, z: 0 }, saltar: false, lanzar: null, cambioInventario: 0, alternarLanzador: false,
    basico: null,
  };
}

/** `reaparecer` es de Práctica: en el Coliseo y en un duelo nadie vuelve. */
export function crearPaso(m: Mundo, reaparecer: (a: Actor) => void = () => {}) {
  function relojes(dt: number): void {
    for (const quien of m.magos) {
      const j = quien.estado;
      for (const [id, r] of Object.entries(j.recargas)) {
        r.restante -= dt;
        if (r.restante <= 1e-9) delete j.recargas[id];
      }
      quien.pausaMovimiento = Math.max(0, quien.pausaMovimiento - dt);
      quien.saltoExtra = Math.max(0, quien.saltoExtra - dt);
      if (j.armadura > 0) j.armadura = Math.max(0, j.armadura - hechizoPorId('armado-de-arcilla')!.fijos.desgaste * dt);
    }
    for (const a of actores(m)) {
      a.estados.mojado = Math.max(0, a.estados.mojado - dt);
      a.estados.ralentizado = Math.max(0, a.estados.ralentizado - dt);
      a.estados.atrapado = Math.max(0, a.estados.atrapado - dt);
      if (a.estados.marcado > 0) quemar(a, dt);
      a.estados.marcado = Math.max(0, a.estados.marcado - dt);
      if (a.reaparece > 0) {
        a.reaparece = Math.max(0, a.reaparece - dt);
        if (a.reaparece <= 1e-9) reaparecer(a);
      }
    }
  }

  /** La Marca quita PV cada segundo, sin consumirse. */
  function quemar(a: Actor, dt: number): void {
    const marca = m.marcas.get(a.id) ?? { t: 0, de: a.id === 'jugador' ? '' : 'jugador' };
    marca.t += dt;
    if (marca.t >= REGLAS.periodoMarca - 1e-6) {
      marca.t -= REGLAS.periodoMarca;
      const { danoSegundo } = fijosDelDueno(m, marca.de, hechizoPorId('marca-de-combustion')!);
      danar(m, a, danoSegundo, 'marca-de-combustion', { de: marca.de, golpe: false });
    }
    m.marcas.set(a.id, marca);
  }

  /** Ralentizaciones: solo cuenta la mayor. El hielo rival manda sobre la normal; el propio acelera. */
  function lentitud(j: EstadoMago): number {
    const hielo = hechizoPorId('deslizamiento-de-marea')!.fijos;
    let peor = m.hielo.has(j.id) ? hielo.ralentizacion : j.estados.ralentizado > 0 ? REGLAS.mago.ralentizacion : 0;
    if (j.armadura > 0) peor = Math.max(peor, hechizoPorId('armado-de-arcilla')!.fijos.ralentizacion);
    if (m.estado.estructuras.some((e) => e.dueno === j.id && e.hechizo === 'cupula-de-agua')) {
      peor = Math.max(peor, hechizoPorId('cupula-de-agua')!.fijos.ralentizacion);
    }
    return (1 - peor) * (m.patina.has(j.id) ? 1 + hielo.impulsoHielo : 1);
  }

  function moverMago(quien: Mago, dt: number, entrada: Entrada): void {
    const j = quien.estado;
    // Dentro de la Cúpula de Terra no hay movimiento.
    if (m.estado.estructuras.some((e) => e.dueno === j.id && e.hechizo === 'cupula-de-terra')) {
      quien.impulso = null;
      j.vel = { x: 0, y: 0, z: 0 };
      return;
    }
    if (j.estados.atrapado > 0) {
      quien.impulso = null;
      j.vel = { x: 0, y: 0, z: 0 };
      j.enSuelo = false;
      flotar(j, dt);
      return;
    }
    let dir = suma(escala(derecha(j.yaw), entrada.mover.x), escala(frente(j.yaw), entrada.mover.z));
    const l = longitud(dir);
    if (l > 1) dir = escala(dir, 1 / l);
    let velocidad = REGLAS.mago.velocidad * lentitud(j);
    if (j.preparando) velocidad *= REGLAS.mago.velocidadPreparando;

    if (entrada.saltar && j.enSuelo) {
      let altura = REGLAS.mago.salto;
      if (quien.saltoExtra > 0) {
        altura += hechizoPorId('vacio-de-impacto')!.fijos.saltoExtra;
        quien.saltoExtra = 0;
      }
      j.vel.y = Math.sqrt(2 * REGLAS.mago.gravedad * altura);
    }

    const antes = { x: j.pos.x, z: j.pos.z };
    const impulso = quien.impulso;
    if (impulso) {
      if (impulso.giro && l > 0.1) girar(impulso, dir, impulso.giro * dt);
      const t = Math.min(dt, impulso.restante);
      const c = impulso.control ?? 0;
      desplazar(m, j, (impulso.x + dir.x * c) * t, (impulso.z + dir.z * c) * t);
      impulso.restante -= t;
    } else {
      // Aceleración y frenado desde la velocidad real del paso anterior.
      const dvx = dir.x * velocidad - j.vel.x;
      const dvz = dir.z * velocidad - j.vel.z;
      const cambio = Math.hypot(dvx, dvz);
      const maximo = (j.enSuelo ? REGLAS.mago.aceleracion : REGLAS.mago.aceleracionAire) * dt;
      const k = cambio > maximo ? maximo / cambio : 1;
      desplazar(m, j, (j.vel.x + dvx * k) * dt, (j.vel.z + dvz * k) * dt);
    }
    const vertical = caer(m, j, j.vel.y, dt);
    j.vel = { x: (j.pos.x - antes.x) / dt, y: vertical.vy, z: (j.pos.z - antes.z) / dt };
    j.enSuelo = vertical.enSuelo;
    if (impulso && quien.impulso === impulso && (impulso.restante <= 1e-9 || (impulso.salto && j.enSuelo))) {
      quien.impulso = null;
      // El impulso no deja inercia: su distancia es exactamente la de la ficha.
      j.vel.x = dir.x * velocidad;
      j.vel.z = dir.z * velocidad;
    }
  }

  function girar(impulso: Impulso, hacia: { x: number; z: number }, maximo: number): void {
    const actual = Math.atan2(impulso.x, impulso.z);
    const delta = Math.atan2(hacia.x, hacia.z) - actual;
    const corto = Math.atan2(Math.sin(delta), Math.cos(delta));
    const v = giraY({ x: impulso.x, y: 0, z: impulso.z }, Math.max(-maximo, Math.min(maximo, corto)));
    impulso.x = v.x;
    impulso.z = v.z;
  }

  function pasoEmpujes(dt: number): void {
    for (const a of actores(m)) {
      const e = m.empujes.get(a.id);
      if (!e) continue;
      const t = Math.min(dt, e.restante);
      desplazar(m, a, e.x * t, e.z * t);
      e.restante -= t;
      if (e.restante <= 1e-9) m.empujes.delete(a.id);
    }
  }

  function pasoEstructuras(dt: number): void {
    for (const e of [...m.estado.estructuras]) {
      const datos = m.estructuras.get(e.id);
      if (!datos) continue; // puesta a mano en un test
      e.edad += dt;
      e.pe -= datos.desgaste * dt;
      datos.paso?.(m, e, dt);
      let fuera = e.pe <= 1e-9 || (datos.vida !== undefined && e.edad >= datos.vida - 1e-9);
      if (datos.vel) {
        const fin = suma(e.pos, escala(datos.vel, dt));
        const radio = e.forma.tipo === 'cilindro' ? e.forma.radio : 0;
        const a = { ...e.pos, y: 0.5 };
        const b = { ...fin, y: 0.5 };
        const muro = m.estado.estructuras.some((o) => SOLIDAS.has(o.hechizo) && corteEstructura(a, b, radio, o) !== null);
        if (muro || corteArena(a, b, radio, m.arena) !== null) fuera = true;
        else e.pos = fin;
      }
      if (fuera) romperEstructura(m, e);
    }
  }

  /** Lo que acompaña a un mago se coloca después de moverlo: ni un fotograma de retraso. */
  function seguir(): void {
    for (const e of m.estado.estructuras) {
      if (!m.estructuras.get(e.id)?.sigue) continue;
      const j = magoDe(m, e.dueno)?.estado;
      if (j) e.pos = { x: j.pos.x, y: j.pos.y + alto(j) / 2, z: j.pos.z };
    }
  }

  /** Al caer un mago se apaga todo lo que iba con él. */
  function soltarTodo(quien: Mago): void {
    const j = quien.estado;
    j.preparando = null;
    j.armadura = 0;
    j.escudo = null;
    j.vel = { x: 0, y: 0, z: 0 };
    quien.impulso = null;
    quien.salvas = [];
    quien.saltoExtra = 0;
    for (const z of [quien.contraviento, quien.vacio]) if (z) z.estado.restante = 0;
    quien.contraviento = quien.vacio = null;
    for (const e of [...m.estado.estructuras]) {
      if (e.dueno === j.id && m.estructuras.get(e.id)?.sigue) romperEstructura(m, e);
    }
  }

  /** Alcance: una entrada recuperada solo mira, cambia de inventario y se mueve. */
  function soloMover(quien: Mago, dt: number, entrada: Entrada): void {
    const j = quien.estado;
    if (j.reaparece > 0) return;
    j.yaw = entrada.yaw;
    j.pitch = entrada.pitch;
    pasoInventario(m, quien, entrada);
    moverMago(quien, dt, entrada);
  }

  /** Sin entrada no actúa, pero la burbuja lo levanta igual. */
  function sinMando(quien: Mago, dt: number): void {
    const j = quien.estado;
    if (j.reaparece > 0 || j.estados.atrapado <= 0) return;
    quien.impulso = null;
    j.vel = { x: 0, y: 0, z: 0 };
    j.enSuelo = false;
    flotar(j, dt);
  }

  function actuar(quien: Mago, dt: number, entrada: Entrada): void {
    const j = quien.estado;
    quien.entrada = entrada;
    if (j.reaparece > 0) return soltarTodo(quien);
    j.yaw = entrada.yaw;
    j.pitch = entrada.pitch;
    pasoLanzamiento(m, quien, dt, entrada);
    moverMago(quien, dt, entrada);
    pasoSalvas(m, quien, dt, entrada);
  }

  /** Furias de los magos jefe (las de los monstruos las llevan ellos). */
  function furias(): void {
    for (const { estado: j, gancho } of m.magos) {
      if (!j.jefe || j.reaparece > 0) continue;
      while (j.furia < 2 && j.pv <= j.pvMax * REGLAS.jefe.furias[j.furia] + 1e-9) {
        j.furia = (j.furia + 1) as 1 | 2;
        m.eventos.push({ tipo: 'furia', objetivo: j.id, furia: j.furia, pos: { ...j.pos } });
        gancho?.furia(m, j, j.furia);
      }
    }
  }

  return { relojes, pasoEstructuras, pasoEmpujes, seguir, soltarTodo, actuar, soloMover, sinMando, furias };
}
