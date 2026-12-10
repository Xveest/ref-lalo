import { fechaCorta, horaMX, moneda } from './format.js';
import { el, imgProducto } from './ui.js';

/** Suma de las ventas vigentes (no anuladas) de una lista. */
export function calcularTotales(ventas) {
  const vigentes = ventas.filter((v) => v.anulado !== 1);
  return {
    vendido: Math.round(vigentes.reduce((s, v) => s + v.importe, 0) * 100) / 100,
    piezas: vigentes.reduce((s, v) => s + v.cantidad, 0),
    ventas: vigentes.length,
  };
}

export function renderDia(dia, { hoy, ultimaVentaId, onAnular }) {
  const esHoy = dia.fecha === hoy;
  document.getElementById('hoy-chip').textContent = esHoy ? `${fechaCorta(dia.fecha)} · Hoy` : fechaCorta(dia.fecha);

  const lista = document.getElementById('hoy-lista');
  const frag = document.createDocumentFragment();

  if (dia.ventas.length === 0) {
    const vacio = el('li', 'hoy-vacio');
    vacio.appendChild(el('strong', null, esHoy ? 'Todavía no hay ventas hoy' : 'Sin ventas este día'));
    vacio.appendChild(el('span', null, 'Cuando registres una venta aparecerá aquí.'));
    frag.appendChild(vacio);
  }

  for (const v of dia.ventas) {
    const li = el('li', 'venta');
    if (v.anulado === 1) li.classList.add('venta--anulada');
    if (v.id === ultimaVentaId) li.classList.add('venta--nueva');

    const foto = el('div', 'venta-foto');
    foto.appendChild(imgProducto({ imagen: v.producto_imagen }));
    li.appendChild(foto);

    const info = el('div');
    info.appendChild(el('div', 'venta-nombre', v.producto_nombre));
    info.appendChild(el('div', 'venta-meta', `${v.cantidad} × ${moneda(v.precio)} · ${horaMX(v.creado_en)}`));
    li.appendChild(info);

    const lado = el('div', 'venta-lado');
    lado.appendChild(el('span', 'venta-importe', moneda(v.importe)));
    if (v.anulado === 1) {
      lado.appendChild(el('span', 'venta-estado', 'Anulada'));
    } else {
      const btn = el('button', 'btn-enlace', 'Anular');
      btn.type = 'button';
      btn.setAttribute('aria-label', `Anular venta de ${v.producto_nombre}`);
      btn.addEventListener('click', () => onAnular(v.id));
      lado.appendChild(btn);
    }
    li.appendChild(lado);
    frag.appendChild(li);
  }
  lista.replaceChildren(frag);

  const t = dia.totales;
  document.getElementById('hoy-total').textContent = moneda(t.vendido);
  document.getElementById('hoy-ventas').textContent = String(t.ventas);
  document.getElementById('hoy-piezas').textContent = String(t.piezas);

  const contador = document.getElementById('tab-contador');
  contador.textContent = String(t.ventas);
  contador.classList.toggle('oculto', t.ventas === 0);
}
