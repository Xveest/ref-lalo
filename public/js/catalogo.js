import { grupoDe, moneda, normalizar } from './format.js';
import { el, icono, imgProducto, textoResaltado } from './ui.js';

/** Productos que se muestran según búsqueda, grupo y modo de edición. */
export function filtrarProductos(state) {
  const q = normalizar(state.busqueda.trim());
  return state.productos.filter((p) => {
    if (!state.verBajas && p.activo !== 1) return false;
    if (state.grupo && grupoDe(p.categoria) !== state.grupo) return false;
    if (q && !normalizar(p.nombre).includes(q) && !normalizar(p.categoria).includes(q)) return false;
    return true;
  });
}

export function renderChips(state, onElegir) {
  const cont = document.getElementById('chips');
  const activos = state.productos.filter((p) => state.verBajas || p.activo === 1);

  const conteo = new Map();
  for (const p of activos) {
    const g = grupoDe(p.categoria);
    conteo.set(g, (conteo.get(g) ?? 0) + 1);
  }

  const crearChip = (valor, texto, cantidad) => {
    const chip = el('button', 'chip', texto);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(state.grupo === valor));
    chip.appendChild(el('small', null, String(cantidad)));
    chip.addEventListener('click', () => onElegir(valor));
    return chip;
  };

  const frag = document.createDocumentFragment();
  frag.appendChild(crearChip('', 'Todos', activos.length));
  for (const [grupo, n] of conteo) frag.appendChild(crearChip(grupo, grupo, n));
  cont.replaceChildren(frag);
}

function crearTarjeta(prod, state, handlers) {
  const q = normalizar(state.busqueda.trim());
  const tarjeta = el('article', 'producto');
  tarjeta.dataset.id = String(prod.id);
  if (prod.activo !== 1) tarjeta.classList.add('producto--baja');

  const foto = el('div', prod.imagen ? 'producto-foto' : 'producto-foto producto-foto--vacia');
  foto.appendChild(imgProducto(prod));
  tarjeta.appendChild(foto);

  const cuerpo = el('div', 'producto-cuerpo');
  const cat = el('div', 'producto-cat');
  cat.appendChild(textoResaltado(prod.categoria, q));
  cat.title = prod.categoria;
  cuerpo.appendChild(cat);

  const nombre = el('h3', 'producto-nombre');
  nombre.appendChild(textoResaltado(prod.nombre, q));
  cuerpo.appendChild(nombre);

  const precio = el('div', 'producto-precio', moneda(prod.precio));
  if (prod.activo !== 1) precio.appendChild(el('span', 'producto-etq', 'Baja'));
  cuerpo.appendChild(precio);

  const accion = el('div', 'producto-accion');
  if (state.modoEditar) {
    const btnEditar = el('button', 'btn btn--borde');
    btnEditar.type = 'button';
    btnEditar.append(icono('editar'), 'Editar');
    btnEditar.addEventListener('click', () => handlers.onEditar(prod));
    accion.appendChild(btnEditar);
  } else {
    accion.append(...crearControlVenta(prod, state, handlers));
  }
  cuerpo.appendChild(accion);

  tarjeta.appendChild(cuerpo);
  return tarjeta;
}

function crearControlVenta(prod, state, handlers) {
  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'numeric';
  input.min = '1';
  input.step = '1';
  input.value = state.cantidades.get(prod.id) ?? '1';
  input.setAttribute('aria-label', `Cantidad de ${prod.nombre}`);

  const fijar = (n) => {
    const valor = Math.max(1, Math.min(99999, n));
    input.value = String(valor);
    if (valor === 1) state.cantidades.delete(prod.id);
    else state.cantidades.set(prod.id, String(valor));
  };
  const actual = () => Number.parseInt(input.value, 10);

  const menos = el('button');
  menos.type = 'button';
  menos.setAttribute('aria-label', 'Menos');
  menos.appendChild(icono('menos'));
  menos.addEventListener('click', () => fijar((actual() || 1) - 1));

  const mas = el('button');
  mas.type = 'button';
  mas.setAttribute('aria-label', 'Más');
  mas.appendChild(icono('mas'));
  mas.addEventListener('click', () => fijar((actual() || 0) + 1));

  input.addEventListener('input', () => {
    if (input.value === '') return;
    const n = actual();
    if (Number.isInteger(n) && n > 0) state.cantidades.set(prod.id, String(n));
  });
  input.addEventListener('focus', () => input.select());
  input.addEventListener('blur', () => fijar(actual() || 1));

  const vender = el('button', 'btn btn--rojo', 'Vender');
  vender.type = 'button';
  vender.addEventListener('click', () => {
    const n = actual();
    handlers.onVender(prod, Number.isInteger(n) && n > 0 ? n : 0);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    vender.click();
  });

  const grupo = el('div', 'cantidad');
  grupo.append(menos, input, mas);
  return [grupo, vender];
}

export function renderCatalogo(state, handlers) {
  const cont = document.getElementById('catalogo');
  const visibles = filtrarProductos(state);
  const frag = document.createDocumentFragment();

  if (visibles.length === 0) {
    const vacio = el('div', 'catalogo-vacio');
    vacio.appendChild(el('strong', null, 'Sin resultados'));
    vacio.appendChild(el('span', null, 'Prueba con otra palabra o quita el filtro.'));
    frag.appendChild(vacio);
  }
  for (const prod of visibles) frag.appendChild(crearTarjeta(prod, state, handlers));
  cont.replaceChildren(frag);
}

/** Confirmación visual en la tarjeta del producto recién vendido. */
export function marcarVendido(prodId, cantidad) {
  const tarjeta = document.querySelector(`.producto[data-id="${prodId}"]`);
  if (!tarjeta) return;

  tarjeta.classList.remove('producto--vendido');
  void tarjeta.offsetWidth; // reinicia la animación si se vende varias veces seguidas
  tarjeta.classList.add('producto--vendido');

  tarjeta.querySelector('.producto-ok')?.remove();
  const ok = el('span', 'producto-ok');
  ok.append(icono('check'), `+${cantidad}`);
  tarjeta.querySelector('.producto-foto').appendChild(ok);
  setTimeout(() => ok.remove(), 1400);

  const input = tarjeta.querySelector('.cantidad input');
  if (input) input.value = '1';
}

export function actualizarListaCategorias(productos) {
  const dl = document.getElementById('lista-categorias');
  const frag = document.createDocumentFragment();
  for (const c of new Set(productos.map((p) => p.categoria))) {
    const opt = document.createElement('option');
    opt.value = c;
    frag.appendChild(opt);
  }
  dl.replaceChildren(frag);
}
