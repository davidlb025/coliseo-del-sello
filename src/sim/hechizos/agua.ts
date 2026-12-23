// Agua.
import type { EstadoZona } from '../../contratos';
import { REGLAS, hechizoPorId } from '../../datos/hechizos';
import { disparar } from '../proyectiles';
import { derecha, frente, longitud, normaliza, punto, resta, suma, escala, vec } from '../geometria';
import { castigo, primeraBarrera } from '../barreras';
import {
  actores, bando, danar, danarEstructura, empujar, fijosDelDueno, mojar, partes, pesado, ponerZona,
  radio as radioDe, rivales,
  type Mundo,
} from '../mundo';
import {
  abanico, direccionMovimiento, estructura, impulsar, pantalla, puntoSuelo, salva, saltar, type Pieza,
} from '../piezas';
import { cubierto, enFranja, enSuelo } from '../zonas';
import type { EstadoEstructura } from '../../contratos';

/** Onda que avanza en línea: alcanza a quien esté en tierra, moja y empuja. */
export const ondaRasante: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { ancho, velocidad, empuje } = fijosDelDueno(m, j.id, hechizo);
  const largo = stats.alcance!;
  const origen = vec(j.pos.x, 0, j.pos.z);
  const yaw = j.yaw;
  const ataque = { hechizo: hechizo.id, dueno: j.id, proyectil: false };
  const golpeados = new Set<string>();
  // Barreras ya golpeadas: siguen dando cobertura aunque esta ola las rompa.
  const rotas: { e: EstadoEstructura; lado: number }[] = [];

  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: origen, yaw, forma: 'linea', largo, ancho, total: largo / velocidad,
  }, {
    paso(mundo) {
      const avance = largo * (1 - zona.estado.restante / zona.estado.total);
      const f = frente(yaw);
      const u = derecha(yaw);
      for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const a = suma(vec(origen.x, 0.5, origen.z), escala(u, k * ancho));
        const choque = primeraBarrera(mundo, a, suma(a, escala(f, avance)), 0, ataque);
        if (!choque || rotas.some((r) => r.e === choque.e)) continue;
        rotas.push({ e: choque.e, lado: k });
        mundo.eventos.push({ tipo: 'bloqueado', hechizo: hechizo.id, por: choque.e.hechizo, pos: { ...choque.e.pos } });
        danarEstructura(mundo, choque.e, stats.dano! * castigo(choque.e, hechizo.id));
      }
      for (const r of rivales(mundo, j.id)) {
        if (golpeados.has(r.id) || !enSuelo(r)) continue;
        const tocada = partes(r).find((q) => {
          const d = resta(q.pos, origen);
          const adelante = punto(d, f);
          return adelante >= 0 && adelante - q.radio <= avance && Math.abs(punto(d, u)) <= ancho / 2 + q.radio;
        });
        if (!tocada) continue;
        const d = resta(tocada.pos, origen);
        const adelante = punto(d, f);
        const lateral = punto(d, u);
        golpeados.add(r.id);
        const salida = suma(origen, escala(u, lateral));
        const tapado = cubierto(mundo, salida, r.pos, ataque) ||
          rotas.some((x) => Math.abs(x.lado * ancho - lateral) <= ancho / 8 && punto(resta(x.e.pos, origen), f) < adelante);
        if (tapado) continue;
        if (danar(mundo, r, stats.dano!, hechizo.id, { de: j.id, desde: resta(r.pos, f) })) mojar(r, stats.duracionEstado ?? 0);
        empujar(mundo, r, f, empuje);
      }
    },
  });
};

/** Burbuja que acompaña al mago; `pos` es el centro de la esfera. */
const cupula: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { radio, desgaste } = fijosDelDueno(m, j.id, hechizo);
  estructura(m, quien, hechizo, stats.estructura!, vec(j.pos.x, j.pos.y + (REGLAS.mago.alto * j.escala) / 2, j.pos.z),
    { tipo: 'esfera', radio: radio * j.escala }, { desgaste, sigue: true });
};

/** Poza que convierte en agua el primer proyectil enemigo de Fuego que la cruce. */
const corriente: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { radio, duracion, altura } = fijosDelDueno(m, j.id, hechizo);
  const centro = vec(j.pos.x, 0, j.pos.z);
  const zona = ponerZona(m, { hechizo: hechizo.id, dueno: j.id, pos: centro, forma: 'circulo', radio, total: duracion }, {
    interceptar(mundo, p, a, b) {
      const { dueno, vel } = p.estado;
      if (bando(dueno) === bando(j.id) || hechizoPorId(p.estado.hechizo)!.elemento !== 'fuego') return false;
      // Punto del tramo más cercano al centro, en planta.
      const tramo = vec(b.x - a.x, 0, b.z - a.z);
      const l2 = punto(tramo, tramo) || 1;
      const t = Math.max(0, Math.min(1, punto(vec(centro.x - a.x, 0, centro.z - a.z), tramo) / l2));
      const cerca = suma(a, escala(resta(b, a), t));
      if (cerca.y > altura || Math.hypot(cerca.x - centro.x, cerca.z - centro.z) > radio) return false;
      zona.interceptar = undefined;
      zona.estado.restante = 0;
      mundo.eventos.push({ tipo: 'bloqueado', hechizo: p.estado.hechizo, por: hechizo.id, pos: cerca });
      disparar(mundo, {
        hechizo: hechizo.id, dueno, desde: a, origen: a, dir: normaliza(vel), velocidad: longitud(vel),
        radio: p.estado.radio, dano: 0, moja: stats.duracionEstado!, alcance: p.restante, indice: p.estado.indice,
      });
      return true;
    },
  });
};

/** El hielo acelera a su dueño y frena a sus rivales. También lo usa la predicción del duelo. */
export function pisarHielo(m: Mundo, zona: EstadoZona): void {
  for (const a of actores(m)) {
    if (!enSuelo(a) || !enFranja(a, zona.pos, zona.yaw, zona.largo, zona.ancho)) continue;
    if (a.id === zona.dueno) m.patina.add(a.id);
    else if (bando(a.id) !== bando(zona.dueno)) {
      m.hielo.add(a.id);
      a.estados.ralentizado = Math.max(a.estados.ralentizado, 0.1);
    }
  }
}

/** Deslizamiento que deja hielo: un tramo recto nuevo cada vez que gira. */
const deslizamiento: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { duracion, giro, anchoHielo, duracionHielo } = fijosDelDueno(m, j.id, hechizo);
  impulsar(quien, direccionMovimiento(quien, entrada), stats.desplazamiento!, duracion, giro);
  const mio = quien.impulso!;
  const tramo = () => {
    const inicio = vec(j.pos.x, 0, j.pos.z);
    const yaw = Math.atan2(mio.x, mio.z);
    let crece = true;
    const zona = ponerZona(m, {
      hechizo: hechizo.id, dueno: j.id, pos: inicio, yaw, forma: 'linea', ancho: anchoHielo, total: duracionHielo,
    }, {
      paso(mundo) {
        if (crece) {
          zona.estado.largo = Math.max(zona.estado.largo, punto(resta(j.pos, inicio), frente(yaw)));
          const desvio = Math.atan2(mio.x, mio.z) - yaw;
          if (quien.impulso !== mio) crece = false;
          else if (Math.abs(Math.atan2(Math.sin(desvio), Math.cos(desvio))) > 0.1) {
            crece = false;
            tramo();
          }
        }
        pisarHielo(mundo, zona.estado);
      },
    });
  };
  tramo();
};

/** Látigo que tira del primer rival hacia ti. */
const latigo: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  abanico({
    alGolpear(mundo, objetivo) {
      const hacia = vec(j.pos.x - objetivo.pos.x, 0, j.pos.z - objetivo.pos.z);
      const metros = Math.min(hechizo.fijos.tiron, longitud(hacia) - radioDe(j) - radioDe(objetivo));
      empujar(mundo, objetivo, normaliza(hacia), metros);
    },
  })(m, quien, hechizo, stats, entrada);
};

const prision: Pieza = (m, quien, hechizo, stats, entrada) => {
  abanico({
    alGolpear(mundo, objetivo, entra) {
      if (!entra || objetivo.reaparece > 0 || pesado(objetivo)) return;
      objetivo.estados.atrapado = stats.duracionEstado!;
      mundo.burbujas.set(objetivo.id, quien.estado.id);
      mundo.empujes.delete(objetivo.id);
    },
  })(m, quien, hechizo, stats, entrada);
};

const surtidor: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: vec(j.pos.x, 0, j.pos.z), forma: 'circulo', radio: 0.7, total: 0.6,
  });
  saltar(quien, frente(j.yaw), 0, stats.elevacion!, stats.desplazamiento!);
};

const remolino: Pieza = (m, quien, hechizo, stats, entrada) => {
  const j = quien.estado;
  const { radio, arrastre } = fijosDelDueno(m, j.id, hechizo);
  const centro = puntoSuelo(m, quien, entrada, stats.alcance!);
  const zona = ponerZona(m, {
    hechizo: hechizo.id, dueno: j.id, pos: centro, forma: 'circulo', radio, fase: 'aviso', total: stats.preparacion!,
  }, {
    fin(mundo) {
      if (zona.estado.fase === 'activa') return;
      // Arrastra a ambos bandos, también a quien lo lanza.
      for (const r of actores(mundo)) {
        const hacia = vec(centro.x - r.pos.x, 0, centro.z - r.pos.z);
        const d = longitud(hacia);
        if (r.reaparece > 0 || !enSuelo(r) || d > radio || d < 0.05) continue;
        empujar(mundo, r, normaliza(hacia), Math.min(arrastre, d));
      }
      Object.assign(zona.estado, { fase: 'activa', restante: 0.4, total: 0.4 });
    },
  });
};

export const AGUA: Record<string, Pieza> = {
  'cupula-de-agua': cupula,
  'espejo-de-marea': pantalla,
  'corriente-de-retorno': corriente,
  'chorro-a-presion': abanico(),
  'ola-rasante': ondaRasante,
  granizo: salva,
  'deslizamiento-de-marea': deslizamiento,
  surtidor,
  'remolino-de-arrastre': remolino,
  'prision-de-burbuja': prision,
  'latigo-de-marea': latigo,
};
