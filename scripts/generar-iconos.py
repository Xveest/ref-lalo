#!/usr/bin/env python3
"""Genera los íconos PNG de la app (192 y 512) a partir de la tuerca de la marca."""
from pathlib import Path

from PIL import Image, ImageDraw

NOCHE = (22, 20, 15, 255)
ROJO = (200, 32, 27, 255)
SS = 4  # supersampling para bordes suaves


def tuerca(tam: int) -> Image.Image:
    g = tam * SS
    img = Image.new("RGBA", (g, g), NOCHE)
    d = ImageDraw.Draw(img)

    # Misma geometría que public/img/icono.svg (hexágono 32x32 escalado al 62 %).
    escala = g * 0.62 / 32
    off = (g - 32 * escala) / 2
    pts = [(16, 1.5), (28.6, 8.75), (28.6, 23.25), (16, 30.5), (3.4, 23.25), (3.4, 8.75)]
    d.polygon([(off + x * escala, off + y * escala) for x, y in pts], fill=ROJO)
    cx = cy = off + 16 * escala
    r = 5.8 * escala
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=NOCHE)
    return img.resize((tam, tam), Image.LANCZOS)


if __name__ == "__main__":
    destino = Path("public/img")
    for tam in (192, 512):
        tuerca(tam).save(destino / f"icon-{tam}.png", optimize=True)
    print("Íconos generados en", destino)
