import {
  desglosarFecha,
  diaSemanaCorta,
  mesTexto,
  moneda,
  primerDiaMes,
  sumarDias,
  ultimoDiaMes,
} from './format.js';
import { el, icono, imgProducto } from './ui.js';

/** Rango (AAAA-MM-DD) que se pide al servidor para un mes: nunca pasa de hoy. */
export function rangoDelMes(mes, hoy) {
  const fin = ultimoDiaMes(mes);
  return { desde: primerDiaMes(mes), hasta: fin > hoy ? hoy : fin };
}

export function renderEncabezadoMes(mes, hoy, datos) {
  document.getElementById('mes-texto').textContent = mesTexto(mes);
  document.getElementById('btn-mes-sig').disabled = ultimoDiaMes(mes) >= hoy;
  document.getElementById('mes-vendido').textContent = moneda(datos?.totales.vendido ?? 0);
  document.getElementById('mes-piezas').textContent = String(datos?.totales.piezas ?? 0);
  document.getElementById('mes-dias').textContent = String(datos?.totales.dias ?? 0);
}

function renderDetalle(cont, dia, { onAbrirDia }) {
  cont.replaceChildren();
  for (const r of dia.resumen) {
    const fila = el('div', 'detalle-fila');
    const foto = el('div', 'venta-foto');
    foto.appendChild(imgProducto({ imagen: r.imagen }));
    fila.appendChild(foto);

    const info = el('div');
    info.appendChild(el('div', 'venta-nombre', r.nombre));
    info.appendChild(el('div', 'venta-meta', r.categoria));
    fila.appendChild(info);

    fila.appendChild(el('span', 'detalle-cant', `× ${r.cantidad}`));
    fila.appendChild(el('span', 'detalle-importe', moneda(r.importe)));
    cont.appendChild(fila);
  }

  const pie = el('div', 'detalle-pie');
  const btn = el('button', 'btn btn--borde btn--mini', 'Ver o corregir este día');
  btn.type = 'button';
  btn.addEventListener('click', () => onAbrirDia(dia.fecha));
  pie.appendChild(btn);
  pie.appendChild(el('strong', null, `${dia.totales.piezas} pzas · ${moneda(dia.totales.vendido)}`));
  cont.appendChild(pie);
}

/**
 * Lista todos los días del mes (del más reciente al más antiguo), incluso los que
 * no tuvieron ventas, para que se vea de un vistazo qué días faltan.
 */
export function renderHistorial(state, datos, handlers) {
  const lista = document.getElementById('historial-lista');
  const { mes, hoy } = state;
  const { desde, hasta } = rangoDelMes(mes, hoy);

  const porFecha = new Map(datos.dias.map((d) => [d.fecha, d]));
  const maximo = Math.max(1, ...datos.dias.map((d) => d.vendido));
  const frag = document.createDocumentFragment();

  for (let f = hasta; f >= desde; f = sumarDias(f, -1)) {
    const info = porFecha.get(f);
    const { dia, diaSemanaNum } = desglosarFecha(f);

    const li = el('li', 'dia');
    li.dataset.fecha = f;
    if (!info) li.classList.add('dia--vacio');
    if (diaSemanaNum === 0) li.classList.add('dia--domingo');
    if (f === hoy) li.classList.add('dia--hoy');

    const fila = el(info ? 'button' : 'div', 'dia-fila');
    if (info) {
      fila.type = 'button';
      fila.setAttribute('aria-expanded', String(state.diaAbierto === f));
    }

    const fecha = el('span', 'dia-fecha');
    fecha.appendChild(el('span', 'dia-semana', diaSemanaCorta(f)));
    fecha.appendChild(el('span', 'dia-numero', String(dia)));
    fila.appendChild(fecha);

    if (info) {
      const barra = el('span', 'dia-barra');
      const relleno = document.createElement('i');
      relleno.className = 'dia-relleno';
      relleno.dataset.pct = String(Math.max(2, Math.round((info.vendido / maximo) * 100)));
      barra.appendChild(relleno);
      fila.appendChild(barra);
      fila.appendChild(el('span', 'dia-piezas', `${info.piezas} ${info.piezas === 1 ? 'pieza' : 'piezas'}`));
      fila.appendChild(el('span', 'dia-total', moneda(info.vendido)));
      const flecha = el('span', 'dia-flecha');
      flecha.appendChild(icono('abajo'));
      fila.appendChild(flecha);
    } else {
      fila.appendChild(el('span', 'dia-sin-ventas', f === hoy ? 'Sin ventas todavía' : 'Sin ventas'));
      fila.appendChild(el('span'));
      fila.appendChild(el('span', 'dia-total', '—'));
      fila.appendChild(el('span'));
    }
    li.appendChild(fila);

    if (info) {
      const detalle = el('div', 'dia-detalle oculto');
      li.appendChild(detalle);
      fila.addEventListener('click', () => handlers.onAlternar(f, li, detalle));
    }
    frag.appendChild(li);
  }

  lista.replaceChildren(frag);

  // El ancho de cada barra se aplica por CSSOM (la política de seguridad no permite style="").
  for (const r of lista.querySelectorAll('.dia-relleno')) r.style.width = `${r.dataset.pct}%`;
}

export function mostrarDetalle(li, detalle, dia, handlers) {
  li.classList.add('dia--abierto');
  li.querySelector('.dia-fila').setAttribute('aria-expanded', 'true');
  detalle.classList.remove('oculto');
  renderDetalle(detalle, dia, handlers);
}

export function ocultarDetalle(li, detalle) {
  li.classList.remove('dia--abierto');
  li.querySelector('.dia-fila').setAttribute('aria-expanded', 'false');
  detalle.classList.add('oculto');
}

export function detalleCargando(detalle) {
  detalle.classList.remove('oculto');
  detalle.replaceChildren(el('div', 'dia-cargando', 'Cargando…'));
}
