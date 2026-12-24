import type { EstadoMundo, EstadoZona, Evento, Vec3 } from '../contratos';
import { hechizoPorId } from '../datos/hechizos';
import type { Clave } from './sintesis/banco';
import { claveDe, CONJUROS, tiene } from './sintesis/conjuros';
import { claveMonstruo, type MagoJefe } from './sintesis/jefes';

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
  /** Suena por delante de la mezcla y la aparta un instante. */
  delante?: boolean;
  inicio?: number;
}

/** Dañan sin emitir «impacto»: el suyo suena donde golpean. */
const IMPACTO_AL_DANAR = new Set(['ola-rasante', 'ola-de-la-archimaga', 'tornado', 'tornado-de-tormenta', 'anillo-de-brasas', 'carrera-de-ascuas', 'vendaval']);

export const MAX_VOCES = 24;
export const elementoDe = (id: string) => hechizoPorId(id)?.elemento ?? 'neutro';
export const esEgida = (id: string) => id.startsWith('egida-');
/** Así llama el servidor a los otros magos. */
export const esOnline = (id: string) => id.startsWith('rival-');
export const magoJefe = (nombre: string): MagoJefe => nombre.startsWith('Archimaga') ? 'archimaga' : 'archimago';

/** Lo que suena si el propio todavía no está hecho. */
export function respaldo(clave: Clave): Clave | undefined {
  const [momento, id, resto] = clave.split(':');
  if (momento === 'lanzar' || momento === 'tiro') return `base:${elementoDe(id)}`;
  if (momento === 'impacto' || momento === 'brota') return `impacto:${elementoDe(id)}`;
  if (momento === 'para') return `bloqueo:${elementoDe(id)}`;
  if (momento === 'rompe') return 'estructura-rota';
  if (momento === 'monstruo') return resto.startsWith('aviso-') ? 'peligro' : resto === 'paso' ? undefined : 'estructura-rota';
  if (momento === 'archimago' || momento === 'archimaga') return 'muerte';
}

/** Los botones apenas se notan: 14 dB por debajo del resto de la interfaz. En combate, 8. */
const BOTON = 0.2;
const EN_COMBATE = 0.4;
const FLOJOS: Partial<Record<Clave, number>> = {
  'ui:aceptar': BOTON, 'ui:volver': BOTON, 'ui:equipar': BOTON, 'ui:error': BOTON, 'ui:mejora': BOTON, 'ui:devolver': BOTON, 'ui:listo': BOTON,
  'ui:inventario': EN_COMBATE,
};

export function interfaz(clave: Clave, intervalo: number): Peticion {
  const p = { clave, grupo: clave, prioridad: 6, intervalo };
  // La cuenta atrás es del combate: va con los efectos y con el eco del Coliseo.
  return /^ui:(cuenta-|empieza)/.test(clave) ? { ...p, canal: 'efectos', prioridad: 8, nivel: 0.62 } : { ...p, canal: 'interfaz', nivel: 0.53 * (FLOJOS[clave] ?? 1) };
}

function efecto(
  clave: Clave, prioridad: number, nivel: number, intervalo: number, pos?: Vec3, grupo: string = clave,
): Peticion {
  return { clave, grupo, canal: 'efectos', prioridad, nivel, intervalo, pos };
}

/** El impacto propio de un hechizo, donde cae. Suena también si acierta: el aviso de acierto va aparte. */
export function impactoPropio(hechizo: string, pos: Vec3): Peticion {
  return { ...efecto(`impacto:${hechizo}`, 4, 0.62, 0.05, pos), alcance: 14 };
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
        if (evento.lanzador.startsWith('golem-')) {
          pedir(efecto(`tiro:${evento.hechizo}`, 3, 0.55, 0.08, evento.pos, `tiro:${evento.lanzador}`));
          break;
        }
        const propio = evento.lanzador === jugador.id;
        const basico = elementoDe(evento.hechizo) === 'neutro';
        if (!propio && rivales.has(evento.lanzador)) {
          pedir({ ...efecto(`lanzar:${evento.hechizo}`, 3, 0.39, 0.09, evento.pos, `rival:lanzar:${evento.hechizo}`), rival: true });
          break;
        }
        const prioridad = propio ? (magos.length ? 6 : 5) : 3;
        pedir(efecto(`lanzar:${evento.hechizo}`, prioridad, basico ? 0.5 : propio ? 0.55 : 0.67,
          0.08, propio ? undefined : evento.pos, `lanzar:${evento.lanzador}:${evento.hechizo}`));
        break;
      }
      case 'dano': {
        const propio = evento.objetivo === jugador.id;
        // En el Online también se ven los golpes entre rivales: esos no son aciertos tuyos.
        if (propio || !evento.autor || evento.autor === jugador.id || !rivales.has(evento.autor)) {
          pedir({
            ...efecto(propio ? 'herida' : `acierto:${evento.elemento}`, propio ? 10 : 9, propio ? 0.98 : 1, propio ? 0.115 : 0.105,
              undefined, propio ? 'herida' : 'acierto'),
            cantidad: evento.cantidad, delante: true,
          });
        }
        if (IMPACTO_AL_DANAR.has(evento.hechizo)) pedir(impactoPropio(evento.hechizo, evento.pos));
        break;
      }
      case 'impacto':
        if (tiene('impacto', evento.hechizo)) {
          if (!bloqueos.has(evento.hechizo)) pedir(impactoPropio(evento.hechizo, evento.pos));
        } else if (!golpes.has(evento.hechizo) && !bloqueos.has(evento.hechizo)) {
          pedir(efecto(`impacto:${elementoDe(evento.hechizo)}`, 2, 0.56, 0.13, evento.pos, 'impacto'));
        }
        break;
      case 'bloqueado': {
        const egida = esEgida(evento.por);
        if (egida && egidaRival(evento.por, evento.pos)) {
          pedir({ ...efecto(`para:${evento.por}`, 3, 0.41, 0.11, evento.pos, 'rival:egida'), rival: true });
          break;
        }
        const clave = claveDe('para', evento.por) ?? `bloqueo:${elementoDe(evento.por)}` as const;
        if (!egida || !rotura) pedir(efecto(clave, egida ? 7 : 4, egida ? 0.72 : 0.62, 0.11, evento.pos, egida ? 'egida' : clave));
        break;
      }
      case 'estructuraRota':
        pedir(efecto(claveDe('rompe', evento.hechizo) ?? 'estructura-rota', 5, 0.73, 0.15, evento.pos));
        break;
      case 'muerte':
      case 'furia': {
        const monstruo = monstruos.find(m => m.id === evento.objetivo);
        const mago = magos.find(m => m.id === evento.objetivo && m.jefe);
        if (monstruo || mago) {
          const clave = monstruo ? claveMonstruo(monstruo.tipo, evento.tipo) : `${magoJefe(mago!.nombre)}:${evento.tipo}` as const;
          pedir({ ...efecto(clave, 11, evento.tipo === 'furia' ? 1.12 : 1.2, 0.1, evento.pos,
            `${clave}:${evento.objetivo}`), alcance: 31,
            ritmo: evento.tipo === 'furia' ? (evento.furia === 2 ? 1.07 : 1) : 1 });
        } else if (evento.tipo === 'muerte') {
          const propia = evento.objetivo === jugador.id;
          pedir(efecto(propia ? 'derribado' : 'muerte', propia ? 9 : 8, 0.86, 0.23, propia ? undefined : evento.pos));
        }
        // Las gradas solo saltan con los combatientes, no con los muñecos de Práctica.
        if (evento.tipo === 'muerte' && (monstruo || rivales.has(evento.objetivo) || (evento.objetivo === jugador.id && rivales.size + monstruos.length))) {
          pedir({ clave: evento.objetivo === jugador.id ? 'publico:lamento' : 'publico:vitor', grupo: 'gradas', canal: 'ambiente', prioridad: 2, nivel: 0.62, intervalo: 2 });
        }
        break;
      }
      case 'reaparece':
        pedir(efecto(evento.tipo, 7, 0.86, 0.23,
          evento.objetivo === jugador.id ? undefined : evento.pos));
        break;
      case 'escudoRoto': {
        if (rivales.has(evento.objetivo)) {
          pedir({ ...efecto(`rompe:${evento.hechizo}`, 4, 0.45, 0.16, evento.pos, 'rival:egida-rota'), rival: true });
        } else {
          pedir(efecto(`rompe:${evento.hechizo}`, 8, 0.85, 0.16, evento.objetivo === jugador.id ? undefined : evento.pos));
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
        if (tiene('impacto', evento.hechizo)) {
          if (!bloqueos.has(evento.hechizo)) pedir(impactoPropio(evento.hechizo, evento.hasta));
          break;
        }
        // El lanzamiento ya contiene la descarga. El evento aislado también tiene cobertura.
        if (!lanzamientos.has(evento.hechizo)) pedir(efecto(`base:${elementoDe(evento.hechizo)}`, 5, 0.67, 0.12, evento.desde));
        break;
      case 'inventario':
        pedir(interfaz('ui:inventario', 0.09));
        break;
      case 'fallo':
        pedir(evento.motivo === 'recarga' ? efecto('recarga', 1, 0.39 * EN_COMBATE, 0.85) : interfaz('ui:error', 0.23));
        break;
      case 'fin':
        // El Coliseo pone su propia música; el Online no avisa por otro lado.
        if (magos.some(m => esOnline(m.id))) pedir({ ...interfaz(evento.resultado === 'victoria' ? 'ui:victoria' : 'ui:caida', 1), prioridad: 11 });
        break;
    }
  }

  return [...solicitudes.values()].map(p => {
    if (p.cantidad === undefined) return p;
    if (p.cantidad <= 3 && p.clave === 'herida') return { ...p, clave: 'pulso', prioridad: 7, nivel: 0.76, delante: false };
    // Quemaduras y roces: que se sepa, sin tapar el siguiente golpe de verdad.
    if (p.cantidad <= 3) return { ...p, prioridad: 6, nivel: 0.42, delante: false };
    return { ...p, nivel: p.nivel * Math.min(1.13, 0.77 + p.cantidad / 100) };
  });
}

const distancia = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const aviso = (pos: Vec3, id: number): Peticion => ({
  ...efecto('peligro', 8, 0.9, 0.17, pos, `peligro:${id}`), alcance: 23,
});

/** La carga de un hechizo, ajustada a lo que tarda. */
export function carga(hechizo: string, duracion: number): Peticion | undefined {
  const propia = CONJUROS.get(hechizo)?.carga;
  return propia && { ...efecto(`carga:${hechizo}`, 6, 0.6, 0), ritmo: propia.largo / duracion };
}

export interface Ambiente {
  id: string;
  hechizo?: string;
  clave: `bucle:${string}`;
  pos?: Vec3;
  nivel: number;
  ritmo?: number;
}

const RASTROS = new Set(['deslizamiento-de-marea', 'carrera-de-ascuas']);

export function ambientes(estado: EstadoMundo): Ambiente[] {
  const resultado: Ambiente[] = [];
  function anadir(id: string, { hechizo, pos, radio = 0.4 }: { pos: Vec3; hechizo: string; radio?: number }): void {
    if (!tiene('bucle', hechizo)) return;
    // El peñasco crece al rodar: más grave, más lento y más fuerte.
    const crece = hechizo === 'penasco-rodante' ? Math.min(1, Math.max(0, (radio - 0.4) / 0.6)) : undefined;
    resultado.push({ id, hechizo, clave: `bucle:${hechizo}`, pos, nivel: crece === undefined ? 0.6 : 0.5 + 0.3 * crece,
      ritmo: crece === undefined ? undefined : 1.18 - 0.38 * crece });
  }
  // Una carrera o un deslizamiento dejan muchos trozos de rastro: suena uno por mago, el último.
  const rastros = new Map<string, EstadoZona>();
  for (const z of estado.zonas) {
    if (z.fase !== 'activa') continue;
    if (RASTROS.has(z.hechizo)) rastros.set(`rastro:${z.dueno}:${z.hechizo}`, z);
    else anadir(`zona:${z.id}`, z);
  }
  for (const [id, z] of rastros) anadir(id, z);
  for (const e of estado.estructuras) anadir(`estructura:${e.id}`, e);
  for (const p of estado.proyectiles) anadir(`proyectil:${p.id}`, p);
  return resultado;
}
