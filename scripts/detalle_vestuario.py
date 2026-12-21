"""Relieve y sombreado del vestuario en el atlas UV definitivo, antes de exportar."""
import tempfile

import bmesh
import bpy
import numpy as np
import detalle_retrato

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


def campana(valor, centro, ancho):
    return np.exp(-((valor - centro) / ancho) ** 2)


def tela(nombre, x, y, z, bajo, alto):
    """La misma curva define la cresta en metros y su sombra en la textura."""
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

    if nombre in ('camisa', 'remera', 'musculosa'):
        # Tensión desde la costura lateral hacia la cintura y debajo de la axila.
        costado = campana(a, .145, .079)
        pliegue(h - .065 - .32 * a - .11 * x, .021, costado)
        pliegue(h - .19 + .33 * a + .14 * x, .017, .77 * costado)
        pliegue(alto - z - .34 + .68 * a, .018, .88 * costado)
        pliegue(h - .019, .008, .65)
        luz -= .14 * campana(a, .19, .055) * campana(alto - z, .21, .13)
        # El hombro recibe la luz de arriba. Dos quiebres oblicuos salen de la sisa.
        caida = alto - z
        hombro = campana(a, .175, .083)
        luz += .16 * hombro * campana(caida, .052, .052)
        pliegue(caida - .055 - .89 * (a - .17), .014, .85 * hombro)
        pliegue(caida - .31 + .84 * a, .012, .76 * hombro)
        # Costura doble a lo largo del lateral y ribete del ruedo.
        costura = y + .022 + .025 * np.sin(7 * h)
        lateral = (a > .115) * (caida > .21)
        luz += lateral * (.22 * campana(costura, .009, .004) - .32 * campana(costura, 0, .005))
        luz -= .24 * campana(h, .031, .004)
        if nombre == 'camisa':
            # Tapeta, pespunte y botones en la parte delantera de la camisa de Nilo.
            frente = (y < -.065) * (h > .035) * (z < alto - .17)
            luz += frente * (.28 * campana(x, .014, .003) - .34 * campana(x, .021, .004))
            luz += frente * 1.35 * campana(x, 0, .006) * campana((h % .084), .042, .006)
            pliegue(a - .32 + .5 * (z - 1.24), .011, .75 * (a > .22))
            # Canesú de espalda y pliegues a los lados de la tabla central.
            pliegue(caida - .155 + .19 * a, .009, (y > 0) * (a < .196))
            pliegue(a - .028 - .025 * h, .009, (y > 0) * (caida > .16) * .8)
            pliegue(a - .017, .007, .9 * frente)
            luz += .2 * (a > .22) * campana(a, .346, .026)
        elif nombre == 'remera':
            pliegue(a - .288 + .55 * (z - 1.34), .015, .72 * (a > .22))
            # Punto acanalado en cuello y bocamangas.
            cuello = np.hypot(x, y + .026) + .24 * caida
            pliegue(cuello - .123, .007, (caida < .15) * .88)
            luz -= .2 * campana(a - .305 + .55 * (z - 1.34), 0, .006) * (a > .22)
        else:
            luz -= .23 * campana(a, .175, .012)
            pliegue(a - .144 + .04 * h, .011, .9 * campana(caida, .24, .22))
            luz += .34 * campana(costura, 0, .023) * lateral
    else:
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


def pintar(obj, mascara, sombrear):
    """Interpolar la posición de cada téxel por baricéntricas, sin pintar otras islas."""
    m = obj.data
    lado = len(mascara)
    xy = np.array([l.uv[:] for l in m.uv_layers.active.data]) * lado - .5
    xyz = np.array([v.co[:] for v in m.vertices])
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
        mascara[lado - 1 - j.ravel()[dentro], i.ravel()[dentro]] = luz


def extender_bordes(mascara):
    """Cubrir el margen de un téxel que alcanza el muestreo al borde de la UV."""
    borde = np.pad(mascara, 1)
    lado = len(mascara)
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0),
                   (1, 1), (-1, 1), (1, -1), (-1, -1)):
        vecino = borde[1+dy:1+dy+lado, 1+dx:1+dx+lado]
        np.copyto(mascara, vecino, where=mascara == 0)
    mascara[mascara == 0] = 1


def aplicar(quien, png, apoyos=None):
    lado, altura = bpy.data.images.load(png, check_existing=True).size
    assert lado == altura
    mascara = np.zeros((lado, lado), np.float32)
    anatomia(bpy.data.objects[quien + '_cuerpo'])
    detalle_retrato.aplicar(quien, mascara, pintar)
    for obj in bpy.data.objects:
        nombre = obj.name.removeprefix(quien + '_')
        if nombre not in PRENDAS:
            continue
        z = [v.co.z for v in obj.data.vertices]
        bajo, alto = min(z), max(z)
        pintar(obj, mascara, lambda x, y, z: tela(nombre, x, y, z, bajo, alto)[1])
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        # Sólo la tela. BMesh interpola pesos y UV también en los cortes de isla.
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True)
        bm.normal_update()
        for v in bm.verts:
            delta, _ = tela(nombre, *v.co, bajo, alto)
            v.co += v.normal * float(delta)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
    extender_bordes(mascara)
    if apoyos:
        apoyos(quien, mascara, pintar)
    with tempfile.NamedTemporaryFile(suffix='.raw', delete=False) as archivo:
        archivo.write(np.clip(np.rint(mascara * 100), 0, 255).astype(np.uint8).tobytes())
        return archivo.name
