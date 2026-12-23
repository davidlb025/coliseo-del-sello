// Fotos de prendas, báculos y personajes, con fondo transparente. Ya hechas: se ven en el acto.
// Se rehacen con `demo/fotografiar.mjs`; la prueba avisa si una pieza ha cambiado y su foto no.
export type TipoMiniatura = 'personaje' | 'sombrero' | 'ropaje' | 'botas' | 'baculo';

const FOTOS = import.meta.glob<string>('./miniaturas/*.webp', { eager: true, query: '?url', import: 'default' });
const direccion = (tipo: TipoMiniatura, id: string) => FOTOS[`./miniaturas/${tipo}-${id}.webp`] ?? '';

/** URL para un `<img>`. Sirve para cualquier `lado` hasta 180 (personajes) o 120 píxeles CSS (lo demás). */
export const miniatura = async (tipo: TipoMiniatura, id: string, _lado?: number): Promise<string> => direccion(tipo, id);

/** Descodificadas y a mano mientras dure la página. */
const listas: HTMLImageElement[] = [];

/** Las trae y las descodifica de antemano, sin parar nada. */
export function precargarMiniaturas(): void {
  if (listas.length) return;
  // los personajes, primero: son lo primero que se ve
  for (const [nombre, url] of Object.entries(FOTOS).sort(([a], [b]) => Number(b.includes('/personaje-')) - Number(a.includes('/personaje-')))) {
    const img = new Image();
    img.src = url;
    img.decode().catch(() => console.warn(`No se pudo leer ${nombre}`));
    listas.push(img);
  }
}

/** Ya no hay nada que soltar. Se conserva mientras la interfaz la llame. */
export function liberarMiniaturas(): void {}
