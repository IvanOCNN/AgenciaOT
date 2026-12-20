"""Relieve de las manos PS1, en memoria, antes de una_malla() en publicar-ps1."""

from math import exp

import bmesh
import bpy


def _suave(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def _dedos(cuerpo):
    """Marcos en el espacio de la piel en reposo, independientes de la pose."""
    rig = cuerpo.parent
    local = cuerpo.matrix_world.inverted() @ rig.matrix_world
    for lado in ('Left', 'Right'):
        mano = 'mixamorig:' + lado + 'Hand'

        def base(nombre):
            return local @ rig.data.bones[mano + nombre].head_local

        avance = base('Middle1') - base('')
        ancho = base('Index1') - base('Pinky1')
        dorso = ancho.cross(avance).normalized()
        if dorso.dot(base('Thumb2') - base('')) > 0:
            dorso.negate()
        for nombre in ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb'):
            raiz, media, distal = (base(nombre + i) for i in '123')
            punta = local @ rig.data.bones[mano + nombre + '3'].tail_local
            eje = (punta - raiz).normalized()
            arriba = dorso
            pulgar = nombre == 'Thumb'
            if pulgar:
                # La uña del pulgar mira hacia afuera, en oposición al índice.
                arriba = eje.cross(dorso)
                if arriba.dot(ancho) < 0:
                    arriba.negate()
            lateral = eje.cross(arriba).normalized()
            arriba = lateral.cross(eje)
            yield mano + nombre, (raiz, eje, arriba, lateral, pulgar,
                                  (media - raiz).dot(eje), (distal - raiz).dot(eje),
                                  (punta - raiz).length)


def _relieve(co, normal, dedo, curva):
    raiz, eje, arriba, lateral, pulgar, media, distal, largo = dedo
    t = (co - raiz).dot(eje)
    # Reservar la última franja de la yema y la base del pulgar en la palma.
    inicio = media * .45 if pulgar else -.016
    margen = _suave((t - inicio) / .012) * _suave((largo - t - .003) / .006)
    frente = normal.dot(arriba)
    dorso = _suave((frente - .05) / .75)
    perfil = _suave((frente + .35) / .65)

    def loma(centro, radio):
        return exp(-((t - centro) / radio) ** 2)

    # Los nudillos sobresalen en el centro del dorso y se afinan hacia
    # los costados. Entre las articulaciones se insinúa la cintura del dedo.
    y = (co - raiz).dot(lateral)
    nudillo = 0 if pulgar else .0015 * loma(0, .010) * exp(-(y / .008) ** 2)
    escala = 1.18 if pulgar else min(1, largo / .080)
    juntas = .00115 * loma(media, .007) + .00085 * loma(distal, .005)
    cintura = .00045 * loma((media + distal) / 2, (distal - media) * .30)
    # Menos convexidad sobre el lecho de la uña y más en sus hombros.
    una = loma(largo - .011, .007) * dorso
    arco = curva * (1 - .85 * una)
    alto = nudillo + escala * (juntas - cintura - .00025 * una)
    return margen * (arriba * (alto * dorso) + normal * (arco * perfil))


def _pesos(v):
    # El diezmado dejó sumas distintas de uno. Mezclar las influencias
    # efectivas que recibe cada extremo al exportar a glTF.
    grupos = sorted(v.groups, key=lambda g: -g.weight)[:4]
    total = sum(g.weight for g in grupos)
    return {g.group: g.weight / total for g in grupos if g.weight > 0}


def aplicar(quien):
    """Conserva la piel continua, el atlas y los apoyos. Devuelve los tris añadidos."""
    cuerpo = bpy.data.objects[quien + '_cuerpo']
    malla = cuerpo.data
    dedos = dict(_dedos(cuerpo))
    zonas = {}
    for v in malla.vertices:
        if not v.groups:
            continue
        grupo = max(v.groups, key=lambda g: g.weight)
        dedo = dedos.get(cuerpo.vertex_groups[grupo.group].name[:-1])
        if dedo and not any(cuerpo.vertex_groups[g.group].name.endswith('ForeArm') for g in v.groups):
            zonas[v.index] = dedo

    bm = bmesh.new()
    try:
        bm.from_mesh(malla)
        cortes = []
        puntos = {}
        for e in bm.edges:
            a, b = e.verts
            dedo = zonas.get(a.index)
            if not dedo or zonas.get(b.index) is not dedo or not e.is_manifold:
                continue
            arriba = dedo[2]
            if min(f.normal.dot(arriba) for f in e.link_faces) < -.35:
                continue
            # Punto medio de un arco ajustado a las tangentes de los extremos.
            # El tope evita inflar las diagonales largas que dejó el diezmado.
            curva = (b.co - a.co).dot(b.normal - a.normal) / 8
            altura = 2 * min(f.calc_area() for f in e.link_faces) / e.calc_length()
            curva = min(.00125, .15 * altura, max(0, curva))
            n = (a.normal + b.normal).normalized()
            medio = (a.co + b.co) * .5
            delta = _relieve(medio, n, dedo, curva)
            if delta.length < .000025:
                continue
            puntos[tuple(medio)] = (a.index, b.index, delta)
            cortes.append(e)

        if 2 * len(cortes) > 2500:
            raise ValueError('Las manos superan los 2500 triángulos adicionales')
        # Blender interpola la UV por esquina, incluso al cruzar una costura.
        bmesh.ops.subdivide_edges(bm, edges=cortes, cuts=1, use_grid_fill=True,
                                  use_single_edge=True)
        capa = bm.verts.layers.deform.active
        for v in bm.verts:
            if v.index < len(malla.vertices):
                if v.index in zonas:
                    original = malla.vertices[v.index]
                    v.co += _relieve(original.co, original.normal, zonas[v.index], 0)
                continue
            i, j, delta = puntos[tuple(v.co)]
            v.co += delta
            pesos = _pesos(malla.vertices[i])
            for grupo, peso in _pesos(malla.vertices[j]).items():
                pesos[grupo] = pesos.get(grupo, 0) + peso
            mezcla = sorted(pesos.items(), key=lambda par: -par[1])[:4]
            total = sum(p for _, p in mezcla)
            v[capa].clear()
            for grupo, peso in mezcla:
                v[capa][grupo] = peso / total
        bm.to_mesh(malla)
        malla.update()
        return 2 * len(cortes)
    finally:
        bm.free()
