// Un solo proceso: sirve el juego compilado y `/ws` en el mismo puerto. Solo en 127.0.0.1 salvo con `--red`.
// Con la variable `PORT` (alojado, con un intermediario https delante): modo público en 0.0.0.0.
import { createServer, type IncomingMessage } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { isIP } from 'node:net';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { extname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { MAX_MENSAJE, PASO, PUERTO, RUTA_WS } from '../src/red/protocolo';
import { crearServidor, type Opciones } from './servidor';

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};
/** Pasos atrasados que se recuperan de golpe como mucho. */
const RECUPERAR = 5;
/** Sin contestar al ping en este tiempo, la conexión está muerta. */
const LATIDO = 2500;
/** Con más de esto sin salir, quien sea no está leyendo. */
const ATASCO = 1_000_000;

/** Lo que merece la pena comprimir; imágenes y fuentes ya lo están. */
const COMPRIMIBLES = new Set(['.html', '.js', '.css', '.json', '.svg', '.ttf']);
/** Con huella en el nombre (así los saca Vite): si cambia el contenido, cambia el nombre. */
const CON_HUELLA = /^\/assets\/.+-[A-Za-z0-9_-]{8}\.\w+$/;
/** Lo que se espera a que salga el aviso antes de cortar. */
const DESPEDIDA = 500;

interface Archivo { datos: Buffer; br?: Buffer; gzip?: Buffer }

export interface Arranque {
  puerto?: number;
  /** Escuchar en la red local. */
  red?: boolean;
  /** Alojado: se escucha para todos y la dirección de cada cual la dice el intermediario. */
  publico?: boolean;
  /** Alojado en Render, que tiene sus propias cabeceras. */
  render?: boolean;
  /** Dónde escuchar, si no es lo que toca por `red` y `publico`. */
  escucha?: string;
  /** Juego compilado; sin ella solo hay `/ws`. */
  carpeta?: string;
  opciones?: Opciones;
}

/**
 * El juego compilado, entero en memoria: quien juega no depende de lo que le pase a la carpeta (recompilar la
 * vacía y cambia los nombres). Para estrenar una versión se vuelve a arrancar.
 */
async function leerJuego(carpeta: string | undefined) {
  const archivos = new Map<string, Archivo>();
  if (!carpeta) return archivos;
  const raiz = resolve(carpeta);
  for (const e of await readdir(raiz, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const ruta = join(e.parentPath, e.name);
    const archivo: Archivo = { datos: await readFile(ruta) };
    // Una sola vez, al arrancar.
    if (COMPRIMIBLES.has(extname(e.name)) && archivo.datos.length > 1024) {
      archivo.br = await promisify(brotliCompress)(archivo.datos, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
      archivo.gzip = await promisify(gzip)(archivo.datos, { level: 9 });
    }
    archivos.set(`/${relative(raiz, ruta).split(sep).join('/')}`, archivo);
  }
  if (!archivos.has('/index.html')) throw new Error(`No hay juego compilado en ${raiz}: falta index.html.`);
  return archivos;
}

/** Las de la red primero (las de casa antes que las de adaptadores virtuales): son las que sirven para invitar. */
export function direccionesDe(puerto: number, red: boolean, interfaces: ReturnType<typeof networkInterfaces>): string[] {
  const peso = (ip: string) => (ip.startsWith('192.168.56.') ? 3 : ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
  const fuera = !red ? [] : Object.values(interfaces).flatMap((l) => l ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => i.address).sort((a, b) => peso(a) - peso(b));
  return [...fuera, 'localhost'].map((d) => `http://${d}:${puerto}/`);
}

/**
 * La dirección de quien se conecta, para los topes por casa. Alojado, el enchufe es del intermediario y la
 * dice una cabecera; solo vale lo que ponga él, nunca lo que el cliente pueda haber escrito.
 *
 * Render no lo documenta. Lo observado (github.com/johnbeynon/header-test): su borde rechaza un
 * `CF-Connecting-IP` falso y reescribe `True-Client-IP`; en `X-Forwarded-For` conserva lo que mande el cliente
 * y añade detrás varios saltos suyos. En otro alojamiento, con un intermediario, lo suyo es lo último de la lista.
 */
export function direccionDe(peticion: Pick<IncomingMessage, 'headers' | 'socket'>, publico: boolean, render: boolean): string {
  const enchufe = peticion.socket.remoteAddress ?? '?';
  if (!publico) return enchufe;
  const una = (nombre: string) => String(peticion.headers[nombre] ?? '').split(',').at(-1)!.trim();
  const dicha = render ? una('cf-connecting-ip') || una('true-client-ip') : una('x-forwarded-for');
  return isIP(dicha) ? dicha : enchufe;
}

/** Lo que dicen el entorno y la orden sobre dónde y cómo escuchar. */
export function configuracion(env: Record<string, string | undefined>, argv: string[]) {
  const publico = !!env.PORT;
  return {
    publico, render: !!env.RENDER, red: !publico && argv.includes('--red'),
    puerto: Number(publico ? env.PORT : env.PUERTO) || PUERTO, escucha: env.ESCUCHA,
  };
}

export async function arrancar({ puerto = PUERTO, red = false, publico = false, render = false, escucha, carpeta, opciones }: Arranque = {}) {
  // Las direcciones se saben al escuchar; el servidor las lee de aquí en cada saludo.
  const acceso = { red, publico, direcciones: [] as string[] };
  const juego = crearServidor({ acceso, ...opciones });
  const archivos = await leerJuego(carpeta);
  const http = createServer((peticion, respuesta) => {
    try {
      if (peticion.method !== 'GET' && peticion.method !== 'HEAD') throw new Error('nada');
      let pedida = decodeURIComponent(new URL(peticion.url ?? '/', 'http://x').pathname);
      // Para que el alojamiento sepa que sigue vivo sin bajarse la portada.
      if (pedida === '/salud') return void respuesta.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end('ok');
      if (pedida.endsWith('/')) pedida += 'index.html';
      // Solo existe lo que se leyó al arrancar: no hay forma de salirse de la carpeta.
      const archivo = archivos.get(pedida);
      if (!archivo) throw new Error('no está');
      const admite = String(peticion.headers['accept-encoding'] ?? '');
      const como = archivo.br && /\bbr\b/.test(admite) ? 'br' : archivo.gzip && /\bgzip\b/.test(admite) ? 'gzip' : null;
      const datos = como ? archivo[como]! : archivo.datos;
      respuesta.writeHead(200, {
        'content-type': TIPOS[extname(pedida)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff',
        'content-length': datos.length, ...(como ? { 'content-encoding': como } : {}), ...(archivo.br ? { vary: 'accept-encoding' } : {}),
        // La portada, nunca: que no se quede una vieja pidiendo archivos que ya no están.
        'cache-control': CON_HUELLA.test(pedida) ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      respuesta.end(datos);
    } catch {
      respuesta.writeHead(404, { 'content-type': 'text/plain' });
      respuesta.end('No encontrado');
    }
  });

  let apagando = false;
  // Las fotos son muy repetitivas: comprimidas pesan la cuarta parte.
  const ws = new WebSocketServer({
    noServer: true, maxPayload: MAX_MENSAJE * 2,
    perMessageDeflate: { threshold: 512, zlibDeflateOptions: { level: 1 } },
  });
  http.on('upgrade', (peticion, socket, cabeza) => {
    // Otra página abierta en el navegador no puede usar este servidor.
    const origen = peticion.headers.origin;
    let propio = !origen;
    try {
      propio ||= new URL(origen!).host === peticion.headers.host;
    } catch {
      propio = false;
    }
    // Un corte en seco antes de que `ws` se haga cargo tampoco puede tumbar nada.
    socket.on('error', () => socket.destroy());
    if (peticion.url !== RUTA_WS || !propio || apagando) return void socket.destroy();
    ws.handleUpgrade(peticion, socket, cabeza, (s) => {
      // Lo primero: una trama rota emite «error», y sin quien lo oiga se cierra el proceso entero. También
      // en las conexiones que se van a rechazar.
      s.on('error', () => s.terminate());
      let viva = true;
      const conexion = juego.conectar(
        (datos) => {
          if (s.readyState !== s.OPEN) return;
          if (s.bufferedAmount > ATASCO) return s.terminate();
          s.send(datos);
        },
        () => s.close(),
        direccionDe(peticion, publico, render),
      );
      if (!conexion) return;
      const latido = setInterval(() => {
        if (!viva) return s.terminate();
        viva = false;
        s.ping();
      }, LATIDO);
      s.on('pong', () => { viva = true; });
      s.on('message', (datos, binario) => { viva = true; if (!binario) conexion.recibir(datos.toString()); });
      s.on('close', () => { clearInterval(latido); conexion.cerrada(); });
    });
  });

  // 60 pasos por segundo. El reloj del sistema no es tan fino: se acumula y se recupera.
  let anterior = performance.now();
  let acumulado = 0;
  /** Milisegundos de cada paso: el peor y la suma, para las pruebas de carga. */
  const medida = { pasos: 0, total: 0, peor: 0, muestras: [] as number[] };
  const reloj = setInterval(() => {
    const ahora = performance.now();
    acumulado = Math.min(acumulado + (ahora - anterior) / 1000, PASO * RECUPERAR);
    anterior = ahora;
    while (acumulado >= PASO) {
      acumulado -= PASO;
      const antes = performance.now();
      juego.paso();
      const ms = performance.now() - antes;
      medida.pasos++;
      medida.total += ms;
      medida.peor = Math.max(medida.peor, ms);
      // El último minuto largo, para sacar percentiles.
      medida.muestras[medida.pasos % 4096] = ms;
    }
  }, 4);

  const equipo = escucha ?? (red || publico ? '0.0.0.0' : '127.0.0.1');
  await new Promise<void>((listo, fallo) => {
    http.once('error', fallo);
    http.listen(puerto, equipo, listo);
  });
  const real = (http.address() as { port: number }).port;
  const direcciones = direccionesDe(real, red, networkInterfaces());
  // Alojado no se cuentan las direcciones de dentro.
  acceso.direcciones = publico ? [] : direcciones;

  async function cerrar() {
    clearInterval(reloj);
    for (const s of ws.clients) s.terminate();
    http.closeAllConnections();
    await new Promise((listo) => http.close(listo));
  }

  return {
    puerto: real,
    direcciones,
    juego,
    medida,
    cerrar,
    /** El alojamiento para el proceso: se dice a quien esté y se cierra. */
    async apagar() {
      apagando = true;
      clearInterval(reloj);
      juego.avisarCierre();
      for (const s of ws.clients) s.close(1012);
      await new Promise((listo) => setTimeout(listo, DESPEDIDA));
      await cerrar();
    },
  };
}

// Ejecutado a mano (`npm run servidor [-- --red]`) o por el alojamiento (`npm start` con `PORT`).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const como = configuracion(process.env, process.argv);
  arrancar({ ...como, carpeta: 'dist' }).then(({ direcciones, puerto, apagar }) => {
    for (const senal of ['SIGTERM', 'SIGINT'] as const) process.once(senal, () => void apagar().then(() => process.exit(0)));
    if (como.publico) return console.log(`Coliseo del Sello en el puerto ${puerto} (modo público).`);
    console.log(`Coliseo del Sello en ${direcciones.at(-1)}`);
    if (como.red) {
      console.log('Desde otro equipo de tu red:');
      for (const d of direcciones.slice(0, -1)) console.log(`  ${d}`);
    } else console.log('Solo este equipo. Para la red local: npm run servidor -- --red');
  }, (e: NodeJS.ErrnoException) => {
    console.error(e.code === 'EADDRINUSE' ? `El puerto ${como.puerto} está ocupado. Cierra el otro servidor o usa PUERTO=otro.` : e);
    process.exit(1);
  });
}
