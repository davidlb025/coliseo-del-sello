// Los dos dragones. Comparten cuerpo y ataques base; las furias los distinguen.
import type { Vec3 } from '../../contratos';
import { frente, giraY, meterEnArena, normaliza, resta, suma, escala, vec } from '../geometria';
import { disparar } from '../proyectiles';
import { enCono } from '../zonas';
import type { Actor } from '../mundo';
import { embestida } from './embestida';
import { desdeArriba, type Accion, type Cuello, type Cuerpo, type Especie } from './monstruo';

const ALIENTO = { radio: 9, ancho: (40 * Math.PI) / 180, barrido: (35 * Math.PI) / 180, pausa: 0.45 };
const COLETAZO = 4.5;
const VUELO = 3.5;
/** Son el clímax de su ronda: atacan más seguido que el gólem, sin acortar ningún aviso. */
const RITMO = 0.35;
const BOLA_CADA = 0.8;
const RAYOS = 8;

const enAbanico = (pos: Vec3, origen: Vec3, yaw: number, radio: number, angulo: number) =>
  enCono({ pos } as Actor, origen, yaw, radio, angulo);

const dentroDeArena = (c: Cuerpo, x: number, z: number, margen: number): [number, number] => {
  const p = { x, z };
  meterEnArena(p, margen, c.m.arena);
  return [p.x, p.z];
};

/** Aliento en cono que barre. El aviso enseña todo lo que va a barrer. */
function aliento(tormenta: boolean): Accion {
  const hechizo = tormenta ? 'aliento-de-tormenta' : 'aliento-de-dragon';
  let centro = 0;
  let sentido = 1;
  let espera = 0;
  let poza = 0;
  return {
    id: 'aliento',
    aviso: 0.9,
    activa: 1.6,
    recupera: 0.5,
    preparar(c) {
      centro = c.haciaJugador().yaw;
      c.estado.yaw = centro;
      sentido = c.azar() < 0.5 ? -1 : 1;
      espera = poza = 0;
      const total = ALIENTO.barrido * 2 + ALIENTO.ancho;
      c.zona({
        hechizo, pos: vec(c.estado.pos.x, 0, c.estado.pos.z), yaw: centro, forma: 'cono', radio: ALIENTO.radio,
        largo: ALIENTO.radio, ancho: 2 * ALIENTO.radio * Math.sin(total / 2), fase: 'aviso', total: this.aviso,
      });
    },
    golpear(c) {
      const origen = vec(c.estado.pos.x, 0, c.estado.pos.z);
      c.zona({
        hechizo, pos: origen, yaw: centro - sentido * ALIENTO.barrido, forma: 'cono', radio: ALIENTO.radio,
        largo: ALIENTO.radio, ancho: 2 * ALIENTO.radio * Math.sin(ALIENTO.ancho / 2), total: this.activa,
      });
    },
    durante(c, dt, k) {
      const giro = sentido * ALIENTO.barrido * (2 * k - 1);
      const yaw = centro + giro;
      c.ladeo = -1.5 * (giro / ALIENTO.barrido);
      const zona = c.m.zonas.filter((z) => z.estado.hechizo === hechizo && z.estado.fase === 'activa').pop();
      if (zona) zona.estado.yaw = yaw;
      const origen = vec(c.estado.pos.x, 0, c.estado.pos.z);
      // A pulsos: así las barreras no se desgastan en cada paso.
      if ((espera -= dt) <= 0) {
        espera = ALIENTO.pausa;
        const dado = c.area(hechizo, origen, (p) => enAbanico(p, origen, yaw, ALIENTO.radio, ALIENTO.ancho), { ...origen });
        // El de tormenta, además, empuja.
        if (dado && tormenta) c.empujar(frente(yaw), 1.5);
      }
      // Furia 2 de brasas: deja pozas ardiendo.
      if (!tormenta && c.estado.furia === 2 && (poza -= dt) <= 0) {
        poza = 0.35;
        dejarPoza(c, suma(origen, escala(frente(yaw), 3 + c.azar() * (ALIENTO.radio - 3))));
      }
    },
  };
}

function dejarPoza(c: Cuerpo, en: Vec3): void {
  const [x, z] = dentroDeArena(c, en.x, en.z, 1);
  const centro = vec(x, 0, z);
  let espera = 0;
  c.marcar('poza-de-dragon', centro, 1.2, 0.5, 4, () => {}, (_, dt) => {
    espera -= dt;
    const pisa = (p: Vec3) => p.y < 0.3 && Math.hypot(p.x - x, p.z - z) < 1.6;
    if (espera > 0) return;
    espera = 0.5;
    c.area('poza-de-dragon', centro, pisa, undefined, undefined, false);
  });
}

function coletazo(tormenta: boolean): Accion {
  const hechizo = tormenta ? 'coletazo-de-tormenta' : 'coletazo-de-dragon';
  return {
    id: 'coletazo',
    aviso: 0.6,
    activa: 0.3,
    recupera: 0.4,
    preparar(c) {
      const centro = vec(c.estado.pos.x, 0, c.estado.pos.z);
      c.marcar(hechizo, centro, COLETAZO, this.aviso, this.activa, () => {
        const dentro = (p: Vec3) => p.y < 1.5 && Math.hypot(p.x - centro.x, p.z - centro.z) < COLETAZO + 0.4;
        c.area(hechizo, centro, dentro, { ...centro }, () => {
          c.empujar(normaliza(resta(c.jugador.pos, centro)), tormenta ? 6 : 4);
        });
      });
    },
  };
}

/** Despega, da vueltas soltando bolas y vuelve a bajar. En el aire se le puede dar. */
function vuelo(tormenta: boolean): Accion {
  const hechizo = tormenta ? 'bola-de-tormenta' : 'bola-de-dragon';
  let espera = 0;
  return {
    id: 'vuelo',
    aviso: 0.8,
    activa: 5,
    recupera: 0.8,
    avisando(c, _, k) {
      c.estado.pos.y = VUELO * k;
      c.estado.enSuelo = false;
      espera = 0.4;
    },
    durante(c, dt) {
      const { dir, dist, yaw } = c.haciaJugador();
      c.girar(yaw, dt, 4);
      // Rodea al jugador sin alejarse demasiado.
      const radial = Math.max(-1, Math.min(1, (dist - 8) / 3));
      const [x, z] = dentroDeArena(
        c, c.estado.pos.x + (dir.x * radial + dir.z) * 4 * dt, c.estado.pos.z + (dir.z * radial - dir.x) * 4 * dt, 2,
      );
      c.estado.pos = vec(x, VUELO, z);
      c.estado.enSuelo = false;
      if ((espera -= dt) > 0) return;
      espera = BOLA_CADA;
      const origen = suma(suma(c.estado.pos, escala(frente(c.estado.yaw), 3.6)), vec(0, 3.2, 0));
      const blanco = suma(c.jugador.pos, vec(0, 0.3, 0));
      disparar(c.m, {
        hechizo, dueno: c.estado.id, desde: origen, origen, dir: normaliza(resta(blanco, origen)), velocidad: 13,
        radio: 0.4, dano: tormenta ? 22 : 24, moja: 0, alcance: 40, indice: 0, explota: 1.6,
      });
    },
    // Baja mientras se recupera: la armazón le aplica la gravedad.
  };
}

/** Furia 1 de tormenta: rayos marcados en el suelo. */
const rayos: Accion = {
  id: 'rayos',
  aviso: 0.8,
  activa: 2.4,
  recupera: 0.7,
  durante(c, dt, k) {
    const antes = Math.floor((k - dt / this.activa) * RAYOS);
    const ahora = Math.floor(k * RAYOS);
    if (ahora === antes || ahora >= RAYOS) return;
    const j = c.jugador;
    // Alternan: uno donde estás y el siguiente por delante de donde vas.
    const adelanto = ahora % 2 ? 1.2 : 0;
    const [x, z] = dentroDeArena(c, j.pos.x + j.vel.x * adelanto, j.pos.z + j.vel.z * adelanto, 1);
    const centro = vec(x, 0, z);
    c.marcar('rayo-del-cielo', centro, 1.3, 0.9, 0.2, () => {
      c.area('rayo-del-cielo', centro, (p) => Math.hypot(p.x - x, p.z - z) < 1.6);
    });
  },
};

/** Furia 2 de tormenta: dos tornados que te persiguen despacio. */
const tornados: Accion = {
  id: 'tornados',
  aviso: 0.8,
  activa: 1,
  recupera: 0.6,
  golpear(c) {
    for (const giro of [-0.9, 0.9]) {
      const inicio = suma(c.estado.pos, escala(giraY(frente(c.estado.yaw), giro), 3));
      const [x, z] = dentroDeArena(c, inicio.x, inicio.z, 1.5);
      let espera = 0;
      c.marcar('tornado-de-tormenta', vec(x, 0, z), 1.5, 0.8, 5, () => {}, (zona, dt) => {
        const p = zona.estado.pos;
        const hacia = normaliza(resta(vec(c.jugador.pos.x, 0, c.jugador.pos.z), p));
        zona.estado.pos = suma(p, escala(hacia, 2.6 * dt));
        espera -= dt;
        const cogido = (q: Vec3) => Math.hypot(q.x - p.x, q.z - p.z) < 1.9;
        if (espera > 0) return;
        espera = 0.4;
        c.area('tornado-de-tormenta', p, cogido);
      });
    }
  },
};

const reposo: Cuello = [3, 3.9];
const fija = (c: Cuello) => ({ aviso: c, activa: c });

export function dragon(tormenta: boolean): Especie {
  const carga = embestida({
    hechizo: tormenta ? 'embestida-de-tormenta' : 'embestida-de-dragon', velocidad: 16, maximo: 20,
  });
  const soplo = aliento(tormenta);
  const cola = coletazo(tormenta);
  const volar = vuelo(tormenta);
  return {
    radio: 1.8,
    alto: 3,
    paso: 3,
    distancia: 5,
    ritmo: RITMO,
    desdeArriba: tormenta ? desdeArriba('rayos', 'rayo-del-cielo') : desdeArriba('rugido', 'poza-de-dragon', 24),
    cuello: {
      reposo: fija(reposo),
      aliento: { aviso: [2.2, 4.4], activa: [3.6, 2.9] },
      embestida: { aviso: [3.5, 2.3], activa: [3.7, 2.1] },
      coletazo: fija([2.7, 3.3]),
      vuelo: { aviso: [3, 3.6], activa: [3.2, 3.2] },
      rayos: fija([2.3, 4.6]),
      tornados: fija([2.3, 4.6]),
      rugido: { aviso: [3.4, 3], activa: [2.4, 4.7] },
      aturdido: fija([3.3, 1.1]),
    },
    elegir(c, dist) {
      const furia = c.estado.furia;
      const opciones: [Accion, number][] = [
        [soplo, dist < 10 ? 3 : 0.3],
        [cola, dist < 6 ? 4 : 0],
        [carga, dist > 6 ? 2.5 : 0.5],
        [volar, furia > 0 && !tormenta ? 2 : 0],
        [rayos, furia > 0 && tormenta ? 2.5 : 0],
        [tornados, furia === 2 && tormenta && !c.m.zonas.some((z) => z.estado.hechizo === 'tornado-de-tormenta') ? 3 : 0],
      ];
      for (const o of opciones) if (o[0].id === c.ultima) o[1] *= 0.3;
      let n = c.azar() * opciones.reduce((s, [, p]) => s + p, 0);
      return (opciones.find(([, p]) => p > 0 && (n -= p) <= 0) ?? opciones[0])[0];
    },
  };
}
