// Aire.
import { REGLAS } from '../../datos/hechizos';
import { ROCA, SOLIDAS, primeraBarrera } from '../barreras';
import {
  corteArena, corteEstructura, escala, frente, longitud, mezcla, normaliza, punto, resta, suma, vec,
} from '../geometria';
import type { Vec3 } from '../../contratos';
import {
  bando, corteActor, danar, danarEstructura, empujar, fijosDelDueno, lejania, pesado, ponerZona, rivales, type Actor, type Mundo,
} from '../mundo';
import { disparar } from '../proyectiles';
import {
  abanico, apuntar, direccionMovimiento, impulsar, pantalla, puntoSuelo, saltar, type Pieza,
} from '../piezas';
import { enCono, pulso } from '../zonas';

/** Ventana que acompaña al mago: el efecto lo resuelven los golpes y empujes. */
const ventana = (cual: 'contraviento' | 'vacio'): Pieza => (m, quien, hechizo) => {
  const j = quien.estado;
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: { ...j.pos }, yaw: j.yaw, radio: 1,
    forma: cual === 'contraviento' ? 'cono' : 'circulo', total: fijosDelDueno(m, j.id, hechizo).duracion,
  }, {
    paso() {
      zona.estado.pos = { ...j.pos };
      zona.estado.yaw = j.yaw;
    },
  });
  quien[cual] = zona;
};

const vendaval: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { angulo, empuje, altura } = fijosDelDueno(m, j.id, hechizo);
  const radio = stats.alcance!;
  const origen = { ...j.pos };
  const yaw = j.yaw;
  ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: origen, yaw, forma: 'cono', radio, largo: radio,
    ancho: 2 * radio * Math.sin(angulo / 2), total: 0.3,
  });
  pulso(m, { hechizo: hechizo.id, dueno: j.id, proyectil: false }, origen, stats.dano!,
    (a) => a.pos.y - origen.y <= altura && enCono(a, origen, yaw, radio, angulo),
    (r) => {
      danar(m, r, stats.dano!, hechizo.id, { de: j.id, desde: origen });
      const dx = r.pos.x - origen.x;
      const dz = r.pos.z - origen.z;
      const d = Math.hypot(dx, dz);
      empujar(m, r, d > 1e-6 ? vec(dx / d, 0, dz / d) : frente(yaw), empuje);
    });
};

const bumeran: Pieza = (m, quien, hechizo, stats, entrada) => {
  disparar(m, {
    ...apuntar(m, quien, entrada, hechizo.id), hechizo: hechizo.id, dueno: quien.estado.id,
    velocidad: stats.velocidadProyectil!, radio: hechizo.fijos.radio, dano: stats.dano!, moja: 0,
    alcance: stats.alcance!, indice: 0, atraviesa: true, vuelve: true,
  });
};

/**
 * El tirón del tornado. Un empujón de otro hechizo manda sobre él. Dura dos pasos para que los muñecos
 * lo vean y no vuelvan andando a su sitio mientras los arrastran. También lo usa la predicción del duelo.
 */
export function tirar(m: Mundo, centro: Vec3, r: Actor, atraccion: number, dt: number): void {
  const d = Math.hypot(centro.x - r.pos.x, centro.z - r.pos.z);
  if (d <= 0.05 || !(m.empujes.get(r.id)?.arrastre ?? true)) return;
  const v = (Math.min(atraccion, d / dt) / d) * (pesado(r) ? REGLAS.jefe.empuje : 1);
  m.empujes.set(r.id, { x: (centro.x - r.pos.x) * v, z: (centro.z - r.pos.z) * v, restante: 2 * dt, arrastre: true });
}

/** Torbellino que avanza, atrae, daña y se traga los disparos enemigos. */
const tornado: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { radio, alto, duracion, intervalo, atraccion, velocidadDentro, pulsos } = fijosDelDueno(m, j.id, hechizo);
  const meta = puntoSuelo(m, quien, entrada, 40);
  const hacia = vec(meta.x - j.pos.x, 0, meta.z - j.pos.z);
  const dir = longitud(hacia) > 0.1 ? normaliza(hacia) : frente(j.yaw);
  const inicio = suma(vec(j.pos.x, 0, j.pos.z), escala(dir, radio));
  const siguiente = new Map<string, number>(); // cuándo vuelve a dañar a cada uno
  const dados = new Map<string, number>(); // golpes a cada uno: al llegar al tope lo suelta
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: inicio, yaw: Math.atan2(dir.x, dir.z), forma: 'circulo', radio,
    total: duracion,
  }, {
    paso(mundo, dt) {
      const pos = zona.estado.pos;
      const dentro = (r: Actor) =>
        (dados.get(r.id) ?? 0) < pulsos && r.pos.y <= alto && lejania(r, zona.estado.pos) <= radio;
      // Con un rival dentro frena, para no pasarlo de largo.
      const velocidad = rivales(mundo, j.id).some(dentro)
        ? Math.min(velocidadDentro, stats.velocidadProyectil!)
        : stats.velocidadProyectil!;
      const fin = suma(pos, escala(dir, velocidad * dt));
      const a = vec(pos.x, 0.5, pos.z);
      const b = vec(fin.x, 0.5, fin.z);
      const muro = corteArena(a, b, 0.4, mundo.arena) !== null ||
        mundo.estado.estructuras.some((e) => SOLIDAS.has(e.hechizo) && corteEstructura(a, b, 0.4, e) !== null);
      if (!muro) zona.estado.pos = fin;
      const centro = zona.estado.pos;
      for (const r of rivales(mundo, j.id)) {
        if (!dentro(r)) continue;
        tirar(mundo, centro, r, atraccion, dt);
        if (mundo.estado.tiempo < (siguiente.get(r.id) ?? 0)) continue;
        siguiente.set(r.id, mundo.estado.tiempo + intervalo - 1e-6);
        dados.set(r.id, (dados.get(r.id) ?? 0) + 1);
        danar(mundo, r, stats.dano!, hechizo.id, { de: j.id });
        // El último golpe también suelta el tirón que acaba de poner.
        if (dados.get(r.id)! >= pulsos && mundo.empujes.get(r.id)?.arrastre) mundo.empujes.delete(r.id);
      }
    },
    golpes: (id) => dados.has(id) ? { golpes: dados.get(id)!, siguiente: siguiente.get(id)! } : null,
    interceptar(mundo, p, a, b) {
      if (bando(p.estado.dueno) === bando(j.id) || ROCA.has(p.estado.hechizo)) return false;
      const centro = zona.estado.pos;
      const tramo = vec(b.x - a.x, 0, b.z - a.z);
      const t = Math.max(0, Math.min(1, punto(vec(centro.x - a.x, 0, centro.z - a.z), tramo) / (punto(tramo, tramo) || 1)));
      const cerca = suma(a, escala(resta(b, a), t));
      if (cerca.y > alto || Math.hypot(cerca.x - centro.x, cerca.z - centro.z) > radio) return false;
      mundo.eventos.push({ tipo: 'bloqueado', hechizo: p.estado.hechizo, por: hechizo.id, pos: cerca });
      return true;
    },
  });
};

/** Descarga instantánea desde la punta del báculo, tras la carga. */
const rayo: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { desde, origen, dir } = apuntar(m, quien, entrada, hechizo.id);
  const ataque = { hechizo: hechizo.id, dueno: j.id, proyectil: false };
  // Una barrera pegada al mago para la descarga antes de salir.
  const pegada = primeraBarrera(m, desde, origen, 0, ataque);
  let fin = suma(origen, escala(dir, stats.alcance!));
  let t = corteArena(origen, fin, 0, m.arena) ?? 1;
  const barrera = pegada ?? primeraBarrera(m, origen, fin, 0, ataque);
  let estructuraHit = barrera && (pegada || barrera.t <= t) ? barrera.e : null;
  if (estructuraHit) t = pegada ? 0 : barrera!.t;
  let objetivo = null;
  for (const r of pegada ? [] : rivales(m, j.id)) {
    const c = corteActor(origen, fin, 0.1, r);
    if (c === null || c >= t) continue;
    t = c;
    objetivo = r;
    estructuraHit = null;
  }
  fin = mezcla(origen, fin, t);
  m.eventos.push({ tipo: 'rayo', hechizo: hechizo.id, desde: origen, hasta: fin });
  if (estructuraHit) {
    m.eventos.push({ tipo: 'bloqueado', hechizo: hechizo.id, por: estructuraHit.hechizo, pos: fin });
    danarEstructura(m, estructuraHit, stats.dano!);
  } else if (objetivo) {
    const mojado = objetivo.estados.mojado > 0;
    const dano = stats.dano! + (mojado ? fijosDelDueno(m, j.id, hechizo).danoMojado : 0);
    if (danar(m, objetivo, dano, hechizo.id, { de: j.id, desde: origen }) && mojado) objetivo.estados.mojado = 0;
  }
};

export const AIRE: Record<string, Pieza> = {
  tornado,
  'rayo-de-tormenta': rayo,
  'pantalla-de-viento': pantalla,
  contraviento: ventana('contraviento'),
  'vacio-de-impacto': ventana('vacio'),
  'cuchilla-de-viento': abanico(),
  vendaval,
  'bumeran-de-viento': bumeran,
  'agujas-de-cefiro': abanico(),
  dash: (_m, quien, hechizo, stats, entrada) =>
    impulsar(quien, direccionMovimiento(quien, entrada), stats.desplazamiento!, hechizo.fijos.duracion),
  'brinco-de-aire': (_m, quien, _hechizo, stats, entrada) =>
    saltar(quien, direccionMovimiento(quien, entrada), stats.desplazamiento!, stats.elevacion!),
};
