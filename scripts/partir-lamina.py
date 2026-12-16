"""Parte una lámina de varias vistas en un archivo por vista.

**Por qué.** Si a Rodin se le pasa una lámina con las tres vistas en una sola
imagen, **interpreta que son tres personas distintas** y genera tres figuras
separadas. Ya nos costó un crédito. Quiere una vista por archivo.

**El corte no va a ojo.** Se mide cuánta tinta tiene cada columna y se parte en
el medio de los huecos de fondo, que es donde no hay nadie. A ojo el error
típico es cortar por adentro de una mano abierta —que es justo lo que este
proyecto no se puede permitir perder— y con las figuras juntas pasa fácil.

    blender --background --factory-startup --python scripts/partir-lamina.py -- \
        ~/Downloads/IvanCompleto.jpg ivan

    # con destino propio
    blender --background --factory-startup --python scripts/partir-lamina.py -- \
        ~/Downloads/IvanCompleto.jpg ivan --salida origen/laminas

Deja `<nombre>-frente.png`, `<nombre>-perfil.png` y `<nombre>-espalda.png`, en
ese orden de izquierda a derecha. Si la lámina trae otro orden, se renombran a
mano: lo que importa es que cada archivo tenga una sola figura entera.
"""

import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

#: Nombres por posición, de izquierda a derecha.
VISTAS = ("frente", "perfil", "espalda")

#: Cuánto tiene que apartarse un píxel del fondo para contar como figura.
UMBRAL = 0.09

#: Qué fracción de una columna tiene que ser figura para que cuente como
#: ocupada. Bajo a propósito: un dedo estirado son poquísimos píxeles de alto y
#: no puede quedar afuera del tramo.
MINIMO = 0.006

#: Margen alrededor de cada figura, en píxeles.
MARGEN = 20


def argumentos():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(argv) < 2:
        raise SystemExit(__doc__)
    conf = {"lamina": argv[0], "nombre": argv[1],
            "salida": os.path.join(RAIZ, "origen", "laminas")}
    i = 2
    while i < len(argv):
        if argv[i] == "--salida":
            conf["salida"] = argv[i + 1]
        else:
            raise SystemExit("no entiendo " + argv[i])
        i += 2
    # Absoluta: Blender resuelve una ruta relativa de imagen contra el .blend,
    # que en headless no existe, y el archivo se escribe en la nada sin error.
    conf["salida"] = os.path.abspath(conf["salida"])
    return conf


def leer(ruta):
    img = bpy.data.images.load(ruta)
    w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]
    return a, w, h


def color_de_fondo(rgb):
    """El fondo sale de las cuatro esquinas, que es donde nunca hay nadie."""
    esquinas = np.concatenate([
        rgb[:40, :40].reshape(-1, 3), rgb[:40, -40:].reshape(-1, 3),
        rgb[-40:, :40].reshape(-1, 3), rgb[-40:, -40:].reshape(-1, 3),
    ])
    return esquinas.mean(axis=0)


def tramos_ocupados(figura, w):
    ocupada = figura.mean(axis=0) > MINIMO
    tramos, i = [], 0
    while i < w:
        if not ocupada[i]:
            i += 1
            continue
        j = i
        while j < w and ocupada[j]:
            j += 1
        if j - i > 60:          # ignora motas sueltas
            tramos.append((i, j))
        i = j
    return tramos


def main():
    conf = argumentos()
    if not os.path.exists(conf["lamina"]):
        raise SystemExit("no existe " + conf["lamina"])
    os.makedirs(conf["salida"], exist_ok=True)

    a, w, h = leer(conf["lamina"])
    rgb = a[:, :, :3]
    fondo = color_de_fondo(rgb)
    figura = np.abs(rgb - fondo).max(axis=2) > UMBRAL

    tramos = tramos_ocupados(figura, w)
    print("figuras encontradas: " + str(len(tramos)))
    if len(tramos) != len(VISTAS):
        print("! se esperaban " + str(len(VISTAS)) + ". Si las figuras se tocan,")
        print("  el corte automático no sirve y hay que separarlas en la lámina.")
        if not tramos:
            raise SystemExit("no se encontró ninguna figura")

    filas = figura.mean(axis=1) > 0.004
    ys = np.where(filas)[0]
    y0 = max(int(ys[0]) - MARGEN, 0)
    y1 = min(int(ys[-1]) + MARGEN, h)

    for (x0, x1), vista in zip(tramos, VISTAS):
        x0 = max(x0 - MARGEN, 0)
        x1 = min(x1 + MARGEN, w)
        trozo = a[y0:y1, x0:x1]
        ch, cw = trozo.shape[:2]
        salida = bpy.data.images.new(vista, width=cw, height=ch, alpha=False)
        salida.pixels = trozo[::-1].ravel().tolist()
        ruta = os.path.join(conf["salida"], conf["nombre"] + "-" + vista + ".png")
        salida.filepath_raw = ruta
        salida.file_format = "PNG"
        salida.save()
        print("  " + os.path.basename(ruta) + "  " + str(cw) + "x" + str(ch))

    print("\nlisto. Una vista por archivo, en " + conf["salida"])


main()
