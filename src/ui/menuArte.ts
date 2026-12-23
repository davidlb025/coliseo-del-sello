import { RONDAS_TOTALES } from '../progreso';

// Dibujos propios del menú: el graderío al atardecer, el Sello y lo que se ve tras cada puerta.

/** Una fila de arcos que sigue la curva del graderío. */
function arcos(y: number, alto: number, ancho: number, curva: number, piedra: string, hueco: string): string {
  let salida = '';
  for (let x = -ancho; x < 1600 + ancho; x += ancho) {
    const t = (x + ancho / 2 - 800) / 800;
    const top = y - curva * t * t;
    const margen = ancho * 0.18;
    const r = ancho / 2 - margen;
    salida += `<rect x="${x}" y="${top}" width="${ancho + 1}" height="${alto}" fill="${piedra}"/>`
      + `<path d="M${x + margen} ${top + alto}V${top + alto * 0.45}a${r} ${r} 0 0 1 ${2 * r} 0V${top + alto}z" fill="${hueco}"/>`
      + `<rect x="${x}" y="${top}" width="${ancho + 1}" height="6" fill="#c99a72" opacity=".35"/>`;
  }
  return salida;
}

/** Gradas con público: puntos sueltos, siempre los mismos. */
function publico(y: number, filas: number): string {
  const colores = ['#ff7a59', '#5cc0ff', '#8ff0c8', '#e8b352', '#f6eddc'];
  let salida = '';
  let n = 7;
  for (let fila = 0; fila < filas; fila++) {
    for (let x = 6; x < 1600; x += 17) {
      n = (n * 137 + 71) % 1009;
      const t = (x - 800) / 800;
      salida += `<circle cx="${x + (n % 7)}" cy="${y + fila * 13 - 46 * t * t + (n % 4)}" r="3.4" fill="${colores[n % 5]}" opacity="${0.18 + (n % 5) / 20}"/>`;
    }
  }
  return salida;
}

const estandarte = (x: number, color: string) =>
  `<g transform="translate(${x} 214)"><rect x="-4" y="-10" width="72" height="8" rx="3" fill="#6b4a35"/>`
  + `<path d="M0 0h64v150l-32 -24l-32 24z" fill="${color}" opacity=".82"/>`
  + `<circle cx="32" cy="52" r="17" fill="none" stroke="#fff4df" stroke-width="4" opacity=".8"/></g>`;

export const escenario = (): string => `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
  <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1630"/><stop offset=".55" stop-color="#3a2f63"/><stop offset="1" stop-color="#e0855a"/></linearGradient>
  <linearGradient id="arena" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9925c"/><stop offset="1" stop-color="#5a3a2c"/></linearGradient>
</defs>
<rect width="1600" height="900" fill="url(#cielo)"/>
${arcos(200, 120, 100, 60, '#57415e', '#2a2247')}
${publico(342, 5)}
${arcos(416, 130, 134, 46, '#7a5560', '#2c1f3d')}
${arcos(566, 150, 178, 30, '#8f6558', '#22172e')}
${estandarte(120, '#c2503c')}${estandarte(330, '#2f7fb5')}${estandarte(1206, '#3f9d7a')}${estandarte(1416, '#a9771f')}
<path d="M0 690Q800 748 1600 690V900H0z" fill="url(#arena)"/>
<ellipse cx="800" cy="846" rx="520" ry="70" fill="none" stroke="#f6eddc" stroke-width="4" opacity=".2"/>
<ellipse cx="800" cy="846" rx="340" ry="44" fill="none" stroke="#78e7bb" stroke-width="3" opacity=".28"/>
</svg>`;

export const SELLO = `<svg viewBox="0 0 64 64" aria-hidden="true">
<circle cx="32" cy="32" r="28" fill="#152246" stroke="#78e7bb" stroke-width="4"/>
<circle cx="32" cy="32" r="18" fill="none" stroke="#f6eddc" stroke-width="1.5" stroke-dasharray="4 3"/>
<path d="M32 9l5 9h-10z" fill="#ff7a59"/><path d="M55 32l-9 5v-10z" fill="#5cc0ff"/>
<path d="M32 55l-5 -9h10z" fill="#e8b352"/><path d="M9 32l9 -5v10z" fill="#8ff0c8"/>
<path d="M32 21l4 7 7 4-7 4-4 7-4-7-7-4 7-4z" fill="#78e7bb"/>
</svg>`;

// Los arcos son de piedra tallada: cada dovela con su luz (arriba a la izquierda) y, dentro, algo que se mueve.
const n1 = (v: number) => Math.round(v * 10) / 10;
const punto = (r: number, grados: number) => {
  const a = (grados * Math.PI) / 180;
  return `${n1(120 - r * Math.cos(a))} ${n1(120 - r * Math.sin(a))}`;
};
const piedra = (luz: number) =>
  `fill:color-mix(in srgb, var(--piedra) ${100 - Math.abs(luz)}%, var(${luz > 0 ? '--crema' : '--tinta'}))`;

const dovelas = (): string => Array.from({ length: 9 }, (_, i) => {
  const [a, b] = [i * 20 + 0.8, i * 20 + 19.2];
  const luz = [20, 26, 16, 12, 6, -6, -18, -14, -28][i];
  return `<path d="M${punto(112, a)}A112 112 0 0 1 ${punto(112, b)}L${punto(82, b)}A82 82 0 0 0 ${punto(82, a)}z" style="${piedra(luz)}"/>`
    + `<path d="M${punto(108, a + 1)}A108 108 0 0 1 ${punto(108, b - 1)}" fill="none" stroke-width="3" style="stroke:var(--crema)" opacity=".3"/>`;
}).join('');

const sillares = (): string => [0, 1, 2].map((i) => [8, 202].map((x) => {
  const y = 121 + i * 49;
  const luz = (x === 8 ? 14 : -18) - i * 5;
  return `<rect x="${x}" y="${y}" width="30" height="47" rx="3" style="${piedra(luz)}"/>`
    + `<path d="M${x + 3} ${y + 3}h24" stroke-width="3" style="stroke:var(--crema)" opacity=".3"/>`
    + `<path d="M${x + 2} ${y + 45}h26" stroke-width="3" style="stroke:var(--tinta)" opacity=".45"/>`;
}).join('')).join('');

const HUECO = 'M48 268V120a72 72 0 0 1 144 0v148z';

const vano = (id: string, clave: string, dentro: string) => `<svg viewBox="0 0 240 284" aria-hidden="true">
<path d="M8 268V120a112 112 0 0 1 224 0v148z" style="fill:var(--tinta)"/>
${dovelas()}${sillares()}
<path d="M38 268V120a82 82 0 0 1 164 0v148z" style="${piedra(-42)}"/>
<path d="${HUECO}" style="fill:var(--tinta)"/>
<clipPath id="hueco-${id}"><path d="${HUECO}"/></clipPath>
<g clip-path="url(#hueco-${id})">${dentro}<path d="${HUECO}" fill="none" stroke="#000" stroke-width="14" opacity=".32"/></g>
<path d="M104 2h32l-6 40h-20z" style="${piedra(26)}" stroke="#1a1430" stroke-width="3"/>
<path d="M120 11l8 11-8 11-8-11z" style="fill:var(${clave});stroke:var(--tinta)" stroke-width="2.5"/>
<rect x="2" y="268" width="236" height="14" rx="3" style="${piedra(-8)}"/>
<path d="M6 271h228" stroke-width="3" style="stroke:var(--crema)" opacity=".35"/>
<path class="filo" d="M6 268V120a114 114 0 0 1 228 0v148" fill="none" stroke-width="5"/>
</svg>`;

/** El muñeco de paja se mece sobre su poste. */
const MUNECO = `<rect x="48" y="40" width="144" height="200" fill="#2b2147"/>
<path d="M48 232q72-20 144 0v36H48z" style="fill:var(--arena)"/>
<ellipse cx="120" cy="248" rx="44" ry="7" fill="#000" opacity=".25"/>
<g class="mece">
  <path d="M120 250v-66M82 162h76" stroke="#8a5f3c" stroke-width="10" stroke-linecap="round"/>
  <path d="M96 152h48l10 56H86z" fill="#e8c77f"/><path d="M96 208l-4 14m18-14v16m20-16l2 15m14-15l5 13" stroke="#e8c77f" stroke-width="4"/>
  <circle cx="120" cy="130" r="24" fill="#f0d59a"/>
  <path d="M82 116q38-12 76 0l-6 8q-32-9-64 0zM98 110l26-44 18 44z" fill="#b8402f"/>
  <circle cx="112" cy="130" r="3.5" fill="#3a2430"/><circle cx="129" cy="130" r="3.5" fill="#3a2430"/>
  <circle cx="120" cy="180" r="20" fill="#fff4df"/><circle cx="120" cy="180" r="13" fill="#c2503c"/><circle cx="120" cy="180" r="5" fill="#fff4df"/>
</g>`;

/** El Sello encendido; las diez piedras de su anillo son las rondas superadas. */
const sello = (superadas: number) => {
  const piedras = Array.from({ length: RONDAS_TOTALES }, (_, i) => {
    const a = ((i * 360) / RONDAS_TOTALES - 90) * (Math.PI / 180);
    const [x, y] = [n1(120 + 57 * Math.cos(a)), n1(158 + 57 * Math.sin(a))];
    return `<path d="M${x} ${y - 8}l7 8-7 8-7-8z" style="fill:var(${i < superadas ? '--laton' : '--panel-claro'});stroke:var(${i < superadas ? '--crema' : '--piedra'})" stroke-width="1.5"/>`;
  }).join('');
  return `<rect x="48" y="40" width="144" height="230" fill="#10283a"/>
  <circle class="late" cx="120" cy="158" r="70" style="fill:var(--sello)" opacity=".18"/>
  <circle cx="120" cy="158" r="42" fill="none" style="stroke:var(--sello)" stroke-width="5"/>
  <circle class="rueda" cx="120" cy="158" r="33" fill="none" style="stroke:var(--crema)" stroke-width="2.5" stroke-dasharray="7 6"/>
  <path class="late" d="M120 122l9 27 27 9-27 9-9 27-9-27-27-9 27-9z" style="fill:var(--sello)"/>
  <circle cx="120" cy="158" r="7" style="fill:var(--crema)"/>
  ${piedras}`;
};

/** La reja levantada y un rival esperando al otro lado, con su báculo. */
const RIVAL = `<rect x="48" y="40" width="144" height="230" fill="#15122b"/>
<path d="M48 232q72-20 144 0v38H48z" style="fill:var(--arena)"/>
<circle class="late" cx="120" cy="170" r="64" fill="#e39bff" opacity=".16"/>
<ellipse cx="120" cy="248" rx="44" ry="7" fill="#000" opacity=".3"/>
<g class="respira">
  <path d="M84 248l16-86q20-12 40 0l16 86q-36 9-72 0z" fill="#6a3fa0"/>
  <path d="M112 165l8 84 8-84z" fill="#e9b65a"/>
  <circle cx="120" cy="146" r="20" fill="#f0c49a"/>
  <path d="M84 138q36-13 72 0l-7 8q-29-9-58 0zM98 134l30-54 14 54z" fill="#432a73"/>
  <circle cx="112" cy="148" r="3.2" fill="#2a1a30"/><circle cx="128" cy="148" r="3.2" fill="#2a1a30"/>
  <path d="M166 250v-112" stroke="#8a5f3c" stroke-width="7" stroke-linecap="round"/>
  <path d="M166 112l11 15-11 15-11-15z" fill="#e39bff" stroke="#fff4df" stroke-width="2"/>
  <circle cx="158" cy="190" r="8" fill="#f0c49a"/>
</g>
<g stroke="#6e6577" stroke-width="9">
  <path d="M62 40v52M91 40v52M120 40v52M149 40v52M178 40v52M40 76h160"/>
</g>
<path d="M59 40v52M88 40v52M117 40v52M146 40v52M175 40v52" stroke="#b9b0c2" stroke-width="2" opacity=".6"/>
<path d="M55 91l7 13 7-13zM84 91l7 13 7-13zM113 91l7 13 7-13zM142 91l7 13 7-13zM171 91l7 13 7-13z" fill="#6e6577"/>
<g style="fill:var(--laton)">${[62, 91, 120, 149, 178].map((x) => `<circle cx="${x}" cy="76" r="3"/>`).join('')}</g>`;

export const ilustraciones = (superadas: number) => ({
  practica: vano('practica', '--laton', MUNECO),
  coliseo: vano('coliseo', '--sello', sello(superadas)),
  online: vano('online', '--aire', RIVAL),
});
