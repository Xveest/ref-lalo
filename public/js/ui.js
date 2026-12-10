import { resaltarCoincidencia } from './format.js';

const FOTO_VACIA = '/img/sin-foto.svg';

/** Crea un elemento con clase y texto opcionales. */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Ícono del sprite definido en index.html. */
export function icono(nombre) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${nombre}`);
  svg.appendChild(use);
  return svg;
}

/** Imagen de producto; si no hay foto (o falla al cargar) usa el marcador. */
export function imgProducto(prod, alt = '') {
  const img = document.createElement('img');
  img.alt = alt;
  img.decoding = 'async';
  img.loading = 'lazy';
  img.src = prod.imagen || FOTO_VACIA;
  img.addEventListener(
    'error',
    () => {
      if (!img.src.endsWith(FOTO_VACIA)) img.src = FOTO_VACIA;
    },
    { once: true }
  );
  return img;
}

export function textoResaltado(texto, queryNorm) {
  const frag = document.createDocumentFragment();
  for (const parte of resaltarCoincidencia(texto, queryNorm)) {
    frag.appendChild(parte.marcado ? el('mark', null, parte.texto) : document.createTextNode(parte.texto));
  }
  return frag;
}

/* ---------- Ventanas ---------- */

export function abrirModal(id) {
  document.getElementById(id).classList.remove('oculto');
}

export function cerrarModal(id) {
  document.getElementById(id).classList.add('oculto');
}

export function cerrarTodosModales() {
  for (const m of document.querySelectorAll('.velo')) m.classList.add('oculto');
}

export function hayModalAbierto() {
  return [...document.querySelectorAll('.velo')].some((m) => !m.classList.contains('oculto'));
}

/* ---------- Avisos ---------- */

export function mostrarAviso(mensaje, { error = false, onDeshacer = null, duracionMs = 5000 } = {}) {
  const cont = document.getElementById('avisos');
  const aviso = el('div', error ? 'aviso aviso--error' : 'aviso');
  aviso.appendChild(el('span', null, mensaje));

  let timer = null;
  const cerrar = () => {
    clearTimeout(timer);
    aviso.remove();
  };

  if (onDeshacer) {
    const btn = el('button', null, 'Deshacer');
    btn.type = 'button';
    btn.addEventListener('click', () => {
      cerrar();
      onDeshacer();
    });
    aviso.appendChild(btn);
  }

  // Máximo 3 avisos a la vez.
  while (cont.children.length >= 3) cont.firstElementChild.remove();
  cont.appendChild(aviso);
  timer = setTimeout(cerrar, duracionMs);
}
