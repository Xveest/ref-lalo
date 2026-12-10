import { SesionVencidaError, api, urlCsv } from './api.js';
import { actualizarListaCategorias, marcarVendido, renderCatalogo, renderChips } from './catalogo.js';
import { calcularTotales, renderDia } from './dia.js';
import { fechaLarga, fechaMedia, grupoDe, hoyMX, mesDe, moneda, primerDiaMes, sumarDias, sumarMeses } from './format.js';
import {
  detalleCargando,
  mostrarDetalle,
  ocultarDetalle,
  rangoDelMes,
  renderEncabezadoMes,
  renderHistorial,
} from './historial.js';
import {
  abrirModal,
  cerrarModal,
  cerrarTodosModales,
  hayModalAbierto,
  mostrarAviso,
} from './ui.js';

const VISTAS = ['ventas', 'hoy', 'historial'];

const state = {
  autenticado: false,
  vista: 'ventas',
  hoy: hoyMX(),
  fecha: hoyMX(), // día en el que se registran las ventas
  productos: [],
  dia: { fecha: hoyMX(), ventas: [], totales: { vendido: 0, piezas: 0, ventas: 0 } },
  busqueda: '',
  grupo: '',
  cantidades: new Map(), // producto id → cantidad escrita (solo si es distinta de 1)
  vendiendo: new Set(), // productos con una venta en curso (evita doble toque)
  ultimaVentaId: null,
  modoEditar: false,
  verBajas: false,
  editando: null,
  mes: mesDe(hoyMX()),
  diaAbierto: null,
  detalles: new Map(), // fecha → respuesta de /api/dia (caché del historial)
  cargaHistorial: 0,
};

const $ = (id) => document.getElementById(id);

const els = {
  acceso: $('acceso'),
  app: $('app'),
  formLogin: $('form-login'),
  inputClave: $('input-clave'),
  btnVerClave: $('btn-ver-clave'),
  loginError: $('login-error'),
  btnLogin: $('btn-login'),
  buscador: $('buscador'),
  btnLimpiar: $('btn-limpiar-busqueda'),
  inputFecha: $('input-fecha'),
};

/* =========================================================
   Tema
   ========================================================= */

function aplicarTema(tema) {
  const oscuro = tema === 'oscuro';
  document.documentElement.dataset.theme = oscuro ? 'oscuro' : 'claro';
  for (const ico of document.querySelectorAll('[data-tema-ico] use')) {
    ico.setAttribute('href', oscuro ? '#i-sol' : '#i-luna');
  }
  for (const txt of document.querySelectorAll('[data-tema-txt]')) {
    txt.textContent = oscuro ? 'Modo claro' : 'Modo oscuro';
  }
  localStorage.setItem('refa_tema', tema);
}

function alternarTema() {
  aplicarTema(document.documentElement.dataset.theme === 'oscuro' ? 'claro' : 'oscuro');
}

/* =========================================================
   Sesión y errores
   ========================================================= */

function mostrarAcceso(mensaje = '') {
  state.autenticado = false;
  els.loginError.textContent = mensaje;
  els.loginError.classList.toggle('oculto', !mensaje);
  els.app.classList.add('oculto');
  els.acceso.classList.remove('oculto', 'acceso--saliendo');
  els.inputClave.value = '';
  cerrarTodosModales();
  els.inputClave.focus();
}

function manejarError(err) {
  if (err instanceof SesionVencidaError) {
    mostrarAcceso(err.message);
    return;
  }
  mostrarAviso(err.message || 'Ocurrió un error.', { error: true });
}

/* =========================================================
   Vistas
   ========================================================= */

function setVista(vista) {
  if (!VISTAS.includes(vista)) vista = 'ventas';
  state.vista = vista;
  els.app.dataset.vista = vista;

  const seccion = vista === 'historial' ? 'historial' : 'ventas';
  for (const btn of document.querySelectorAll('.nav-item[data-ir]')) {
    if (btn.dataset.ir === seccion) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
  for (const btn of document.querySelectorAll('.tab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.ir === vista));
  }

  history.replaceState(null, '', vista === 'ventas' ? location.pathname : `#${vista}`);
  if (vista === 'historial') cargarHistorial().catch(manejarError);
}

/* =========================================================
   Fecha de trabajo y ventas del día
   ========================================================= */

function renderFecha() {
  const esHoy = state.fecha === state.hoy;
  const etiqueta = $('fecha-etiqueta');
  etiqueta.textContent = esHoy ? 'Hoy' : 'Otro día';
  etiqueta.classList.toggle('fecha-etiqueta--otro', !esHoy);
  $('fecha-texto').textContent = fechaMedia(state.fecha);

  els.inputFecha.max = state.hoy;
  els.inputFecha.value = state.fecha;
  $('btn-dia-sig').disabled = esHoy;

  $('aviso-fecha').classList.toggle('oculto', esHoy);
  $('aviso-fecha-txt').textContent = `Estás registrando ventas del ${fechaLarga(state.fecha)}.`;
}

function renderPanelDia() {
  renderDia(state.dia, {
    hoy: state.hoy,
    ultimaVentaId: state.ultimaVentaId,
    onAnular: anularVenta,
  });
}

async function cargarDia(fecha) {
  const dia = await api.getDia(fecha);
  state.hoy = dia.hoy;
  state.fecha = dia.fecha;
  state.dia = dia;
  state.ultimaVentaId = null;
  renderFecha();
  renderPanelDia();
}

async function cambiarFecha(nueva) {
  if (!nueva || nueva > state.hoy || nueva === state.fecha) return;
  try {
    await cargarDia(nueva);
  } catch (err) {
    manejarError(err);
    renderFecha();
  }
}

async function vender(prod, cantidad) {
  if (!cantidad) {
    mostrarAviso('Escribe una cantidad mayor a cero.', { error: true });
    return;
  }
  if (state.vendiendo.has(prod.id)) return;
  state.vendiendo.add(prod.id);

  try {
    const { venta } = await api.registrarVenta({
      fecha: state.fecha,
      producto_id: prod.id,
      cantidad,
    });
    state.cantidades.delete(prod.id);
    state.dia.ventas.unshift(venta);
    state.dia.totales = calcularTotales(state.dia.ventas);
    state.ultimaVentaId = venta.id;
    state.detalles.delete(venta.fecha);

    renderPanelDia();
    marcarVendido(prod.id, cantidad);
    mostrarAviso(`${prod.nombre} × ${cantidad} · ${moneda(venta.importe)}`, {
      onDeshacer: () => anularVenta(venta.id, { silencioso: true }),
      duracionMs: 6000,
    });
  } catch (err) {
    manejarError(err);
  } finally {
    state.vendiendo.delete(prod.id);
  }
}

async function anularVenta(id, { silencioso = false } = {}) {
  try {
    const { venta, ya_anulada: yaAnulada } = await api.anularVenta(id);
    const idx = state.dia.ventas.findIndex((v) => v.id === id);
    if (idx !== -1) state.dia.ventas[idx] = venta;
    state.dia.totales = calcularTotales(state.dia.ventas);
    state.ultimaVentaId = null;
    state.detalles.delete(venta.fecha);
    renderPanelDia();
    if (!silencioso || yaAnulada) {
      mostrarAviso(yaAnulada ? 'Esa venta ya estaba anulada.' : 'Venta anulada.');
    }
  } catch (err) {
    manejarError(err);
  }
}

/* =========================================================
   Catálogo
   ========================================================= */

const handlersCatalogo = {
  onVender: vender,
  onEditar: (prod) => abrirModalProducto(prod),
};

function refrescarCatalogo({ chips = false } = {}) {
  if (state.grupo && !state.productos.some((p) => grupoDe(p.categoria) === state.grupo)) {
    state.grupo = '';
    chips = true;
  }
  if (chips) renderChips(state, elegirGrupo);
  renderCatalogo(state, handlersCatalogo);
}

function elegirGrupo(grupo) {
  state.grupo = grupo;
  refrescarCatalogo({ chips: true });
}

function limpiarBusqueda({ enfocar = false } = {}) {
  els.buscador.value = '';
  state.busqueda = '';
  els.btnLimpiar.classList.add('oculto');
  refrescarCatalogo();
  if (enfocar) els.buscador.focus();
}

async function cargarTodo() {
  const [prod, dia] = await Promise.all([api.getProductos(state.verBajas), api.getDia(state.fecha)]);
  state.productos = prod.productos;
  state.hoy = dia.hoy;
  state.fecha = dia.fecha;
  state.dia = dia;
  renderFecha();
  renderPanelDia();
  refrescarCatalogo({ chips: true });
  actualizarListaCategorias(state.productos);
}

/* =========================================================
   Edición de productos
   ========================================================= */

function alternarModoEditar() {
  state.modoEditar = !state.modoEditar;
  $('btn-modo-editar').setAttribute('aria-pressed', String(state.modoEditar));
  $('txt-modo-editar').textContent = state.modoEditar ? 'Terminar edición' : 'Editar productos';
  $('btn-nuevo-producto').classList.toggle('oculto', !state.modoEditar);
  $('wrap-ver-bajas').classList.toggle('oculto', !state.modoEditar);

  if (!state.modoEditar && state.verBajas) {
    state.verBajas = false;
    $('chk-ver-bajas').checked = false;
    cargarTodo().catch(manejarError);
  } else {
    refrescarCatalogo();
  }
}

function abrirModalProducto(prod = null) {
  state.editando = prod;
  $('prod-error').classList.add('oculto');
  $('prod-titulo').textContent = prod ? 'Editar producto' : 'Nuevo producto';
  $('prod-categoria').value = prod?.categoria ?? '';
  $('prod-nombre').value = prod?.nombre ?? '';
  $('prod-precio').value = prod ? String(prod.precio) : '';
  $('prod-activo').checked = prod ? prod.activo === 1 : true;
  $('prod-activo-grupo').classList.toggle('oculto', !prod);
  abrirModal('modal-producto');
  $('prod-categoria').focus();
}

async function guardarProducto(e) {
  e.preventDefault();
  const errEl = $('prod-error');
  errEl.classList.add('oculto');

  const payload = {
    categoria: $('prod-categoria').value.trim(),
    nombre: $('prod-nombre').value.trim(),
    precio: Number($('prod-precio').value),
  };
  if (state.editando) payload.activo = $('prod-activo').checked ? 1 : 0;

  try {
    const eraEdicion = Boolean(state.editando);
    const { producto } = eraEdicion
      ? await api.editarProducto(state.editando.id, payload)
      : await api.crearProducto(payload);

    const idx = state.productos.findIndex((p) => p.id === producto.id);
    if (!state.verBajas && producto.activo === 0) {
      if (idx !== -1) state.productos.splice(idx, 1);
    } else if (idx !== -1) {
      state.productos[idx] = producto;
    } else {
      state.productos.push(producto);
    }

    cerrarModal('modal-producto');
    refrescarCatalogo({ chips: true });
    actualizarListaCategorias(state.productos);
    mostrarAviso(eraEdicion ? 'Producto actualizado.' : 'Producto agregado.');
  } catch (err) {
    if (err instanceof SesionVencidaError) {
      manejarError(err);
      return;
    }
    errEl.textContent = err.message;
    errEl.classList.remove('oculto');
  }
}

/* =========================================================
   Historial
   ========================================================= */

async function cargarHistorial() {
  const token = ++state.cargaHistorial;
  const { desde, hasta } = rangoDelMes(state.mes, state.hoy);
  const datos = await api.getHistorial(desde, hasta);
  if (token !== state.cargaHistorial) return; // llegó una respuesta más nueva

  state.diaAbierto = null;
  renderEncabezadoMes(state.mes, state.hoy, datos);
  renderHistorial(state, datos, { onAlternar: alternarDiaHistorial });
}

async function alternarDiaHistorial(fecha, li, detalle) {
  const yaAbierto = state.diaAbierto === fecha;

  if (state.diaAbierto) {
    const previo = document.querySelector(`.dia[data-fecha="${state.diaAbierto}"]`);
    if (previo) ocultarDetalle(previo, previo.querySelector('.dia-detalle'));
    state.diaAbierto = null;
  }
  if (yaAbierto) return;

  state.diaAbierto = fecha;
  li.classList.add('dia--abierto');
  detalleCargando(detalle);

  try {
    let dia = state.detalles.get(fecha);
    if (!dia) {
      dia = await api.getDia(fecha);
      state.detalles.set(fecha, dia);
    }
    if (state.diaAbierto !== fecha) return;
    mostrarDetalle(li, detalle, dia, { onAbrirDia: abrirDiaEnVentas });
  } catch (err) {
    ocultarDetalle(li, detalle);
    state.diaAbierto = null;
    manejarError(err);
  }
}

async function abrirDiaEnVentas(fecha) {
  setVista('ventas');
  await cambiarFecha(fecha);
}

function cambiarMes(delta) {
  const nuevo = sumarMeses(state.mes, delta);
  if (primerDiaMes(nuevo) > state.hoy) return;
  state.mes = nuevo;
  cargarHistorial().catch(manejarError);
}

/* =========================================================
   Exportar
   ========================================================= */

function abrirExportar() {
  const mes = state.vista === 'historial' ? state.mes : mesDe(state.fecha);
  const { desde, hasta } = rangoDelMes(mes, state.hoy);
  $('exp-desde').max = state.hoy;
  $('exp-hasta').max = state.hoy;
  $('exp-desde').value = desde;
  $('exp-hasta').value = hasta;
  cerrarModal('modal-menu');
  abrirModal('modal-exportar');
}

function descargarCsv(desde, hasta) {
  if (!desde || !hasta || desde > hasta) {
    mostrarAviso('Revisa el rango de fechas.', { error: true });
    return false;
  }
  window.location.href = urlCsv(desde, hasta);
  return true;
}

/* =========================================================
   Eventos
   ========================================================= */

const ACCIONES = {
  exportar: abrirExportar,
  tema: alternarTema,
  menu: () => abrirModal('modal-menu'),
  salir: async () => {
    cerrarModal('modal-menu');
    try {
      await api.logout();
    } catch {
      // Si la sesión ya había vencido no pasa nada.
    }
    state.cantidades.clear();
    mostrarAcceso();
  },
};

function vincularAcceso() {
  els.btnVerClave.addEventListener('click', () => {
    const mostrar = els.inputClave.type === 'password';
    els.inputClave.type = mostrar ? 'text' : 'password';
    els.btnVerClave.setAttribute('aria-pressed', String(mostrar));
    els.btnVerClave.setAttribute('aria-label', mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña');
    els.inputClave.focus();
  });

  els.formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const clave = els.inputClave.value;
    if (!clave) {
      els.loginError.textContent = 'Escribe la contraseña.';
      els.loginError.classList.remove('oculto');
      return;
    }

    els.btnLogin.disabled = true;
    els.loginError.classList.add('oculto');
    try {
      await api.login(clave);
      await cargarTodo();
      state.autenticado = true;
      els.inputClave.value = '';
      els.inputClave.type = 'password';
      els.app.classList.remove('oculto');
      setVista(state.vista);
      els.acceso.classList.add('acceso--saliendo');
      setTimeout(() => els.acceso.classList.add('oculto'), 230);
    } catch (err) {
      els.loginError.textContent = err.message || 'No se pudo entrar.';
      els.loginError.classList.remove('oculto');
      els.inputClave.select();
    } finally {
      els.btnLogin.disabled = false;
    }
  });
}

function vincularNavegacion() {
  document.addEventListener('click', (e) => {
    const destino = e.target.closest('[data-ir], [data-accion], [data-cerrar]');
    if (!destino) return;
    if (destino.dataset.ir) setVista(destino.dataset.ir);
    else if (destino.dataset.accion) ACCIONES[destino.dataset.accion]?.();
    else destino.closest('.velo')?.classList.add('oculto');
  });

  for (const velo of document.querySelectorAll('.velo')) {
    velo.addEventListener('mousedown', (e) => {
      if (e.target === velo) velo.classList.add('oculto');
    });
  }
}

function vincularVentas() {
  // Fecha
  $('btn-dia-ant').addEventListener('click', () => cambiarFecha(sumarDias(state.fecha, -1)));
  $('btn-dia-sig').addEventListener('click', () => cambiarFecha(sumarDias(state.fecha, 1)));
  $('btn-aviso-hoy').addEventListener('click', () => cambiarFecha(state.hoy));
  $('btn-fecha').addEventListener('click', () => {
    if (typeof els.inputFecha.showPicker === 'function') els.inputFecha.showPicker();
    else els.inputFecha.focus();
  });
  els.inputFecha.addEventListener('change', (e) => cambiarFecha(e.target.value));

  // Búsqueda
  els.buscador.addEventListener('input', () => {
    state.busqueda = els.buscador.value;
    els.btnLimpiar.classList.toggle('oculto', !state.busqueda);
    refrescarCatalogo();
  });
  els.buscador.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      limpiarBusqueda();
      els.buscador.blur();
    }
  });
  els.btnLimpiar.addEventListener('click', () => limpiarBusqueda({ enfocar: true }));

  // Edición de productos
  $('btn-modo-editar').addEventListener('click', alternarModoEditar);
  $('btn-nuevo-producto').addEventListener('click', () => abrirModalProducto(null));
  $('chk-ver-bajas').addEventListener('change', async (e) => {
    state.verBajas = e.target.checked;
    try {
      state.productos = (await api.getProductos(state.verBajas)).productos;
      refrescarCatalogo({ chips: true });
    } catch (err) {
      manejarError(err);
    }
  });
  $('form-producto').addEventListener('submit', guardarProducto);
}

function vincularHistorial() {
  $('btn-mes-ant').addEventListener('click', () => cambiarMes(-1));
  $('btn-mes-sig').addEventListener('click', () => cambiarMes(1));
  $('btn-exportar-mes').addEventListener('click', () => {
    const { desde, hasta } = rangoDelMes(state.mes, state.hoy);
    descargarCsv(desde, hasta);
  });
  $('form-exportar').addEventListener('submit', (e) => {
    e.preventDefault();
    if (descargarCsv($('exp-desde').value, $('exp-hasta').value)) cerrarModal('modal-exportar');
  });
}

function vincularTeclado() {
  document.addEventListener('keydown', (e) => {
    if (!state.autenticado) return;

    if (e.key === 'Escape') {
      if (hayModalAbierto()) cerrarTodosModales();
      else if (state.busqueda) limpiarBusqueda();
      return;
    }
    if (hayModalAbierto() || e.metaKey || e.ctrlKey || e.altKey) return;

    const tag = document.activeElement?.tagName;
    const escribiendo = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (e.key === '/' && !escribiendo && state.vista !== 'historial') {
      e.preventDefault();
      els.buscador.focus();
      els.buscador.select();
    }
  });
}

/** Al volver a la pestaña después de medianoche, pasa solo al nuevo día. */
function vincularCambioDeDia() {
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !state.autenticado) return;
    const hoy = hoyMX();
    if (hoy === state.hoy) return;
    const estabaEnHoy = state.fecha === state.hoy;
    state.hoy = hoy;
    state.mes = mesDe(hoy);
    try {
      await cargarDia(estabaEnHoy ? hoy : state.fecha);
      if (state.vista === 'historial') await cargarHistorial();
    } catch (err) {
      manejarError(err);
    }
  });
}

/* =========================================================
   Inicio
   ========================================================= */

async function iniciar() {
  aplicarTema(localStorage.getItem('refa_tema') === 'oscuro' ? 'oscuro' : 'claro');
  vincularAcceso();
  vincularNavegacion();
  vincularVentas();
  vincularHistorial();
  vincularTeclado();
  vincularCambioDeDia();

  const inicial = location.hash.slice(1);
  state.vista = VISTAS.includes(inicial) ? inicial : 'ventas';

  try {
    await cargarTodo();
    state.autenticado = true;
    els.app.classList.remove('oculto');
    setVista(state.vista);
  } catch (err) {
    if (err instanceof SesionVencidaError) {
      els.acceso.classList.remove('oculto');
      els.inputClave.focus();
    } else {
      els.app.classList.remove('oculto');
      mostrarAviso(err.message || 'Error al iniciar.', { error: true });
    }
  }
}

iniciar();
