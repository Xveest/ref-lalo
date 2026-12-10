import { errorJson, json, parseJsonBody } from '../lib/http.js';
import { hoyMexicoCity, parseValidDate } from '../lib/fechas.js';
import { roundMoney } from '../lib/validar.js';

const MAX_CANTIDAD = 100_000;

const SELECT_VENTA = `
  SELECT v.id, v.fecha, v.producto_id, v.cantidad, v.precio, v.creado_en, v.anulado, v.anulado_en,
         ROUND(v.cantidad * v.precio, 2) AS importe,
         p.nombre AS producto_nombre, p.categoria AS producto_categoria, p.imagen AS producto_imagen
  FROM ventas v
  JOIN productos p ON p.id = v.producto_id`;

function leerVenta(env, id) {
  return env.DB.prepare(`${SELECT_VENTA} WHERE v.id = ?`).bind(id).first();
}

export async function registrar(request, env) {
  const body = await parseJsonBody(request);
  if (!body) return errorJson('Cuerpo JSON inválido.', 400);

  const fecha = parseValidDate(body.fecha);
  if (!fecha) return errorJson('Fecha inválida; usa formato AAAA-MM-DD.', 400);
  if (fecha > hoyMexicoCity()) return errorJson('No se permiten ventas en fechas futuras.', 400);

  const productoId = Number(body.producto_id);
  if (!Number.isInteger(productoId) || productoId <= 0) return errorJson('Producto inválido.', 400);

  const cantidad = Number(body.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0 || cantidad > MAX_CANTIDAD) {
    return errorJson('La cantidad debe ser un número entero mayor que cero.', 400);
  }

  const producto = await env.DB.prepare('SELECT id, precio, activo FROM productos WHERE id = ?')
    .bind(productoId)
    .first();
  if (!producto || producto.activo !== 1) return errorJson('Producto no encontrado o dado de baja.', 404);

  const res = await env.DB.prepare(
    'INSERT INTO ventas (fecha, producto_id, cantidad, precio) VALUES (?, ?, ?, ?)'
  )
    .bind(fecha, productoId, cantidad, roundMoney(producto.precio))
    .run();

  return json({ venta: await leerVenta(env, res.meta?.last_row_id) }, 201);
}

export async function anular(idStr, env) {
  const id = Number(idStr);
  if (!Number.isInteger(id) || id <= 0) return errorJson('Identificador de venta inválido.', 400);

  const res = await env.DB.prepare(
    `UPDATE ventas SET anulado = 1, anulado_en = strftime('%Y-%m-%dT%H:%M:%fZ','now')
     WHERE id = ? AND anulado = 0`
  )
    .bind(id)
    .run();

  const venta = await leerVenta(env, id);
  if (!venta) return errorJson('Venta no encontrada.', 404);
  return json({ venta, ya_anulada: (res.meta?.changes ?? 0) === 0 });
}

export async function dia(url, env) {
  const hoy = hoyMexicoCity();
  const fechaParam = url.searchParams.get('fecha');
  const fecha = fechaParam ? parseValidDate(fechaParam) : hoy;

  if (!fecha) return errorJson('Fecha inválida; usa formato AAAA-MM-DD.', 400);
  if (fecha > hoy) return errorJson('No se pueden consultar fechas futuras.', 400);

  const { results: filas } = await env.DB.prepare(`${SELECT_VENTA} WHERE v.fecha = ? ORDER BY v.id DESC`)
    .bind(fecha)
    .all();

  const totales = { vendido: 0, piezas: 0, ventas: 0 };
  const porProducto = new Map();

  for (const v of filas) {
    if (v.anulado === 1) continue;
    totales.vendido = roundMoney(totales.vendido + v.importe);
    totales.piezas += v.cantidad;
    totales.ventas += 1;

    const acum = porProducto.get(v.producto_id) ?? {
      producto_id: v.producto_id,
      nombre: v.producto_nombre,
      categoria: v.producto_categoria,
      imagen: v.producto_imagen,
      cantidad: 0,
      importe: 0,
    };
    acum.cantidad += v.cantidad;
    acum.importe = roundMoney(acum.importe + v.importe);
    porProducto.set(v.producto_id, acum);
  }

  const resumen = [...porProducto.values()].sort(
    (a, b) => b.importe - a.importe || a.nombre.localeCompare(b.nombre, 'es')
  );

  return json({ fecha, hoy, es_hoy: fecha === hoy, totales, ventas: filas, resumen });
}
