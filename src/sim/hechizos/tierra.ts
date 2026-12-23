// Tierra.
import type { EstadoEstructura } from '../../contratos';
import { primeraBarrera } from '../barreras';
import { corteArena, escala, frente, longitud, normaliza, resta, suma, vec } from '../geometria';
import { desplazar } from '../movimiento';
import { disparar } from '../proyectiles';
import {
  actores, danar, fijosDelDueno, ponerZona, rivales, romperEstructura, type Actor, type Mundo,
} from '../mundo';
import {
  abanico, estructura, pantalla, puntoMira, puntoSuelo, salva, type Pieza,
} from '../piezas';
import { enCono, enFranja, enSuelo, pulso } from '../zonas';

const cupula: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const fijos = fijosDelDueno(m, j.id, hechizo);
  const { desgaste } = fijos;
  const radio = fijos.radio * j.escala;
  const alto = fijos.alto * j.escala;
  estructura(m, quien, hechizo, stats.estructura!, { ...j.pos }, { tipo: 'cilindro', radio, alto }, { desgaste });
  m.empujes.delete(j.id);
};

const armado: Pieza = (m, quien, hechizo) => {
  quien.estado.armadura = fijosDelDueno(m, quien.estado.id, hechizo).pe;
};

const fractura: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { ancho } = fijosDelDueno(m, j.id, hechizo);
  const largo = stats.alcance!;
  const origen = vec(j.pos.x, 0, j.pos.z);
  const yaw = j.yaw;
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: origen, yaw, forma: 'linea', largo, ancho,
    fase: 'aviso', total: stats.preparacion!,
  }, {
    fin(mundo) {
      if (zona.estado.fase === 'activa') return;
      pulso(mundo, { hechizo: hechizo.id, dueno: j.id, proyectil: false }, origen, stats.dano!,
        (a) => enSuelo(a) && enFranja(a, origen, yaw, largo, ancho),
        (r) => {
          danar(mundo, r, stats.dano!, hechizo.id, { de: j.id });
          r.estados.ralentizado = stats.duracionEstado!;
        });
      Object.assign(zona.estado, { fase: 'activa', restante: 0.4, total: 0.4 });
    },
  });
};

/** El Muro o Pilar propio más cercano al punto apuntado, de entre los que están a mano. */
export function derribable(
  m: Mundo, dueno: string, alcance: number, mira: { x: number; z: number },
): EstadoEstructura | null {
  const j = actores(m).find((a) => a.id === dueno)!;
  const distancia = (e: EstadoEstructura, p: { x: number; z: number }) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
  const posibles = m.estado.estructuras.filter((e) =>
    e.dueno === j.id && (e.hechizo === 'muro-de-terra' || e.hechizo === 'pilar-ascendente') &&
    distancia(e, j.pos) <= alcance);
  return posibles.sort((a, b) => distancia(a, mira) - distancia(b, mira))[0] ?? null;
}

const derrumbe: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { radio, angulo, altura } = fijosDelDueno(m, j.id, hechizo);
  const blanco = derribable(m, j.id, stats.alcance!, puntoSuelo(m, quien, entrada, stats.alcance!))!;
  const origen = { ...blanco.pos };
  // Cae hacia donde se apunta. Lo que se derriba no tapa: se apunta a través de ello.
  const meta = puntoMira(m, quien, entrada, null, blanco.id);
  const lejos = Math.hypot(meta.x - origen.x, meta.z - origen.z);
  const yaw = lejos > 0.1 ? Math.atan2(meta.x - origen.x, meta.z - origen.z) : j.yaw;
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: origen, yaw, forma: 'cono', radio, largo: radio,
    ancho: 2 * radio * Math.sin(angulo / 2), fase: 'aviso', total: stats.preparacion!,
  }, {
    fin(mundo) {
      // Si la barrera cayó durante el aviso, no hay derrumbe.
      if (zona.estado.fase === 'activa' || !mundo.estado.estructuras.includes(blanco)) return;
      romperEstructura(mundo, blanco);
      pulso(mundo, { hechizo: hechizo.id, dueno: j.id, proyectil: false }, origen, stats.dano!,
        (a) => a.pos.y - origen.y <= altura && enCono(a, origen, yaw, radio, angulo),
        (r) => danar(mundo, r, stats.dano!, hechizo.id, { de: j.id }));
      Object.assign(zona.estado, { fase: 'activa', restante: 0.4, total: 0.4 });
    },
  });
};

const pilar: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { radio, desgaste } = fijosDelDueno(m, j.id, hechizo);
  const alto = stats.elevacion!;
  estructura(m, quien, hechizo, stats.estructura!, { ...j.pos }, { tipo: 'cilindro', radio, alto }, { desgaste });
  j.pos.y += alto;
  j.vel.y = 0;
};

/** Aparta a quien haya quedado dentro de algo sólido recién levantado. */
function apartar(m: Mundo): void {
  for (const a of actores(m)) if (a.reaparece === 0) desplazar(m, a, 0, 0);
}

const escalera: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { ancho, largo, peldanos, distancia, desgaste } = fijosDelDueno(m, j.id, hechizo);
  const pie = suma(j.pos, escala(frente(j.yaw), distancia));
  estructura(m, quien, hechizo, stats.estructura!, pie,
    { tipo: 'escalera', ancho, largo, alto: stats.elevacion!, peldanos }, { desgaste });
  apartar(m);
};

/** Gólem que apedrea al rival visible más cercano. */
const golem: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { radio, alto, desgaste, cadencia, alcancePiedra, radioPiedra } = fijosDelDueno(m, j.id, hechizo);
  let espera = cadencia;
  let tiro = 0;
  estructura(m, quien, hechizo, stats.estructura!, puntoSuelo(m, quien, entrada, stats.alcance!), { tipo: 'cilindro', radio, alto }, {
    desgaste,
    paso(mundo, e, dt) {
      espera -= dt;
      if (espera > 1e-9) return;
      const boca = vec(e.pos.x, e.pos.y + alto * 0.8, e.pos.z);
      const lejos = (r: Actor) => Math.hypot(r.pos.x - e.pos.x, r.pos.z - e.pos.z);
      const ataque = { hechizo: hechizo.id, dueno: e.dueno, proyectil: true };
      const blanco = rivales(mundo, e.dueno)
        .filter((r) => lejos(r) <= alcancePiedra)
        .sort((a, b) => lejos(a) - lejos(b))
        .find((r) => {
          const pecho = vec(r.pos.x, r.pos.y + 1, r.pos.z);
          return corteArena(boca, pecho, radioPiedra, mundo.arena) === null &&
            primeraBarrera(mundo, boca, pecho, radioPiedra, ataque, boca, e.id) === null;
        });
      if (!blanco) return; // sigue atento: tira en cuanto vea a alguien
      espera = cadencia;
      e.yaw = Math.atan2(blanco.pos.x - e.pos.x, blanco.pos.z - e.pos.z);
      const dir = normaliza(resta(vec(blanco.pos.x, blanco.pos.y + 1, blanco.pos.z), boca));
      mundo.eventos.push({ tipo: 'lanzar', hechizo: hechizo.id, lanzador: `golem-${e.id}`, pos: boca, dir });
      disparar(mundo, {
        hechizo: hechizo.id, dueno: e.dueno, desde: boca, origen: boca, dir, velocidad: stats.velocidadProyectil!,
        radio: radioPiedra, dano: stats.dano!, moja: 0, alcance: alcancePiedra, indice: tiro++, ignora: e.id,
      });
    },
  });
  apartar(m);
};

/** Roca que rueda y crece: cuanto más lejos llega, más pega. */
const penasco: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { radio, radioMax, danoMax } = fijosDelDueno(m, j.id, hechizo);
  const meta = puntoSuelo(m, quien, entrada, 40);
  const hacia = vec(meta.x - j.pos.x, 0, meta.z - j.pos.z);
  const dir = longitud(hacia) > 0.1 ? normaliza(hacia) : frente(j.yaw);
  const alcance = stats.alcance!;
  const tope = (danoMax * stats.dano!) / hechizo.base.dano!;
  const base = vec(j.pos.x, radio + 0.01, j.pos.z);
  disparar(m, {
    hechizo: hechizo.id, dueno: j.id, desde: base, origen: suma(base, escala(dir, 1)), dir,
    velocidad: stats.velocidadProyectil!, radio, dano: stats.dano!, moja: 0, alcance, indice: 0, rueda: true,
    paso(_mundo, p, dt) {
      const recorrido = alcance - p.restante + longitud(p.estado.vel) * dt;
      const k = Math.min(1, recorrido / alcance);
      p.estado.radio = radio + (radioMax - radio) * k;
      p.estado.pos.y = p.estado.radio + 0.01;
      p.dano = stats.dano! + (tope - stats.dano!) * k;
    },
  });
};

export const TIERRA: Record<string, Pieza> = {
  'escalera-de-piedra': escalera,
  'golem-de-piedra': golem,
  'penasco-rodante': penasco,
  'cupula-de-terra': cupula,
  'muro-de-terra': pantalla,
  'armado-de-arcilla': armado,
  'estaca-de-roca': abanico(),
  'fractura-sismica': fractura,
  'derrumbe-dirigido': derrumbe,
  'metralla-de-guijarros': salva,
  'pilar-ascendente': pilar,
};
