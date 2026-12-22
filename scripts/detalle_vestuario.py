"""Relieve y sombreado del vestuario en el atlas UV definitivo, antes de exportar."""
import tempfile

import bmesh
import bpy
from mathutils.kdtree import KDTree
import numpy as np
import detalle_retrato
from tejidos_ps1 import tejido

PRENDAS = {'camisa', 'remera', 'musculosa', 'short', 'jean'}


def anatomia(cuerpo):
    """Modelar volúmenes alrededor del eje real de cada brazo y pierna en reposo."""
    huesos = cuerpo.parent.data.bones
    for lado in ('Left', 'Right'):
        for nombre in ('Arm', 'ForeArm', 'Leg'):
            h = huesos['mixamorig:' + lado + nombre]
            eje = h.tail_local - h.head_local
            for v in cuerpo.data.vertices:
                if not any(cuerpo.vertex_groups[g.group].name == h.name and g.weight > .38 for g in v.groups):
                    continue
                t = (v.co - h.head_local).dot(eje) / eje.length_squared
                if not 0 < t < 1:
                    continue
                radial = v.co - (h.head_local + t * eje)
                # Bíceps hacia adelante, gemelo atrás. La muñeca conserva su sección.
                frente = -radial.normalized().y
                if nombre == 'Leg':
                    delta = .004 * campana(t, .3, .21) * max(0, -frente)
                    delta += .003 * campana(t, .05, .12) * max(0, frente)
                elif nombre == 'Arm':
                    delta = .004 * campana(t, .55, .24) * (.65 + .35 * frente)
                else:
                    delta = .0035 * campana(t, .25, .22) - .0015 * campana(t, .72, .13)
                v.co += radial.normalized() * float(delta * min(1, 10*t, 10*(1-t)))
    cuerpo.data.update()


def redondear_brazos(cuerpo):
    """Suavizado local sin subdividir la piel. Mantener el volumen al doblar el codo."""
    malla = cuerpo.data
    vecinos = [[] for _ in malla.vertices]
    for arista in malla.edges:
        i, j = arista.vertices
        vecinos[i].append(j)
        vecinos[j].append(i)
    base = [v.co.copy() for v in malla.vertices]
    huesos = cuerpo.parent.data.bones
    for lado in ('Left', 'Right'):
        brazo = huesos['mixamorig:' + lado + 'Arm']
        grupos = {brazo.name, 'mixamorig:' + lado + 'ForeArm'}
        for v in malla.vertices:
            if abs(v.co.x) < .145:
                continue
            nombres = {cuerpo.vertex_groups[g.group].name for g in v.groups if g.weight > 0}
            if not grupos.intersection(nombres) or any('Hand' in n or 'Head' in n for n in nombres):
                continue
            # Las normales y los promedios salen de la misma malla sin mover.
            p = base[v.index]
            hombro = campana((p - brazo.head_local).length, 0, .101)
            codo = campana((p - brazo.tail_local).length, 0, .091)
            if hombro + codo < .02:
                continue
            anillo = vecinos[v.index]
            media = sum((base[i] for i in anillo), p.copy()) / (len(anillo) + 1)
            desvio = np.clip((media - p).dot(v.normal), -.014, .012)
            delta = hombro * (.002 + .48 * desvio) + codo * (.003 + .65 * desvio)
            v.co += v.normal * float(delta * rampa(abs(p.x), .145, .19))
    malla.update()


def campana(valor, centro, ancho):
    return np.exp(-((valor - centro) / ancho) ** 2)


def rampa(x, inicio, fin):
    t = np.clip((x - inicio) / (fin - inicio), 0., 1.)
    return t * t * (3 - 2 * t)


def corte(nombre, co):
    """Caída en reposo. La tapeta y el ribete siguen la UV original al mover la tela."""
    x, y, z = co
    a = abs(x)
    if nombre == 'remera':
        # Separar el ruedo del short en la espalda al inclinarse.
        co.y += float(.007 * rampa(y, .026, .086) * campana(z, 1.016, .089))
        # La tela de punto puentea el hueco del esternón.
        frente = rampa(-y, .087, .14) * rampa(a, .176, .085)
        frente *= rampa(z, 1.09, 1.23) * rampa(z, 1.45, 1.38)
        co.y += float(.73 * frente * (-.162 + .14 * (z - 1.28) + .86 * a * a - y))
    elif nombre == 'camisa':
        # El paño cuelga recto entre ambos pectorales, con espacio al sentarse.
        frente = rampa(-y, .085, .132) * rampa(a, .178, .105)
        frente *= rampa(z, .94, 1.09) * rampa(z, 1.407, 1.342)
        perfil = np.interp(z, [1.04, 1.15, 1.23, 1.31, 1.37],
                           [-.181, -.174, -.161, -.148, -.138])
        co.y += float(frente * (perfil + .64 * a * a - y))
        # Apoyar la pala sobre la espalda sin arrastrar el pie del cuello.
        pala = rampa(y, .032, .058) * rampa(z, 1.459, 1.482) * rampa(a, .115, .075)
        co.y -= float(.009 * pala)
        co.z -= float(.009 * pala)
        # Nivelar el doblez de la nuca y bajar los picos laterales.
        co.z += float(.018 * campana(x, 0, .021) * campana(y, .035, .022)
                      * campana(z, 1.512, .019) - .018 * rampa(z, 1.513, 1.55))
        co.z -= float(.79 * rampa(y, .023, .046) * max(0, co.z - 1.467))
        # Holgura en la cara posterior del deltoides al llevar el mando adelante.
        holgura = campana(a, .238, .072) * campana(z, 1.364, .081)
        co.y += float(.008 * rampa(y, -.008, .021) * holgura)
        co.y += float(.009 * campana(a, .176, .041) * campana(y, .047, .035) * campana(z, 1.334, .057))
        co.z += float(.004 * holgura)
    elif nombre == 'musculosa':
        # Escote más cerrado hacia el esternón. Seguir la inclinación de
        # la clavícula para que el borde no quede flotando delante del cuello.
        frente = rampa(-y, .053, .089) * rampa(a, .091, .006) * rampa(z, 1.32, 1.405)
        co.z += float(.036 * frente)
        co.y += float(.012 * frente)


def torso(nombre, x, y, z, bajo, alto):
    """Arrugas cortas en los puntos de tensión. El centro queda libre para la estampa."""
    a = np.abs(x)
    h = z - bajo
    caida = alto - z
    camisa = nombre == 'camisa'
    musculosa = nombre == 'musculosa'
    costado = campana(a, .151, .047)
    hombro = campana(a, .187, .079) * campana(caida, .08, .08)
    axila = costado * campana(z, 1.273, .078)
    luz = (1.15 if camisa else 1.) + .045 * hombro - .058 * axila
    relieve = 0.

    def doblez(d, ancho, fuerza):
        nonlocal luz, relieve
        cresta = campana(d, 0, ancho)
        valle = campana(d, -1.25 * ancho, ancho)
        relieve += fuerza * (.0028 * cresta - .001 * valle)
        luz += fuerza * (.035 * cresta - .067 * valle)

    # La tela se recoge a distinta altura sobre cada cadera.
    doblez(h - .109 + .41 * (a - .14) + .15 * x, .024, costado)
    doblez(h - .176 - .28 * (a - .14) + .07 * x, .028, .64 * costado)
    doblez(a - .124 - .023 * (z - 1.12), .022, .55 * campana(z, 1.115, .155))
    doblez(h - .017, .008, .46)
    if camisa:
        # Mismo eje que el pespunte de tejidos_ps1.
        tapeta = rampa(-y, .075, .121) * rampa(z, 1.36, 1.315)
        doblez(x - .016, .006, .73 * tapeta)
        luz -= .08 * tapeta * campana(x, .022, .004)
        doblez(z - 1.37 - .12 * a, .013, .66 * (y > 0) * rampa(a, .19, .14))
        doblez(a - .038, .016, .6 * (y > 0) * campana(z, 1.221, .14))
    if not musculosa:
        # Hombro a codo en el plano de la manga, en metros de la pose A.
        largo = .66 * (a - .19) + .75 * ((1.384 if camisa else 1.43) - z)
        manga = rampa(a, .183, .252)
        doblez(largo - (.194 if camisa else .133) - .17 * y, .017, .80 * manga)
        doblez(z - 1.258 - .48 * (a - .15), .024, .71 * axila)
    return relieve, luz


def tela(nombre, x, y, z, bajo, alto):
    """La misma curva define la cresta en metros y su sombra en la textura."""
    if nombre in ('camisa', 'remera', 'musculosa'):
        return torso(nombre, x, y, z, bajo, alto)
    a = np.abs(x)
    h = z - bajo
    relieve = 0.
    luz = 1.

    def pliegue(d, ancho, fuerza):
        nonlocal relieve, luz
        cresta = campana(d, 0, ancho)
        valle = campana(d, -ancho * 1.35, ancho * .85)
        relieve += .005 * fuerza * cresta
        luz += fuerza * (.16 * cresta - .32 * valle)

    # Cada pernera se abre desde la cadera. El denim también se junta en el tobillo.
    largo = nombre == 'jean'
    eje = .105 + (alto - z) * .102
    pliegue(alto - z - .24 + .65 * a, .018, .83 * (y < 0))
    pliegue(a - eje - .039 + .035 * h, .016, .57 * (y < 0))
    pliegue(h - .019, .009, .88)
    # Abertura inclinada de bolsillo con pespunte y contraluz en la pernera.
    pliegue(alto - z + .95 * a - .305, .009, (y < -.025) * campana(a, .155, .056))
    luz += .22 * campana(a - eje, .021, .059) * (y < 0)
    luz += (a > eje) * (.32 * campana(y, -.011, .005) - .32 * campana(y, -.022, .006))
    if largo:
        pliegue(h - .091 - .43 * (a - eje), .023, 1.)
        pliegue(h - .41 + .41 * (a - eje), .022, .9)
        pliegue(h - .50 - .54 * (a - eje), .019, .75)
    else:
        pliegue(h - .09 + .45 * (a - eje), .016, .77)
    return np.minimum(relieve, .007), np.clip(luz, .58, 2.4)


def borde_del_vivo(malla):
    """Muestrear las aristas. En un tirante una cara puede tocar ambos bordes."""
    bm = bmesh.new()
    bm.from_mesh(malla)
    borde = []
    for e in bm.edges:
        if e.is_boundary and min(v.co.z for v in e.verts) > 1.10:
            a, b = e.verts
            pasos = max(1, int(e.calc_length() / .002))
            borde.extend(a.co.lerp(b.co, i / pasos) for i in range(pasos))
    bm.free()
    arbol = KDTree(len(borde))
    for i, p in enumerate(borde):
        arbol.insert(p, i)
    arbol.balance()
    return arbol


def pintar(obj, mascara, sombrear, prenda=None):
    """Interpolar la posición de cada téxel por baricéntricas, sin pintar otras islas."""
    m = obj.data
    lado = len(mascara)
    xy = np.array([l.uv[:] for l in m.uv_layers.active.data]) * lado - .5
    xyz = np.array([v.co[:] for v in m.vertices])
    muestras = []
    m.calc_loop_triangles()
    for tri in m.loop_triangles:
        uv = xy[list(tri.loops)]
        xmin, ymin = np.maximum(0, np.ceil(uv.min(axis=0)).astype(int))
        xmax, ymax = np.minimum(lado - 1, np.floor(uv.max(axis=0)).astype(int))
        if xmax < xmin or ymax < ymin:
            continue
        j, i = np.mgrid[ymin:ymax+1, xmin:xmax+1]
        base = (uv[1:] - uv[0]).T
        if abs(np.linalg.det(base)) < 1e-7:
            continue
        u, v = np.linalg.inv(base) @ (np.array([i.ravel(), j.ravel()]) - uv[0, :, None])
        dentro = (u >= 0) & (v >= 0) & (u + v <= 1)
        if not dentro.any():
            continue
        p = xyz[list(tri.vertices)]
        puntos = p[0, :, None] + (p[1:] - p[0]).T @ np.array([u[dentro], v[dentro]])
        luz = sombrear(*puntos)
        fila, col = lado - 1 - j.ravel()[dentro], i.ravel()[dentro]
        if prenda is not None:
            muestras.append((fila, col, puntos))
        mascara[fila, col] = luz

    if prenda is not None:
        # Una llamada vectorizada por prenda. La distancia al borde se
        # calcula en el molde continuo antes de separar las islas del atlas.
        quien, nombre, bajo, capa = prenda
        filas, columnas, xyz = zip(*muestras)
        puntos = np.concatenate(xyz, axis=1)
        d = None
        if nombre in ('musculosa', 'remera', 'camisa'):
            arbol = borde_del_vivo(m)
            d = np.array([arbol.find(p)[2] for p in puntos.T]) * 1000
        fila, col = np.concatenate(filas), np.concatenate(columnas)
        capa[fila, col, :3] = tejido(quien, nombre, puntos, d, bajo)
        capa[fila, col, 3] = 255


def extender_bordes(mascara, capa):
    """Cubrir el margen de un téxel que alcanza el muestreo al borde de la UV."""
    borde = np.pad(mascara, 1)
    colores = np.pad(capa, ((1, 1), (1, 1), (0, 0)))
    lado = len(mascara)
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0),
                   (1, 1), (-1, 1), (1, -1), (-1, -1)):
        vecino = borde[1+dy:1+dy+lado, 1+dx:1+dx+lado]
        origen = colores[1+dy:1+dy+lado, 1+dx:1+dx+lado]
        np.copyto(capa, origen, where=(mascara == 0)[:, :, None])
        np.copyto(mascara, vecino, where=mascara == 0)
    mascara[mascara == 0] = 1


def aplicar(quien, png, apoyos=None):
    imagen = bpy.data.images.load(png, check_existing=True)
    lado, altura = imagen.size
    assert lado == altura
    mascara = np.zeros((lado, lado), np.float32)
    capa = np.zeros((lado, lado, 4), np.uint8)
    cuerpo = bpy.data.objects[quien + '_cuerpo']
    anatomia(cuerpo)
    redondear_brazos(cuerpo)
    detalle_retrato.aplicar(quien, mascara, pintar)
    if quien == 'fabricio':
        import tatuajes_fabricio
        tatuajes_fabricio.aplicar(cuerpo, capa, pintar)
    for obj in bpy.data.objects:
        nombre = obj.name.removeprefix(quien + '_')
        if nombre not in PRENDAS:
            continue
        z = [v.co.z for v in obj.data.vertices]
        bajo, alto = min(z), max(z)
        pintar(obj, mascara, lambda x, y, z: tela(nombre, x, y, z, bajo, alto)[1],
               (quien, nombre, bajo, capa))
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        # Sólo la tela. BMesh interpola pesos y UV también en los cortes de isla.
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True)
        bm.normal_update()
        for v in bm.verts:
            delta, _ = tela(nombre, *v.co, bajo, alto)
            corte(nombre, v.co)
            v.co += v.normal * float(delta)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
    extender_bordes(mascara, capa)
    if apoyos:
        apoyos(quien, mascara, pintar)
    with tempfile.NamedTemporaryFile(suffix='.raw', delete=False) as archivo:
        archivo.write(np.clip(np.rint(mascara * 100), 0, 255).astype(np.uint8).tobytes())
        archivo.write(capa.tobytes())
        return archivo.name
