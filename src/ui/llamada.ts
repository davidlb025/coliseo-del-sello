// «¡Rival encontrado!» para quien está en otra pestaña: dos notas y el título parpadeando.
import { ajustes } from '../entrada/ajustes';

const AVISO = '¡Rival encontrado!';
let parar: (() => void) | null = null;

/** Un contexto aparte: el del juego se suspende con la pestaña oculta, justo cuando hace falta. */
function sonar(): void {
  const { general, interfaz, silencio } = ajustes().sonido;
  const volumen = general * interfaz;
  if (silencio || volumen <= 0 || typeof AudioContext !== 'function') return;
  try {
    const contexto = new AudioContext();
    const salida = contexto.createGain();
    salida.connect(contexto.destination);
    const ahora = contexto.currentTime;
    [660, 880, 660, 880].forEach((hz, i) => {
      const nota = contexto.createOscillator();
      nota.type = 'triangle';
      nota.frequency.value = hz;
      nota.connect(salida);
      nota.start(ahora + i * 0.16);
      nota.stop(ahora + i * 0.16 + 0.13);
    });
    salida.gain.value = 0.35 * volumen;
    setTimeout(() => void contexto.close().catch(() => {}), 900);
  } catch {
    // Sin audio queda el título.
  }
}

export function llamar(): void {
  sonar();
  if (parar || !document.hidden) return;
  const titulo = document.title;
  let puesto = false;
  const alternar = () => { document.title = (puesto = !puesto) ? AVISO : titulo; };
  alternar();
  const reloj = setInterval(alternar, 1000);
  const alVolver = () => { if (!document.hidden) callar(); };
  document.addEventListener('visibilitychange', alVolver);
  parar = () => {
    clearInterval(reloj);
    document.removeEventListener('visibilitychange', alVolver);
    document.title = titulo;
    parar = null;
  };
}

export const callar = (): void => parar?.();
