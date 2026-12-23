// Simulación de Práctica y Coliseo. No conoce Three.js ni el DOM.
import type { Combate, Entrada, Equipo, EstadoMago, Simulacion } from '../contratos';
import { ARENA } from '../datos/arena';
import { REGLAS } from '../datos/hechizos';
import { crearCerebro } from '../ia';
import { curarEscudo } from './basicos';
import { poblar, type Fabricas } from './enemigos';
import { frente } from './geometria';
import { crearGanchoJefe, crearMonstruo } from './monstruos';
import { alto, crearMago, esMonstruo, esMuneco, type Actor, type Mundo } from './mundo';
import { alternarLanzador, crearMunecos, crearPractica, pasoMunecos, reaparecerMuneco } from './munecos';
import { crearPaso, crearJugador, quieta } from './paso';
import { pasoProyectiles } from './proyectiles';
import { pasoZonas } from './zonas';

export { anadirMago } from './enemigos';
export { crearDuelo, ganadorDelCombate } from './duelo';
export { crearPrediccion } from './prediccion';
export { inventarioVecino, inventariosConHechizos, type NumeroInventario } from './inventarios';
export type { Cerebro, Fabricas, FichaMago, FichaMonstruo, GanchoJefe, Monstruo } from './enemigos';

const FABRICAS: Fabricas = {
  cerebro: crearCerebro,
  monstruo: crearMonstruo,
  gancho: crearGanchoJefe,
};

function mirando(j: EstadoMago): Entrada {
  return quieta({
    mover: { x: 0, z: 0 }, yaw: j.yaw, pitch: j.pitch, saltar: false, lanzar: null, cambioInventario: 0,
    alternarLanzador: false, basico: null,
    origenMira: { x: j.pos.x, y: j.pos.y + alto(j), z: j.pos.z }, direccionMira: frente(j.yaw),
  });
}

/** Sin `combate`, Práctica. `fabricas` permite cambiar la IA y los monstruos (tests y medición). */
export function crearSimulacion(equipo: Equipo, combate?: Combate, fabricas: Partial<Fabricas> = {}): Simulacion {
  const munecos = combate ? [] : crearMunecos();
  const practica = crearPractica(munecos);
  const jugador = crearJugador(equipo, ARENA.apariciones[0]);
  if (combate) jugador.pv = Math.max(1, Math.min(jugador.pvMax, combate.pvInicial));
  const m: Mundo = {
    arena: ARENA,
    estado: {
      tiempo: 0, jugador, munecos, proyectiles: [], estructuras: [], zonas: [],
      magos: [], monstruos: [], resultado: 'en-curso',
    },
    eventos: [], siguienteId: 1, proyectiles: [], zonas: [], magos: [crearMago(jugador)], monstruos: [],
    multiplicadores: new Map(), estructuras: new Map(), empujes: new Map(), vertical: new Map(), marcas: new Map(),
    burbujas: new Map(), hielo: new Set(), patina: new Set(), semilla: combate ? combate.semilla : 1,
    coliseo: combate !== undefined, fabricas: { ...FABRICAS, ...fabricas },
  };
  if (combate) poblar(m, combate);

  /** Solo en Práctica: en el Coliseo nadie vuelve. */
  function reaparecer(a: Actor): void {
    a.reaparece = 0;
    a.pv = a.pvMax;
    a.estados = { mojado: 0, ralentizado: 0, marcado: 0, atrapado: 0 };
    m.empujes.delete(a.id);
    m.vertical.delete(a.id);
    m.marcas.delete(a.id);
    m.burbujas.delete(a.id);
    if (esMuneco(a)) {
      reaparecerMuneco(practica, a);
    } else if (!esMonstruo(a)) {
      const { x, y, z, yaw } = m.arena.apariciones[0];
      a.pos = { x, y, z };
      a.vel = { x: 0, y: 0, z: 0 };
      a.yaw = yaw;
      a.enSuelo = true;
    }
    m.eventos.push({ tipo: 'reaparece', objetivo: a.id, pos: { ...a.pos } });
  }

  const { relojes, pasoEstructuras, pasoEmpujes, seguir, actuar, furias } = crearPaso(m, reaparecer);

  function terminar(): void {
    if (!m.coliseo || m.estado.resultado !== 'en-curso') return;
    const enemigos = [...m.estado.magos, ...m.estado.monstruos];
    const resultado = m.estado.jugador.pv <= 0 ? 'derrota' : enemigos.every((a) => a.pv <= 0) ? 'victoria' : null;
    if (!resultado) return;
    m.estado.resultado = resultado;
    m.eventos.push({ tipo: 'fin', resultado });
  }

  return {
    estado: m.estado,
    paso(dt: number, entrada: Entrada): void {
      if (dt <= 0) return;
      m.estado.tiempo += dt;
      // El cartel de antes de cada fase, y lo que sigue al final: nadie actúa.
      const parado = m.coliseo &&
        (m.estado.tiempo <= REGLAS.esperaCombate + 1e-9 || m.estado.resultado !== 'en-curso');
      relojes(dt);
      for (const quien of m.magos) curarEscudo(m, quien, dt);
      pasoEstructuras(dt);
      if (!m.coliseo && entrada.alternarLanzador) alternarLanzador(m, practica);
      // Todos deciden viendo lo mismo, antes de que nadie se mueva.
      const ordenes = m.magos.map((quien, i) => {
        if (i === 0) return parado ? quieta(entrada) : entrada;
        return parado || quien.estado.reaparece > 0 ? mirando(quien.estado) : quien.cerebro!.decidir(m.estado, dt);
      });
      // Un jefe puede sumar magos a mitad de paso: empiezan en el siguiente.
      ordenes.forEach((orden, i) => actuar(m.magos[i], dt, orden));
      if (!parado) {
        for (const q of m.magos) if (q.estado.reaparece === 0) q.gancho?.paso?.(m, q.estado, dt);
        for (const x of m.monstruos) if (x.estado.reaparece === 0) x.paso(m, dt);
      }
      pasoEmpujes(dt);
      seguir();
      pasoMunecos(m, practica, dt);
      pasoProyectiles(m, dt);
      m.hielo.clear();
      m.patina.clear();
      pasoZonas(m, dt);
      furias();
      terminar();
    },
    drenarEventos() {
      return m.eventos.splice(0);
    },
  };
}
