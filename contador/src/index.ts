import { DurableObject } from 'cloudflare:workers';

export interface Env {
  CONTADOR: DurableObjectNamespace<Contador>;
  CLAVE_STATS: string;
}

// Mismos ids de categoría que CATEGORIAS en ui/app.js, más "otros" (sección «Más aparatos»).
const CATEGORIAS = new Set(['ventilador', 'aire', 'luces', 'otros']);

const ORIGENES_PERMITIDOS = [
  'https://gisellvel.github.io',
  'https://nuevasnarrativasec.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

export class Contador extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS conteos (
          clave TEXT PRIMARY KEY,
          total INTEGER NOT NULL DEFAULT 0
        )
      `);
    });
  }

  private sumar(clave: string): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO conteos (clave, total) VALUES (?, 1)
       ON CONFLICT(clave) DO UPDATE SET total = total + 1`,
      clave,
    );
  }

  async hit(categoria: string | null): Promise<void> {
    this.sumar('total');
    if (categoria && CATEGORIAS.has(categoria)) this.sumar(categoria);
  }

  async stats(): Promise<Record<string, number>> {
    const filas = this.ctx.storage.sql
      .exec<{ clave: string; total: number }>('SELECT clave, total FROM conteos')
      .toArray();
    return Object.fromEntries(filas.map((f) => [f.clave, f.total]));
  }

  async reiniciar(): Promise<void> {
    this.ctx.storage.sql.exec('DELETE FROM conteos');
  }
}

function cabecerasCors(origin: string | null): HeadersInit {
  const permitido = origin && ORIGENES_PERMITIDOS.includes(origin) ? origin : ORIGENES_PERMITIDOS[0];
  return {
    'access-control-allow-origin': permitido,
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'origin',
  };
}

const NOMBRES = { total: 'Aperturas totales', ventilador: 'Ventiladores', aire: 'Aire acondicionado', luces: 'Luces navideñas', otros: 'Otros aparatos' } as const;

function paginaStats(datos: Record<string, number>): string {
  const orden = ['total', 'ventilador', 'aire', 'luces', 'otros'];
  const filas = orden
    .filter((c) => c in datos || c === 'total')
    .map((c) => `<tr><td>${NOMBRES[c as keyof typeof NOMBRES] ?? c}</td><td>${datos[c] ?? 0}</td></tr>`)
    .join('');
  return `<!DOCTYPE html><html lang="es"><meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Uso de la calculadora</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:2rem;color:#222}table{border-collapse:collapse}td{padding:.35rem 1.2rem .35rem 0;border-bottom:1px solid #ddd}td:last-child{text-align:right;font-variant-numeric:tabular-nums}tr:first-child td{font-weight:700}</style>
<h1>La cuenta del calor: uso</h1>
<table>${filas}</table>`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cabecerasCors(origin) });
    }

    const stub = env.CONTADOR.getByName('principal');

    if (url.pathname === '/hit' && request.method === 'POST') {
      let categoria: string | null = null;
      try {
        const cuerpo = await request.json<{ categoria?: string | null }>();
        categoria = typeof cuerpo?.categoria === 'string' ? cuerpo.categoria : null;
      } catch {
        // cuerpo vacío o inválido: se cuenta igual como apertura sin categoría
      }
      await stub.hit(categoria);
      return new Response(null, { status: 204, headers: cabecerasCors(origin) });
    }

    if (url.pathname === '/stats' && request.method === 'GET') {
      if (url.searchParams.get('clave') !== env.CLAVE_STATS) {
        return new Response('No autorizado', { status: 403 });
      }
      const datos = await stub.stats();
      if (url.searchParams.get('formato') === 'json') {
        return Response.json(datos);
      }
      return new Response(paginaStats(datos), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }

    if (url.pathname === '/stats' && request.method === 'DELETE') {
      if (url.searchParams.get('clave') !== env.CLAVE_STATS) {
        return new Response('No autorizado', { status: 403 });
      }
      await stub.reiniciar();
      return new Response(null, { status: 204 });
    }

    return new Response('No encontrado', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
