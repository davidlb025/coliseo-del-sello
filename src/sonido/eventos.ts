import type { EstadoMundo, Evento, Vec3 } from '../contratos';
import { hechizoPorId } from '../datos/hechizos';
import type { Bucle, Clave } from './sintesis/banco';
import { claveMonstruo } from './sintesis/jefes';

export type Canal = 'efectos' | 'ambiente' | 'interfaz';
export interface Peticion {
  clave: Clave;
  grupo: string;
  canal: Canal;
  prioridad: number;
  nivel: number;
  intervalo: number;
  pos?: Vec3;
  alcance?: number;
  cantidad?: number;
  ritmo?: number;
  repeticiones?: number;
  rival?: boolean;
  avisoJefe?: boolean;
  inicio?: number;
}

export const MAX_VOCES = 24;
export const elementoDe = (id: string) => hechizoPorId(id)?.elemento ?? 'neutro';
export const esEgida = (id: string) => id.startsWith('egida-');

export function interfaz(clave: Clave, intervalo: number): Peticion {
  return { clave, grupo: clave, canal: 'interfaz', prioridad: 6, nivel: 0.53, intervalo };
}

function efecto(
  clave: Clave, prioridad: number, nivel: number, intervalo: number, pos?: Vec3, grupo: string = clave,
): Peticion {
  return { clave, grupo, canal: 'efectos', prioridad, nivel, intervalo, pos };
}

export function peticiones(estado: EstadoMundo, eventos: Evento[]): Peticion[] {
  const { jugador } = estado;
  const solicitudes = new Map<string, Peticion>();
  const golpes = new Set(eventos.filter(e => e.tipo === 'dano').map(e => e.hechizo));
  const bloqueos = new Set(eventos.filter(e => e.tipo === 'bloqueado').map(e => e.hechizo));
  const lanzamientos = new Set(eventos.filter(e => e.tipo === 'lanzar').map(e => e.hechizo));
  const rotura = eventos.some(e => e.tipo === 'escudoRoto' && e.objetivo === jugador.id);
  const magos = estado.magos ?? [];
  const monstruos = estado.monstruos ?? [];
  const rivales = new Set(magos.map(m => m.id));

  function egidaRival(id: string, pos: Vec3): boolean {
    let masCerca = jugador.escudo?.hechizo === id ? distancia(jugador.pos, pos) : Infinity;
    let rival = false;
    for (const mago of magos) {
      if (mago.escudo?.hechizo !== id) continue;
      const d = distancia(mago.pos, pos);
      if (d < masCerca) {
        masCerca = d;
        rival = true;
      }
    }
    return rival;
  }

  function pedir(p: Peticion): void {
    const previa = solicitudes.get(p.grupo);
    if (!previa) {
      solicitudes.set(p.grupo, p);
      return;
    }
    if (p.cantidad !== undefined) previa.cantidad = (previa.cantidad ?? 0) + p.cantidad;
    previa.nivel = Math.max(previa.nivel, p.nivel);
    if (p.pos && previa.pos) {
      const contar = (previa.repeticiones ?? 1) + 1;
      previa.pos = {
        x: previa.pos.x + (p.pos.x - previa.pos.x) / contar,
        y: previa.pos.y + (p.pos.y - previa.pos.y) / contar,
        z: previa.pos.z + (p.pos.z - previa.pos.z) / contar,
      };
      previa.repeticiones = contar;
    }
  }

  for (const evento of eventos) {
    switch (evento.tipo) {
      case 'lanzar': {
        const propio = evento.lanzador === jugador.id;
        const basico = elementoDe(evento.hechizo) === 'neutro';
        if (!propio && rivales.has(evento.lanzador)) {
          const familia = esEgida(evento.hechizo) ? 'egida' : elementoDe(evento.hechizo);
          pedir({ ...efecto(`lanzar:${evento.hechizo}`, 3, 0.39, 0.09, evento.pos, `rival:lanzar:${familia}`), rival: true });
          break;
        }
        const prioridad = propio ? (magos.length ? 6 : 5) : 3;
        pedir(efecto(`lanzar:${evento.hechizo}`, prioridad, basico ? 0.5 : propio ? 0.55 : 0.67,
          0.08, propio ? undefined : evento.pos, `lanzar:${evento.lanzador}:${evento.hechizo}`));
        break;
      }
      case 'dano': {
        const propio = evento.objetivo === jugador.id;
        const clave: Clave = propio ? 'herida' : `acierto:${evento.elemento}`;
        pedir({
          ...efecto(clave, propio ? 10 : 9, propio ? 0.98 : 1, propio ? 0.115 : 0.105,
            undefined, propio ? 'herida' : 'acierto'),
          cantidad: evento.cantidad,
        });
        break;
      }
      case 'impacto':
        if (!golpes.has(evento.hechizo) && !bloqueos.has(evento.hechizo)) {
          pedir(efecto(`impacto:${elementoDe(evento.hechizo)}`, 2, 0.56, 0.13, evento.pos, 'impacto'));
        }
        break;
      case 'bloqueado': {
        const egida = esEgida(evento.por);
        if (egida && egidaRival(evento.por, evento.pos)) {
          pedir({ ...efecto('egida', 3, 0.41, 0.11, evento.pos, 'rival:egida'), rival: true });
          break;
        }
        if (!egida || !rotura) pedir(efecto(egida ? 'egida' : `bloqueo:${elementoDe(evento.por)}`,
          egida ? 7 : 4, egida ? 0.72 : 0.62, 0.11, evento.pos, egida ? 'egida' : 'bloqueo'));
        break;
      }
      case 'estructuraRota':
        pedir(efecto('estructura-rota', 5, 0.73, 0.15, evento.pos));
        break;
      case 'muerte':
      case 'furia': {
        const monstruo = monstruos.find(m => m.id === evento.objetivo);
        const jefe = monstruo || magos.some(m => m.id === evento.objetivo && m.jefe);
        if (jefe) {
          const clave = monstruo ? claveMonstruo(monstruo.tipo, evento.tipo) : `archimago:${evento.tipo}` as const;
          pedir({ ...efecto(clave, 11, evento.tipo === 'furia' ? 1.12 : 1.2, 0.1, evento.pos,
            `${clave}:${evento.objetivo}`), alcance: 31,
            ritmo: evento.tipo === 'furia' ? (evento.furia === 2 ? 1.07 : 1) : 1 });
        } else if (evento.tipo === 'muerte') {
          pedir(efecto('muerte', 8, 0.86, 0.23, evento.objetivo === jugador.id ? undefined : evento.pos));
        }
        break;
      }
      case 'reaparece':
        pedir(efecto(evento.tipo, 7, 0.86, 0.23,
          evento.objetivo === jugador.id ? undefined : evento.pos));
        break;
      case 'escudoRoto': {
        if (rivales.has(evento.objetivo)) {
          pedir({ ...efecto('egida-rota', 4, 0.45, 0.16, evento.pos, 'rival:egida-rota'), rival: true });
        } else {
          pedir(efecto('egida-rota', 8, 0.85, 0.16, evento.objetivo === jugador.id ? undefined : evento.pos));
        }
        break;
      }
      case 'accion': {
        if (evento.fase !== 'activa' || evento.accion === 'aturdido') break;
        const m = monstruos.find(m => m.id === evento.monstruo);
        if (!m || m.pv <= 0 || m.reaparece || evento.accion === 'aliento' || evento.accion === 'vuelo') break;
        const clave = claveMonstruo(m.tipo, evento.accion);
        pedir({ ...efecto(clave, 8, 0.95, 0.09, evento.pos, `${clave}:${m.id}`), alcance: 23 });
        break;
      }
      case 'rayo':
        // El lanzamiento ya contiene la descarga. El evento aislado también tiene cobertura.
        if (!lanzamientos.has(evento.hechizo)) pedir(efecto('rayo', 5, 0.67, 0.12, evento.desde));
        break;
      case 'inventario':
        pedir(interfaz('ui:inventario', 0.09));
        break;
      case 'fallo':
        pedir(evento.motivo === 'recarga' ? efecto('recarga', 1, 0.39, 0.85) : interfaz('ui:error', 0.23));
        break;
    }
  }

  return [...solicitudes.values()].map(p => {
    if (p.cantidad === undefined) return p;
    if (p.cantidad <= 3 && p.clave === 'herida') return { ...p, clave: 'pulso', prioridad: 7, nivel: 0.76 };
    return { ...p, nivel: p.nivel * Math.min(1.13, 0.77 + p.cantidad / 100) };
  });
}

const distancia = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const aviso = (pos: Vec3, id: number): Peticion => ({
  ...efecto('peligro', 8, 0.9, 0.17, pos, `peligro:${id}`), alcance: 23,
});

export const carga = (hechizo: string, duracion: number): Peticion => ({
  ...efecto(hechizo === 'rayo-de-tormenta' ? 'carga-rayo' : 'carga-lanza', 6, 0.6, 0.06),
  ritmo: (hechizo === 'rayo-de-tormenta' ? 0.48 : 0.69) / duracion,
});

const zonas: ReadonlyMap<string, Bucle> = new Map([
  ['anillo-de-brasas', 'llamas'], ['carrera-de-ascuas', 'llamas'], ['semilla-volcanica', 'llamas'],
  ['corriente-de-retorno', 'agua'], ['ola-rasante', 'agua'], ['surtidor', 'agua'],
  ['remolino-de-arrastre', 'remolino'], ['deslizamiento-de-marea', 'agua'], ['tornado', 'tornado'],
]);
const estructuras: ReadonlyMap<string, Bucle> = new Map([
  ['cortina-ignea', 'llamas'], ['cupula-de-agua', 'agua'], ['espejo-de-marea', 'agua'],
  ['pantalla-de-viento', 'viento'],
]);
const proyectiles: ReadonlyMap<string, Bucle> = new Map([
  ['penasco-rodante', 'rodar'], ['bumeran-de-viento', 'girar'], ['fuego-fatuo', 'llamas'],
]);

export interface Ambiente {
  id: string;
  tipo: Bucle;
  pos?: Vec3;
  nivel: number;
}

export function ambientes(estado: EstadoMundo): Ambiente[] {
  const resultado: Ambiente[] = [];
  function anadir(
    prefijo: string, tabla: ReadonlyMap<string, Bucle>, entidad: { id: number; pos: Vec3; hechizo: string },
  ): void {
    const tipo = tabla.get(entidad.hechizo);
    if (tipo) resultado.push({ id: `${prefijo}:${entidad.id}`, tipo, pos: entidad.pos, nivel: 0.19 });
  }
  for (const z of estado.zonas) if (z.fase === 'activa') anadir('zona', zonas, z);
  for (const e of estado.estructuras) anadir('estructura', estructuras, e);
  for (const p of estado.proyectiles) anadir('proyectil', proyectiles, p);
  return resultado;
}
