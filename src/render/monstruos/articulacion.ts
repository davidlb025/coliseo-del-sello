// Cinemática inversa de los monstruos: patas de dos huesos y cuello de varios.
// Los huesos no llevan giro en reposo: basta con saber hacia dónde apuntaba cada uno y hacia dónde debe apuntar.
import * as THREE from 'three';

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const eje = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();

/** Pata: `alto` → `bajo` → `pie`. `meta` y `polo`, en el espacio del padre de `alto`. */
export class Pata {
  private l1: number;
  private l2: number;
  private d1: THREE.Vector3;
  private d2: THREE.Vector3;
  constructor(private alto: THREE.Bone, private bajo: THREE.Bone, private pie: THREE.Bone) {
    this.l1 = bajo.position.length();
    this.l2 = pie.position.length();
    this.d1 = bajo.position.clone().normalize();
    this.d2 = pie.position.clone().normalize();
  }
  /** `giroPie`: orientación del pie en el espacio del padre. */
  llevar(meta: THREE.Vector3, polo: THREE.Vector3, giroPie: THREE.Quaternion): void {
    const { l1, l2 } = this;
    a.subVectors(meta, this.alto.position);
    const d = THREE.MathUtils.clamp(a.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.01);
    a.normalize();
    // rodilla: en el plano de la meta y el polo
    eje.copy(polo).addScaledVector(a, -polo.dot(a)).normalize();
    const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    b.copy(a).multiplyScalar(cos * l1).addScaledVector(eje, Math.sqrt(Math.max(0, 1 - cos * cos)) * l1);
    a.multiplyScalar(d).sub(b).normalize(); // de la rodilla al pie
    b.normalize();
    q0.setFromUnitVectors(this.d1, b);
    this.alto.quaternion.copy(q0);
    q1.setFromUnitVectors(this.d2, a);
    this.bajo.quaternion.copy(q0).invert().multiply(q1);
    this.pie.quaternion.copy(q1).invert().multiply(giroPie);
  }
}

/** Cuello: parte siempre de su curva de reposo y la estira hasta la meta, así no baila de un fotograma a otro. */
export class Cuello {
  private base: THREE.Vector3[];
  private puntos: THREE.Vector3[];
  private largos: number[];
  private rumbos: THREE.Vector3[];
  private giros: THREE.Quaternion[];
  /** `huesos` y al final la cabeza. */
  constructor(private huesos: THREE.Bone[]) {
    const p = new THREE.Vector3();
    this.base = huesos.map((h) => p.add(h.position).clone());
    this.puntos = this.base.map((v) => v.clone());
    this.largos = this.base.slice(1).map((v, i) => v.distanceTo(this.base[i]));
    this.rumbos = this.base.slice(1).map((v, i) => v.clone().sub(this.base[i]).normalize());
    this.giros = this.rumbos.map(() => new THREE.Quaternion());
  }
  /** Meta de la articulación de la cabeza y su orientación, en el espacio del padre del primer hueso. */
  llevar(meta: THREE.Vector3, giro: THREE.Quaternion): void {
    const { puntos: p, base, largos } = this;
    const n = p.length - 1;
    // la curva de partida ya apunta a la meta: el giro se reparte por todo el cuello
    a.subVectors(base[n], base[0]).normalize();
    b.subVectors(meta, base[0]).normalize();
    q0.setFromUnitVectors(a, b);
    for (let i = 1; i <= n; i++) p[i].subVectors(base[i], base[0]).applyQuaternion(q0).add(base[0]);
    for (let k = 0; k < 6; k++) {
      p[n].copy(meta);
      for (let i = n - 1; i >= 0; i--) p[i].sub(p[i + 1]).normalize().multiplyScalar(largos[i]).add(p[i + 1]);
      p[0].copy(base[0]);
      for (let i = 1; i <= n; i++) p[i].sub(p[i - 1]).normalize().multiplyScalar(largos[i - 1]).add(p[i - 1]);
    }
    for (let i = 0; i < n; i++) {
      this.giros[i].setFromUnitVectors(this.rumbos[i], a.subVectors(p[i + 1], p[i]).normalize());
      if (i) this.huesos[i].quaternion.copy(this.giros[i - 1]).invert().multiply(this.giros[i]);
      else this.huesos[0].quaternion.copy(this.giros[0]);
    }
    this.huesos[n].quaternion.copy(this.giros[n - 1]).invert().multiply(giro);
  }
}
