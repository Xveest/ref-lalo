export function roundMoney(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

/** Texto obligatorio: recortado, no vacío y de máximo `maxLen`; si no, `null`. */
export function sanitizeText(val, maxLen) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

/** Ruta de foto opcional dentro de /img/. Vacío → `null`; inválido → `undefined`. */
export function sanitizeImagen(val) {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val !== 'string') return undefined;
  const ruta = val.trim();
  if (!ruta) return null;
  if (ruta.length > 255 || ruta.includes('..') || !/^\/img\/[\w\-./]+$/.test(ruta)) {
    return undefined;
  }
  return ruta;
}

export function isPrecioValido(n) {
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000;
}

export function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}
