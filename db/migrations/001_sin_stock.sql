-- db/migrations/001_sin_stock.sql
-- Para bases creadas con la versión anterior (inventario con stock, entradas y ajustes).
-- Conserva el catálogo y TODAS las ventas (salidas) registradas; descarta stock,
-- mínimos, entradas y ajustes, que ya no se usan.
--
-- Local:   pnpm exec wrangler d1 execute kardex-db --local  --yes --file=db/migrations/001_sin_stock.sql
-- Remoto:  pnpm exec wrangler d1 execute kardex-db --remote --file=db/migrations/001_sin_stock.sql
-- (haz antes un respaldo: pnpm exec wrangler d1 export kardex-db --remote --output=respaldo.sql)

CREATE TABLE IF NOT EXISTS ventas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha       TEXT    NOT NULL,
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
  precio      REAL    NOT NULL CHECK (precio >= 0),
  creado_en   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  anulado     INTEGER NOT NULL DEFAULT 0 CHECK (anulado IN (0, 1)),
  anulado_en  TEXT
);

INSERT INTO ventas (id, fecha, producto_id, cantidad, precio, creado_en, anulado, anulado_en)
SELECT id, fecha, producto_id, cantidad, precio, creado_en, anulado, anulado_en
FROM movimientos
WHERE tipo = 'salida';

CREATE INDEX IF NOT EXISTS idx_ventas_fecha    ON ventas (fecha);
CREATE INDEX IF NOT EXISTS idx_ventas_producto ON ventas (producto_id, fecha);

DROP INDEX IF EXISTS idx_mov_fecha;
DROP INDEX IF EXISTS idx_mov_producto;
DROP TABLE movimientos;

ALTER TABLE productos DROP COLUMN stock;
ALTER TABLE productos DROP COLUMN minimo;
