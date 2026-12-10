import { errorJson, json, parseJsonBody } from '../lib/http.js';
import { isPrecioValido, roundMoney, sanitizeImagen, sanitizeText } from '../lib/validar.js';

const COLUMNAS = 'id, categoria, nombre, precio, imagen, activo';

function esDuplicado(err) {
  return String(err?.message || '').includes('UNIQUE');
}

const MSG_DUPLICADO = 'Ya existe un producto con ese nombre en esa categoría.';

export async function listar(url, env) {
  const incluirBajas = url.searchParams.get('todos') === '1';
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNAS} FROM productos ${incluirBajas ? '' : 'WHERE activo = 1'} ORDER BY id ASC`
  ).all();
  return json({ productos: results });
}

export async function crear(request, env) {
  const body = await parseJsonBody(request);
  if (!body) return errorJson('Cuerpo JSON inválido.', 400);

  const categoria = sanitizeText(body.categoria, 80);
  const nombre = sanitizeText(body.nombre, 120);
  const precio = Number(body.precio);
  const imagen = sanitizeImagen(body.imagen);

  if (!categoria) return errorJson('La categoría es obligatoria (máximo 80 caracteres).', 400);
  if (!nombre) return errorJson('El nombre es obligatorio (máximo 120 caracteres).', 400);
  if (!isPrecioValido(precio)) return errorJson('El precio debe ser un número válido mayor o igual a 0.', 400);
  if (imagen === undefined) return errorJson('Ruta de imagen inválida.', 400);

  try {
    const res = await env.DB.prepare(
      'INSERT INTO productos (categoria, nombre, precio, imagen) VALUES (?, ?, ?, ?)'
    )
      .bind(categoria, nombre, roundMoney(precio), imagen)
      .run();

    const producto = await env.DB.prepare(`SELECT ${COLUMNAS} FROM productos WHERE id = ?`)
      .bind(res.meta?.last_row_id)
      .first();
    return json({ producto }, 201);
  } catch (err) {
    if (esDuplicado(err)) return errorJson(MSG_DUPLICADO, 409);
    throw err;
  }
}

export async function actualizar(idStr, request, env) {
  const id = Number(idStr);
  if (!Number.isInteger(id) || id <= 0) return errorJson('Identificador de producto inválido.', 400);

  const body = await parseJsonBody(request);
  if (!body) return errorJson('Cuerpo JSON inválido.', 400);

  const campos = [];
  const valores = [];

  if ('categoria' in body) {
    const categoria = sanitizeText(body.categoria, 80);
    if (!categoria) return errorJson('Categoría inválida (máximo 80 caracteres).', 400);
    campos.push('categoria = ?');
    valores.push(categoria);
  }
  if ('nombre' in body) {
    const nombre = sanitizeText(body.nombre, 120);
    if (!nombre) return errorJson('Nombre inválido (máximo 120 caracteres).', 400);
    campos.push('nombre = ?');
    valores.push(nombre);
  }
  if ('precio' in body) {
    const precio = Number(body.precio);
    if (!isPrecioValido(precio)) return errorJson('Precio inválido.', 400);
    campos.push('precio = ?');
    valores.push(roundMoney(precio));
  }
  if ('activo' in body) {
    const activo = body.activo === true || body.activo === 1 ? 1 : body.activo === false || body.activo === 0 ? 0 : null;
    if (activo === null) return errorJson('Estado activo inválido.', 400);
    campos.push('activo = ?');
    valores.push(activo);
  }
  if ('imagen' in body) {
    const imagen = sanitizeImagen(body.imagen);
    if (imagen === undefined) return errorJson('Ruta de imagen inválida.', 400);
    campos.push('imagen = ?');
    valores.push(imagen);
  }

  if (campos.length === 0) return errorJson('No se enviaron campos para actualizar.', 400);

  try {
    const res = await env.DB.prepare(`UPDATE productos SET ${campos.join(', ')} WHERE id = ?`)
      .bind(...valores, id)
      .run();
    if ((res.meta?.changes ?? 0) === 0) return errorJson('Producto no encontrado.', 404);

    const producto = await env.DB.prepare(`SELECT ${COLUMNAS} FROM productos WHERE id = ?`).bind(id).first();
    return json({ producto });
  } catch (err) {
    if (esDuplicado(err)) return errorJson(MSG_DUPLICADO, 409);
    throw err;
  }
}
