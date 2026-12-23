// Estado dibujado entre el paso anterior y el actual de la simulación. No modifica la simulación.
import type { EstadoMundo, Vec3 } from '../contratos';

/** Un desplazamiento mayor en un solo paso es un salto (reaparición, recolocación): no se interpola. */
const SALTO = 1;

/** Lo que va pegado al mago: se coloca respecto a donde se dibuja él, también el primer fotograma. */
export const PEGADOS = new Set(['cupula-de-agua', 'contraviento', 'vacio-de-impacto']);

interface Actor { x: number; y: number; z: number; yaw: number; caido: boolean }

const entre = (a: number, b: number, t: number) => a + (b - a) * t;
const entreAngulos = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export function crearInterpolador() {
  const actores = new Map<string, Actor>();
  const proyectiles = new Map<number, Vec3>();
  const zonas = new Map<number, { restante: number; pos: Vec3 }>();
  const estructuras = new Map<number, { edad: number; pos: Vec3 }>();
  let hayAnterior = false;

  const guardarActor = (id: string, pos: Vec3, yaw: number, reaparece: number) =>
    actores.set(id, { x: pos.x, y: pos.y, z: pos.z, yaw, caido: reaparece > 0 });

  function posicion(id: string, pos: Vec3, reaparece: number, alfa: number): Vec3 {
    const a = actores.get(id);
    if (!a || (a.caido && reaparece <= 0)) return pos;
    if (Math.hypot(pos.x - a.x, pos.y - a.y, pos.z - a.z) > SALTO) return pos;
    return { x: entre(a.x, pos.x, alfa), y: entre(a.y, pos.y, alfa), z: entre(a.z, pos.z, alfa) };
  }

  /** Posición dibujada de una zona o estructura; `visto` es el mago ya interpolado. */
  function colocar(
    cosa: { hechizo: string; dueno: string; pos: Vec3 }, antes: Vec3 | undefined,
    j: EstadoMundo['jugador'], visto: Vec3, alfa: number,
  ): Vec3 {
    // `j` es el dueño si es un mago (lo pegado le sigue) y `visto`, dónde se dibuja.
    const p = cosa.pos;
    if (cosa.dueno === j.id && PEGADOS.has(cosa.hechizo)) {
      return { x: visto.x + (p.x - j.pos.x), y: visto.y + (p.y - j.pos.y), z: visto.z + (p.z - j.pos.z) };
    }
    if (!antes || Math.hypot(p.x - antes.x, p.y - antes.y, p.z - antes.z) > SALTO) return p;
    return { x: entre(antes.x, p.x, alfa), y: entre(antes.y, p.y, alfa), z: entre(antes.z, p.z, alfa) };
  }

  return {
    /** Llamar justo antes de cada `sim.paso`. */
    guardar(estado: EstadoMundo): void {
      hayAnterior = true;
      actores.clear();
      proyectiles.clear();
      zonas.clear();
      estructuras.clear();
      const j = estado.jugador;
      guardarActor(j.id, j.pos, j.yaw, j.reaparece);
      for (const m of estado.munecos) guardarActor(m.id, m.pos, m.yaw, m.reaparece);
      for (const m of estado.magos) guardarActor(m.id, m.pos, m.yaw, m.reaparece);
      for (const m of estado.monstruos) guardarActor(m.id, m.pos, m.yaw, m.reaparece);
      for (const p of estado.proyectiles) proyectiles.set(p.id, { ...p.pos });
      for (const z of estado.zonas) zonas.set(z.id, { restante: z.restante, pos: { ...z.pos } });
      for (const e of estado.estructuras) estructuras.set(e.id, { edad: e.edad, pos: { ...e.pos } });
    },

    /**
     * `alfa` es el sobrante del acumulador en pasos (0..1). `giro`, si se pasa, es el del ratón
     * en este fotograma: se aplica sin esperar a la simulación mientras el jugador está en pie.
     */
    ver(estado: EstadoMundo, alfa: number, paso: number, giro?: { yaw: number; pitch: number }): EstadoMundo {
      const t = Math.min(1, Math.max(0, alfa));
      const j = estado.jugador;
      const vivo = j.reaparece <= 0;
      const visto = hayAnterior ? posicion(j.id, j.pos, j.reaparece, t) : j.pos;
      /** Magos enemigos, muñecos y monstruos: posición y giro. */
      const otro = <T extends { id: string; pos: Vec3; yaw: number; reaparece: number }>(m: T): T => {
        const a = actores.get(m.id);
        return { ...m, pos: posicion(m.id, m.pos, m.reaparece, t), yaw: a ? entreAngulos(a.yaw, m.yaw, t) : m.yaw };
      };
      const magos = !hayAnterior ? estado.magos : estado.magos.map(otro);
      const dueno = (id: string) => {
        const i = estado.magos.findIndex((m) => m.id === id);
        return i < 0 ? { j, visto } : { j: estado.magos[i], visto: magos[i].pos };
      };
      return {
        ...estado,
        magos,
        monstruos: !hayAnterior ? estado.monstruos : estado.monstruos.map(otro),
        jugador: {
          ...j,
          pos: visto,
          yaw: giro && vivo ? giro.yaw : j.yaw,
          pitch: giro && vivo ? giro.pitch : j.pitch,
        },
        munecos: !hayAnterior ? estado.munecos : estado.munecos.map(otro),
        proyectiles: !hayAnterior ? estado.proyectiles : estado.proyectiles.map((p) => {
          // uno recién nacido aún no tiene anterior: se deduce de su velocidad (vuela en recto)
          const a = proyectiles.get(p.id) ?? {
            x: p.pos.x - p.vel.x * paso, y: p.pos.y - p.vel.y * paso, z: p.pos.z - p.vel.z * paso,
          };
          return { ...p, pos: { x: entre(a.x, p.pos.x, t), y: entre(a.y, p.pos.y, t), z: entre(a.z, p.pos.z, t) } };
        }),
        zonas: !hayAnterior ? estado.zonas : estado.zonas.map((z) => {
          const a = zonas.get(z.id);
          const d = dueno(z.dueno);
          return { ...z, pos: colocar(z, a?.pos, d.j, d.visto, t), restante: entre(a?.restante ?? Math.min(z.total, z.restante + paso), z.restante, t) };
        }),
        estructuras: !hayAnterior ? estado.estructuras : estado.estructuras.map((e) => {
          const a = estructuras.get(e.id);
          const d = dueno(e.dueno);
          return { ...e, pos: colocar(e, a?.pos, d.j, d.visto, t), edad: entre(a?.edad ?? Math.max(0, e.edad - paso), e.edad, t) };
        }),
      };
    },
  };
}
