// Furias de los dos magos jefe. Las reglas detectan el cambio y llaman aquí.
import type { EstadoMago, Vec3 } from '../../contratos';
import { DIFICULTADES, SELLO_ROTO, equipoArchimago } from '../../datos/coliseo';
import { REGLAS, hechizoPorId } from '../../datos/hechizos';
import { anadirMago, type FichaMago, type GanchoJefe } from '../enemigos';
import { vec } from '../geometria';
import { azar, danar, empujar, mojar, ponerZona, type Mundo, type Zona } from '../mundo';
import { pulso } from '../zonas';

/** La copia va con la vida de la jefa y un nivel por debajo: así sigue al modo. */
const COPIA = 0.14;

const OLA = { aviso: 1.2, velocidad: 9, hueco: 4.5, cada: 10 };

/** Cruza la arena de punta a punta con un hueco por el que pasar. */
function ola(m: Mundo, jefa: EstadoMago): void {
  const j = m.estado.jugador;
  // Sale del extremo en el que está ella.
  const sentido = jefa.pos.x >= j.pos.x ? -1 : 1;
  const yaw = (sentido * Math.PI) / 2;
  const x = -sentido * m.arena.semiejeX;
  const largo = m.arena.semiejeX * 2;
  const total = largo / OLA.velocidad;
  // El hueco queda cerca del jugador, pero nunca encima: hay que moverse.
  const lado = j.pos.z > 3 ? -1 : j.pos.z < -3 ? 1 : azar(m) < 0.5 ? -1 : 1;
  const hueco = Math.max(-8, Math.min(8, j.pos.z + lado * (3 + azar(m) * 2)));
  const semi = m.arena.semiejeZ;
  let dado = false;
  for (const [desde, hasta] of [[-semi, hueco - OLA.hueco / 2], [hueco + OLA.hueco / 2, semi]]) {
    const z = (desde + hasta) / 2;
    const ancho = hasta - desde;
    const origen = vec(x, 0, z);
    let antes = 0;
    const zona: Zona = ponerZona(m, {
      hechizo: 'ola-de-la-archimaga', dueno: jefa.id, pos: origen, yaw, forma: 'linea', largo, ancho, fase: 'aviso',
      total: OLA.aviso,
    }, {
      paso(mundo) {
        if (zona.estado.fase !== 'activa') return;
        const frente = largo * (1 - zona.estado.restante / zona.estado.total);
        // Un solo pulso, cuando el frente llega al jugador: así las barreras se desgastan una vez.
        const avanceJugador = (j.pos.x - x) * sentido;
        if (dado || avanceJugador < antes - 0.5 || avanceJugador > frente) return;
        antes = frente;
        if (j.pos.y >= 1.6 || Math.abs(j.pos.z - z) >= ancho / 2) return;
        dado = true;
        const alcanza = (p: Vec3) => Math.abs(p.z - z) < ancho / 2 && Math.abs((p.x - x) * sentido - avanceJugador) < 0.6;
        // La cobertura se mira desde un poco antes del jugador, en la línea de la ola.
        const de = vec(j.pos.x - sentido * 2.5, 0, j.pos.z);
        pulso(mundo, { hechizo: 'ola-de-la-archimaga', dueno: jefa.id, proyectil: false }, de, 30,
          (a) => alcanza(a.pos), (r) => {
            danar(mundo, r, hechizoPorId('ola-de-la-archimaga')!.base.dano!, 'ola-de-la-archimaga', { de: jefa.id });
            mojar(r, 3);
            empujar(mundo, r, vec(sentido, 0, 0), 3);
          });
      },
      fin() {
        if (zona.estado.fase !== 'activa') Object.assign(zona.estado, { fase: 'activa', restante: total, total });
      },
    });
  }
}

function archimaga(ficha: FichaMago): GanchoJefe {
  let proxima = Infinity;
  return {
    furia(m, mago, n) {
      if (n === 1) {
        const copia: FichaMago = {
          ...ficha, jefe: undefined, nombre: 'Copia de agua', pv: Math.round(ficha.pv * COPIA),
          dificultad: {
            ...ficha.dificultad, ...DIFICULTADES[Math.max(1, ficha.dificultad.nivel - 1) as keyof typeof DIFICULTADES],
            espera: ficha.dificultad.espera,
          },
        };
        const lado = mago.pos.z > 0 ? -2.5 : 2.5;
        anadirMago(m, copia, vec(mago.pos.x, 0, mago.pos.z + lado));
      } else {
        proxima = 0;
      }
    },
    paso(m, mago, dt) {
      if ((proxima -= dt) > 0) return;
      proxima = OLA.cada;
      ola(m, mago);
    },
  };
}

/** Cada furia cambia de elementos, ropa y báculo; mientras cambia recibe el doble. */
function archimago(): GanchoJefe {
  let expuesto = 0;
  /** Segundos con el Sello resquebrajado. */
  let roto = 0;
  const factor = () => (expuesto > 0 ? 2 : 1) * (1 + roto / 3);
  /** Lo que ve el dibujo. */
  const anotar = (mago: EstadoMago) => {
    if (factor() > 1) mago.recibe = factor();
    else delete mago.recibe;
  };
  return {
    furia(_, mago, n) {
      mago.equipo = equipoArchimago(n, 0);
      mago.recargas = {};
      mago.inventarioActivo = 0;
      mago.preparando = null;
      mago.escudo = null;
      expuesto = 2;
      anotar(mago);
    },
    paso(m, mago, dt) {
      expuesto = Math.max(0, expuesto - dt);
      roto = Math.max(0, m.estado.tiempo - REGLAS.esperaCombate - SELLO_ROTO);
      anotar(mago);
    },
    // Si ni impacientándose acaba, con el Sello roto recibe cada 3 s otro tanto: ningún combate se eterniza.
    recibe: (cantidad) => cantidad * factor(),
  };
}

export function crearGanchoJefe(ficha: FichaMago): GanchoJefe | undefined {
  if (ficha.jefe === 'archimaga-de-las-mareas') return archimaga(ficha);
  return ficha.jefe === 'archimago-del-sello' ? archimago() : undefined;
}
