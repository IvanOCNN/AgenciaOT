"""Corte de la musculosa y el short de Fabricio, después de detalle_mangas."""

from math import atan2, exp, sin

import bmesh
import bpy
from detalle_mangas import cerrar_short
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
from mathutils.kdtree import KDTree


def suave(x):
    x = max(0., min(1., x))
    return x * x * (3 - 2 * x)


def redondear(valores, vecinos, mezcla):
    """Suavizar a lo largo de cada aro, sin mezclar la sisa con el cuello."""
    for _ in range(3):
        valores = {v: valores[v].lerp((valores[a] + valores[b]) * .5, mezcla)
                   for v, (a, b) in vecinos.items()}
    return valores


def musculosa(obj, cuerpo):
    """Entallar el vivo existente. La vuelta interior acompaña a la piel al girar."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    # detalle_mangas dejó una vuelta de cuatro milímetros en los tres contornos.
    # Cada vértice libre tiene una única arista hacia la cara exterior.
    vuelta = {v: next(e.other_vert(v) for e in v.link_edges if not e.is_boundary)
              for v in bm.verts if v.is_boundary and v.co.z > 1.20}
    vecinos = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in vuelta}
    piel = cuerpo.data
    piel.calc_loop_triangles()
    tris = [tuple(t.vertices) for t in piel.loop_triangles]
    puntos = [v.co.copy() for v in piel.vertices]
    arbol = BVHTree.FromPolygons(puntos, tris, all_triangles=True)
    pesos = bm.verts.layers.deform.active
    grupos = {g.index: obj.vertex_groups[g.name].index for g in cuerpo.vertex_groups if g.name in obj.vertex_groups}
    base = (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))

    def apoyar(v, punto, cara):
        # Interpolar los pesos de la piel sólo en la cara interior. El paño
        # exterior conserva sus pesos para que el brazo no tire del pecho.
        indices = tris[cara]
        proporciones = barycentric_transform(punto, *(puntos[i] for i in indices), *base)
        fibra = {}
        for i, factor in zip(indices, proporciones):
            for g in piel.vertices[i].groups:
                if g.group in grupos:
                    k = grupos[g.group]
                    fibra[k] = fibra.get(k, 0.) + max(0., factor) * g.weight
        total = sum(fibra.values())
        if total:
            v[pesos].clear()
            for k, peso in fibra.items():
                if peso > .0001:
                    v[pesos][k] = peso / total

    # El escote queda dentro de los 10 cm del eje. Las dos sisas, afuera.
    borde = {}
    for v, exterior in vuelta.items():
        x, y, z = exterior.co
        lado = 1 if x > 0 else -1
        a = abs(x)
        q = v.co.copy()
        if a < .10:
            frente = suave((-y - .026) / .055)
            q.x *= .95
            q.z += frente * (.010 + .004 * suave(a / .060))
            q.y += .006 * frente
        else:
            q.x += lado * .005 * suave((z - 1.338) / .125)
            q.z += .002 * suave((1.36 - z) / .08)
        borde[v] = q
    borde = redondear(borde, vecinos, .48)

    cambios = {}
    for v, exterior in vuelta.items():
        p, n, cara, _ = arbol.find_nearest(borde[v])
        # El ribete exterior cubre la costura y la cara interna se mete apenas en la piel.
        normal = (n + (exterior.co - v.co).normalized()).normalized()
        x, y, z = exterior.co
        a = abs(x)
        if a < .10:
            ajuste = suave((-y - .046) / .047)
            cambios[v] = (p + .005 * normal - exterior.co) * ajuste
        else:
            ajuste = suave((z - 1.416) / .067)
            bajo = suave((1.35 - z) / .064) * suave((y + .115) / .07)
            cambios[v] = (p + .006 * normal - exterior.co) * (ajuste + .5 * bajo)
        v.co = p - .002 * n
        apoyar(v, p, cara)
    cambios = {vuelta[v]: delta for v, delta in redondear(cambios, vecinos, .55).items()}

    # Repartir la tensión en una franja de tejido, hasta perderla en el pecho.
    contorno = list(cambios)
    guia = KDTree(len(contorno))
    for i, v in enumerate(contorno):
        guia.insert(v.co, i)
    guia.balance()
    radio = .052
    for v in bm.verts:
        if v in vuelta:
            continue
        if v in cambios:
            v.co += cambios[v]
        elif v.co.z > 1.20:
            cercanos = guia.find_range(v.co, radio)
            distancia = min((d for _, _, d in cercanos), default=radio)
            if distancia < radio:
                tension = [(contorno[i], (1 - d / radio)**3) for _, i, d in cercanos]
                delta = sum((cambios[w] * k for w, k in tension), Vector()) / sum(k for w, k in tension)
                v.co += delta * suave(1 - distancia / radio)
        # Dejar espacio para que gire la clavícula bajo el tirante.
        if abs(v.co.x) < .105 and v.co.z > 1.397 and v.co.y < -.02:
            x, _, z = v.co
            u = exp(-((abs(x) - .067) / .017)**2 - ((z - 1.493) / .035)**2)
            v.co.y -= .0025 * u
            v.co.z += .0025 * u
    faldon(obj, bm, pesos)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def faldon(obj, bm, pesos):
    """Repartir el centro sobre ambos muslos al sentarse, sin tirar del número."""
    cadera, izq, der = (obj.vertex_groups['mixamorig:' + h].index for h in ('Hips', 'LeftUpLeg', 'RightUpLeg'))
    for v in bm.verts:
        x, y, z = v.co
        if z > 1 or y > -.11 or abs(x) > .143:
            continue
        centro = suave((.143 - abs(x)) / .103) * suave((-y - .11) / .036)
        u = centro * suave((1. - z) / .095)
        w = v[pesos]
        total = sum(w.get(k, 0.) for k in (cadera, izq, der))
        giro = (.71 + .19 * suave(abs(x) / .085)) * suave((1. - z) / .16)
        lado = suave((x + .068) / .136)
        for k, reparto in ((cadera, 1 - giro), (izq, giro * lado), (der, giro * (1 - lado))):
            w[k] = w.get(k, 0.) * (1 - u) + u * total * reparto
        v.co.y -= .008 * u
        v.co.z -= .009 * u * suave((.907 - z) / .052)


def short(obj):
    """Soltar la costura lateral y recoger el vuelo sobre cada rodilla."""
    for v in obj.data.vertices:
        x, y, z = v.co
        a = abs(x)
        if z > .75 or a < .09:
            continue
        # En la derecha la mano se apoya desde el frente hasta el costado.
        libre = suave((.75 - z) / .105) * suave((a - .09) / .045) * suave((.014 - y) / .046)
        if x < 0:
            libre *= suave((.62 - z) / .062)
        borde = suave((.689 - z) / .14)
        lado = suave((a - .167) / .059)
        frente = suave((-y - .028) / .084)
        angulo = atan2(y + .043, a - .136)
        pliegue = sin(6 * angulo + 4 * (z - .55)) + .5 * sin(10 * angulo)
        relieve = .0035 * pliegue * (.65 + .35 * borde)
        v.co.z += libre * borde * (.016 * lado - .005 * frente + .002 * pliegue)
        v.co.y += libre * frente * (.013 * borde - relieve)
        v.co.x += (1 if x > 0 else -1) * libre * lado * (relieve - .004 * borde)
    obj.data.update()


def aplicar():
    objetos = bpy.data.objects
    musculosa(objetos['fabricio_musculosa'], objetos['fabricio_cuerpo'])
    short(objetos['fabricio_short'])
    cerrar_short('fabricio')
