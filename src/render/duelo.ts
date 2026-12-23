// Los magos de un duelo, de 2 a 4, en el escenario: la sala, la presentación y el final.
import * as THREE from 'three';
import { COLOR, COLOR_ELEMENTO, liberar, suave } from './comun';
import { FOV, POSA, SITIO, apuntar, type Encuadre, type Hueco, type Vista } from './encuadre';
import { GOLPE_BACULO, QUIETO, levantarMago, type Mago } from './mago';
import { terminar } from './reservas';
import { RADIO_SELLO, crearSellos } from './sellos';
import { MARCAS, geoMarca } from './magos';
import { TINTE_RIVAL } from './vestuario';
import { prendaPorId } from '../datos/prendas';
import type { Contexto } from './efectos/base';
import type { ElementoHechizo, Equipo } from '../contratos';

/** El jugador o un rival, por su puesto en `rivales` (el mismo de su marca). */
export type Quien = 'propio' | number;
export interface Duelo {
  /** Por su sitio en la fila, detrás del jugador. En la sala, `null` es un sitio libre: así, si se va uno, los demás no se mueven. */
  rivales: (Equipo | null)[];
  momento: 'presentacion' | 'final' | 'sala';
  /** Solo en el final. */
  gana?: Quien | 'empate';
  /** Solo en la sala, contando el sitio del jugador. */
  plazas?: 2 | 3 | 4;
  /** Solo en la sala, el jugador el primero y luego como `rivales`. Lo que falte es que no. */
  listos?: boolean[];
  ausentes?: boolean[];
}

/** `lado`: hacia la derecha de la pantalla; `lejos`: hacia el fondo; `giro`: hacia la derecha desde la cámara. */
interface Marca { lado: number; lejos: number; giro: number }

/** Lo que tarda la cámara en posarse en la presentación. */
const ACERCA = 3;
/** Cuándo hace su gesto cada uno, de izquierda a derecha. Todos caben en los 3 s. */
const GESTOS: Record<number, number[]> = { 2: [0.45, 1.35], 3: [0.35, 1, 1.65], 4: [0.3, 0.8, 1.3, 1.8] };
const SALUDA = 3.2;

/** En fila y en orden, el jugador el primero; con 3 y 4, en arco: los de los lados, más cerca de la cámara. */
const FILA: Record<number, Marca[]> = {
  2: [{ lado: -1.18, lejos: 0, giro: 0.85 }, { lado: 1.18, lejos: 0, giro: -0.85 }],
  3: [{ lado: -1.95, lejos: 0, giro: 0.75 }, { lado: 0, lejos: 0.55, giro: 0.12 }, { lado: 1.95, lejos: 0, giro: -0.75 }],
  4: [{ lado: -2.65, lejos: 0, giro: 0.75 }, { lado: -0.9, lejos: 0.5, giro: 0.35 }, { lado: 0.9, lejos: 0.5, giro: -0.35 }, { lado: 2.65, lejos: 0, giro: -0.75 }],
};
/** Los que no ganan, detrás de quien gana y sin que los tape, en su orden. */
const DETRAS: Record<number, number[]> = { 3: [-1.75, 1.75], 4: [-1.75, 1.7, 3.05] };
const ANCHOS: Record<number, number> = { 2: 4.15, 3: 5.6, 4: 7 };

/** La sala: en línea recta y de frente, para que las placas de la interfaz queden a la misma altura. */
const SEPARA = 1.75;
const SUBE_SALA = 0.19;
/** Ritmo con el que la fila y la cámara van a su nuevo sitio. */
const DESLIZA = 6;
/** Lo que tarda en aparecer quien entra. */
const APARECE = 0.4;
export const encuadreSala = (n: number): Encuadre => ({ ancho: (n - 1) * SEPARA + 2.05, alto: 2.95, y: 1.13, lado: 0, sube: SUBE_SALA });

/** El elemento que más viste: el de su gesto. Sin ninguno, 'neutro'. */
export function elementoDe(e: Equipo): ElementoHechizo {
  const cuenta = new Map<ElementoHechizo, number>();
  for (const id of [e.sombrero, e.ropaje, e.botas]) {
    const x = prendaPorId(id)?.elemento;
    if (x) cuenta.set(x, (cuenta.get(x) ?? 0) + 1);
  }
  return [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'neutro';
}

/** Lo que se ve de un equipo: si no cambia, el mago es el mismo. */
const ropaDe = (e: Equipo) => [e.personaje, e.sombrero, e.ropaje, e.botas, e.baculo].join('|');

/** Un sitio de la fila; el 0 es el del jugador, cuyo mago pone el escenario. */
interface Sitio {
  equipo: Equipo | null; ropa: string; mago: Mago | null; marca: THREE.Mesh | null;
  /** Dónde está ahora, hacia la derecha y hacia el fondo; sin poner aún, null. */
  lado: number | null; lejos: number;
  listo: boolean; ausente: boolean;
  /** De 0 a 1: aparecido, báculo plantado, sello encendido y a oscuras. */
  sale: number; planta: number; luz: number; sombra: number;
  /** Lo que falta para que el báculo toque el suelo. */
  golpe: number;
}
const sitioLibre = (): Sitio => ({ equipo: null, ropa: '', mago: null, marca: null, lado: null, lejos: 0, listo: false, ausente: false, sale: 1, planta: 0, luz: 0, sombra: 0, golpe: 0 });

export function crearPareja(escena: THREE.Scene, reducido: boolean) {
  let duelo: Duelo | null = null;
  const sitios = [sitioLibre(), sitioLibre(), sitioLibre(), sitioLibre()];
  /** Se liberan tras dibujar al que los sustituye: comparten programas. */
  const viejos: Mago[] = [];
  let sellos: ReturnType<typeof crearSellos> | null = null;
  const pintura = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false });
  let t = 0;
  let saludo = 0;
  let hechos: boolean[] = [];
  const punta = new THREE.Vector3();
  /** Lo que ocupa la fila de la sala; con otras plazas cambia poco a poco. */
  let fila: Encuadre | null = null;
  /** Desde dónde viene la cámara al pasar de la celebración a la sala. */
  let desde: Vista | null = null;
  let ultima: Vista | null = null;

  /** Puesto en la fila: 0 el jugador, y detrás los rivales. */
  const puesto = (quien: Quien) => (quien === 'propio' ? 0 : quien + 1);
  /** Puesto de quien gana, o -1 si nadie. */
  const primero = () => { const { gana } = duelo!; return gana === undefined || gana === 'empate' ? -1 : puesto(gana); };
  const enSala = () => duelo?.momento === 'sala';
  /** Sitios de la fila: en la sala, las plazas; si no, los que haya. */
  const cuantos = () => (enSala() ? THREE.MathUtils.clamp(duelo!.plazas ?? 4, 2, 4) : duelo!.rivales.length + 1);
  const acercar = (x: number, hasta: number, paso: number) => (reducido ? hasta : x < hasta ? Math.min(hasta, x + paso) : Math.max(hasta, x - paso));

  function marcaDe(p: number): Marca {
    const n = cuantos();
    if (enSala()) {
      const lado = (p - (n - 1) / 2) * SEPARA;
      return { lado, lejos: 0, giro: -lado * 0.1 };
    }
    const m = FILA[n][p];
    if (duelo!.momento === 'presentacion') return m;
    const g = primero();
    if (g < 0) return { ...m, giro: m.giro * 0.3 };
    // con dos, el otro se queda a su lado de siempre
    if (p === g) return { lado: 0, lejos: 0, giro: n === 2 ? (g ? -0.2 : 0.2) : 0 };
    const lado = n === 2 ? (p ? 1.75 : -1.75) : DETRAS[n][p > g ? p - 1 : p];
    return { lado, lejos: 1.9 + Math.max(0, Math.abs(lado) - 1.75) * 0.3, giro: -Math.sign(lado) * 0.55 };
  }

  function encuadre(): Encuadre {
    const n = cuantos();
    const g = duelo!.momento === 'final' ? primero() : -1;
    const base: Encuadre = { ancho: ANCHOS[n], alto: 2.68, y: 1.2, lado: 0 };
    if (g < 0) return base;
    return { ...base, ancho: [0, 0, 2.95, 4.2, 5.2][n], lado: n === 2 ? (g ? -0.5 : 0.5) : n === 4 ? 0.55 : 0 };
  }

  /** El gesto de su elemento, con un destello en el báculo y una onda a los pies. */
  function lucirse(mago: Mago, equipo: Equipo | null, c: Contexto): void {
    const elemento = equipo ? elementoDe(equipo) : 'neutro';
    const color = COLOR_ELEMENTO[elemento];
    mago.lanzar(elemento === 'neutro' ? 'tierra' : elemento, 'ofensiva');
    mago.grupo.updateMatrixWorld();
    mago.punta(punta);
    c.estrella(punta, 0xffffff, 0.9, 0.25);
    c.onda({ x: mago.grupo.position.x, y: 0, z: mago.grupo.position.z }, color, 1.5, 0.6);
    c.particulas.emitir(punta.x, punta.y, punta.z, { n: 26, color, color2: 0xffffff, rapidez: 3, vida: 0.7, tam: 0.08, estira: 2, peso: 2 });
  }

  function mover(mago: Mago, p: number, equipo: Equipo | null, dt: number, c: Contexto): void {
    const { momento } = duelo!;
    const m = marcaDe(p);
    const g = primero();
    const s = sitios[p];
    s.lado = m.lado;
    s.lejos = m.lejos;
    // a la derecha de la pantalla, +Z; hacia el fondo, +X
    mago.grupo.position.set(SITIO.x + m.lejos, 0, SITIO.z + m.lado);
    mago.grupo.scale.setScalar(1);
    mago.apagar(0);
    let giro = m.giro;
    let pitch = 0;
    if (momento === 'presentacion') {
      const cuando = GESTOS[cuantos()][p];
      // de cara al público, y al hacer su gesto se vuelve hacia los demás
      giro *= reducido ? 1 : 0.3 + 0.7 * suave((t - cuando + 0.4) / 0.45);
      if (!hechos[p] && t >= cuando) { hechos[p] = true; if (!reducido) lucirse(mago, equipo, c); }
    } else if (g >= 0 && p !== g) pitch = -0.45 * suave((t - 0.9) / 0.5) * (1 - suave((t - 1.9) / 0.6)); // una inclinación de cabeza
    mago.grupo.rotation.y = POSA + giro;
    mago.animar(dt, { ...QUIETO, pitch });
    mago.armar(0);
  }

  /** Un sitio de la sala, con mago o libre. */
  function moverEnSala(p: number, dt: number, c: Contexto): void {
    const s = sitios[p];
    const m = marcaDe(p);
    const hay = p < cuantos();
    const antes = s.lado;
    const k = reducido || s.lado === null ? 1 : 1 - Math.exp(-DESLIZA * dt);
    s.lado = s.lado === null ? m.lado : s.lado + (m.lado - s.lado) * k;
    s.lejos += (m.lejos - s.lejos) * k;
    if (s.golpe > 0 && (s.golpe -= dt) <= 0 && s.listo) {
      const pos = { x: SITIO.x + s.lejos, y: 0, z: SITIO.z + s.lado };
      c.onda(pos, COLOR.menta, 1.25, 0.5);
      c.particulas.emitir(pos.x, 0.1, pos.z, { n: 18, color: COLOR.menta, color2: 0xffffff, rapidez: 1.6, vida: 0.9, tam: 0.06, estira: 2, peso: -1 });
    }
    const encendido = !!s.mago && s.listo && s.golpe <= 0;
    s.luz = acercar(s.luz, encendido ? 1 : 0, dt / (encendido ? 0.18 : 0.3));
    s.planta = acercar(s.planta, s.listo ? 1 : 0, dt / 0.3);
    s.sombra = acercar(s.sombra, s.ausente ? 1 : 0, dt / 0.4);
    if (s.mago) s.sale = acercar(s.sale, 1, dt / APARECE);
    sellos!.poner(p, hay, s.lado, s.lejos, suave(s.luz));
    const { mago } = s;
    if (!mago) return;
    mago.grupo.visible = hay;
    mago.grupo.position.set(SITIO.x + s.lejos, 0, SITIO.z + s.lado);
    mago.grupo.scale.setScalar(Math.max(0.01, suave(s.sale)));
    mago.grupo.rotation.y = POSA + m.giro;
    mago.apagar(suave(s.sombra) * 0.72);
    // de cara a la cámara, su izquierda es la derecha de la pantalla
    const lado = antes === null || dt <= 0 ? 0 : (s.lado - antes) / dt;
    mago.animar(dt, { ...QUIETO, lado: Math.abs(lado) > 0.05 ? lado : 0, pitch: -0.5 * suave(s.sombra), planta: suave(s.planta) });
    mago.armar(0);
  }

  function desvestir(s: Sitio): void {
    if (s.mago) { s.mago.grupo.visible = false; viejos.push(s.mago); }
    s.mago = null;
    s.ropa = '';
  }
  /** El que se está haciendo en la sala, un trozo por fotograma para no dar un tirón. */
  let taller: { p: number; ropa: string; obra: Generator<void, Mago>; mago: Mago | null } | null = null;
  const hacer = (e: Equipo) => levantarMago(e, undefined, TINTE_RIVAL.neutro);
  function coser(): void {
    if (taller) {
      const s = sitios[taller.p];
      // ha vuelto a cambiar, o se ha ido
      if (!s.equipo || ropaDe(s.equipo) !== taller.ropa) descoser();
    }
    if (!taller) {
      const p = sitios.findIndex((s, i) => i > 0 && s.equipo && s.ropa !== ropaDe(s.equipo));
      if (p < 0) return;
      const e = sitios[p].equipo!;
      taller = { p, ropa: ropaDe(e), obra: hacer(e), mago: null };
    }
    // hecho del todo, sale en el siguiente
    if (taller.mago) {
      const { p, mago } = taller;
      taller = null;
      vestir(sitios[p], p, mago);
      return;
    }
    const r = taller.obra.next();
    if (r.done) taller.mago = r.value;
  }
  function descoser(): void {
    if (taller?.mago) liberar(taller.mago.grupo);
    taller = null;
  }
  function vestir(s: Sitio, p: number, nuevo = terminar(hacer(s.equipo!))): void {
    const antes = s.mago;
    if (antes) nuevo.imitar(antes);
    desvestir(s);
    s.mago = nuevo;
    s.ropa = ropaDe(s.equipo!);
    escena.add(nuevo.grupo);
    if (!s.marca) {
      s.marca = new THREE.Mesh(geoMarca(MARCAS[p - 1]), pintura);
      s.marca.renderOrder = 1;
      escena.add(s.marca);
    }
    s.marca.visible = false;
  }
  function barrer(): void {
    for (const v of viejos.splice(0)) { escena.remove(v.grupo); liberar(v.grupo); }
  }

  /** Pone al día la sala. `entra`: aún no se veía, así que nada se anima. */
  function ponerSala(nuevo: Duelo, entra: boolean): void {
    sitios.forEach((s, p) => {
      const equipo = p ? nuevo.rivales[p - 1] ?? null : null;
      const llega = p > 0 && !!equipo && !s.equipo;
      if (p && !equipo) desvestir(s);
      s.equipo = equipo;
      const esta = !p || !!equipo;
      const listo = esta && !!nuevo.listos?.[p];
      s.ausente = esta && !!nuevo.ausentes?.[p];
      if (llega || entra) {
        s.sale = !p || (entra && s.mago) ? 1 : 0;
        s.sombra = s.ausente ? 1 : 0;
        s.planta = s.luz = listo ? 1 : 0;
        s.golpe = 0;
      } else if (listo && !s.listo && !reducido) {
        s.golpe = GOLPE_BACULO;
        plantan.add(p);
      } else if (!listo) s.golpe = 0;
      s.listo = listo;
    });
  }
  /** Los que tienen que plantar el báculo en el próximo fotograma. */
  const plantan = new Set<number>();

  return {
    get activa() { return duelo !== null; },
    /** Punto del mundo de ese sitio, encima del mago o al borde de su sello; null si no lo hay. */
    ancla(quien: Quien, donde: 'cabeza' | 'suelo', propio: Mago | null, v: Vista, en: THREE.Vector3): THREE.Vector3 | null {
      const p = puesto(quien);
      const s = sitios[p];
      const mago = p ? s?.mago : propio;
      if (!duelo || p >= cuantos() || !s || (!mago && !enSala())) return null;
      const m = marcaDe(p);
      en.set(SITIO.x + (s.lado === null ? m.lejos : s.lejos), 0, SITIO.z + (s.lado ?? m.lado));
      if (donde === 'cabeza') en.y = (mago?.cabeza.alto ?? 2.1) + 0.15;
      // el borde de delante, tal como cae en la pantalla justo debajo de los pies
      else {
        const dx = v.x - en.x;
        const dz = v.z - en.z;
        const l = Math.hypot(dx, dz) || 1;
        en.x += (dx / l) * RADIO_SELLO;
        en.z += (dz / l) * RADIO_SELLO;
      }
      return en;
    },
    /** Devuelve false si no hay que empezar de nuevo: el mismo momento con los mismos rivales, o la sala, que se pone al día. */
    empezar(nuevo: Duelo): boolean {
      const antes = duelo;
      const rivales = nuevo.rivales.slice(0, 3);
      if (nuevo.momento !== 'sala') {
        const mismos = !!antes && antes.momento !== 'sala' && antes.rivales.length === rivales.length
          && rivales.every((e, i) => e && antes.rivales[i] && ropaDe(e) === ropaDe(antes.rivales[i]!));
        if (mismos && antes!.momento === nuevo.momento && antes!.gana === nuevo.gana) return false;
        duelo = { ...nuevo, rivales: rivales.filter((e) => e) };
        plantan.clear();
        descoser();
        desde = fila = null;
        sellos?.esconder();
        sitios.forEach((s, p) => {
          const equipo = p ? duelo!.rivales[p - 1] ?? null : null;
          Object.assign(s, { equipo, listo: false, ausente: false, sale: 1, planta: 0, luz: 0, sombra: 0, golpe: 0 });
          if (p && !equipo) { desvestir(s); if (s.marca) s.marca.visible = false; } else if (equipo && s.ropa !== ropaDe(equipo)) vestir(s, p);
        });
        t = saludo = 0;
        hechos = [];
        return true;
      }
      const entra = antes?.momento !== 'sala';
      duelo = { ...nuevo, rivales };
      sellos ??= crearSellos(escena);
      ponerSala(duelo, entra);
      if (!entra) return false;
      if (!antes) for (const s of sitios) s.lado = null;
      desde = antes && !reducido && ultima ? { ...ultima } : null;
      fila = null;
      t = 0;
      return true;
    },
    quitar(propio: Mago | null): void {
      duelo = null;
      propio?.apagar(0);
      propio?.grupo.scale.setScalar(1);
      if (propio) propio.grupo.visible = true;
      plantan.clear();
      descoser();
      sitios.forEach((s, p) => {
        desvestir(s);
        if (s.marca) { escena.remove(s.marca); s.marca.geometry.dispose(); } // la pintura es de todas
        sitios[p] = sitioLibre();
      });
      barrer();
      sellos?.quitar();
      sellos = desde = ultima = fila = null;
    },
    paso(dt: number, propio: Mago, equipo: Equipo | null, c: Contexto): void {
      barrer();
      t += dt;
      sitios[0].mago = propio;
      if (enSala()) {
        coser();
        for (const i of plantan) if (sitios[i].mago) { sitios[i].mago!.plantar(); plantan.delete(i); }
        sitios.forEach((s, i) => { if (s.marca) s.marca.visible = false; moverEnSala(i, dt, c); });
        sitios[0].mago = null;
        const meta = encuadreSala(cuantos());
        if (!fila || reducido) fila = meta;
        else fila = { ...meta, ancho: fila.ancho + (meta.ancho - fila.ancho) * (1 - Math.exp(-DESLIZA * dt)) };
        return;
      }
      mover(propio, 0, equipo, dt, c);
      propio.grupo.visible = true;
      sitios[0].mago = null;
      const magos = [propio];
      sitios.forEach(({ mago, marca }, p) => {
        if (!p || !mago) return;
        magos[p] = mago;
        mago.grupo.visible = true;
        mover(mago, p, sitios[p].equipo, dt, c);
        marca!.visible = true;
        marca!.position.set(mago.grupo.position.x, 0.03, mago.grupo.position.z);
        marca!.rotation.y = POSA;
      });
      if (duelo!.momento !== 'final' || t < saludo + 0.4 || (reducido && saludo > 0)) return;
      saludo += SALUDA;
      const g = primero();
      magos.forEach((m, p) => { if (g < 0 || g === p) m.saludar(); });
    },
    /** La cámara, sin muelle: en la presentación llega desde más lejos, más abajo y de lado; en la sala no se mueve sola. */
    mirar(v: Vista, hueco: Hueco | null, ancho: number, alto: number): void {
      ultima = v;
      if (enSala()) {
        apuntar(v, false, hueco, ancho, alto, undefined, fila ?? encuadreSala(cuantos()));
        if (!desde) return;
        const k = suave(t / 0.8);
        for (const c of Object.keys(v) as (keyof Vista)[]) v[c] = desde[c] + (v[c] - desde[c]) * k;
        if (k >= 1) desde = null;
        return;
      }
      apuntar(v, false, hueco, ancho, alto, undefined, encuadre());
      if (reducido) return;
      const { momento } = duelo!;
      const k = momento === 'presentacion' ? (1 - Math.min(1, t / ACERCA)) ** 3 : (1 - Math.min(1, t / 1.4)) ** 3 * 0.35;
      if (!k) return;
      const lejos = v.d * 0.3 * k;
      v.rumbo += 0.3 * k;
      v.fov = FOV;
      // gira alrededor de lo que mira
      const cx = SITIO.x;
      const cz = v.z;
      const plano = Math.cos(v.sube) * (v.d + lejos);
      v.x = cx + Math.sin(v.rumbo) * plano;
      v.z = cz + Math.cos(v.rumbo) * plano;
      v.y = Math.max(0.5, v.y - 0.6 * k);
      v.sube -= 0.09 * k;
      v.d += lejos;
    },
  };
}
