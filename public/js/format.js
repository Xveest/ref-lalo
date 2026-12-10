const TIMEZONE = 'America/Mexico_City';

const FMT_MONEDA = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const FMT_FECHA = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const FMT_HORA = new Intl.DateTimeFormat('es-MX', {
  timeZone: TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export function moneda(valor) {
  return FMT_MONEDA.format(Number(valor || 0));
}

export function hoyMX() {
  const p = Object.fromEntries(FMT_FECHA.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function sumarDias(fechaStr, delta) {
  const [y, m, d] = fechaStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${mm}-${dd}`;
}

export function desglosarFecha(fechaStr) {
  const [y, m, d] = fechaStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    anio: y,
    mesNum: m,
    mesNombre: MESES[m - 1] || '',
    dia: d,
    diaSemana: DIAS_SEMANA[dt.getUTCDay()] || '',
    diaSemanaNum: dt.getUTCDay(),
  };
}

/** "miércoles 9 de diciembre" */
export function fechaLarga(fechaStr) {
  const { dia, diaSemana, mesNombre } = desglosarFecha(fechaStr);
  return `${diaSemana} ${dia} de ${mesNombre}`;
}

/** "mié 9 dic 2026" */
export function fechaMedia(fechaStr) {
  const { dia, diaSemana, mesNombre, anio } = desglosarFecha(fechaStr);
  return `${diaSemana.slice(0, 3)} ${dia} ${mesNombre.slice(0, 3)} ${anio}`;
}

/** "09 DIC" */
export function fechaCorta(fechaStr) {
  const { dia, mesNombre } = desglosarFecha(fechaStr);
  return `${String(dia).padStart(2, '0')} ${mesNombre.slice(0, 3).toUpperCase()}`;
}

export function diaSemanaCorta(fechaStr) {
  return desglosarFecha(fechaStr).diaSemana.slice(0, 3);
}

/* ---------- Meses (formato "AAAA-MM") ---------- */

export function mesDe(fechaStr) {
  return fechaStr.slice(0, 7);
}

export function sumarMeses(mes, delta) {
  const [y, m] = mes.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function primerDiaMes(mes) {
  return `${mes}-01`;
}

export function ultimoDiaMes(mes) {
  return sumarDias(primerDiaMes(sumarMeses(mes, 1)), -1);
}

/** "diciembre 2026" */
export function mesTexto(mes) {
  const [y, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} ${y}`;
}

/* ---------- Texto ---------- */

export function horaMX(isoUtc) {
  if (!isoUtc) return '';
  const dt = new Date(isoUtc);
  return Number.isNaN(dt.getTime()) ? '' : FMT_HORA.format(dt);
}

/** Minúsculas y sin acentos, para buscar sin importar cómo se escriba. */
export function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Divide `original` en fragmentos { texto, marcado } resaltando la primera coincidencia. */
export function resaltarCoincidencia(original, queryNorm) {
  if (!queryNorm) return [{ texto: original, marcado: false }];

  // Mapa de posición en la cadena normalizada → posición en la original.
  const normChars = [];
  const origIdx = [];
  for (let i = 0; i < original.length; i++) {
    for (const ch of normalizar(original[i])) {
      normChars.push(ch);
      origIdx.push(i);
    }
  }
  const pos = normChars.join('').indexOf(queryNorm);
  if (pos === -1) return [{ texto: original, marcado: false }];

  const inicio = origIdx[pos];
  const fin = (origIdx[pos + queryNorm.length - 1] ?? inicio) + 1;

  const partes = [];
  if (inicio > 0) partes.push({ texto: original.slice(0, inicio), marcado: false });
  partes.push({ texto: original.slice(inicio, fin), marcado: true });
  if (fin < original.length) partes.push({ texto: original.slice(fin), marcado: false });
  return partes;
}

/** Grupo principal de una categoría: "Aceite motor · litro" → "Aceite motor". */
export function grupoDe(categoria) {
  return String(categoria).split(' · ')[0].trim();
}
