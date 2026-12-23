import type { Baculo } from '../contratos';
import { EJES_BACULO } from '../datos/baculos';

const punto = (eje: number, radio: number): string => {
  const angulo = -Math.PI / 2 + (eje * 2 * Math.PI) / EJES_BACULO.length;
  return `${(Math.cos(angulo) * radio).toFixed(1)},${(Math.sin(angulo) * radio).toFixed(1)}`;
};

const poligono = (radios: number[]) => radios.map((radio, eje) => punto(eje, radio)).join(' ');

const valoresDe = (baculo: Baculo, clase: string, paso: number) =>
  `<polygon class="${clase}" points="${poligono(EJES_BACULO.map(({ eje }) => baculo.ejes[eje] * paso))}"/>`;

/** La caja del dibujo: la araña más el sitio de las etiquetas, que no crece con ella. */
const marco = (paso: number) => {
  const r = 5 * paso + 12;
  const ancho = Math.round(r + (paso > 13 ? 116 : 93));
  return `${-ancho} ${-r - 8} ${ancho * 2} ${Math.round(r * 1.81) + 24}`;
};

/**
 * Gráfico de araña de 5 ejes. El anillo marcado es el nivel 3, el valor base. Con `mirado`, su forma
 * se superpone a la del báculo y las etiquetas dicen de qué nivel a cuál se pasa. `paso` es lo que mide
 * cada nivel: con uno mayor, la araña crece respecto a la letra.
 */
export function arana(baculo: Baculo, mirado?: Baculo, paso = 13): string {
  const anillos = [1, 2, 3, 4, 5]
    .map((nivel) => `<polygon class="anillo${nivel === 3 ? ' base' : ''}" points="${poligono(EJES_BACULO.map(() => nivel * paso))}"/>`)
    .join('');
  const radios = EJES_BACULO.map((_, eje) => {
    const [x, y] = punto(eje, 5 * paso).split(',');
    return `<line class="anillo" x1="0" y1="0" x2="${x}" y2="${y}"/>`;
  }).join('');
  const valores = valoresDe(baculo, 'valores', paso) + (mirado ? valoresDe(mirado, 'mirado', paso) : '');
  const etiquetas = EJES_BACULO.map(({ eje, nombre }, i) => {
    const [x, y] = punto(i, 5 * paso + 12).split(',').map(Number);
    const ancla = Math.abs(x) < 5 ? 'middle' : x > 0 ? 'start' : 'end';
    const otro = mirado?.ejes[eje] ?? baculo.ejes[eje];
    const nivel = otro === baculo.ejes[eje] ? `${otro}` : `${baculo.ejes[eje]}→${otro}`;
    const clase = otro > baculo.ejes[eje] ? ' class="mejor"' : otro < baculo.ejes[eje] ? ' class="peor"' : '';
    return `<text x="${x}" y="${y + 4}" text-anchor="${ancla}"${clase}>${nombre} ${nivel}</text>`;
  }).join('');
  const visto = mirado ?? baculo;
  const descripcion = EJES_BACULO.map(({ eje, nombre }) => `${nombre} ${visto.ejes[eje]} de 5`).join(', ');
  return `<svg class="arana" viewBox="${marco(paso)}" role="img" aria-label="${visto.nombre}: ${descripcion}">${anillos}${radios}${valores}${etiquetas}</svg>`;
}
