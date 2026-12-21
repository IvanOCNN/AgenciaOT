"""LOD de estante-kaneki.glb con luz lineal y oclusión por vértice.

Usar el atlas sRGB original con UV glTF (flipY desactivado). La luz se
guarda dividida por cuatro como en materialSuelto. No incluye el albedo.

Desde la raíz, después de generar el crudo con peluche-kaneki.py:
    blender -b --factory-startup --python-exit-code 1 -P scripts/kaneki-estante.py
"""
import json
from math import cos, pi, sin, sqrt
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import numpy as np


CARPETA = Path(__file__).resolve().parents[1] / 'blender/salida/kaneki'
ENTRADA = CARPETA / 'estante-kaneki.glb'
SALIDA = CARPETA / 'kaneki.json'
TRIANGULOS = 4480
ESCALA_LUZ = 4  # materialSuelto, en luzPorZonas.ts


def cargar(ruta):
    anteriores = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ruta.resolve()), merge_vertices=True)
    obj, = [o for o in bpy.data.objects if o not in anteriores and o.type == 'MESH']
    m = obj.data
    m.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    imagen, = [n.image for n in m.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE']
    # Blender ya descodifica sRGB al leer los píxeles del PNG.
    ancho, alto = imagen.size
    pixeles = np.empty(4 * ancho * alto, np.float32)
    imagen.pixels.foreach_get(pixeles)
    return obj, pixeles.reshape(alto, ancho, 4)[:, :, :3]


def rasgos(bm):
    # En el paño de cara, los centros de los dos ojos están a 40 mm
    # del eje. El mismo paño cubre el relieve y la piel de abajo.
    uv = bm.loops.layers.uv.active
    ojos, boca, manga = set(), set(), set()
    for v in bm.verts:
        for l in v.link_loops:
            u, t = l[uv].uv
            if u * 512 > 380 and 362 < (1 - t) * 512 < 406:
                manga.add(v)
            if v.co.y >= 0:
                continue
            x, y = abs(u - .5) * 200, (1 - t) * 512 * 120 / 272
            if (x - 40)**2 + (y - 49)**2 < 24**2:
                ojos.add(v)
            if x < 17 and 66 < y < 100:
                boca.add(v)
    return ojos, boca, manga


def reducir(obj):
    m = obj.data
    antes = len(m.loop_triangles)
    bm = bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.000005)
    # Los dientes del cierre miden menos de un píxel. Al reducir cada uno
    # quedarían dos triángulos superpuestos con normales opuestas.
    uv = bm.loops.layers.uv.active
    dientes = [v for v in bm.verts if abs(v.co.x) < .003 and
               all(l[uv].uv.x > .9 and .12 < l[uv].uv.y < .18 for l in v.link_loops)]
    bmesh.ops.delete(bm, geom=dientes, context='VERTS')
    # A esta escala el relieve queda, pero el simplificador borraría el
    # espacio entre las dos rayas del puño y la puntada de la boca.
    _, boca, manga = rasgos(bm)
    aristas = [e for e in bm.edges if any(v in boca for v in e.verts) or
               (all(v in manga for v in e.verts) and abs(e.verts[0].co.x - e.verts[1].co.x) > .008)]
    bmesh.ops.subdivide_edges(bm, edges=aristas, cuts=3, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    ojos, boca, manga = rasgos(bm)
    bm.verts.index_update()
    # El broche y las arandelas sólo tocan el cuello por detrás. Si
    # colapsan hasta un tetraedro, la arandela se despega del cordón.
    broches = {v for v in bm.verts if .01 < abs(v.co.x) < .028 and
               any(l[uv].uv.x > .9 and .07 < l[uv].uv.y < .19 for l in v.link_loops)}
    fijos = ojos | boca | manga | broches
    libres = [v.index for v in bm.verts if v not in fijos
              and .0001 < v.co.z < .3599]
    bm.to_mesh(m)
    bm.free()
    m.update()
    if len(m.loop_triangles) > TRIANGULOS:
        grupo = obj.vertex_groups.new(name='Fuera del bordado')
        grupo.add(libres, 1., 'REPLACE')
        mod = obj.modifiers.new('Silueta a 90 px', 'DECIMATE')
        mod.vertex_group = grupo.name
        mod.ratio = TRIANGULOS / len(m.loop_triangles)
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    m = obj.data
    # Sólo asentar sobre la tabla, sin recentrar el molde ni normalizar su tamaño.
    base = min(v.co.z for v in m.vertices)
    for v in m.vertices:
        v.co.z -= base
    m.update()
    print(f'{antes} → {len(m.loop_triangles)} triángulos, alto {max(v.co.z for v in m.vertices):.5f} m')
    return m


def muestrear(atlas, uv):
    h, w = atlas.shape[:2]
    xy = np.clip(uv * (w, h) - .5, 0, (w - 1.001, h - 1.001))
    x, y = xy.astype(int).T
    u, v = (xy - np.floor(xy)).T[:, :, None]
    abajo = atlas[y, x] * (1 - u) + atlas[y, x + 1] * u
    arriba = atlas[y + 1, x] * (1 - u) + atlas[y + 1, x + 1] * u
    return abajo * (1 - v) + arriba * v


def hilo_blanco(m, atlas):
    # El hilo blanco del pelo y los reflejos bordados recogen luz difusa.
    # Sólo se lee su intensidad para modular el tinte, la pintura sigue en el atlas.
    uv = np.array([l.uv for l in m.uv_layers.active.data])
    indices = np.array([l.vertex_index for l in m.loops])
    blanco = muestrear(atlas, uv).min(axis=1)
    media = np.bincount(indices, weights=blanco) / np.bincount(indices)
    u, v = uv.T
    radio = np.hypot(np.abs(u - .5) * 200 - 40, (1 - v) * 512 * 120 / 272 - 49)
    ojos = np.unique(indices[radio < 19])
    return media[:, None], ojos


def nicho(m):
    # Medidas de biblioteca() y estanteria(). En Blender la boca mira hacia -Y.
    ancho, alto = (5.2 - .035) / 7 - .035, (3 - .08 - .035) / 4 - .035
    puntos = [v.co for v in m.vertices]
    caras = [t.vertices[:] for t in m.loop_triangles]
    i = len(puntos)
    puntos.extend((x, y, z) for z in (0, alto) for y in (-.2, .2) for x in (-ancho/2, ancho/2))
    for cara in ((0, 1, 3, 2), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3), (4, 6, 7, 5)):
        caras.append(tuple(i + j for j in cara))
    arbol = BVHTree.FromPolygons(puntos, caras)
    tira = [Vector(((ancho - .10) * ((j + .5) / 32 - .5), -.14, alto - .012)) for j in range(32)]
    return arbol, tira


def hemisferio():
    # Espiral de ángulo áureo, con densidad proporcional al coseno.
    for j in range(96):
        r = sqrt((j + .5) / 96)
        a = pi * (3 - sqrt(5)) * j
        yield Vector((r * cos(a), r * sin(a), sqrt(1 - r*r)))


def iluminar(m):
    arbol, tira = nicho(m)
    rayos = list(hemisferio())
    luces = []
    for vert in m.vertices:
        n = vert.normal
        p = vert.co + n * .00035
        giro = n.to_track_quat('Z', 'Y')
        libres = sum(arbol.ray_cast(p, giro @ d, .35)[0] is None for d in rayos)
        ao = .4 + .6 * libres / len(rayos)
        directa = 0.
        for foco in tira:
            d = foco - p
            distancia = d.length
            d.normalize()
            incidencia = n.dot(d)
            if incidencia > 0 and arbol.ray_cast(p, d, distancia)[0] is None:
                directa += incidencia * max(0., .94 * d.z - .342 * d.y) / distancia**2
        # Tira cálida a 20° y rebote más neutro de la sala. En las piezas
        # claras del estante el canal más alto ronda .5 arriba, ya dividido.
        led = .49 * directa / len(tira)
        rebote = .17 + .11 * max(0., -n.y) + .05 * n.z
        luces.append(ao * (led * np.array([1., .62, .34]) + rebote * np.array([1., .87, .80])))
    return np.array(luces)


def gltf(v):
    return [round(c, 7) for c in (v.x, v.z, -v.y)]


def rebote(m, luz):
    # El peluche ve la sala por el frente del nicho. Suavizar la sombra
    # de los ojos en toda la cara para no dibujar dos círculos de luz.
    uv = m.uv_layers.active.data
    for v in m.vertices:
        i = v.index
        x, y, z = v.co
        if z > .14 and y < 0:
            frente = np.clip((-y - .015) / .042, 0., 1.)
            alto = np.clip((z - .14) / .035, 0., 1.) * np.clip((.28 - z) / .05, 0., 1.)
            luz[i] = np.maximum(luz[i], frente * alto * np.array([.34, .30, .27]))
    # El abrigo queda debajo del mentón. Darle relleno sin blanquear
    # las piernas ni el puño, y recoger el brillo de las tiras en relieve.
    for l in m.loops:
        u, t = uv[l.index].uv
        x, y = 512 * u, 512 * (1 - t)
        if 184 < x < 380 and 272 < y < 416:
            fuerza = .32
        elif 312 < x < 464 and y > 416:
            fuerza = .57 if y < 460 else .25
        elif 380 < x and 272 < y < 362:
            fuerza = .21
        elif 464 < x and 416 < y < 448:
            fuerza = .65
        else:
            continue
        i = l.vertex_index
        frontal = max(0., -m.vertices[i].normal.y)
        luz[i] = np.maximum(luz[i], fuerza * (.39 + frontal) * np.array([1., .92, .82]))


def empaquetar(m, luz):
    # Una costura tiene una posición y dos UV. Separar ahí los índices
    # conserva la pintura de ambos lados con la misma luz y normal.
    datos = dict(vertices=[], normales=[], luz=[], uv=[], indices=[])
    mapa = {}
    coord = m.uv_layers.active.data
    for tri in m.loop_triangles:
        for i, l in zip(tri.vertices, tri.loops):
            u, v = coord[l].uv
            vert = m.vertices[i]
            # En los filos del pelo, la normal del otro lado puede
            # apuntar hacia dentro de este triángulo.
            normal = vert.normal if vert.normal.dot(tri.normal) > 0 else tri.normal
            clave = (i, round(u, 7), round(1 - v, 7), tuple(gltf(normal)))
            if clave not in mapa:
                mapa[clave] = len(mapa)
                datos['vertices'].append(gltf(vert.co))
                datos['normales'].append(clave[3])
                datos['uv'].append(clave[1:3])
                datos['luz'].append(luz[i].round(7).tolist())
            datos['indices'].append(mapa[clave])
    return datos


def main():
    obj, atlas = cargar(ENTRADA)
    m = reducir(obj)
    luz = iluminar(m)
    rebote(m, luz)
    hilo, ojos = hilo_blanco(m, atlas)
    luz[ojos] = np.maximum(luz[ojos], .30 + .34 * hilo[ojos])
    blanco = np.clip((hilo - .18) * 2, 0, 1)
    luz += .57 * blanco * (luz[:, :1] - luz)
    datos = empaquetar(m, np.clip(luz / ESCALA_LUZ, 0, 1))
    SALIDA.write_text(json.dumps(datos, separators=(',', ':'), allow_nan=False), encoding='utf8')
    print(f"{SALIDA} · {len(datos['vertices'])} vértices · {len(datos['indices']) // 3} triángulos")


if __name__ == '__main__':
    main()
