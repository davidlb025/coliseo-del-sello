// Gólem coloso: pisotón que se salta, roca, embestida que se estrella y, furioso, lluvia de piedras.
import { frente, normaliza, resta, suma, escala, vec } from '../geometria';
import { disparar } from '../proyectiles';
import { embestida } from './embestida';
import { desdeArriba, type Accion, type Especie } from './monstruo';

const ONDA = { alcance: 10, velocidad: 9, hueco: 0.6 };

/** La onda crece desde el gólem; solo golpea a quien tiene los pies en el suelo cuando llega el frente. */
function pisoton(dobles: boolean): Accion {
  return {
    id: 'pisoton',
    aviso: 0.8,
    activa: ONDA.alcance / ONDA.velocidad + (dobles ? ONDA.hueco : 0),
    recupera: 0.7,
    preparar(c) {
      for (let i = 0; i < (dobles ? 2 : 1); i++) {
        const centro = vec(c.estado.pos.x, 0, c.estado.pos.z);
        let pasado = false;
        const zona = c.zona({
          hechizo: 'onda-del-coloso', pos: centro, forma: 'circulo', radio: ONDA.alcance, fase: 'aviso',
          total: this.aviso + i * ONDA.hueco,
        }, {
          paso() {
            if (zona.estado.fase !== 'activa') return;
            const radio = ONDA.alcance * (1 - zona.estado.restante / zona.estado.total);
            zona.estado.radio = radio;
            // Un solo pulso, cuando el frente llega al jugador.
            const j = c.jugador.pos;
            if (pasado || radio < Math.hypot(j.x - centro.x, j.z - centro.z)) return;
            pasado = true;
            if (j.y < 0.4) c.area('onda-del-coloso', centro, (pos) => Math.hypot(pos.x - centro.x, pos.z - centro.z) <= radio + 0.4);
          },
          fin() {
            if (zona.estado.fase === 'activa') return;
            const total = ONDA.alcance / ONDA.velocidad;
            Object.assign(zona.estado, { fase: 'activa', restante: total, total, radio: 0 });
          },
        });
      }
    },
  };
}

const roca: Accion = {
  id: 'roca',
  aviso: 0.7,
  activa: 0.2,
  recupera: 0.6,
  avisando(c, dt, k) {
    // Fija el blanco un poco antes de soltar: quien sigue andando se libra.
    if (k < 0.75) c.girar(c.haciaJugador().yaw, dt, 5);
  },
  golpear(c) {
    const origen = suma(suma(c.estado.pos, escala(frente(c.estado.yaw), c.estado.radio)), vec(0, 3.4, 0));
    const { dist } = c.haciaJugador();
    const blanco = suma(c.estado.pos, escala(frente(c.estado.yaw), dist));
    blanco.y = c.jugador.pos.y + 0.9;
    disparar(c.m, {
      hechizo: 'roca-del-coloso', dueno: c.estado.id, desde: origen, origen,
      dir: normaliza(resta(blanco, origen)), velocidad: 17, radio: 0.6, dano: 32, moja: 0, alcance: 40, indice: 0,
    });
  },
};

const lluvia: Accion = {
  id: 'lluvia',
  aviso: 0.8,
  activa: 1.6,
  recupera: 0.6,
  golpear(c) {
    for (let i = 0; i < 7; i++) {
      const j = c.jugador.pos;
      // La primera, encima; las demás, alrededor.
      const a = c.azar() * Math.PI * 2;
      const r = i === 0 ? 0 : 2 + c.azar() * 5;
      const { semiejeX, semiejeZ } = c.m.arena;
      const x = Math.max(-semiejeX + 2, Math.min(semiejeX - 2, j.x + Math.cos(a) * r));
      const z = Math.max(-semiejeZ + 2, Math.min(semiejeZ - 2, j.z + Math.sin(a) * r));
      const centro = vec(x, 0, z);
      c.marcar('lluvia-del-coloso', centro, 1.4, 1 + i * 0.15, 0.25, () => {
        c.area('lluvia-del-coloso', centro, (pos) => Math.hypot(pos.x - x, pos.z - z) < 1.8);
      });
    }
  },
};

const carga = () => embestida({
  hechizo: 'embestida-del-coloso', velocidad: 13, maximo: 22,
  alChocar(c) {
    c.empezar({ id: 'aturdido', aviso: 0, activa: 2, recupera: 0.4 });
  },
});

export function golem(): Especie {
  const embestir = carga();
  return {
    radio: 1.6,
    alto: 4,
    paso: 2.6,
    distancia: 6,
    cuello: null,
    desdeArriba: desdeArriba('lluvia', 'lluvia-del-coloso'),
    elegir(c, dist) {
      const furia = c.estado.furia;
      const opciones: [Accion, number][] = [
        [pisoton(furia === 2), dist < 8 ? 3 : 0.3],
        [roca, dist > 5 ? 2.5 : 0.5],
        [embestir, dist > 6 ? 2 : 0.3],
        [lluvia, furia > 0 ? 2 : 0],
      ];
      // No repite lo último.
      for (const o of opciones) if (o[0].id === c.ultima) o[1] *= 0.3;
      let n = c.azar() * opciones.reduce((s, [, p]) => s + p, 0);
      return (opciones.find(([, p]) => (n -= p) <= 0) ?? opciones[0])[0];
    },
  };
}
