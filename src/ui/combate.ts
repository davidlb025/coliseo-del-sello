// Lo que el Coliseo necesita saber de un combate en marcha sin que la partida se lo cuente.
import type { Evento, Simulacion } from '../contratos';

/** Avisa antes del primer paso de la simulación (hasta entonces no se ha jugado) y de cada tanda de eventos. */
export function observar(
  sim: Simulacion, oyentes: { alEmpezar(): void; eventos(eventos: Evento[]): void },
): Simulacion {
  const paso = sim.paso.bind(sim);
  const drenar = sim.drenarEventos.bind(sim);
  let empezado = false;
  sim.paso = (dt, entrada) => {
    if (!empezado) {
      empezado = true;
      oyentes.alEmpezar();
    }
    paso(dt, entrada);
  };
  sim.drenarEventos = () => {
    const eventos = drenar();
    oyentes.eventos(eventos);
    return eventos;
  };
  return sim;
}

/**
 * Hace que el navegador pregunte antes de recargar, cerrar o irse atrás. Devuelve la función que lo
 * quita. El navegador solo pregunta si ya ha habido algún clic o tecla en la página.
 */
export function preguntarAlSalir(donde: EventTarget = window): () => void {
  const preguntar = (e: Event) => {
    e.preventDefault();
    (e as BeforeUnloadEvent).returnValue = '';
  };
  donde.addEventListener('beforeunload', preguntar);
  return () => donde.removeEventListener('beforeunload', preguntar);
}
