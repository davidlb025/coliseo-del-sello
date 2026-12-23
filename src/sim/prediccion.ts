// Predicción del mago propio en el navegador: los mismos pasos, sobre un mundo donde solo actúa él.
import type { Entrada, EstadoMago, EstadoMundo, MagoPrivado, Prediccion } from '../contratos';
import { arenaPara } from '../datos/arena';
import { hechizoPorId } from '../datos/hechizos';
import { calcularStats } from '../stats';
import { DUELO } from './duelo';
import type { Fabricas } from './enemigos';
import { pisarHielo } from './hechizos/agua';
import { tirar } from './hechizos/aire';
import { escala, frente, punto, resta, suma } from './geometria';
import { crearMago, lejania, type Mago, type Mundo, type Zona } from './mundo';
import { desplazar } from './movimiento';
import { crearPaso, quieta } from './paso';
import { pasoZonas } from './zonas';

/** Las zonas recibidas no traen lógica: se repone la de las dos que mueven al mago. */
function zonasQueMueven(m: Mundo, quien: Mago, vista: EstadoMundo, privado: MagoPrivado): Zona[] {
  const zonas: Zona[] = [];
  for (const estado of structuredClone(vista.zonas)) {
    if (estado.hechizo === 'deslizamiento-de-marea') {
      // El tramo propio aún sin terminar sigue creciendo tras de mí.
      const mio = estado.dueno === 'jugador' ? quien.impulso : null;
      let crece = mio !== null;
      zonas.push({
        estado,
        paso: (mundo) => {
          if (crece) {
            // Como en el servidor: el paso en que termina el impulso todavía alarga.
            estado.largo = Math.max(estado.largo, punto(resta(quien.estado.pos, estado.pos), frente(estado.yaw)));
            crece = quien.impulso === mio && Math.abs(Math.sin(Math.atan2(mio!.x, mio!.z) - estado.yaw)) <= 0.1;
          }
          pisarHielo(mundo, estado);
        },
      });
    } else if (estado.hechizo === 'tornado' && estado.dueno !== 'jugador') {
      const hechizo = hechizoPorId('tornado')!;
      const { atraccion, alto, velocidadDentro, intervalo, pulsos } = hechizo.fijos;
      const dueno = vista.magos.find((x) => x.id === estado.dueno);
      const avance = dueno ? calcularStats(hechizo, dueno.equipo).velocidadProyectil! : hechizo.base.velocidadProyectil!;
      const lento = Math.min(velocidadDentro, avance);
      const otros = vista.magos.filter((x) => x.id !== estado.dueno && x.pv > 0);
      // La cuenta de golpes sigue aquí como en el servidor: al último suelta.
      let { golpes, siguiente } = privado.tornados?.find((x) => x.id === estado.id) ?? { golpes: 0, siguiente: 0 };
      zonas.push({
        estado,
        paso: (mundo, dt) => {
          const j = mundo.estado.jugador;
          // Avanza como en el servidor: frenado si lleva a alguien dentro.
          const dentro = (r: EstadoMago) => r.pos.y <= alto && lejania(r, estado.pos) <= estado.radio;
          const frenado = (golpes < pulsos && dentro(j)) || otros.some(dentro);
          estado.pos = suma(estado.pos, escala(frente(estado.yaw), (frenado ? lento : avance) * dt));
          if (golpes >= pulsos || !dentro(j)) return;
          tirar(mundo, estado.pos, j, atraccion, dt);
          if (mundo.estado.tiempo < siguiente) return;
          siguiente = mundo.estado.tiempo + intervalo - 1e-6;
          if (++golpes >= pulsos && mundo.empujes.get(j.id)?.arrastre) mundo.empujes.delete(j.id);
        },
      });
    }
  }
  return zonas;
}

function armar(vista: EstadoMundo, privado: MagoPrivado) {
  const jugador = structuredClone(vista.jugador);
  const quien = crearMago(jugador);
  quien.impulso = privado.impulso && { ...privado.impulso };
  quien.pausaMovimiento = privado.pausaMovimiento;
  quien.saltoExtra = privado.saltoExtra;
  const m: Mundo = {
    estado: {
      tiempo: vista.tiempo, jugador, munecos: [], proyectiles: [], monstruos: [], resultado: vista.resultado,
      // Los rivales solo estorban: siguen con la velocidad que traían en la foto.
      magos: structuredClone(vista.magos), estructuras: structuredClone(vista.estructuras), zonas: [],
    },
    arena: arenaPara(privado.personas), duelo: { destino: new WeakMap() },
    eventos: [], siguienteId: 1e9, proyectiles: [], zonas: [], magos: [quien], monstruos: [],
    multiplicadores: new Map(), estructuras: new Map(), empujes: new Map(), vertical: new Map(), marcas: new Map(),
    burbujas: new Map(), hielo: new Set(), patina: new Set(), semilla: 1, coliseo: true,
    fabricas: {} as Fabricas,
  };
  if (privado.empuje) m.empujes.set(jugador.id, { ...privado.empuje });
  if (privado.hielo) m.hielo.add(jugador.id);
  if (privado.patina) m.patina.add(jugador.id);
  m.zonas = zonasQueMueven(m, quien, vista, privado);
  m.estado.zonas = m.zonas.map((z) => z.estado);
  return { m, quien, paso: crearPaso(m) };
}

export function crearPrediccion(): Prediccion {
  let mundo: ReturnType<typeof armar> | null = null;
  return {
    reiniciar(vista: EstadoMundo, privado: MagoPrivado): void {
      mundo = armar(vista, privado);
    },
    paso(dt: number, entrada: Entrada): EstadoMago {
      if (!mundo) throw new Error('Predicción sin foto del servidor');
      const { m, quien, paso } = mundo;
      if (dt <= 0) return quien.estado;
      m.estado.tiempo += dt;
      const parado = m.estado.tiempo <= DUELO.cartel + 1e-9 || m.estado.resultado !== 'en-curso';
      paso.relojes(dt);
      paso.pasoEstructuras(dt);
      // Como en el servidor, el rival que anda contra mí es quien cede, no yo.
      for (const r of m.estado.magos) if (r.reaparece === 0) desplazar(m, r, r.vel.x * dt, r.vel.z * dt);
      paso.actuar(quien, dt, parado ? quieta(entrada) : entrada);
      paso.pasoEmpujes(dt);
      paso.seguir();
      m.hielo.clear();
      m.patina.clear();
      pasoZonas(m, dt);
      // Los disparos y los avisos los decide el servidor.
      m.eventos.length = 0;
      m.proyectiles = [];
      return quien.estado;
    },
  };
}
