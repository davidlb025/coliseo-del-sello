// Objetos creados antes de empezar y reutilizados: durante la partida no se crea ni se libera nada.
import * as THREE from 'three';

export interface Reservable { objeto: THREE.Object3D }

export class Reserva<T extends Reservable> {
  private libres: T[] = [];
  constructor(private escena: THREE.Object3D, private crear: () => T, cantidad: number) {
    for (let i = 0; i < cantidad; i++) this.libres.push(this.nuevo());
  }
  private nuevo(): T {
    const t = this.crear();
    t.objeto.visible = false;
    this.escena.add(t.objeto);
    return t;
  }
  /** Uno más en reserva. */
  crecer(): T {
    const t = this.nuevo();
    this.libres.push(t);
    return t;
  }
  /** Si se agota, crece: es preferible a que un hechizo no se vea. */
  tomar(): T {
    const t = this.libres.pop() ?? this.nuevo();
    t.objeto.visible = true;
    return t;
  }
  soltar(t: T): void {
    t.objeto.visible = false;
    this.libres.push(t);
  }
}

/** Reservas del mismo tipo repartidas por clave (un hechizo, una forma...). */
export class Reservas<T extends Reservable> {
  private mapa = new Map<string, Reserva<T>>();
  constructor(private escena: THREE.Object3D, private crear: (clave: string) => T) {}
  preparar(clave: string, cantidad: number): Reserva<T> {
    let r = this.mapa.get(clave);
    if (!r) this.mapa.set(clave, r = new Reserva(this.escena, () => this.crear(clave), cantidad));
    return r;
  }
  /** Lo mismo que `preparar`, de uno en uno. */
  *llenar(clave: string, cantidad: number): Generator<void, void> {
    if (this.mapa.has(clave)) return;
    const r = this.preparar(clave, 0);
    for (let i = 0; i < cantidad; i++) { r.crecer(); yield; }
  }
  tomar(clave: string): T { return this.preparar(clave, 1).tomar(); }
  soltar(clave: string, t: T): void { this.preparar(clave, 0).soltar(t); }
}

/**
 * Sube a la tarjeta lo que cuelga de `objeto` aprovechando un dibujo normal: lo enseña a tamaño cero.
 * Devuelve cómo dejarlo como estaba, para después de dibujar.
 */
export function asomar(objeto: THREE.Object3D): () => void {
  const cambios: [THREE.Object3D, boolean, boolean][] = [];
  objeto.traverse((o) => {
    cambios.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  const escala = objeto.scale.clone();
  objeto.scale.setScalar(0);
  return () => {
    objeto.scale.copy(escala);
    for (const [o, visible, recorte] of cambios) { o.visible = visible; o.frustumCulled = recorte; }
  };
}

/** Objetos que se suben en cada dibujo de `calentarPorPartes`. */
const LOTE = 4;
/** Como `calentar`, sin parar la página: compila sin esperar y sube unos pocos objetos cada vez. Cede con `true` mientras compila. */
export function* calentarPorPartes(renderer: THREE.WebGLRenderer, escena: THREE.Scene, camara: THREE.Camera): Generator<boolean | void, void> {
  const partes = escena.children.flatMap((o) => ((o as THREE.Light).isLight ? [] : o.name === 'coliseo' ? o.children : [o]));
  let faltan = 0;
  for (const o of partes) {
    faltan++;
    renderer.compileAsync(o, camara, escena).finally(() => { faltan--; });
    yield;
  }
  while (faltan) yield true;
  const veia = partes.map((o) => o.visible);
  for (let i = 0; i < partes.length; i += LOTE) {
    partes.forEach((o) => { o.visible = false; });
    const guardar = partes.slice(i, i + LOTE).map(asomar);
    try { renderer.render(escena, camara); } finally {
      guardar.forEach((g) => g());
      partes.forEach((o, n) => { o.visible = veia[n]; });
    }
    yield;
  }
}

/** Hace de una vez una obra pensada para ir a trozos. */
export function terminar<T>(obra: Generator<unknown, T>): T {
  for (;;) { const r = obra.next(); if (r.done) return r.value; }
}

/**
 * Dibuja una vez toda la escena, también lo oculto, para que los programas (color y sombra),
 * las geometrías y los materiales estén en la tarjeta gráfica antes del primer lanzamiento.
 */
export function calentar(renderer: THREE.WebGLRenderer, escena: THREE.Scene, camara: THREE.Camera): void {
  const cambios: [THREE.Object3D, boolean, boolean][] = [];
  escena.traverse((o) => {
    if (o.visible && !o.frustumCulled) return;
    cambios.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  // compile() lanza todas las compilaciones a la vez; el dibujo posterior solo espera a la más lenta
  renderer.compile(escena, camara);
  renderer.render(escena, camara);
  for (const [o, visible, recorte] of cambios) {
    o.visible = visible;
    o.frustumCulled = recorte;
  }
}
