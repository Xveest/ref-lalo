import * as auth from './handlers/auth.js';
import * as productos from './handlers/productos.js';
import * as reportes from './handlers/reportes.js';
import * as ventas from './handlers/ventas.js';
import { checkSameOrigin, errorJson } from './lib/http.js';
import { leerSesion, verifySession } from './lib/sesion.js';

const RE_ID = '(\\d+)';

/**
 * Tabla de rutas de la API. Cada entrada: [método, expresión de ruta, manejador].
 * Los manejadores reciben ({ request, env, url, params }).
 */
const RUTAS = [
  ['POST', '/api/logout', ({ request }) => auth.logout(request)],
  ['GET', '/api/productos', ({ url, env }) => productos.listar(url, env)],
  ['POST', '/api/productos', ({ request, env }) => productos.crear(request, env)],
  ['PATCH', `/api/productos/${RE_ID}`, ({ params, request, env }) => productos.actualizar(params[0], request, env)],
  ['POST', '/api/ventas', ({ request, env }) => ventas.registrar(request, env)],
  ['POST', `/api/ventas/${RE_ID}/anular`, ({ params, env }) => ventas.anular(params[0], env)],
  ['GET', '/api/dia', ({ url, env }) => ventas.dia(url, env)],
  ['GET', '/api/historial', ({ url, env }) => reportes.historial(url, env)],
  ['GET', '/api/export.csv', ({ url, env }) => reportes.exportarCsv(url, env)],
].map(([metodo, patron, manejador]) => ({ metodo, re: new RegExp(`^${patron}$`), manejador }));

async function atenderApi(request, env, url) {
  if (!env.APP_PASSWORD || !env.SESSION_SECRET) {
    return errorJson('Falta configurar APP_PASSWORD o SESSION_SECRET en el entorno.', 500);
  }

  const metodo = request.method.toUpperCase();
  if (metodo !== 'GET' && metodo !== 'HEAD' && metodo !== 'OPTIONS' && !checkSameOrigin(request)) {
    return errorJson('Origen de petición no permitido.', 403);
  }

  if (url.pathname === '/api/login' && metodo === 'POST') {
    return auth.login(request, env);
  }

  if (!(await verifySession(leerSesion(request), env.SESSION_SECRET))) {
    return errorJson('Sesión requerida o vencida.', 401);
  }

  for (const ruta of RUTAS) {
    if (ruta.metodo !== metodo) continue;
    const m = url.pathname.match(ruta.re);
    if (m) return ruta.manejador({ request, env, url, params: m.slice(1) });
  }
  return errorJson('Ruta de API no encontrada.', 404);
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) {
        return env.ASSETS ? env.ASSETS.fetch(request) : errorJson('Recurso no encontrado.', 404);
      }
      return await atenderApi(request, env, url);
    } catch (err) {
      console.error('Worker error:', err);
      return errorJson('Error interno del servidor.', 500);
    }
  },
};
