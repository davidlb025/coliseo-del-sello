// Una ronda de Jugar online: de 2 a 4 magos, todos contra todos (docs/plan/ONLINE.md §1 y §4).
import type {
  Duelo, Entrada, Equipo, EstadoMago, EstadoMundo, Evento, Lado, MagoPrivado, Plazas,
} from '../contratos';
import { arenaPara } from '../datos/arena';
import { curarEscudo } from './basicos';
import type { Fabricas } from './enemigos';
import { crearMago, romperEstructura, type Mago, type Mundo } from './mundo';
import { crearJugador, crearPaso, quieta } from './paso';
import { pasoProyectiles } from './proyectiles';
import { pasoZonas } from './zonas';

export const DUELO = {
  /** Segundos de cartel al empezar la ronda, sin actuar. */
  cartel: 3,
  /** Lo que dura como mucho la ronda, sin contar el cartel. */
  limite: { 2: 120, 3: 150, 4: 180 } as Record<Plazas, number>,
  /** Rondas para ganar el combate, y como mucho. */
  victorias: 2,
  rondas: 5,
  /** Pasos que dura lo que se puede recuperar tras esperar una entrada: medio segundo. */
  caducaAlcance: 30,
};

/** `reaparece` de un caído en las vistas: Infinity no sobrevive a la red. */
const CAIDO = 1e9;

const idDe = (lado: number): string => `lado-${lado}`;

/**
 * `ronda` rota las apariciones. `primero` es quién actúa antes en el primer paso; después rota en
 * cada paso.
 */
export function crearDuelo(
  equipos: Equipo[], nombres: string[], semilla: number, ronda = 0, primero = semilla,
): Duelo {
  const cuantos = equipos.length as Plazas;
  if (cuantos < 2 || cuantos > 4) throw new Error('Un duelo es de 2 a 4 magos');
  const arena = arenaPara(cuantos);
  const lados = equipos.map((_, i) => i as Lado);
  const magos: Mago[] = lados.map((lado) => {
    const equipo = structuredClone(equipos[lado]);
    delete equipo.mejoras;
    const estado = crearJugador(equipo, arena.apariciones[(lado + ronda) % cuantos]);
    estado.id = idDe(lado);
    estado.nombre = nombres[lado] ?? '';
    return crearMago(estado);
  });
  const destino = new WeakMap<Evento, string>();
  const m: Mundo = {
    estado: {
      tiempo: 0, jugador: magos[0].estado, munecos: [], proyectiles: [], estructuras: [], zonas: [],
      magos: magos.slice(1).map((q) => q.estado), monstruos: [], resultado: 'en-curso',
    },
    arena, duelo: { destino },
    eventos: [], siguienteId: 1, proyectiles: [], zonas: [], magos: [...magos], monstruos: [],
    multiplicadores: new Map(), estructuras: new Map(), empujes: new Map(), vertical: new Map(), marcas: new Map(),
    burbujas: new Map(), hielo: new Set(), patina: new Set(), semilla,
    coliseo: true,
    fabricas: {} as Fabricas, // nadie entra a mitad de duelo
  };
  const paso = crearPaso(m);
  const retirados = new Set<Lado>();
  /** Avisos que no son del mundo ('fin'), por lado. */
  const sueltos: Evento[][] = lados.map(() => []);
  let resultado: Duelo['resultado'] = 'en-curso';
  /** Por lado, en qué pasos esperó sin recuperarlo todavía. */
  const esperas: number[][] = lados.map(() => []);
  let pasos = 0;

  function alcance(lado: Lado): number {
    const lista = esperas[lado] ?? [];
    while (lista.length && lista[0] < pasos + 1 - DUELO.caducaAlcance) lista.shift();
    return lista.length;
  }

  /**
   * Con dos entradas, una actúa (la que lanza, si alguna lo hace) y la otra solo mueve, en su orden: así
   * el movimiento es el que predijo su dueño.
   */
  function jugar(quien: Mago, lado: Lado, dt: number, recibido: Entrada | Entrada[], parado: boolean): void {
    let lista = [recibido].flat().slice(0, 2);
    if (parado) lista = [quieta(lista[lista.length - 1])];
    else if (lista.length > 1) {
      if (alcance(lado)) esperas[lado].shift();
      else lista = lista.slice(0, 1);
    }
    const lanza = lista.findIndex((e) => e.lanzar !== null || e.basico === 'escudo');
    const principal = lanza < 0 ? lista.length - 1 : lanza;
    lista.forEach((e, i) => {
      if (i !== principal) return paso.soloMover(quien, dt, e);
      paso.actuar(quien, dt, lista.length > 1 ? { ...e, basico: e.basico ?? lista[1 - i].basico } : e);
    });
  }
  let turno = ((primero % cuantos) + cuantos) % cuantos;

  /** Pone a `turno` el primero en todo lo que recorre magos, para que ninguno tenga ventaja. */
  function ordenar(): void {
    m.magos = lados.map((_, i) => magos[(turno + i) % cuantos]);
    m.estado.jugador = m.magos[0].estado;
    m.estado.magos = m.magos.slice(1).map((q) => q.estado);
    turno = (turno + 1) % cuantos;
  }

  /** Los que han llegado a 0 PV en este paso caen ahora, todos a la vez. */
  function caer(): void {
    for (const quien of magos) {
      const j = quien.estado;
      if (j.pv > 0 || j.reaparece > 0) continue;
      j.reaparece = Infinity;
      paso.soltarTodo(quien);
    }
  }

  function juzgar(): void {
    if (resultado !== 'en-curso') return;
    const vivos = lados.filter((l) => magos[l].estado.pv > 0);
    if (vivos.length > 1) {
      if (m.estado.tiempo < DUELO.cartel + DUELO.limite[cuantos] - 1e-6) return;
      const tope = Math.max(...vivos.map((l) => magos[l].estado.pv));
      const mejores = vivos.filter((l) => magos[l].estado.pv >= tope - 1e-6);
      resultado = mejores.length === 1 ? mejores[0] : 'empate';
    } else {
      resultado = vivos.length === 1 ? vivos[0] : 'empate';
    }
    m.estado.resultado = 'victoria'; // basta con que no sea 'en-curso': ya no hay daño
    for (const l of lados) sueltos[l].push({ tipo: 'fin', resultado: resultado === l ? 'victoria' : 'derrota' });
  }

  /** Cómo se llama cada uno visto desde `lado`. */
  const visto = (lado: Lado) => (id: string): string => {
    if (!id.startsWith('lado-')) return id;
    const otro = Number(id.slice(5));
    return otro === lado ? 'jugador' : `rival-${otro}`;
  };

  function traducir(evento: Evento, t: (id: string) => string): Evento {
    const e = { ...evento } as Evento & { lanzador?: string; objetivo?: string; autor?: string };
    if (e.lanzador !== undefined) e.lanzador = t(e.lanzador);
    if (e.objetivo !== undefined) e.objetivo = t(e.objetivo);
    if (e.autor !== undefined) e.autor = t(e.autor);
    return e;
  }

  function mago(lado: Lado, para: Lado): EstadoMago {
    const j = structuredClone(magos[lado].estado);
    j.id = visto(para)(j.id);
    if (j.reaparece > 0) j.reaparece = CAIDO;
    if (lado !== para) {
      // Lo que un rival no debe saber.
      const vacio = (): [null, null, null, null] => [null, null, null, null];
      j.equipo.inventarios = [vacio(), vacio(), vacio()];
      j.inventarioActivo = 0;
      j.recargas = {};
    }
    return j;
  }

  return {
    arena,
    get tiempo() { return m.estado.tiempo; },
    get resultado() { return resultado; },

    paso(dt: number, entradas: (Entrada | Entrada[] | null)[]): void {
      if (dt <= 0) return;
      ordenar();
      m.estado.tiempo += dt;
      const parado = m.estado.tiempo <= DUELO.cartel + 1e-9 || resultado !== 'en-curso';
      paso.relojes(dt);
      for (const quien of m.magos) curarEscudo(m, quien, dt);
      paso.pasoEstructuras(dt);
      pasos++;
      for (const quien of m.magos) {
        const lado = magos.indexOf(quien) as Lado;
        const entrada = entradas[lado];
        if (entrada && !(Array.isArray(entrada) && !entrada.length)) jugar(quien, lado, dt, entrada, parado);
        else {
          if (!parado && quien.estado.reaparece === 0) esperas[lado].push(pasos);
          paso.sinMando(quien, dt);
        }
      }
      paso.pasoEmpujes(dt);
      paso.seguir();
      pasoProyectiles(m, dt);
      m.hielo.clear();
      m.patina.clear();
      pasoZonas(m, dt);
      caer();
      juzgar();
    },

    alcance,

    retirar(lado: Lado): void {
      if (retirados.has(lado) || !magos[lado]) return;
      retirados.add(lado);
      const quien = magos[lado];
      const j = quien.estado;
      if (j.reaparece === 0) {
        j.pv = 0;
        j.reaparece = Infinity;
        m.eventos.push({ tipo: 'muerte', objetivo: j.id, pos: { ...j.pos } });
      }
      paso.soltarTodo(quien);
      // Lo suyo desaparece: estructuras, zonas, disparos y lo que dejó puesto en otros.
      for (const e of [...m.estado.estructuras]) if (e.dueno === j.id) romperEstructura(m, e);
      m.zonas = m.zonas.filter((z) => z.estado.dueno !== j.id);
      m.estado.zonas = m.zonas.map((z) => z.estado);
      m.proyectiles = m.proyectiles.filter((p) => p.estado.dueno !== j.id);
      m.estado.proyectiles = m.proyectiles.map((p) => p.estado);
      for (const q of magos) {
        const id = q.estado.id;
        if (m.marcas.get(id)?.de === j.id) {
          m.marcas.delete(id);
          q.estado.estados.marcado = 0;
        }
        if (m.burbujas.get(id) === j.id) {
          m.burbujas.delete(id);
          q.estado.estados.atrapado = 0;
        }
      }
      juzgar();
    },

    vista(lado: Lado): EstadoMundo {
      const t = visto(lado);
      const conDueno = <T extends { dueno: string }>(lista: T[]): T[] =>
        lista.map((x) => ({ ...structuredClone(x), dueno: t(x.dueno) }));
      return {
        tiempo: m.estado.tiempo,
        jugador: mago(lado, lado),
        magos: lados.filter((l) => l !== lado).map((l) => mago(l, lado)),
        munecos: [], monstruos: [],
        proyectiles: conDueno(m.estado.proyectiles),
        estructuras: conDueno(m.estado.estructuras),
        zonas: conDueno(m.estado.zonas),
        resultado: resultado === 'en-curso' ? 'en-curso' : resultado === lado ? 'victoria' : 'derrota',
      };
    },

    drenarEventos(): Evento[][] {
      const comunes = m.eventos.splice(0);
      return lados.map((lado) => {
        const t = visto(lado);
        return [
          ...comunes.filter((e) => (destino.get(e) ?? idDe(lado)) === idDe(lado)).map((e) => traducir(e, t)),
          ...sueltos[lado].splice(0),
        ];
      });
    },

    privado(lado: Lado): MagoPrivado {
      const quien = magos[lado];
      const empuje = m.empujes.get(quien.estado.id);
      return {
        personas: cuantos,
        impulso: quien.impulso && { ...quien.impulso },
        empuje: empuje ? { ...empuje } : null,
        pausaMovimiento: quien.pausaMovimiento,
        saltoExtra: quien.saltoExtra,
        hielo: m.hielo.has(quien.estado.id),
        patina: m.patina.has(quien.estado.id),
        tornados: m.zonas.flatMap((z) => {
          const g = z.golpes?.(quien.estado.id);
          return g ? [{ id: z.estado.id, ...g }] : [];
        }),
      };
    },
  };
}

/**
 * Marcador del combate: quién lo gana con estas rondas, o null si toca otra. `presentes` son los que no
 * se han ido.
 */
export function ganadorDelCombate(resultados: Duelo['resultado'][], presentes: Lado[]): Lado | 'empate' | null {
  if (presentes.length < 2) return presentes[0] ?? 'empate';
  const ganadas = presentes.map((l) => resultados.filter((r) => r === l).length);
  const tope = Math.max(...ganadas);
  const lideres = presentes.filter((_, i) => ganadas[i] === tope);
  if (tope >= DUELO.victorias) return lideres[0];
  if (resultados.length < DUELO.rondas) return null;
  return tope > 0 && lideres.length === 1 ? lideres[0] : 'empate';
}
