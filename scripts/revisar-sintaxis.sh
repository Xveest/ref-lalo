#!/bin/sh
# Revisa que todos los .js del proyecto tengan sintaxis válida.
cd "$(dirname "$0")/.." || exit 1
fallos=0
for f in public/js/*.js src/*.js src/*/*.js; do
  node --check "$f" || { echo "FALLÓ: $f"; fallos=1; }
done
[ "$fallos" -eq 0 ] && echo "Sintaxis correcta."
exit "$fallos"
