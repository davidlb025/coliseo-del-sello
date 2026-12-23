import type { Entrada, Vec3 } from '../contratos';
import { ACCIONES, ACCIONES_MANDO, ajustes, type Accion } from './ajustes';
import { GIRO_MANDO, curva, palanca, type Lectura } from './mando';
import { sensibilidad } from './sensibilidad';

/** Radianes por píxel de ratón con la sensibilidad a 1. */
const GIRO_POR_PIXEL = 0.0022;
const PITCH_MAXIMO = 1.3;
/** Con el ratón capturado, algún navegador suelta un evento suelto de cientos de píxeles: se descarta. */
const PICO = { minimo: 400, veces: 4 };

const HECHIZOS: Partial<Record<Accion, 0 | 1 | 2 | 3>> = { hechizo1: 0, hechizo2: 1, hechizo3: 2, hechizo4: 3 };

const acotar = (v: number, limite: number) => Math.min(limite, Math.max(-limite, v));
/** `Mouse0`…`Mouse4` son los botones del ratón y `Pad0`… los del mando. */
const delMando = (boton: number) => `Pad${boton}`;

/** Estado de teclado, ratón y mando. Los pulsos se conservan hasta que un paso de simulación los consume. */
export class Controles {
  yaw = 0;
  pitch = 0;
  private pulsadas = new Set<string>();
  private salto = false;
  private lanzar: Entrada['lanzar'] = null;
  private cambio: Entrada['cambioInventario'] = 0;
  private lanzador = false;
  private disparo = false; // una pulsación más corta que un paso también dispara
  private escudo = false;
  private previo = 0; // píxeles del movimiento anterior
  private botones: boolean[] | null = null; // null: todavía no se ha mirado el mando
  private andar = { x: 0, z: 0 };

  pulsar(codigo: string, repetida = false): boolean {
    const teclas = ajustes().teclas;
    const accion = ACCIONES.find((a) => teclas[a] === codigo);
    if (!accion) return false;
    this.pulsadas.add(codigo);
    if (!repetida) this.activar(accion);
    return true;
  }

  private activar(accion: Accion): void {
    const hueco = HECHIZOS[accion];
    if (hueco !== undefined) this.lanzar ??= hueco;
    else if (accion === 'saltar') this.salto = true;
    else if (accion === 'inventarioSiguiente') this.cambio = 1;
    else if (accion === 'inventarioAnterior') this.cambio = -1;
    else if (accion === 'lanzador') this.lanzador = true;
    else if (accion === 'dardo') this.disparo = true;
    else if (accion === 'egida') this.escudo = true;
  }

  soltar(codigo: string): void {
    this.pulsadas.delete(codigo);
  }

  /** `boton` es `MouseEvent.button`. */
  pulsarBoton(boton: number): boolean {
    return this.pulsar(`Mouse${boton}`);
  }

  soltarBoton(boton: number): void {
    this.soltar(`Mouse${boton}`);
  }

  raton(dx: number, dy: number): void {
    // Un salto imposible viene solo; un tirón rápido de verdad sigue en el evento siguiente y ese ya entra.
    const largo = Math.hypot(dx, dy);
    const pico = largo > PICO.minimo && largo > this.previo * PICO.veces;
    this.previo = largo;
    if (pico) return;
    const giro = GIRO_POR_PIXEL * sensibilidad();
    const { vertical, invertir } = ajustes().raton;
    this.girar(dx * giro, dy * giro * vertical * (invertir ? -1 : 1));
  }

  private girar(horizontal: number, abajo: number): void {
    this.yaw -= horizontal;
    this.pitch = acotar(this.pitch - abajo, PITCH_MAXIMO);
  }

  /** Una vez por fotograma. `dt` en segundos: la palanca gira a velocidad constante. */
  mando(lectura: Lectura | null, dt: number): void {
    if (!lectura) {
      for (const codigo of this.pulsadas) if (codigo.startsWith('Pad')) this.pulsadas.delete(codigo);
      this.botones = null;
      this.andar = { x: 0, z: 0 };
      return;
    }
    const { botones, zonaIzquierda, zonaDerecha, horizontal, vertical, invertir } = ajustes().mando;
    const antes = this.botones;
    this.botones = lectura.botones;
    // Lo que ya venía pulsado (la A de «Continuar») no cuenta hasta que se suelte.
    if (antes) {
      lectura.botones.forEach((pulsado, i) => {
        if (!pulsado) this.pulsadas.delete(delMando(i));
        else if (!antes[i]) {
          const accion = ACCIONES_MANDO.find((a) => botones[a].includes(i));
          if (!accion) return;
          this.pulsadas.add(delMando(i));
          this.activar(accion);
        }
      });
    }
    const [ix, iy, dx, dy] = lectura.ejes;
    const paso = palanca(ix, iy, zonaIzquierda);
    this.andar = { x: paso.x, z: -paso.y };
    const mira = curva(palanca(dx, dy, zonaDerecha));
    const radianes = (Math.PI / 180) * dt;
    this.girar(
      mira.x * GIRO_MANDO.horizontal * horizontal * radianes,
      mira.y * GIRO_MANDO.vertical * vertical * radianes * (invertir ? -1 : 1),
    );
  }

  limpiar(): void {
    this.pulsadas.clear();
    this.previo = 0;
    this.botones = null;
    this.andar = { x: 0, z: 0 };
    this.consumir();
  }

  private mantenida(accion: Accion): boolean {
    const { teclas, mando } = ajustes();
    const botones: number[] = (mando.botones as Partial<Record<Accion, number[]>>)[accion] ?? [];
    return this.pulsadas.has(teclas[accion]) || botones.some((b) => this.pulsadas.has(delMando(b)));
  }

  entrada(origenMira: Vec3, direccionMira: Vec3): Entrada {
    const eje = (mas: Accion, menos: Accion) => Number(this.mantenida(mas)) - Number(this.mantenida(menos));
    return {
      // Teclas y palanca se suman; la simulación ya limita la diagonal. `|| 0` evita un −0.
      mover: {
        x: acotar(eje('derecha', 'izquierda') + this.andar.x, 1) || 0,
        z: acotar(eje('adelante', 'atras') + this.andar.z, 1) || 0,
      },
      yaw: this.yaw,
      pitch: this.pitch,
      origenMira,
      direccionMira,
      saltar: this.salto || this.mantenida('saltar'),
      lanzar: this.lanzar,
      cambioInventario: this.cambio,
      alternarLanzador: this.lanzador,
      // El escudo solo ocupa un paso: el dardo mantenido sigue en el siguiente.
      basico: this.escudo ? 'escudo' : this.disparo || this.mantenida('dardo') ? 'proyectil' : null,
    };
  }

  /** Tras el primer paso: los pulsos no se repiten en los siguientes. */
  consumir(): void {
    this.salto = false;
    this.lanzar = null;
    this.cambio = 0;
    this.lanzador = false;
    this.disparo = false;
    this.escudo = false;
  }
}
