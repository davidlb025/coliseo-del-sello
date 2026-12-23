// Calidad del dibujo. En automático baja un escalón si el equipo no da, y solo vuelve a subir entre rondas o al montar
// otra partida. Magos, hechizos, zonas, marcas y aros no se recortan nunca: son información de juego.

export type Calidad = 'auto' | 'alta' | 'baja';
/** Escalones, acumulados: 1 resolución, 2 sombras, 3 público y polvo. */
export type Nivel = 0 | 1 | 2 | 3;
export const PEOR: Nivel = 3;

/** Con el p95 del tiempo entre fotogramas por encima se baja. A 60 Hz uno sano marca 16,7 justos: el margen separa eso de perder fotogramas. */
export const LIMITE = 20;
/** Segundos de juego que se miran antes de decidir, y los que se dejan pasar tras un cambio o al empezar. */
const VENTANA = 4;
const REPOSO = 1.5;
/** Un hueco así no es lentitud: la pestaña estaba oculta o el equipo se paró. */
const HUECO = 250;

export function crearVigilante() {
  let nivel: Nivel = 0;
  /** El escalón más alto que ya ha fallado: no se vuelve a probar, y así no hay vaivenes. */
  let falla = -1;
  let muestras: number[] = [];
  let suma = 0;
  let reposo = REPOSO;
  const vaciar = () => { muestras = []; suma = 0; };
  return {
    get nivel(): Nivel { return nivel; },
    /** Milisegundos desde el fotograma anterior, jugando. Devuelve true si toca bajar. */
    fotograma(ms: number): boolean {
      if (ms > HUECO) return false;
      if (reposo > 0) { reposo -= ms / 1000; return false; }
      muestras.push(ms);
      suma += ms / 1000;
      if (suma < VENTANA) return false;
      const p95 = muestras.sort((a, b) => a - b)[Math.floor(muestras.length * 0.95)];
      vaciar();
      if (p95 <= LIMITE || nivel === PEOR) return false;
      falla = Math.max(falla, nivel);
      nivel++;
      reposo = REPOSO;
      return true;
    },
    /** Entre rondas o en una partida nueva: prueba un escalón mejor, si no ha fallado ya. */
    descanso(): void {
      vaciar();
      reposo = REPOSO;
      if (nivel - 1 > falla) nivel--;
    },
    /** Al volver a elegir «Automática» se empieza de cero. */
    olvidar(): void { nivel = 0; falla = -1; reposo = REPOSO; vaciar(); },
  };
}

let elegida: Calidad = 'auto';
/** Uno para toda la sesión: la partida siguiente empieza sabiendo lo que aguanta el equipo. */
export const vigilante = crearVigilante();

/** El ajuste del jugador. Vale al momento, también en plena partida. */
export function ponerCalidad(calidad: Calidad): void {
  if (calidad === elegida) return;
  elegida = calidad;
  if (calidad === 'auto') vigilante.olvidar();
}
export const calidad = (): Calidad => elegida;
export const nivelActual = (): Nivel => (elegida === 'alta' ? 0 : elegida === 'baja' ? PEOR : vigilante.nivel);
