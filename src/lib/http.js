const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store',
};

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function errorJson(message, status = 400, extra = {}) {
  return json({ error: message, ...extra }, status);
}

export function csv(body, filename) {
  return new Response('\uFEFF' + body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      ...SECURITY_HEADERS,
    },
  });
}

/** Devuelve el objeto JSON del cuerpo, `{}` si viene vacío, o `null` si es inválido. */
export async function parseJsonBody(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Defensa CSRF: las peticiones que modifican datos deben venir de nuestro propio origen. */
export function checkSameOrigin(request) {
  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  if (origin === 'null') return false;
  try {
    const originHost = new URL(origin).host;
    const reqHost = request.headers.get('Host') || new URL(request.url).host;
    return originHost === reqHost;
  } catch {
    return false;
  }
}

export function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}
