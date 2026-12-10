export class SesionVencidaError extends Error {
  constructor(message = 'Tu sesión cerró. Ingresa la contraseña para seguir.') {
    super(message);
    this.name = 'SesionVencidaError';
  }
}

async function request(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      ...opts,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new Error('Sin conexión. Revisa el internet e inténtalo de nuevo.');
  }

  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && path !== '/api/login') {
    throw new SesionVencidaError(data.error);
  }
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const qs = (params) => new URLSearchParams(params).toString();

export const api = {
  login: (clave) => request('/api/login', { method: 'POST', body: { clave } }),
  logout: () => request('/api/logout', { method: 'POST' }),

  getProductos: (conBajas = false) => request(`/api/productos${conBajas ? '?todos=1' : ''}`),
  crearProducto: (payload) => request('/api/productos', { method: 'POST', body: payload }),
  editarProducto: (id, payload) => request(`/api/productos/${id}`, { method: 'PATCH', body: payload }),

  registrarVenta: (payload) => request('/api/ventas', { method: 'POST', body: payload }),
  anularVenta: (id) => request(`/api/ventas/${id}/anular`, { method: 'POST' }),

  getDia: (fecha) => request(`/api/dia?${qs({ fecha })}`),
  getHistorial: (desde, hasta) => request(`/api/historial?${qs({ desde, hasta })}`),
};

export const urlCsv = (desde, hasta) => `/api/export.csv?${qs({ desde, hasta })}`;
