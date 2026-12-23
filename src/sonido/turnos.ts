const PRESUPUESTO = 3;

function siguienteTarea(): Promise<void> {
  const entorno = globalThis as typeof globalThis & { scheduler?: { yield?(): Promise<void> } };
  if (entorno.scheduler?.yield) return entorno.scheduler.yield();
  if (typeof MessageChannel !== 'function') return new Promise(resolver => setTimeout(resolver, 0));
  return new Promise(resolver => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolver();
    };
    port2.postMessage(null);
  });
}

export class Turnos {
  private inicio = performance.now();
  private maximo = 0;
  cesiones = 0;

  get maximoMs(): number { return Math.max(this.maximo, performance.now() - this.inicio); }

  revisar(): Promise<void> | undefined {
    if (performance.now() - this.inicio >= PRESUPUESTO) return this.ceder();
  }

  async ceder(): Promise<void> {
    this.maximo = this.maximoMs;
    this.cesiones++;
    await siguienteTarea();
    this.inicio = performance.now();
  }
}
