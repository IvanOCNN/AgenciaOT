"""
La cafetera de filtro suelta. Sólo cambia la ficha de inspección.
Desde la raíz, con Blender 5.3 y las dependencias de pnpm instaladas:

    blender -b --factory-startup --python-exit-code 1 -P scripts/propios/cafe/filtro_inspeccion.py -- --publicar

Sin --publicar deja el GLB crudo, la textura y el JSON en blender/salida/filtro-inspeccion-109.
Al regenerar el lote de objetos del estante hay que ejecutar este paso al final.
"""

import importlib.util
import json
import math
from pathlib import Path
import subprocess
import sys

import bpy
from mathutils import Matrix, Vector

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[2]
SALIDA = RAIZ / 'blender/salida/filtro-inspeccion-109'
ID = 'cafetera-filtro'
PUBLICO = RAIZ / 'public/models/objetos'
sys.path.insert(0, str(AQUI))
sys.dont_write_bytecode = True

import cafe_comun as C  # noqa: E402
import filtro as F  # noqa: E402
import pintura_filtro as pintura  # noqa: E402

# El mismo ensamblado de la inspección, sin lanzar el lote ni abrir el cuarto.
spec = importlib.util.spec_from_file_location('estante', RAIZ / 'scripts/objetos-estante.py')
estante = importlib.util.module_from_spec(spec)
spec.loader.exec_module(estante)
estante.SALIDA = str(SALIDA)


def mat(nombre):
    """Identificador de acabado hasta unir las piezas y asignarles el atlas."""
    return C.T.mat(nombre, (0.5, 0.5, 0.5))


def rect(ancho, alto, radio):
    x, y = ancho / 2, alto / 2
    pasos = 1 if radio < .002 else 2 if radio < .004 else 3
    return C.redondo([(-x, -y), (x, -y), (x, y), (-x, y)], radio, pasos)


def placa(nombre, base, centro, ancho, alto, radio, inicio, fin, color):
    pieza = C.cuna(rect(ancho, alto, radio), inicio, fin, lugar=centro, base=base)
    return C.piezas(nombre, [pieza], mat(color), liso=38)


def disco(nombre, base, x, y, perfil, colores, lados=20):
    return C.en(C.torno(nombre, perfil, [mat(m) for m in colores], lados=lados), base, x, y)


def tornillos(base, centros, z):
    """Cabezas con ranuras, en el plano de la chapa."""
    for i, (x, y) in enumerate(centros):
        disco('tornillo', base, x, y, [(0, z-.001), (.004, z-.001), (.004, z+.0006),
                                     (.0032, z+.0013), (0, z+.0013)], ['inox'], 10)
        ranura = C.cuna(rect(.005, .0013, .0004), z+.001, z+.0016, i*1.4+.45, (x, y), base=base)
        C.piezas('ranura', [ranura], mat('carbon'))


def tablero():
    base, _ = C.plano_inclinado(*F.TABLERO)
    placa('bisel', base, (0, 0), .333, .092, .012, -.002, .002, 'inox')
    placa('serigrafia', base, (0, 0), .324, .084, .009, .0018, .004, 'frente')
    tornillos(base, [(x, y) for x in (-.151, .151) for y in (-.031, .031)], .004)
    for i, x in enumerate(F.PUESTOS):
        # Llave basculante con testigo, cerco de metal y una raya de encendido.
        u = x - .028
        placa('alojamiento', base, (u, 0), .034, .047, .006, .003, .007, 'carbon')
        centro = base @ Matrix.Translation((u, 0, .009)) @ Matrix.Rotation(-.18, 4, 'X')
        placa('llave', centro, (0, 0), .024, .037, .003, -.006, .002, 'rubí')
        placa('piloto', centro, (0, .006), .020, .020, .002, .001, .0025, 'ámbar')
        placa('marca', centro, (0, .008), .0025, .010, .001, .0023, .003, 'hueso')
        # Selector de cantidad y marca de la posición elegida.
        u = x + .023
        disco('selector', base, u, 0, [(0, .003), (.022, .003), (.022, .006), (.020, .008, 1),
                                       (.018, .008, 2), (.017, .016), (.015, .018), (0, .018)],
              ['carbon', 'inox', 'baquelita'], 28)
        angulo = .65 if not i else -.65
        marca = base @ Matrix.Translation((u, 0, 0)) @ Matrix.Rotation(angulo, 4, 'Z')
        placa('indice', marca, (0, .009), .003, .012, .001, .0178, .0186, 'hueso')
        disco('testigo', base, x-.005, .025, [(0, .003), (.005, .003), (.005, .005, 1),
                                               (.004, .007), (0, .007)], ['inox', 'luminoso'], 12)


def jarra(i, x):
    """Los dos niveles de café se pintan sobre la misma silueta de vidrio."""
    centro = (x, F.Y_PUESTO, F.PLANCHA)
    perfil = [(0, 0), (.047, 0), (.057, .003), (.064, .009), (.070, .024), (.073, .043),
              (.0725, .061), (.068, .080), (.061, .097), (.050, .112), (.047, .120),
              (.047, .125), (0, .125)]
    C.torno('jarra', perfil, mat(f'vidrio{i}'), lados=32, lugar=centro, vivos=(1, 11))
    # El pico se abre hacia el lado opuesto al asa. El labio vuelve sobre
    # la cara de adentro, para que desde arriba también se vea el espesor.
    a = math.radians(-144 if i == 0 else -36)
    dx, dy = math.cos(a), math.sin(a)
    cuello = [(0, .118), (.048, .118), (.050, .120, 1), (.050, .125, 0), (.049, .129),
              (.055, .146), (.056, .152, 2), (.055, .154, 0), (.051, .153),
              (.046, .140), (.045, .136), (0, .136)]
    borde = C.torno('vertedor', cuello, [mat('baquelita'), mat('inox'), mat('grafito')],
                    lados=40, vivos=(1, 2, 3, 6, 8, 10), lugar=centro)
    for v in borde.data.vertices:
        p = v.co
        punta = max(0, -dx*p.x-dy*p.y) / max(.0001, math.hypot(p.x, p.y))
        k = punta**26 * max(0, (p.z-.132)/.022)
        p += Vector((-.020*dx, -.020*dy, .006))*k
    C.torno('tapa_jarra', [(0, .135), (.046, .135), (.048, .143), (.045, .146),
                          (.032, .150), (.015, .144, 1), (.012, .138), (0, .138)],
            [mat('grafito'), mat('carbon')], lados=28, lugar=centro)
    camino = [(.044, .138), (.071, .142), (.092, .134), (.099, .116),
              (.098, .082), (.092, .057), (.085, .052)]
    asa = [(x+dx*r, F.Y_PUESTO+dy*r, F.PLANCHA+z) for r, z in C.curva(camino, 3)]
    C.barrido('asa', asa, rect(.022, .014, .004), mat('baquelita'), arriba=(-dy, dx, 0))
    eje = Matrix.Translation(centro) @ Matrix.Rotation(a, 4, 'Z')
    apoyo = eje @ Matrix.Translation((.062, 0, .151)) @ Matrix.Rotation(-.14, 4, 'Y')
    C.en(C.caja('gatillo', (.038, .021, .008), (0, 0, 0), mat('grafito'), b=.003), apoyo)


def puesto(i, x):
    # Base térmica con junta y dos escalones cromados.
    C.torno('plancha', [(0, .051), (.081, .051), (.081, .054, 1), (.079, .056),
                        (.075, .056, 0), (.073, F.PLANCHA), (0, F.PLANCHA)],
            [mat('carbon'), mat('inox')], lados=32, lugar=(x, F.Y_PUESTO, 0))
    # Los nervios son parte del molde. Las caras alternadas recogen la luz al girar.
    canasto = C.torno('canasto', [(0, .224), (.009, .224), (.010, .232), (.036, .232),
                                  (.042, .238), (.068, .280), (.069, .286),
                                  (.075, .287), (.076, .295, 1), (.075, .301), (0, .301)],
                      [mat('baquelita'), mat('inox')], lados=48, vivos=(1, 2, 3, 4, 5, 6, 7, 8),
                      lugar=(x, F.Y_PUESTO, 0))
    for v in canasto.data.vertices:
        if .237 < v.co.z < .281 and v.index % 2:
            v.co.x *= .957
            v.co.y *= .957
    C.caja('mango_filtro', (.044, .057, .017), (x, -.188, .284), mat('grafito'), b=.004, segmentos=2)
    C.caja('inserto', (.031, .002, .005), (x, -.217, .284), mat('laton'), b=.0007)
    jarra(i, x)


def gabinete():
    # El mismo cuerpo y los mismos pies que en la mesada.
    F._cuerpo('cafetera')
    C.caja('junta_tapa', (.306, .266, .003), (0, .085, .4208), mat('carbon'), b=.001)
    C.torno('aro_perilla', [(0, .431), (.023, .431), (.023, .433), (.020, .435), (0, .435)],
            mat('inox'), lados=24, lugar=(0, .085, 0))
    # Cubierta superior, ranuras de ventilación y apoyo antideslizante.
    for y in (-.127, -.108, -.089):
        placa('ventilacion', Matrix.Identity(4), (0, y), .235, .007, .003, .419, .4206, 'carbon')
    C.caja('moldura', (.332, .003, .006), (0, -.2368, .041), mat('grafito'), b=.001)
    for x in F.PUESTOS:
        C.caja('banda', (.115, .002, .0025), (x, -.239, .041), mat('laton'))
    # Panel de servicio, rejilla y entrada de corriente en la espalda.
    atras = Matrix.Translation((0, F.F-.004, .224)) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Rotation(math.pi/2, 4, 'X')
    placa('panel_servicio', atras, (0, 0), .313, .345, .01, -.001, .001, 'trasera')
    tornillos(atras, [(x, y) for x in (-.144, .144) for y in (-.16, .16)], .001)
    for x in (-.068, .068):
        for j in range(6):
            placa('rejilla', atras, (x, .062+j*.014), .112, .006, .003, .0007, .0018, 'carbon')
    placa('serie', atras, (-.057, -.103), .123, .068, .004, .0007, .0017, 'etiqueta')
    placa('entrada', atras, (.087, -.112), .052, .036, .006, .0006, .003, 'baquelita')
    placa('boca', atras, (.087, -.112), .041, .026, .006, .0028, .0033, 'carbon')
    for x, y in ((.076, -.115), (.098, -.115), (.087, -.105)):
        placa('contacto', atras, (x, y), .002, .007, .0005, .003, .0039, 'inox')
    abajo = Matrix.Translation((0, 0, .030)) @ Matrix.Rotation(math.pi, 4, 'X')
    placa('piso', abajo, (0, 0), .315, .434, .014, -.001, .002, 'grafito')
    for x in F.PUESTOS:
        disco('calefactor', abajo, x, .100, [(0, .001), (.063, .001), (.063, .004),
                                              (.056, .006, 1), (0, .006)], ['carbon', 'baquelita'], 24)
    tornillos(abajo, [(x, y) for x in (-.139, .139) for y in (-.16, .16)], .002)


def main():
    SALIDA.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gabinete()
    tablero()
    for i, x in enumerate(F.PUESTOS):
        puesto(i, x)
    obj, caja, origen = estante.juntar('cafetera_filtro', list(bpy.context.scene.objects), vuelta=0)
    obj.data.set_sharp_from_angle(angle=math.radians(40))
    # Los cantos se redondean sin inclinar las normales de la chapa plana.
    for cara in obj.data.polygons:
        if abs(cara.normal.x) > .9999 and abs(cara.center.x) > F.XI - .0001:
            cara.use_smooth = False
    datos = json.loads((PUBLICO / f'{ID}.json').read_text(encoding='utf-8'))
    tamano = [round(float(caja[k]), 4) for k in (0, 2, 1)]
    if tamano != datos['caja'] or max(abs(n) for n in origen) > .00005:
        raise ValueError(f'Cambió la caja o el apoyo de la cafetera: {tamano}, {origen}')
    atlas = pintura.pintar(obj)
    crudo = estante.exportar(obj, ID, atlas)
    datos['triangulos'] = sum(len(p.vertices)-2 for p in obj.data.polygons)
    datos['textura'] = len(atlas)
    ficha = json.dumps(datos, indent=1, ensure_ascii=False)
    (SALIDA / f'{ID}.json').write_text(ficha, encoding='utf-8')
    print(ficha, flush=True)
    if '--publicar' in sys.argv:
        salida = SALIDA / f'{ID}.glb'
        subprocess.run(['node', str(AQUI / 'empacar-objeto.mjs'), crudo, str(salida)], check=True)
        (PUBLICO / salida.name).write_bytes(salida.read_bytes())
        (PUBLICO / f'{ID}.json').write_text(ficha, encoding='utf-8')


if __name__ == '__main__':
    main()
