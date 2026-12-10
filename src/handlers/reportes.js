import { csv, errorJson, json } from '../lib/http.js';
import { addDays, diffDays, formatHoraMX, hoyMexicoCity, parseValidDate } from '../lib/fechas.js';
import { escapeCsvCell, roundMoney } from '../lib/validar.js';

const DIAS_DEFECTO = 30;
const DIAS_MAXIMOS = 366;

/** Lee ?desde=&hasta= y los valida. Devuelve `{ desde, hasta }` o `{ error }`. */
function leerRango(url, { diasDefecto }) {
  const hoy = hoyMexicoCity();
  const hastaParam = url.searchParams.get('hasta');
  const desdeParam = url.searchParams.get('desde');

  const hasta = hastaParam ? parseValidDate(hastaParam) : hoy;
  const desde = desdeParam ? parseValidDate(desdeParam) : hasta && addDays(hasta, -(diasDefecto - 1));

  if (!desde || !hasta) return { error: 'Fechas inválidas; usa formato AAAA-MM-DD.' };
  if (desde > hoy || hasta > hoy) return { error: 'No se permiten fechas futuras.' };
  if (desde > hasta) return { error: 'La fecha inicial no puede ser mayor que la final.' };
  if (diffDays(desde, hasta) + 1 > DIAS_MAXIMOS) {
    return { error: `El rango no puede pasar de ${DIAS_MAXIMOS} días.` };
  }
  return { desde, hasta };
}

export async function historial(url, env) {
  const rango = leerRango(url, { diasDefecto: DIAS_DEFECTO });
  if (rango.error) return errorJson(rango.error, 400);
  const { desde, hasta } = rango;

  const { results } = await env.DB.prepare(
    `SELECT fecha,
            ROUND(SUM(cantidad * precio), 2) AS vendido,
            SUM(cantidad) AS piezas,
            COUNT(*) AS ventas
     FROM ventas
     WHERE fecha >= ? AND fecha <= ? AND anulado = 0
     GROUP BY fecha
     ORDER BY fecha DESC`
  )
    .bind(desde, hasta)
    .all();

  const totales = results.reduce(
    (acc, d) => ({
      vendido: roundMoney(acc.vendido + d.vendido),
      piezas: acc.piezas + d.piezas,
      ventas: acc.ventas + d.ventas,
      dias: acc.dias + 1,
    }),
    { vendido: 0, piezas: 0, ventas: 0, dias: 0 }
  );

  return json({ desde, hasta, dias: results, totales });
}

export async function exportarCsv(url, env) {
  const rango = leerRango(url, { diasDefecto: 1 });
  if (rango.error) return errorJson(rango.error, 400);
  const { desde, hasta } = rango;

  const { results } = await env.DB.prepare(
    `SELECT v.fecha, v.creado_en, p.nombre AS producto, p.categoria,
            v.cantidad, v.precio, v.anulado
     FROM ventas v
     JOIN productos p ON p.id = v.producto_id
     WHERE v.fecha >= ? AND v.fecha <= ?
     ORDER BY v.fecha ASC, v.id ASC`
  )
    .bind(desde, hasta)
    .all();

  const lineas = ['fecha,hora,producto,categoria,cantidad,precio,importe,anulada'];
  for (const r of results) {
    lineas.push(
      [
        r.fecha,
        formatHoraMX(r.creado_en),
        r.producto,
        r.categoria,
        r.cantidad,
        roundMoney(r.precio).toFixed(2),
        roundMoney(r.cantidad * r.precio).toFixed(2),
        r.anulado === 1 ? 'SI' : 'NO',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return csv(lineas.join('\r\n') + '\r\n', `ventas_${desde}_${hasta}.csv`);
}
