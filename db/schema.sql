-- db/schema.sql
-- Esquema para instalaciones nuevas. Si ya tenías datos de la versión con
-- inventario (stock/entradas/ajustes), corre antes db/migrations/001_sin_stock.sql.

CREATE TABLE IF NOT EXISTS productos (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria TEXT    NOT NULL,
  nombre    TEXT    NOT NULL,
  precio    REAL    NOT NULL DEFAULT 0 CHECK (precio >= 0),
  imagen    TEXT,
  activo    INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  UNIQUE (categoria, nombre)
);

-- Una fila = una venta registrada (salida de mercancía).
CREATE TABLE IF NOT EXISTS ventas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha       TEXT    NOT NULL,                              -- día de negocio, AAAA-MM-DD
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
  precio      REAL    NOT NULL CHECK (precio >= 0),          -- precio unitario vigente al capturar
  creado_en   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  anulado     INTEGER NOT NULL DEFAULT 0 CHECK (anulado IN (0, 1)),
  anulado_en  TEXT
);
CREATE INDEX IF NOT EXISTS idx_ventas_fecha    ON ventas (fecha);
CREATE INDEX IF NOT EXISTS idx_ventas_producto ON ventas (producto_id, fecha);

CREATE TABLE IF NOT EXISTS intentos_login (
  ip        TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_intentos ON intentos_login (ip, creado_en);
