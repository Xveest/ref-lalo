# Refaccionaria · Registro diario de ventas

Aplicación web para registrar las ventas del día en una refaccionaria y consultar el registro de todos los días. Corre gratis en **Cloudflare Workers + D1**, sin frameworks ni dependencias en el navegador.

**Qué hace**

- **Ventas**: una sola página con todos los productos (fotos grandes, filtro por tipo y buscador). Eliges la cantidad, tocas **Vender** y queda registrada en el día. A la derecha ves las ventas del día y el total.
- **Historial**: todos los días del mes con lo vendido cada día. Tocas un día y ves qué productos se vendieron. Se puede descargar el mes en CSV (abre en Excel).
- Cada venta se puede **anular** (con *Deshacer* al momento o desde el panel). Se puede registrar en días anteriores.
- **Editar productos**: cambiar precios, agregar productos nuevos o darlos de baja.
- Modo claro y oscuro, y funciona en celular (se puede instalar como app).

> Ya no se maneja stock, entradas, ajustes ni alertas: solo el registro de ventas.

---

## 1. Requisitos previos (una sola vez)

1. **Cuenta gratuita de Cloudflare**: [dash.cloudflare.com](https://dash.cloudflare.com) (no pide tarjeta para Workers + D1 en plan gratuito).
2. **Node.js 20 o superior** (versión LTS): [nodejs.org](https://nodejs.org).
3. **pnpm**: [pnpm.io/installation](https://pnpm.io/installation) (en Mac: `brew install pnpm`).
4. Una terminal abierta dentro de esta carpeta.

---

## 2. Probar en tu computadora

```bash
pnpm install
pnpm db:local      # crea la base local con los 74 productos y sus fotos
pnpm dev           # abre http://localhost:8787
```

La contraseña de prueba está en `.dev.vars` (por defecto `refa2026`). Para crearla desde cero copia `.dev.vars.example` a `.dev.vars`.

### ¿Ya tenías datos de la versión anterior (con stock)?

Antes de usar esta versión corre **una vez** la migración. Conserva el catálogo y todas las ventas (salidas) registradas, y descarta stock, mínimos, entradas y ajustes:

```bash
pnpm db:migrar:local     # base local
pnpm db:migrar:remote    # base en Cloudflare (haz antes un respaldo, ver sección 5)
```

---

## 3. Subir a internet (plan gratuito de Cloudflare)

### Paso 1. Conectar tu cuenta

```bash
pnpm exec wrangler login
```

### Paso 2. Crear la base de datos D1

```bash
pnpm exec wrangler d1 create kardex-db
```

Copia el `database_id` que aparece y pégalo en `wrangler.jsonc` (reemplaza `00000000-0000-0000-0000-000000000000`).

### Paso 3. Cargar tablas y productos

```bash
pnpm db:remote
```

### Paso 4. Contraseña y secreto de sesión

```bash
pnpm exec wrangler secret put APP_PASSWORD      # la contraseña del mostrador
pnpm exec wrangler secret put SESSION_SECRET    # una frase larga al azar (32+ caracteres)
```

### Paso 5. Publicar

```bash
pnpm deploy
```

Wrangler muestra la dirección pública (`https://kardex.<tu-subdominio>.workers.dev`). Ábrela en la PC del mostrador y en el celular; en el celular puedes **Compartir → Agregar a pantalla de inicio** (iPhone) o **Menú → Instalar aplicación** (Android).

---

## 4. Cambiar la contraseña

```bash
pnpm exec wrangler secret put APP_PASSWORD
```

Aplica de inmediato y no se pierde ningún dato.

---

## 5. Respaldos

- **Excel**: en la app, **Exportar a Excel** (o **Descargar mes** en Historial).
- **Copia completa**: `pnpm exec wrangler d1 export kardex-db --remote --output=respaldo.sql`
- **Volver atrás (Time Travel)**: D1 guarda 7 días de historial.
  ```bash
  pnpm exec wrangler d1 time-travel info kardex-db
  pnpm exec wrangler d1 time-travel restore kardex-db --timestamp="2026-11-28T18:00:00Z"
  ```
  > `restore` reemplaza por completo el estado actual; haz primero un `export`.

---

## 6. Fotos de productos

Las fotos están en `public/img/prod/` y se enlazan en `db/imagenes.sql`. Para que todas se vean parejas en las tarjetas (fondo transparente, mismo margen, cuadradas), después de agregar fotos nuevas corre:

```bash
python3 scripts/normalizar-imagenes.py     # requiere: pip install pillow numpy scipy
```

Los productos sin foto muestran un ícono neutro.

---

## 7. Estructura del proyecto

```
src/
  worker.js            Rutas de la API y entrega de la interfaz
  handlers/            auth · productos · ventas · reportes (historial y CSV)
  lib/                 http · fechas · sesión (HMAC) · validaciones
db/
  schema.sql           Tablas: productos, ventas, intentos_login
  seed.sql             Catálogo inicial
  imagenes.sql         Fotos de cada producto
  migrations/          Cambios para bases ya existentes
public/
  index.html           Interfaz (una sola página)
  css/                 tokens (colores y tipografía) · layout · components
  js/                  app (flujo) · catalogo · dia · historial · api · ui · format
  img/                 Íconos de la app y fotos de productos
scripts/
  probar-api.sh        Prueba de humo de la API contra `pnpm dev`  (pnpm test:api)
  revisar-sintaxis.sh  Revisa la sintaxis de todos los .js          (pnpm check)
  normalizar-imagenes.py · generar-iconos.py
```

**Seguridad**: sesión firmada con HMAC-SHA256 en cookie `HttpOnly`/`SameSite=Strict`, límite de 5 intentos fallidos por IP cada 10 minutos, verificación de origen en las operaciones que modifican datos y una política de contenido estricta (sin scripts ni estilos externos).
