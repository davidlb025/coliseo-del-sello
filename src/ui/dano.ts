/** El daño tal como se lee en la ficha: por golpe, total y lo que se suma aparte. Todo sale de los datos. */
import type { Hechizo, StatsHechizo } from '../contratos';
import { REGLAS } from '../datos/hechizos';
import { numero } from './textos';

export interface FichaDano {
  /** «5 × 6 = 30». */
  celda: string;
  /** Daños que no van en el golpe: nombre y cifra. */
  extras: [string, string][];
  /** Cuando el total puede engañar. */
  aviso: string | null;
}

/** El bumerán golpea a la ida y a la vuelta. */
const TRAYECTOS = 2;

export function fichaDano(x: Hechizo, stats: StatsHechizo): FichaDano {
  const dano = stats.dano ?? 0;
  const veces = (n: number) => `${n} × ${numero(dano)} = ${numero(n * dano)}`;
  const { golpes = 1, pulsos, cadencia, danoMax, danoMarca, danoSegundo, danoReventon, danoMojado } = x.fijos;
  const ficha: FichaDano = { celda: numero(dano), extras: [], aviso: null };

  if (pulsos) {
    ficha.celda = veces(pulsos);
    ficha.aviso = 'El total exige quedarse dentro.';
  } else if (x.id === 'bumeran-de-viento') {
    ficha.celda = veces(TRAYECTOS);
    ficha.aviso = 'Ida y vuelta: el total exige acertar las dos.';
  } else if (golpes > 1) {
    ficha.celda = veces(golpes);
    ficha.aviso = 'El total supone que aciertas todos.';
  } else if (cadencia) {
    ficha.celda = `${numero(dano)} cada ${numero(cadencia)} s`;
    ficha.aviso = 'Sin total: dura lo que aguante.';
  } else if (danoMax) {
    // El tope crece en la misma proporción que el golpe.
    ficha.celda = `${numero(dano)} a ${numero((danoMax * dano) / x.base.dano!)}`;
    ficha.aviso = 'Más daño cuanto más lejos.';
  }

  if (danoSegundo) {
    const segundos = stats.duracionEstado ?? 0;
    ficha.extras.push(['Quemadura', `${numero(danoSegundo)} PV/s = ${numero(danoSegundo * Math.floor(segundos))}`]);
  }
  if (danoMarca) ficha.extras.push(['Al rematar con Fuego', `+${numero(danoMarca)}`]);
  if (danoReventon) ficha.extras.push(['Al reventar la burbuja', `+${numero(danoReventon)}`]);
  if (danoMojado) ficha.extras.push(['A un rival Mojado', `+${numero(danoMojado)}`]);
  if (x.elemento === 'agua' && dano > 0) {
    ficha.extras.push(['A un rival Mojado', `+${numero(REGLAS.mojado.aumentoAgua * 100)} %`]);
  }
  return ficha;
}
