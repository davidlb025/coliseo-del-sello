// Monstruos de la partida: los crea antes de empezar, los anima y dice dónde está su boca.
import * as THREE from 'three';
import { liberar } from '../comun';
import { crearDragon } from './gestoDragon';
import { crearGolem } from './gestoGolem';
import type { FiguraMonstruo } from './figura';
import type { Contexto } from '../efectos/base';
import type { Combate, EstadoMonstruo, MonstruoId, Vec3 } from '../../contratos';

/** Opacidad que baja deprisa y, al dejar de estorbar, espera un poco y vuelve despacio. */
class Opacidad {
  valor = 1;
  estorba = false;
  private espera = 0;
  constructor(private readonly minimo: number) {}
  paso(estorba: boolean, dt: number, minimo = this.minimo): number {
    this.estorba = estorba;
    this.espera = estorba ? 0.4 : Math.max(0, this.espera - dt);
    const meta = this.espera > 0 ? minimo : 1;
    this.valor += (meta - this.valor) * (1 - Math.exp(-dt * (meta < this.valor ? 14 : 6)));
    if (Math.abs(meta - this.valor) < 0.004) this.valor = meta;
    return this.valor;
  }
}

export function crearMonstruos(escena: THREE.Scene, combate: Combate | undefined, c: Contexto) {
  const libres: { tipo: MonstruoId; figura: FiguraMonstruo }[] = [];
  const puestos = new Map<string, FiguraMonstruo>();
  const crear = (tipo: MonstruoId): FiguraMonstruo => {
    const figura = tipo === 'golem-coloso' ? crearGolem() : crearDragon(tipo === 'dragon-de-tormenta');
    figura.grupo.visible = false;
    escena.add(figura.grupo);
    return figura;
  };
  for (const f of combate?.enemigos ?? []) if (f.tipo === 'monstruo') libres.push({ tipo: f.monstruo, figura: crear(f.monstruo) });
  const v = new THREE.Vector3();
  /** Boca en ejes de la cabeza. */
  const BOCA = new THREE.Vector3(0, -0.12, 1.25);
  let mareo = 0;

  /** Metros de aire entre la cámara y el cuerpo: 0 o menos, dentro. */
  function holgura(e: EstadoMonstruo, f: FiguraMonstruo): number {
    const o = c.camara.position;
    let d = Math.max(Math.hypot(o.x - e.pos.x, o.z - e.pos.z) - e.radio, o.y - e.pos.y - e.alto);
    // brazos, cuello, alas y cola se salen del cilindro
    for (const h of f.malla.skeleton.bones) d = Math.min(d, v.setFromMatrixPosition(h.matrixWorld).distanceTo(o) - 0.75);
    return d;
  }
  const opacidades = new Map<string, Opacidad>();

  return {
    /** Todos, para compilar su versión translúcida antes de empezar. */
    velarTodo(alfa: number): void { for (const x of libres) x.figura.velar(alfa); },
    /** Con la cámara dentro o pegada, el monstruo se transparenta: se ven sus ojos, sus grietas y los avisos del suelo. */
    velar(lista: EstadoMonstruo[], dt: number): void {
      for (const e of lista) {
        const f = puestos.get(e.id);
        if (!f) continue;
        let o = opacidades.get(e.id);
        if (!o) opacidades.set(e.id, o = new Opacidad(0.2));
        const d = holgura(e, f);
        f.velar(o.paso(d < 1.3, dt, 0.2 + 0.8 * THREE.MathUtils.smoothstep(d, 0.3, 1.3)));
      }
    },
    golpear: (id: string, cantidad: number) => puestos.get(id)?.golpear(cantidad),
    lanzar: (id: string) => puestos.get(id)?.lanza(),
    furia(id: string, pos: Vec3): void {
      const f = puestos.get(id);
      if (!f) return;
      f.furia();
      const tierra = !f.boca;
      const color = tierra ? 0xffb23e : f.tormenta ? 0x7fe8ff : 0xff7a2b;
      c.onda({ x: pos.x, y: 0, z: pos.z }, color, 7, 0.7);
      c.estrella({ x: pos.x, y: pos.y + 2.2, z: pos.z }, 0xffffff, 3, 0.3);
      c.particulas.emitir(pos.x, pos.y + 2, pos.z, { n: 70, color, color2: 0xffffff, rapidez: 10, vida: 1, tam: 0.14, estira: 2.4, peso: 4, radio: 1 });
    },
    actualizar(lista: EstadoMonstruo[], dt: number): void {
      for (const e of lista) {
        let f = puestos.get(e.id);
        if (!f) {
          const i = libres.findIndex((x) => x.tipo === e.tipo);
          f = i >= 0 ? libres.splice(i, 1)[0].figura : crear(e.tipo);
          f.grupo.visible = true;
          puestos.set(e.id, f);
        }
        f.animar(e, dt, c);
        if (f.boca) {
          f.boca.updateWorldMatrix(true, false);
          v.copy(BOCA).applyMatrix4(f.boca.matrixWorld);
          let b = c.bocas.get(e.id);
          if (!b) c.bocas.set(e.id, b = { x: 0, y: 0, z: 0 });
          b.x = v.x; b.y = v.y; b.z = v.z;
        }
        if (e.accion?.id === 'aturdido' && e.reaparece <= 0) {
          // estrellas que giran sobre la cabeza
          mareo += dt;
          const cab = e.cabeza?.pos ?? (f.boca ? c.bocas.get(e.id)! : { x: e.pos.x + Math.sin(e.yaw) * 0.7, y: e.pos.y + 2.9, z: e.pos.z + Math.cos(e.yaw) * 0.7 });
          for (let i = 0; i < 3; i++) {
            const a = mareo * 4.5 + i * 2.094;
            c.particulas.emitir(cab.x + Math.sin(a) * 0.95, cab.y + 1.15 + Math.sin(a * 2) * 0.08, cab.z + Math.cos(a) * 0.95, { n: 1, color: 0xffe27a, color2: 0xffffff, rapidez: 0.1, vida: 0.2, tam: 0.17, peso: 0 });
          }
        }
      }
      if (puestos.size <= lista.length) return;
      for (const [id, f] of puestos) if (!lista.some((e) => e.id === id)) { escena.remove(f.grupo); liberar(f.grupo); f.malla.skeleton.dispose(); puestos.delete(id); c.bocas.delete(id); opacidades.delete(id); }
    },
    destruir(): void { for (const f of [...puestos.values(), ...libres.map((x) => x.figura)]) f.malla.skeleton.dispose(); },
  };
}
