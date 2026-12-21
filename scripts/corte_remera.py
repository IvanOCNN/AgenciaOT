"""Corte de los cuellos y caída de los puños PS1, después de detalle_mangas.

Se trabaja sobre la remera en reposo, antes de unir las piezas. Las medidas
son en metros. No se toca la piel, el rig, los pesos ni las UV existentes.
"""
import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def anillos(bm):
    """Sólo contornos cerrados de la tela, sin ramificaciones ni cortes de UV."""
    vecinos = {}
    for e in bm.edges:
        if e.is_boundary:
            a, b = e.verts
            vecinos.setdefault(a, []).append(b)
            vecinos.setdefault(b, []).append(a)
    pendientes = set(vecinos)
    while pendientes:
        inicio = pendientes.pop()
        grupo = {inicio}
        pila = [inicio]
        while pila:
            for v in vecinos[pila.pop()]:
                if v in pendientes:
                    pendientes.remove(v)
                    grupo.add(v)
                    pila.append(v)
        if len(grupo) >= 12 and all(len(vecinos[v]) == 2 for v in grupo):
            yield {v: vecinos[v] for v in grupo}


def holgura(piel, punto):
    p, n, _, _ = piel.find_nearest(punto, .06)
    return (punto - p).dot(n) if p is not None else .06


def limitar(piel, movimientos, margen=.0015):
    """Una reducción común evita que un par de vértices tuerza el doblez."""
    minimos = {v: min(margen, holgura(piel, v.co)) for v in movimientos}
    for escala in (1., .5, .25, .125):
        if all(holgura(piel, v.co + d * escala) >= minimos[v] - .0001
               for v, d in movimientos.items()):
            return escala
    return 0.


def acotar(delta, maximo):
    return delta * min(1., maximo / delta.length) if delta.length else delta


def ajustar_cuello(bm, anillo, piel):
    # Quitar los quiebres cortos del escote y redondear apenas el centro del
    # frente, conservando su ancho y la diferencia de altura con la espalda.
    centro_y = sum(v.co.y for v in anillo) / len(anillo)
    deltas = {}
    for v, (a, b) in anillo.items():
        da, db = (a.co - v.co).length, (b.co - v.co).length
        if da + db < 1e-6:
            continue
        delta = (a.co.lerp(b.co, da / (da + db)) - v.co) * .45
        frente = max(0., min(1., (centro_y - v.co.y) / .045))
        centro = max(0., 1. - (v.co.x / .065)**2)
        delta.z += .0035 * frente * centro
        deltas[v] = acotar(delta, .004)

    # Repartir la corrección a la primera hilera de tejido para que no quede
    # una arista entre el cuello y el pecho. No llega a la sisa ni a la estampa.
    adyacentes = {}
    for v, delta in deltas.items():
        for e in v.link_edges:
            otro = e.other_vert(v)
            distancia = (otro.co - v.co).length
            if otro not in anillo and distancia < .035:
                adyacentes.setdefault(otro, []).append(delta * (.5 * (1 - distancia / .035)))
    movimientos = dict(deltas)
    for v, ajustes in adyacentes.items():
        movimientos[v] = sum(ajustes, Vector((0., 0., 0.))) / len(ajustes)
    for v, delta in movimientos.items():
        v.co += delta * limitar(piel, {v: delta})
    bm.normal_update()

    # Retorno estrecho por debajo de la tela. El agujero para el cuello sigue
    # abierto y el canto interior ocupa pocos milímetros, como una remera.
    bordes = [e for e in bm.edges if e.is_boundary and all(v in anillo for v in e.verts)]
    retorno = {}
    for v in anillo:
        interior = [e.other_vert(v).co - v.co for e in v.link_edges if not e.is_boundary]
        if not interior or v.normal.length < .5:
            return False
        tangente = sum(interior, Vector((0., 0., 0.)))
        tangente -= v.normal * tangente.dot(v.normal)
        if tangente.length < 1e-6:
            return False
        retorno[v] = -.0028 * v.normal + .004 * tangente.normalized()

    escala = limitar(piel, retorno, margen=.0007)
    if escala < .25:
        # Si falta holgura, conservar el borde antes que atravesar la piel.
        return False
    capas_uv = list(bm.loops.layers.uv.values())
    pesos = bm.verts.layers.deform.active
    vuelta = {v: bm.verts.new(v.co + delta * escala, v) for v, delta in retorno.items()}
    if pesos is not None:
        for v, copia in vuelta.items():
            assert dict(v[pesos].items()) == dict(copia[pesos].items())
    for e in bordes:
        l = e.link_loops[0]
        a, b = l.vert, l.link_loop_next.vert
        cara = bm.faces.new((b, a, vuelta[a], vuelta[b]))
        cara.material_index = l.face.material_index
        cara.smooth = l.face.smooth
        e.smooth = False
        for uv in capas_uv:
            ua, ub = l[uv].uv.copy(), l.link_loop_next[uv].uv.copy()
            dentro = l.link_loop_prev[uv].uv.copy()
            puntos = {b: ub, a: ua, vuelta[a]: ua.lerp(dentro, .12), vuelta[b]: ub.lerp(dentro, .12)}
            for esquina in cara.loops:
                esquina[uv].uv = puntos[esquina.vert]
    return True


def ajustar_puno(obj, anillo, piel, signo):
    """El puño ya tiene espesor. Mover juntas las dos orillas en el eje del brazo."""
    lado = 'Left' if signo > 0 else 'Right'
    brazo = obj.parent.data.bones['mixamorig:' + lado + 'Arm']
    eje = (brazo.tail_local - brazo.head_local).normalized()
    exterior = {}
    for v in anillo:
        otros = [e.other_vert(v) for e in v.link_edges if not e.is_boundary]
        if len(otros) != 1 or not .005 < (otros[0].co - v.co).length < .014:
            return False
        exterior[v] = otros[0]
    if len(set(exterior.values())) != len(anillo):
        return False
    movimientos = {}
    for v, (a, b) in anillo.items():
        borde = exterior[v]
        media = (exterior[a].co + exterior[b].co) * .5
        delta = eje * ((media - borde.co).dot(eje) * .55)
        delta = acotar(delta, .002)
        escala = limitar(piel, {v: delta, borde: delta}, margen=.0007)
        movimientos[v] = movimientos[borde] = delta * escala
    for v, delta in movimientos.items():
        v.co += delta
    return True


def aplicar(quien):
    if quien not in ('ivan', 'joaquin'):
        return
    obj = bpy.data.objects[quien + '_remera']
    cuerpo = bpy.data.objects[quien + '_cuerpo']
    local = obj.matrix_world.inverted() @ cuerpo.matrix_world
    piel = BVHTree.FromPolygons([local @ v.co for v in cuerpo.data.vertices],
                                [tuple(p.vertices) for p in cuerpo.data.polygons])
    bm = bmesh.new()
    try:
        bm.from_mesh(obj.data)
        bm.normal_update()
        contornos = list(anillos(bm))
        cuellos = [a for a in contornos if all(abs(v.co.x) < .135 and 1.40 < v.co.z < 1.59 for v in a)]
        if len(cuellos) != 1:
            print(f'[corte remera] {quien}: cuello ambiguo ({len(cuellos)} contornos), se conserva la malla.')
            return
        cuello = cuellos[0]
        if max(v.co.x for v in cuello) - min(v.co.x for v in cuello) < .12:
            return
        retorno = ajustar_cuello(bm, cuello, piel)
        punos = 0
        for signo in (-1, 1):
            mangas = [a for a in contornos if all(signo * v.co.x > .24 and 1.12 < v.co.z < 1.45 for v in a)]
            if len(mangas) == 1:
                punos += ajustar_puno(obj, mangas[0], piel, signo)
        bm.normal_update()
        bm.to_mesh(obj.data)
        obj.data.update()
        print(f'[corte remera] {quien}: cuello de {len(cuello)} vértices, retorno={retorno}, puños={punos}.')
    finally:
        bm.free()
