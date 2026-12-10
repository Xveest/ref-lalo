#!/usr/bin/env python3
"""
Normaliza las fotos de producto de public/img/prod/ para que todas encajen igual
en las tarjetas del catálogo:

  1. Si la foto trae fondo sólido (negro o claro) lo vuelve transparente.
  2. Recorta el espacio vacío alrededor del producto.
  3. Lo centra en un lienzo cuadrado con el mismo margen en todas.

Uso (requiere Pillow, numpy y scipy):
    python3 scripts/normalizar-imagenes.py [carpeta]

Es idempotente: volver a correrlo sobre fotos ya normalizadas no las altera.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

LIENZO = 512            # px, lienzo cuadrado final
CAJA_ANCHO = 428        # máximo ancho del producto dentro del lienzo
CAJA_ALTO = 440         # máximo alto del producto dentro del lienzo
UMBRAL_ALFA = 12        # por debajo de esto el píxel se considera vacío
TOLERANCIA_FONDO = 34   # distancia de color para considerar "fondo sólido"


def quitar_fondo_solido(rgba: Image.Image) -> Image.Image:
    """Hace transparente un fondo sólido conectado con el borde de la imagen."""
    datos = np.array(rgba)
    alfa = datos[..., 3]

    borde = np.concatenate([alfa[0], alfa[-1], alfa[:, 0], alfa[:, -1]])
    if (borde < 200).mean() > 0.5:
        return rgba  # ya tiene transparencia real en el borde

    rgb = datos[..., :3].astype(np.int16)
    muestras = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    fondo = np.median(muestras, axis=0)

    cercano = np.abs(rgb - fondo).max(axis=2) <= TOLERANCIA_FONDO
    etiquetas, _ = ndimage.label(cercano)
    en_borde = np.unique(
        np.concatenate([etiquetas[0], etiquetas[-1], etiquetas[:, 0], etiquetas[:, -1]])
    )
    en_borde = en_borde[en_borde != 0]
    fondo_mask = np.isin(etiquetas, en_borde)

    # Erosiona 1 px el producto para no dejar halo del color de fondo.
    producto = ndimage.binary_erosion(~fondo_mask, iterations=1)
    datos[..., 3] = np.where(producto, 255, 0).astype(np.uint8)
    salida = Image.fromarray(datos, "RGBA")
    suave = salida.getchannel("A").filter(ImageFilter.GaussianBlur(0.7))
    salida.putalpha(suave)
    return salida


def normalizar(ruta: Path) -> None:
    img = Image.open(ruta).convert("RGBA")
    img = quitar_fondo_solido(img)

    alfa = np.array(img.getchannel("A"))
    caja = Image.fromarray((alfa > UMBRAL_ALFA).astype(np.uint8) * 255).getbbox()
    if caja is None:
        print(f"  ! {ruta.name}: imagen vacía, se omite")
        return
    img = img.crop(caja)

    escala = min(CAJA_ANCHO / img.width, CAJA_ALTO / img.height)
    nuevo = (max(1, round(img.width * escala)), max(1, round(img.height * escala)))
    img = img.resize(nuevo, Image.LANCZOS)

    lienzo = Image.new("RGBA", (LIENZO, LIENZO), (0, 0, 0, 0))
    lienzo.alpha_composite(img, ((LIENZO - img.width) // 2, (LIENZO - img.height) // 2))
    lienzo.save(ruta, "WEBP", quality=88, method=6)


def main() -> None:
    carpeta = Path(sys.argv[1] if len(sys.argv) > 1 else "public/img/prod")
    archivos = sorted(carpeta.glob("*.webp"))
    if not archivos:
        sys.exit(f"No hay .webp en {carpeta}")
    for ruta in archivos:
        normalizar(ruta)
    print(f"Listo: {len(archivos)} fotos normalizadas en {carpeta}")


if __name__ == "__main__":
    main()
