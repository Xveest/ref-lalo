#!/bin/sh
# Prueba rápida de la API contra `pnpm dev` (http://localhost:8787).
# Deja ventas de prueba anuladas; no toca el catálogo.
#   sh scripts/probar-api.sh [url]
cd "$(dirname "$0")/.." || exit 1
BASE="${1:-http://localhost:8787}"
CLAVE=$(grep '^APP_PASSWORD=' .dev.vars | cut -d= -f2-)
JAR=$(mktemp)
HOY=$(TZ=America/Mexico_City date +%Y-%m-%d)
fallos=0

verificar() { # descripción, esperado, obtenido
  if [ "$2" = "$3" ]; then echo "  ok    $1"; else echo "  FALLA $1 (esperado $2, obtuvo $3)"; fallos=$((fallos + 1)); fi
}

# Helpers: código HTTP / cuerpo de GET, y POST con JSON (ruta, json, extras de curl...)
codigo() { curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "$@"; }
cuerpo() { curl -s -b "$JAR" "$@"; }
post_codigo() { ruta=$1; json=$2; shift 2; codigo -X POST -H 'Content-Type: application/json' "$@" -d "$json" "$BASE$ruta"; }
post_cuerpo() { ruta=$1; json=$2; shift 2; cuerpo -X POST -H 'Content-Type: application/json' "$@" -d "$json" "$BASE$ruta"; }
json_venta() { printf '{"fecha":"%s","producto_id":%s,"cantidad":%s}' "$1" "$2" "$3"; }
py() { python3 -c "$1"; }

echo "Acceso"
c=$(codigo "$BASE/api/dia");                                   verificar "sin sesión → 401" 401 "$c"
c=$(post_codigo /api/login '{"clave":"incorrecta"}');           verificar "clave incorrecta → 401" 401 "$c"
c=$(curl -s -o /dev/null -w '%{http_code}' -c "$JAR" -X POST -H 'Content-Type: application/json' -d "$(printf '{"clave":"%s"}' "$CLAVE")" "$BASE/api/login")
verificar "clave correcta → 200" 200 "$c"

echo "Productos"
PID=$(cuerpo "$BASE/api/productos" | py 'import sys,json; p=json.load(sys.stdin)["productos"]; assert "stock" not in p[0] and "minimo" not in p[0]; print(p[0]["id"])')
verificar "catálogo sin stock ni mínimo" 1 "$([ -n "$PID" ] && echo 1)"
c=$(post_codigo /api/productos '{"categoria":"T","nombre":"T","precio":1,"imagen":"https://x.com/a.png"}')
verificar "imagen fuera de /img → 400" 400 "$c"
c=$(post_codigo /api/productos '{"categoria":"T","nombre":"T","precio":-5}')
verificar "precio negativo → 400" 400 "$c"

echo "Ventas"
c=$(post_codigo /api/ventas "$(json_venta "$HOY" "$PID" 0)");           verificar "cantidad 0 → 400" 400 "$c"
c=$(post_codigo /api/ventas "$(json_venta "$HOY" "$PID" 1.5)");         verificar "cantidad decimal → 400" 400 "$c"
c=$(post_codigo /api/ventas "$(json_venta 2999-01-01 "$PID" 1)");       verificar "fecha futura → 400" 400 "$c"
c=$(post_codigo /api/ventas "$(json_venta 2026-02-31 "$PID" 1)");       verificar "fecha imposible → 400" 400 "$c"
c=$(post_codigo /api/ventas "$(json_venta "$HOY" 999999 1)");           verificar "producto inexistente → 404" 404 "$c"
c=$(post_codigo /api/ventas "$(json_venta "$HOY" "$PID" 1)" -H 'Origin: https://malo.example')
verificar "origen ajeno → 403" 403 "$c"

VID=$(post_cuerpo /api/ventas "$(json_venta "$HOY" "$PID" 3)" | py 'import sys,json; v=json.load(sys.stdin)["venta"]; assert v["cantidad"]==3 and v["importe"]==round(3*v["precio"],2); print(v["id"])')
verificar "registrar venta (3 piezas)" 1 "$([ -n "$VID" ] && echo 1)"

c=$(cuerpo "$BASE/api/dia?fecha=$HOY" | py "import sys,json; d=json.load(sys.stdin); print(int(any(v['id']==$VID for v in d['ventas']) and d['totales']['piezas']>=3 and len(d['resumen'])>=1))")
verificar "el día incluye la venta y su resumen" 1 "$c"
c=$(cuerpo "$BASE/api/historial?desde=$(echo "$HOY" | cut -c1-7)-01&hasta=$HOY" | py 'import sys,json; d=json.load(sys.stdin); print(int(d["totales"]["ventas"]>=1 and d["dias"][0]["vendido"]>0))')
verificar "historial del mes suma la venta" 1 "$c"
c=$(codigo "$BASE/api/export.csv?desde=$HOY&hasta=$HOY");              verificar "csv → 200" 200 "$c"
c=$(codigo "$BASE/api/historial?desde=$HOY&hasta=2020-01-01");          verificar "rango invertido → 400" 400 "$c"
c=$(codigo "$BASE/api/historial?desde=2020-01-01&hasta=$HOY");          verificar "rango de más de un año → 400" 400 "$c"

echo "Anular"
c=$(codigo -X POST "$BASE/api/ventas/$VID/anular");                     verificar "anular → 200" 200 "$c"
c=$(cuerpo -X POST "$BASE/api/ventas/$VID/anular" | py 'import sys,json; print(str(json.load(sys.stdin)["ya_anulada"]).lower())')
verificar "anular otra vez es idempotente" true "$c"
c=$(codigo -X POST "$BASE/api/ventas/999999/anular");                   verificar "venta inexistente → 404" 404 "$c"
c=$(cuerpo "$BASE/api/dia?fecha=$HOY" | py "import sys,json; d=json.load(sys.stdin); print(int(all(v['anulado']==1 for v in d['ventas'] if v['id']==$VID)))")
verificar "la venta quedó anulada" 1 "$c"

rm -f "$JAR"
if [ "$fallos" -eq 0 ]; then echo "Todo bien."; else echo "$fallos prueba(s) con falla."; fi
exit "$fallos"
