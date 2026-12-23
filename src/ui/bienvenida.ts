/** El aviso de controles sale una sola vez en la vida del jugador. */
const CLAVE = 'coliseo-del-sello.aviso-controles.v1';
/** Segundos de partida que se ve. */
export const DURACION = 9;

/** True solo la primera vez que se pregunta; sin almacenamiento, una vez por sesión. */
let visto = false;
export function primeraEntrada(): boolean {
  if (visto) return false;
  visto = true;
  try {
    if (localStorage.getItem(CLAVE)) return false;
    localStorage.setItem(CLAVE, '1');
  } catch {
    // Modo privado: vale para esta sesión.
  }
  return true;
}
