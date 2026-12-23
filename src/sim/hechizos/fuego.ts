// Fuego.
import { REGLAS } from '../../datos/hechizos';
import { escala, frente, girarHacia, longitud, normaliza, punto, resta, vec } from '../geometria';
import {
  azar, danar, danarEstructura, fijosDelDueno, lanzarArriba, lejania, ponerZona, rivales, type Actor,
} from '../mundo';
import { disparar } from '../proyectiles';
import { primeraBarrera } from '../barreras';
import {
  abanico, apuntar, estructura, impulsar, pantalla, puntoMira, puntoSuelo, saltar, type Pieza,
} from '../piezas';
import { cubierto, enFranja, enSuelo, pulso } from '../zonas';

const anillo: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { radio, duracion } = fijosDelDueno(m, j.id, hechizo);
  const centro = puntoSuelo(m, quien, entrada, stats.alcance!);
  const lejos = (a: Actor) => lejania(a, centro);
  // Para el Chorro, que lo apaga al tocar el borde.
  const delCentro = (p: { x: number; z: number }) => Math.hypot(p.x - centro.x, p.z - centro.z);
  const dentro = new Map<string, boolean>();
  const golpeados = new Set<string>();
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: centro, forma: 'circulo', radio, fase: 'aviso', total: stats.preparacion!,
  }, {
    fin(mundo) {
      if (zona.estado.fase === 'activa') return;
      for (const r of rivales(mundo, j.id)) dentro.set(r.id, lejos(r) < radio);
      Object.assign(zona.estado, { fase: 'activa', restante: duracion, total: duracion });
    },
    paso(mundo) {
      if (zona.estado.fase === 'aviso') return;
      for (const r of rivales(mundo, j.id)) {
        const ahora = lejos(r) < radio;
        const antes = dentro.get(r.id) ?? ahora;
        dentro.set(r.id, ahora);
        if (ahora === antes || !enSuelo(r) || golpeados.has(r.id)) continue;
        golpeados.add(r.id);
        danar(mundo, r, stats.dano!, hechizo.id, { de: j.id });
      }
    },
    // El Chorro a presión lo apaga si toca el borde.
    interceptar(mundo, p, a, b) {
      if (zona.estado.fase === 'aviso') return false;
      if (p.estado.hechizo !== 'chorro-a-presion' || Math.min(a.y, b.y) > 1.6) return false;
      if ((delCentro(a) - radio) * (delCentro(b) - radio) > 0) return false;
      mundo.eventos.push({ tipo: 'bloqueado', hechizo: p.estado.hechizo, por: hechizo.id, pos: { ...b } });
      zona.paso = undefined;
      zona.interceptar = undefined;
      zona.estado.restante = 0;
      return true;
    },
  });
};

const fatuo: Pieza = (m, quien, hechizo) => {
  const j = quien.estado;
  const { distancia, duracion, radio } = fijosDelDueno(m, j.id, hechizo);
  estructura(m, quien, hechizo, 1, { ...j.pos }, { tipo: 'cilindro', radio, alto: REGLAS.mago.alto * j.escala },
    { desgaste: 0, vida: duracion, vel: escala(frente(j.yaw), distancia / duracion) });
};

const lluvia: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { golpes, radioGolpe } = fijosDelDueno(m, j.id, hechizo);
  const radio = stats.dispersion!;
  const centro = puntoSuelo(m, quien, entrada, stats.alcance!);
  const eje = m.duelo ? Math.atan2(centro.x - j.pos.x, centro.z - j.pos.z) : 0;
  ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: centro, forma: 'circulo', radio, fase: 'aviso',
    total: stats.preparacion!,
  }, {
    fin(mundo) {
      const giro = eje + azar(mundo) * Math.PI * 2;
      for (let i = 0; i < golpes; i++) {
        // Una en el centro y el resto alrededor, sin que ninguna salpique fuera del círculo avisado.
        const a = giro + (i * Math.PI * 2) / (golpes - 1);
        const k = i === 0 ? 0 : Math.max(0, radio - radioGolpe);
        const caida = vec(centro.x + Math.sin(a) * k, 0, centro.z + Math.cos(a) * k);
        const cielo = vec(caida.x, 10, caida.z);
        const ataque = { hechizo: hechizo.id, dueno: j.id, proyectil: false };
        const techo = primeraBarrera(mundo, cielo, caida, 0, ataque);
        if (techo) {
          const pos = vec(caida.x, 10 * (1 - techo.t), caida.z);
          mundo.eventos.push({ tipo: 'bloqueado', hechizo: hechizo.id, por: techo.e.hechizo, pos });
          danarEstructura(mundo, techo.e, stats.dano!);
          continue;
        }
        mundo.eventos.push({ tipo: 'impacto', hechizo: hechizo.id, pos: caida });
        for (const r of rivales(mundo, j.id)) {
          if (lejania(r, caida) <= radioGolpe + REGLAS.mago.radio &&
              !cubierto(mundo, caida, r.pos, ataque)) {
            danar(mundo, r, stats.dano!, hechizo.id, { de: j.id });
          }
        }
      }
    },
  });
};

const carrera: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { duracion, duracionRastro, anchoRastro } = fijosDelDueno(m, j.id, hechizo);
  const inicio = vec(j.pos.x, 0, j.pos.z);
  const yaw = j.yaw;
  const golpeados = new Set<string>();
  impulsar(quien, frente(yaw), stats.desplazamiento!, duracion);
  const mio = quien.impulso;
  let largo = 0;
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: inicio, yaw, forma: 'linea', ancho: anchoRastro, total: duracionRastro,
  }, {
    paso(mundo) {
      // El rastro crece mientras dura la embestida, también si un muro la corta.
      if (quien.impulso === mio) {
        largo = Math.max(largo, punto(resta(j.pos, inicio), frente(yaw)));
        zona.estado.largo = largo;
      }
      for (const r of rivales(mundo, j.id)) {
        if (golpeados.has(r.id) || !enSuelo(r) || largo <= 0 || !enFranja(r, inicio, yaw, largo, anchoRastro)) continue;
        golpeados.add(r.id);
        danar(mundo, r, stats.dano!, hechizo.id, { de: j.id });
      }
    },
  });
};

/** Ave que persigue la mira mientras vuela. */
const fenix: Pieza = (m, quien, hechizo, stats, entrada) => {
  const { radio, giro, vuelo, explosion } = fijosDelDueno(m, quien.estado.id, hechizo);
  const velocidad = stats.velocidadProyectil!;
  disparar(m, {
    ...apuntar(m, quien, entrada, hechizo.id), hechizo: hechizo.id, dueno: quien.estado.id,
    velocidad, radio, dano: stats.dano!, moja: 0, alcance: velocidad * vuelo, indice: 0, explota: explosion,
    paso(mundo, p, dt) {
      if (!quien.entrada) return;
      const meta = resta(puntoMira(mundo, quien, quien.entrada, hechizo.id), p.estado.pos);
      if (longitud(meta) < 0.5) return;
      p.estado.vel = escala(girarHacia(normaliza(p.estado.vel), normaliza(meta), giro * dt), velocidad);
    },
  });
};

/** Mina: se arma, espera y entra en erupción. */
const semilla: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { armado, duracion, radio, lanzamiento } = fijosDelDueno(m, j.id, hechizo);
  const centro = puntoSuelo(m, quien, entrada, stats.alcance!);
  // Solo una activa.
  for (const z of m.zonas) if (z.estado.hechizo === hechizo.id && z.estado.dueno === j.id) z.estado.restante = 0;
  const cerca = (a: Actor) => a.pos.y < 1 && lejania(a, centro) <= radio;
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: centro, forma: 'circulo', radio, fase: 'aviso', total: armado,
  }, {
    fin() {
      if (zona.estado.fase === 'aviso') Object.assign(zona.estado, { fase: 'activa', restante: duracion, total: duracion });
    },
    paso(mundo) {
      if (zona.estado.fase === 'aviso' || !rivales(mundo, j.id).some(cerca)) return;
      mundo.eventos.push({ tipo: 'impacto', hechizo: hechizo.id, pos: { ...centro } });
      pulso(mundo, { hechizo: hechizo.id, dueno: j.id, proyectil: false }, centro, stats.dano!, cerca, (r) => {
        danar(mundo, r, stats.dano!, hechizo.id, { de: j.id });
        lanzarArriba(mundo, r, lanzamiento);
      });
      zona.paso = undefined;
      zona.estado.restante = 0;
    },
  });
};

const retroceso: Pieza = (_m, quien, hechizo, stats) => {
  saltar(quien, escala(frente(quien.estado.yaw), -1), stats.desplazamiento!, hechizo.fijos.altura);
};

export const FUEGO: Record<string, Pieza> = {
  'cortina-ignea': pantalla,
  'anillo-de-brasas': anillo,
  'fuego-fatuo': fatuo,
  'rafaga-de-fuego': abanico(),
  'lanza-solar': abanico(),
  'marca-de-combustion': (m, quien, hechizo, stats, entrada) =>
    abanico({ marca: stats.duracionEstado! })(m, quien, hechizo, stats, entrada),
  'lluvia-de-ascuas': lluvia,
  'carrera-de-ascuas': carrera,
  'retroceso-igneo': retroceso,
  fenix,
  'semilla-volcanica': semilla,
};
