import { errorJson, getClientIp, json, parseJsonBody } from '../lib/http.js';
import {
  SESSION_MAX_AGE,
  buildSessionCookie,
  constantTimeEqualStrings,
  signSession,
} from '../lib/sesion.js';

const MAX_LOGIN_ATTEMPTS = 5;

export async function login(request, env) {
  const body = await parseJsonBody(request);
  if (!body) return errorJson('Cuerpo JSON inválido.', 400);

  const ip = getClientIp(request);

  const intentos = await env.DB.prepare(
    `SELECT COUNT(*) AS n
     FROM intentos_login
     WHERE ip = ? AND creado_en >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 minutes')`
  )
    .bind(ip)
    .first();

  if (Number(intentos?.n ?? 0) >= MAX_LOGIN_ATTEMPTS) {
    return errorJson('Demasiados intentos fallidos. Espera 10 minutos para volver a intentar.', 429);
  }

  const clave = typeof body.clave === 'string' ? body.clave : '';
  if (!clave || clave.length > 200) return errorJson('Ingresa la contraseña.', 400);

  if (!(await constantTimeEqualStrings(clave, env.APP_PASSWORD))) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO intentos_login (ip) VALUES (?)').bind(ip),
      env.DB.prepare(
        `DELETE FROM intentos_login WHERE creado_en < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')`
      ),
    ]);
    return errorJson('Contraseña incorrecta.', 401);
  }

  await env.DB.prepare('DELETE FROM intentos_login WHERE ip = ?').bind(ip).run();
  const token = await signSession(env.SESSION_SECRET);
  return json({ ok: true }, 200, { 'Set-Cookie': buildSessionCookie(request, token, SESSION_MAX_AGE) });
}

export function logout(request) {
  return json({ ok: true }, 200, { 'Set-Cookie': buildSessionCookie(request, '', 0) });
}
