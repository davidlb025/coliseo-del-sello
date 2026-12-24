// Invitar a una sala: el enlace que se manda, lo que se lee al abrirlo y copiarlo aun sin https.
import { LARGO_CODIGO, LETRAS_CODIGO } from '../red/protocolo';
import type { Acceso, ErrorRed } from '../red/tipos';

export const PARAMETRO = 'sala';

/** Solo letras que existen en un código; si se pega un enlace entero, se saca el suyo. */
export function limpiarCodigo(texto: string): string {
  const enlace = /[?&]sala=([^&#\s]+)/i.exec(texto);
  return [...(enlace?.[1] ?? texto).toUpperCase()].filter((c) => LETRAS_CODIGO.includes(c)).join('').slice(0, LARGO_CODIGO);
}

/** El código con el que se ha abierto la página (`?sala=`), o null. */
export function salaPedida(busqueda: string): string | null {
  const codigo = limpiarCodigo(new URLSearchParams(busqueda).get(PARAMETRO) ?? '');
  return codigo.length === LARGO_CODIGO ? codigo : null;
}

const esDeEsteEquipo = (anfitrion: string) => /^(localhost|127\.|\[::1\])/.test(anfitrion);

/** La wifi de casa suele ser 192.168 o 10; las 172 son a menudo adaptadores virtuales. */
const preferencia = (d: URL) => d.hostname.startsWith('192.168.') ? 0 : d.hostname.startsWith('10.') ? 1 : 2;

/** Una dirección de casa (este equipo o la wifi), no una de internet. */
const deCasa = (anfitrion: string) => esDeEsteEquipo(anfitrion) || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(anfitrion);

/** El aviso de «no hay servidor» trae la orden para arrancarlo: alojado en internet no se enseña. */
export function textoDeError(error: ErrorRed, pagina: string): string {
  return error.codigo === 'servidor-apagado' && !deCasa(new URL(pagina).host)
    ? 'No se puede conectar con el servidor. Prueba otra vez en un minuto.'
    : error.mensaje;
}

/**
 * El enlace de la sala y hasta dónde sirve. Alojado en internet (`publico`) es el de esta misma página.
 * Si no, la dirección es la que da el servidor, nunca la de esta página: quien crea la sala suele estar en
 * `localhost` y eso no le abre a nadie. `otras` son las demás de la red, por si el equipo tiene varias y la
 * primera no es la buena.
 */
export function enlaceDeSala(codigo: string, pagina: string, acceso: Acceso | null): { url: string; alcance: 'equipo' | 'red' | 'internet'; otras: string[] } {
  const con = (base: URL) => {
    const url = new URL('/', base);
    url.searchParams.set(PARAMETRO, codigo);
    return url.href;
  };
  if (acceso?.publico) return { url: con(new URL(pagina)), alcance: 'internet', otras: [] };
  const dadas = (acceso?.direcciones ?? []).map((d) => new URL(d));
  const fuera = acceso?.red ? dadas.filter((d) => !esDeEsteEquipo(d.host)).sort((a, b) => preferencia(a) - preferencia(b)) : [];
  // Si quien crea la sala ya entró por una de ellas, esa funciona seguro.
  const suya = fuera.find((d) => d.host === new URL(pagina).host);
  const base = suya ?? fuera[0] ?? dadas[0] ?? new URL(pagina);
  return { url: con(base), alcance: esDeEsteEquipo(base.host) ? 'equipo' : 'red', otras: fuera.filter((d) => d !== base).map(con) };
}

/**
 * Copia lo que hay en `campo`. Sin https no existe `navigator.clipboard`: se prueba a la antigua y, si
 * tampoco, queda seleccionado. Devuelve si se ha copiado.
 */
export async function copiar(campo: HTMLInputElement): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(campo.value);
      return true;
    }
  } catch {
    // Sin permiso: se intenta lo otro.
  }
  campo.focus();
  campo.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}
