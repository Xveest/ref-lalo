const SESSION_COOKIE = 'refa_ses';
const SESSION_DAYS = 30;
export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

const ENC = new TextEncoder();
const DEC = new TextDecoder();

function toBase64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function importHmacKey(secret) {
  return crypto.subtle.importKey('raw', ENC.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

/** Compara dos textos en tiempo constante (vía hash) para no filtrar longitud ni prefijo. */
export async function constantTimeEqualStrings(a, b) {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', ENC.encode(a)),
    crypto.subtle.digest('SHA-256', ENC.encode(b)),
  ]);
  const ua = new Uint8Array(ha);
  const ub = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < ua.length; i++) diff |= ua[i] ^ ub[i];
  return diff === 0;
}

export async function signSession(secret) {
  const now = Date.now();
  const payload = { iat: now, exp: now + SESSION_MAX_AGE * 1000 };
  const payloadB64 = toBase64Url(ENC.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, ENC.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(sig)}`;
}

export async function verifySession(token, secret) {
  if (!token || typeof token !== 'string') return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return false;

  try {
    const key = await importHmacKey(secret);
    const valid = await crypto.subtle.verify('HMAC', key, fromBase64Url(sigB64), ENC.encode(payloadB64));
    if (!valid) return false;
    const payload = JSON.parse(DEC.decode(fromBase64Url(payloadB64)));
    return typeof payload?.exp === 'number' && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    cookies[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return cookies;
}

export function leerSesion(request) {
  return parseCookies(request.headers.get('Cookie'))[SESSION_COOKIE];
}

export function buildSessionCookie(request, value, maxAge) {
  const url = new URL(request.url);
  const esLocalHttp =
    url.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  const attrs = [`${SESSION_COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (!esLocalHttp) attrs.push('Secure');
  return attrs.join('; ');
}
