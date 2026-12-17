"""
Arma a un integrante PS1 retocando su modelo de Rodin (hoy, Fabricio): cara,
brazos y piernas a la medida de sus fotos, menos triángulos, zapatillas,
anteojos y UV. Ver specs/personajes.md.

    blender --background --factory-startup --python scripts/modelar-de-fotos.py -- fabricio

Pisa el `.blend`: una vez que se lo toca a mano, no se corre más.
"""

import importlib.util
import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

DIR = os.path.dirname(os.path.abspath(__file__))


def cargar(nombre):
    spec = importlib.util.spec_from_file_location(nombre.replace('-', '_'), os.path.join(DIR, f'{nombre}.py'))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


ps1 = cargar('modelar-ps1')
QUIEN, PUESTO, H = ps1.QUIEN, ps1.PUESTO, ps1.H
#: Cuánto más densa va cada parte en el atlas, por superficie.
DENSIDAD = {'cara': 9.0, 'craneo': 1.6, 'cuello': 1.4, 'mano': 1.6, 'zap': 0.7, 'anteojos': 0.3}


def hueso(arm, n):
    return arm.matrix_world @ arm.data.bones[H + n].head_local


def principal(v, nombres):
    """El hueso que más mueve a un vértice."""
    return max(((nombres[g.group], g.weight) for g in v.groups), key=lambda t: t[1], default=('', 0))[0]


# ── Lo que sobra ───────────────────────────────────────────────────────────

def limpiar(cuerpo, arm):
    """Saca los pedazos sueltos (los anteojos de Rodin, hilos) y los pies."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    bm.verts.ensure_lookup_table()
    # Partes sueltas: todo lo que no es la pieza más grande.
    sin_ver = set(bm.verts)
    piezas = []
    while sin_ver:
        v0 = sin_ver.pop()
        pila, pieza = [v0], [v0]
        while pila:
            v = pila.pop()
            for e in v.link_edges:
                o = e.other_vert(v)
                if o in sin_ver:
                    sin_ver.discard(o)
                    pila.append(o)
                    pieza.append(o)
        piezas.append(pieza)
    piezas.sort(key=len, reverse=True)
    sueltos = [v for p in piezas[1:] for v in p]
    print(f'[fotos] {len(piezas) - 1} piezas sueltas, {len(sueltos)} vértices')
    # Los pies: eran botas. Las zapatillas van aparte y tapan el corte.
    corte = PUESTO['corte_pies']
    pies = [v for v in piezas[0] if (cuerpo.matrix_world @ v.co).z < corte]
    bmesh.ops.delete(bm, geom=sueltos + pies, context='VERTS')
    bm.to_mesh(cuerpo.data)
    bm.free()


# ── Las piernas, al ancho de las fotos ─────────────────────────────────────

def piernas(cuerpo):
    """Debajo del short, cada corte de la pierna al ancho y al fondo de las fotos."""
    tabla = np.array(PUESTO['piernas'])
    ruedo = PUESTO['short']
    mw = cuerpo.matrix_world
    vs = cuerpo.data.vertices
    P = np.array([tuple(mw @ v.co) for v in vs])
    for lado in (1, -1):
        de_lado = (P[:, 0] * lado > 0.015) & (P[:, 2] < ruedo + 0.02)
        for z in np.arange(P[de_lado, 2].min(), ruedo + 0.02, 0.01):
            corte = de_lado & (np.abs(P[:, 2] - z) < 0.006)
            if corte.sum() < 4:
                continue
            c = P[corte].mean(0)
            ancho = P[corte, 0].max() - P[corte, 0].min()
            fondo = P[corte, 1].max() - P[corte, 1].min()
            quiero_x = np.interp(z, tabla[::-1, 0], tabla[::-1, 1])
            quiero_y = np.interp(z, tabla[::-1, 0], tabla[::-1, 2])
            # Justo abajo del ruedo, el cambio en un centímetro y medio: el escalón del short.
            k = np.clip((ruedo - z) / 0.015, 0, 1)
            sx = 1 + (min(1.0, quiero_x / ancho) - 1) * k
            sy = 1 + (min(1.0, quiero_y / fondo) - 1) * k
            for i in np.nonzero(corte)[0]:
                p = P[i]
                nuevo = Vector((c[0] + (p[0] - c[0]) * sx, c[1] + (p[1] - c[1]) * sy, p[2]))
                vs[i].co = mw.inverted() @ nuevo


def brazos(cuerpo, arm):
    """Saca la manga del v2: cada corte del brazo, al alto y al fondo de las fotos.

    Sólo achica, desde la axila (`brazo[0]`) hacia la mano, y entra de a poco en
    los primeros 4 cm para no dejar un escalón.
    """
    tabla = np.array(PUESTO['brazo'])
    mw = cuerpo.matrix_world
    nombres = {g.index: g.name for g in cuerpo.vertex_groups}
    vs = cuerpo.data.vertices
    P = np.array([tuple(mw @ v.co) for v in vs])
    del_brazo = np.array([('Arm' in principal(v, nombres) or 'Shoulder' in principal(v, nombres)) for v in vs])
    axila = tabla[0, 0]
    for lado in (1, -1):
        de_lado = del_brazo & (P[:, 0] * lado > axila) & (P[:, 0] * lado < tabla[-1, 0] + 0.01)
        for x in np.arange(axila, tabla[-1, 0] + 0.01, 0.008):
            corte = de_lado & (np.abs(P[:, 0] * lado - x) < 0.005)
            if corte.sum() < 6:
                continue
            c = P[corte].mean(0)
            alto = np.percentile(P[corte, 2], 98) - np.percentile(P[corte, 2], 2)
            fondo = np.percentile(P[corte, 1], 98) - np.percentile(P[corte, 1], 2)
            k = np.clip((x - axila) / 0.04, 0, 1)
            sz = 1 + (min(1.0, np.interp(x, tabla[:, 0], tabla[:, 1]) / alto) - 1) * k
            sy = 1 + (min(1.0, np.interp(x, tabla[:, 0], tabla[:, 2]) / fondo) - 1) * k
            for i in np.nonzero(corte)[0]:
                p = P[i]
                vs[i].co = mw.inverted() @ Vector((p[0], c[1] + (p[1] - c[1]) * sy, c[2] + (p[2] - c[2]) * sz))


def cara(cuerpo):
    """Saca los anteojos que Rodin pegó a la cara: la frente atrás y los ojos más hondos.

    La de costado dice que la frente queda 2 cm detrás de la punta de la nariz;
    en el v2 salía igual. Y adonde van los ojos había un plano: el vidrio.
    """
    mw = cuerpo.matrix_world
    nombres = {g.index: g.name for g in cuerpo.vertex_groups}
    a = PUESTO['anteojos']
    zc = sum(a['z']) / 2
    xc = sum(a['x']) / 2
    for v in cuerpo.data.vertices:
        if not principal(v, nombres).endswith('Head'):
            continue
        p = mw @ v.co
        if p.y > -0.06:
            continue
        y = p.y
        # La frente: un tope que se curva hacia atrás a los costados, y entra de a poco.
        tope = PUESTO['frente'] + 0.9 * p.x ** 2
        k = float(np.clip((p.z - a['z'][1] + 0.002) / 0.012, 0, 1))
        if y < tope:
            y = y + (tope - y) * k
        # Los ojos: una elipse de cada lado, 7 mm más adentro en el medio.
        e = ((abs(p.x) - xc) / 0.026) ** 2 + ((p.z - zc + 0.003) / 0.016) ** 2
        if e < 1:
            y += 0.007 * (1 - e) ** 2
        v.co = mw.inverted() @ Vector((p.x, y, p.z))
    # Los párpados cerrados del v2 dejaban rayas que se veían a través del vidrio: se alisan.
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    ojos = [v for v in bm.verts if (lambda p: ((abs(p.x) - xc) / 0.032) ** 2 + ((p.z - zc) / 0.022) ** 2 < 1 and p.y < -0.06)(mw @ v.co)]
    for _ in range(6):
        bmesh.ops.smooth_vert(bm, verts=ojos, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(cuerpo.data)
    bm.free()


# ── Menos triángulos ───────────────────────────────────────────────────────

def bajar(cuerpo, arm):
    """Colapsa hasta `triangulos`, con la cabeza y las manos como prioridad."""
    nombres = {g.index: g.name for g in cuerpo.vertex_groups}
    # Lo que tiene peso 1 se colapsa libre; con menos, cuesta más. Con 0 no se toca.
    prioridad = cuerpo.vertex_groups.new(name='prioridad')
    for v in cuerpo.data.vertices:
        n = principal(v, nombres)
        cuida = n.endswith(('Head', 'Neck')) or 'Hand' in n
        prioridad.add([v.index], PUESTO['cuidar'] if cuida else 1.0, 'REPLACE')
    objetivo = PUESTO['triangulos']
    tris = sum(len(p.vertices) - 2 for p in cuerpo.data.polygons)
    mod = cuerpo.modifiers.new('Bajar', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = objetivo / tris
    mod.vertex_group = 'prioridad'
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = cuerpo
    # El modificador del esqueleto tiene que ir después: se aplica sobre el reposo.
    bpy.ops.object.modifier_move_to_index(modifier='Bajar', index=0)
    # Con lo protegido, la proporción no da el número: se la corrige mirando el resultado.
    for _ in range(8):
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        me = cuerpo.evaluated_get(dg).to_mesh()
        sale = len(me.polygons)
        cuerpo.evaluated_get(dg).to_mesh_clear()
        if abs(sale - objetivo) < objetivo * 0.03:
            break
        mod.ratio = min(1.0, mod.ratio * objetivo / sale)
    bpy.ops.object.modifier_apply(modifier='Bajar')
    cuerpo.vertex_groups.remove(cuerpo.vertex_groups['prioridad'])
    print(f'[fotos] {tris} → {sum(len(p.vertices) - 2 for p in cuerpo.data.polygons)} triángulos')


# ── Piezas propias ─────────────────────────────────────────────────────────

def objeto(nombre, verts, caras, pesos, arm):
    """Una malla nueva, hija del esqueleto, con sus grupos y su modificador."""
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(v) for v in verts], [], caras)
    me.validate()
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = arm
    o.matrix_parent_inverse = arm.matrix_world.inverted()
    for i, ps in enumerate(pesos):
        for n, w in ps.items():
            g = o.vertex_groups.get(n) or o.vertex_groups.new(name=n)
            g.add([i], w, 'REPLACE')
    o.modifiers.new('Esqueleto', 'ARMATURE').object = arm
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return o


def zapatillas(arm):
    """Dos zapatillas bajas: suela con la punta levantada, capellada redonda y el talón alto.

    Cortes del talón a la punta en el marco del pie; cada corte es la suela, un
    poco más ancha, y arriba una superelipse. Las puntas se redondean achicando
    los últimos cortes. Pesan al pie y, de la planta en adelante, a los dedos.
    La pierna entra por arriba: el corte de `limpiar` queda adentro.
    """
    verts, caras, pesos = [], [], []
    for lado in ('Left', 'Right'):
        tobillo = hueso(arm, f'{lado}Foot')
        punta = hueso(arm, f'{lado}Toe_End')
        adelante = Vector((punta.x - tobillo.x, punta.y - tobillo.y, 0)).normalized()
        costado = Vector((-adelante.y, adelante.x, 0))
        base = Vector((tobillo.x, tobillo.y, 0)) - adelante * 0.075
        largo = (Vector((punta.x, punta.y, 0)) - base).length + 0.025
        cortes = 18
        anillos = []
        for k in range(cortes):
            t = k / (cortes - 1)
            ancho = np.interp(t, (0, 0.18, 0.45, 0.7, 0.88, 1), (0.07, 0.078, 0.084, 0.096, 0.088, 0.07))
            alto = np.interp(t, (0, 0.25, 0.45, 0.65, 0.85, 1), (0.098, 0.102, 0.088, 0.068, 0.054, 0.046))
            levanta = np.interp(t, (0, 0.72, 1), (0, 0, 0.014))
            suela = np.interp(t, (0, 0.7, 1), (0.03, 0.024, 0.02))
            # Redondeo de las puntas, visto de arriba y de costado.
            r = (2 * t - 1) ** 6
            ancho *= (1 - r) ** 0.5 * 0.85 + 0.15
            tope = levanta + suela + (alto - suela) * ((1 - r) ** 0.5 * 0.7 + 0.3)
            a = ancho / 2 + 0.004
            perfil = [(-a, levanta), (a, levanta), (a, levanta + suela)]
            for j in range(9):
                th = math.pi * j / 8
                c, sn = math.cos(th), math.sin(th)
                x = ancho / 2 * math.copysign(abs(c) ** 0.7, c)
                z = levanta + suela + 0.002 + (tope - levanta - suela - 0.002) * abs(sn) ** 0.7
                perfil.append((x, z))
            perfil.append((-a, levanta + suela))
            centro = base + adelante * (largo * t)
            dedos = float(np.clip((t - 0.6) / 0.15, 0, 1))
            anillo = []
            for x, z in perfil:
                anillo.append(len(verts))
                verts.append(centro + costado * x + Vector((0, 0, z)))
                pesos.append({H + f'{lado}Foot': 1 - dedos, H + f'{lado}ToeBase': dedos} if dedos else {H + f'{lado}Foot': 1.0})
            anillos.append(anillo)
        n = len(anillos[0])
        for a_, b_ in zip(anillos, anillos[1:]):
            for i in range(n):
                j = (i + 1) % n
                caras.append((a_[i], a_[j], b_[j], b_[i]))
        # Las tapas en abanico, desde un punto en el medio.
        for anillo, dar_vuelta, peso in ((anillos[0], True, pesos[anillos[0][0]]), (anillos[-1], False, pesos[anillos[-1][0]])):
            centro = sum((verts[i] for i in anillo), Vector()) / n
            m = len(verts)
            verts.append(centro)
            pesos.append(peso)
            for i in range(n):
                j = (i + 1) % n
                caras.append((anillo[j], anillo[i], m) if dar_vuelta else (anillo[i], anillo[j], m))
    return objeto(f'{QUIEN}_zapatillas', verts, caras, pesos, arm)


def anteojos(arm, bvh):
    """Marco negro: dos aros, el puente y las patillas hasta la oreja."""
    a = PUESTO['anteojos']
    z0, z1 = a['z']
    x0, x1 = a['x']
    cabeza = hueso(arm, 'Head')
    zc = (z0 + z1) / 2
    # Lo más adelante de la cara detrás de los vidrios, y 7 mm más.
    adelante = []
    for x in np.linspace(x0, x1, 6):
        for z in np.linspace(z0, z1, 5):
            golpe = bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)), 2)[0]
            if golpe:
                adelante.append(golpe.y)
    y = min(adelante) - 0.007
    verts, caras = [], []

    def tubo(camino, cerrado, grosor=0.0045, fondo=0.0045):
        """Un tubo de sección cuadrada por los puntos del camino."""
        anillos = []
        m = len(camino)
        for i, p in enumerate(camino):
            q = camino[(i + 1) % m] if cerrado or i + 1 < m else p + (p - camino[i - 1])
            r = camino[i - 1] if cerrado or i > 0 else p - (q - p)
            t = (q - r).normalized()
            arriba = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0))
            u = t.cross(arriba).normalized()
            w = u.cross(t).normalized()
            anillo = []
            for du, dw in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                anillo.append(len(verts))
                verts.append(p + u * du * grosor / 2 + w * dw * fondo / 2)
            anillos.append(anillo)
        pares = list(zip(anillos, anillos[1:] + (anillos[:1] if cerrado else [])))
        for an, bn in pares:
            for i in range(4):
                j = (i + 1) % 4
                caras.append((an[i], an[j], bn[j], bn[i]))
        if not cerrado:
            caras.append(tuple(reversed(anillos[0])))
            caras.append(tuple(anillos[-1]))

    def aro(cx, ancho, alto, radio=0.008, lados=4):
        """Un rectángulo de esquinas redondeadas, de frente."""
        camino = []
        for (sx, sz), a0 in (((1, 1), 0), ((-1, 1), 90), ((-1, -1), 180), ((1, -1), 270)):
            ex, ez = cx + sx * (ancho / 2 - radio), zc + sz * (alto / 2 - radio)
            for k in range(lados):
                ang = math.radians(a0 + 90 * k / (lados - 1))
                px = ex + radio * math.cos(ang)
                # El frente se curva hacia atrás en los costados, como el de verdad.
                camino.append(Vector((px, y + 0.014 * ((abs(px) - x0) / (x1 - x0)) ** 2, ez + radio * math.sin(ang))))
        tubo(camino, True)

    for lado in (1, -1):
        aro(lado * (x0 + x1) / 2, x1 - x0, z1 - z0)
        # La patilla: del borde de afuera hasta la oreja, a 4 mm de la cabeza.
        camino = [Vector((lado * (x1 + 0.002), y + 0.016, z1 - 0.009))]
        for paso in range(1, 6):
            py = y + 0.016 + (cabeza.y + 0.03 - y - 0.016) * paso / 5
            pz = z1 - 0.009 - 0.006 * paso / 5
            golpe = bvh.ray_cast(Vector((lado * 0.5, py, pz)), Vector((-lado, 0, 0)), 1)[0]
            px = golpe.x + lado * 0.004 if golpe else camino[-1].x
            camino.append(Vector((lado * max(abs(px), abs(camino[-1].x)), py, pz)))
        tubo(camino, False, 0.0035, 0.004)
    # El puente, por delante de la nariz.
    nariz = bvh.ray_cast(Vector((0, -1, z1 - 0.012)), Vector((0, 1, 0)), 2)[0]
    yp = min(y - 0.002, nariz.y - 0.004) if nariz else y - 0.002
    tubo([Vector((-x0 - 0.002, y, z1 - 0.01)), Vector((0, yp, z1 - 0.008)), Vector((x0 + 0.002, y, z1 - 0.01))],
         False, 0.004, 0.004)
    pesos = [{H + 'Head': 1.0}] * len(verts)
    return objeto(f'{QUIEN}_anteojos', verts, caras, pesos, arm)


# ── UV y material ──────────────────────────────────────────────────────────

def parte(obj, cara, nombres):
    if obj.name.endswith('_anteojos'):
        return 'anteojos'
    if obj.name.endswith('_zapatillas'):
        return 'zapatilla'
    pesos = {}
    for vi in cara.vertices:
        for g in obj.data.vertices[vi].groups:
            pesos[nombres[g.group]] = pesos.get(nombres[g.group], 0) + g.weight
    n = max(pesos, key=pesos.get) if pesos else ''
    if n.endswith('Head'):
        return 'cabeza'
    if 'Hand' in n:
        return 'mano'
    return 'cuerpo'


def region(obj, cara, nombres, mw):
    """De qué isla es una cara: la parte y, para que despliegue sin estirarse, su lado."""
    p = parte(obj, cara, nombres)
    n = (mw.to_3x3() @ cara.normal).normalized()
    c = mw @ cara.center
    if p == 'anteojos':
        return p
    if p == 'zapatilla':
        return f'zap{c.x > 0}{n.z > 0.3}'
    if p == 'cabeza':
        # La cara, entera y de frente: la isla que más importa.
        if c.y < -0.035 and c.z < 1.845 and c.z > 1.585 and abs(c.x) < 0.075:
            return 'cara'
        return f'craneo{c.x > 0}{c.z > 1.80}'
    lado = c.x > 0
    if p == 'mano':
        return f'mano{lado}{n.z > 0}'
    nombre = max(((nombres[g.group], g.weight) for g in obj.data.vertices[cara.vertices[0]].groups),
                 key=lambda t: t[1], default=('', 0))[0]
    if 'Arm' in nombre or 'Shoulder' in nombre:
        return f'brazo{lado}{"Fore" in nombre}{n.z > 0}'
    if 'Leg' in nombre:
        return f'pierna{lado}{"Up" in nombre}{n.y < 0}'
    if 'Neck' in nombre:
        return f'cuello{n.y < 0}'
    return f'torso{n.y < 0}'


def desplegar(objs):
    """Costuras por parte y por lado, desplegado conforme, cada isla a su densidad, y a la textura.

    La cara es una sola isla y la más densa (`DENSIDAD`): es lo que se mira.
    """
    islas_de = {}
    for o in objs:
        me = o.data
        nombres = {g.index: g.name for g in o.vertex_groups}
        mw = o.matrix_world
        reg = [region(o, c, nombres, mw) for c in me.polygons]
        # Una región puede quedar en pedazos sueltos: cada uno, su isla. Se
        # suavizan antes las regiones: una cara sola rodeada de otra región se pasa.
        caras_de_arista = {}
        for c in me.polygons:
            for k in c.edge_keys:
                caras_de_arista.setdefault(k, []).append(c.index)
        for _ in range(3):
            nuevo = list(reg)
            for c in me.polygons:
                vecinas = [reg[j] for k in c.edge_keys for j in caras_de_arista[k] if j != c.index]
                if vecinas and reg[c.index] not in vecinas:
                    nuevo[c.index] = max(set(vecinas), key=vecinas.count)
            reg = nuevo
        for e in me.edges:
            cs = caras_de_arista.get(e.key, [])
            e.use_seam = len(cs) == 2 and reg[cs[0]] != reg[cs[1]]
        islas_de[o.name] = reg
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='CONFORMAL', margin=0.002)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        me = o.data
        uv = me.uv_layers.active.data
        reg = islas_de[o.name]
        por_region = {}
        for c in me.polygons:
            por_region.setdefault(reg[c.index], []).append(c)
        for r, caras in por_region.items():
            clave = 'cara' if r == 'cara' else next((k for k in DENSIDAD if r.startswith(k)), '')
            f = DENSIDAD.get(clave, 1.0) ** 0.5
            lazos = [li for c in caras for li in c.loop_indices]
            cu = sum(uv[li].uv.x for li in lazos) / len(lazos)
            cv = sum(uv[li].uv.y for li in lazos) / len(lazos)
            for li in lazos:
                u = uv[li].uv
                uv[li].uv = ((u.x - cu) * f + cu, (u.y - cv) * f + cv)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', margin_method='FRACTION', margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')


def main():
    arm, cuerpo = ps1.importar()
    cuerpo.name = f'{QUIEN}_cuerpo'
    cuerpo.data.name = f'{QUIEN}_cuerpo'
    limpiar(cuerpo, arm)
    cara(cuerpo)
    piernas(cuerpo)
    brazos(cuerpo, arm)
    bajar(cuerpo, arm)
    bpy.ops.object.select_all(action='DESELECT')
    cuerpo.select_set(True)
    bpy.context.view_layer.objects.active = cuerpo
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)

    dg = bpy.context.evaluated_depsgraph_get()
    me = cuerpo.evaluated_get(dg).to_mesh()
    bvh = BVHTree.FromPolygons([cuerpo.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    cuerpo.evaluated_get(dg).to_mesh_clear()

    piezas = [cuerpo, zapatillas(arm), anteojos(arm, bvh)]
    for o in piezas:
        for p in o.data.polygons:
            p.use_smooth = not o.name.endswith('_anteojos')
    desplegar(piezas)
    ps1.material(piezas)
    arm.data.pose_position = 'POSE'
    tris = sum(len(p.vertices) - 2 for o in piezas for p in o.data.polygons)
    print(f'[fotos] {QUIEN}: {tris} triángulos ('
          + ', '.join(f'{o.name.split("_")[-1]} {sum(len(p.vertices) - 2 for p in o.data.polygons)}' for o in piezas) + ')')
    bpy.ops.wm.save_as_mainfile(filepath=ps1.SALIDA)
    print(f'[fotos] guardado {ps1.SALIDA}')


if __name__ == '__main__':
    main()
