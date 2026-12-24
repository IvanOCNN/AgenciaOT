"""Holgura en las mangas y caída de los ruedos en los clips propios."""
import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


# Milímetros sobre el modelo en reposo, antes del cambio de ejes de Mixamo.
# Centro y radios del pincel, cuánto cede la piel y cuánto se levanta la tela.
# En el borde de la sisa la piel debe seguir hasta el brazo. Ahí conviene
# levantar apenas el vivo en vez de hundir más el hombro.
AJUSTES = {
    'fabricio': ('musculosa', [
        # Pecho, sisa y tirante al cebar y al alcanzar el portafiltro.
        ((78, -109, 1412), (52, 42, 45), 7, 4),
        ((134, -123, 1382), (31, 31, 33), 0, 2),
        ((119, -84, 1443), (48, 42, 48), 4, 3),
        ((129, -18, 1497), (37, 35, 34), 2, 3),
        ((78, -12, 1526), (27, 32, 25), 3, 0),
    ]),
    'joaquin': ('remera', [
        # La clavícula derecha asomaba junto al cuello al inclinarse.
        ((-96, -75, 1477), (34, 30, 28), 3, 0),
    ]),
}


def holgura(quien):
    if quien not in AJUSTES:
        return
    nombre, zonas = AJUSTES[quien]
    cuerpo = bpy.data.objects[quien + '_cuerpo'].data
    prenda = bpy.data.objects[quien + '_' + nombre].data
    tela = BVHTree.FromPolygons([v.co for v in prenda.vertices],
                                [tuple(p.vertices) for p in prenda.polygons])
    for malla, piel in ((cuerpo, True), (prenda, False)):
        for v in malla.vertices:
            x, y, z = v.co * 1000
            if quien == 'fabricio':
                x = abs(x)
            delta = 0
            for (cx, cy, cz), (rx, ry, rz), hundir, alzar in zonas:
                d2 = ((x - cx) / rx)**2 + ((y - cy) / ry)**2 + ((z - cz) / rz)**2
                delta = max(delta, (hundir if piel else alzar) * (1 - d2))
            if not delta:
                continue
            normal = v.normal.copy()
            if piel:
                # Sólo la piel cubierta. La que está al lado del borde del
                # escote o de la sisa también está cerca pero queda expuesta.
                p, n, _, d = tela.find_nearest(v.co, .014)
                if p is None or n.dot(normal) < .5 or (p - v.co).dot(normal) < .65 * d:
                    continue
                delta = -delta
            v.co += normal * (delta / 1000)
        malla.update()


def dar_vuelta(bm, bordes, desplazamiento):
    """Dobladillo con espesor. Cada cara toma color del interior de su propia isla."""
    uv = bm.loops.layers.uv.active
    vuelta = {}
    for e in bordes:
        for v in e.verts:
            if v not in vuelta:
                nuevo = bm.verts.new(v.co + desplazamiento(v), v)
                vuelta[v] = nuevo
    for e in bordes:
        l = e.link_loops[0]
        a, b = l.vert, l.link_loop_next.vert
        ua, ub = l[uv].uv.copy(), l.link_loop_next[uv].uv.copy()
        centro = l.link_loop_prev[uv].uv.copy()
        cara = bm.faces.new((b, a, vuelta[a], vuelta[b]))
        cara.material_index = l.face.material_index
        e.smooth = False
        for esquina, punto in zip(cara.loops, (ub, ua, ua.lerp(centro, .18), ub.lerp(centro, .18))):
            esquina[uv].uv = punto
    return vuelta


def transicion(t):
    t = max(0., min(1., t))
    return t*t*(3 - 2*t)


def despejar_axila(quien):
    """La piel recortada bajo la axila se recoge al llevar el hombro adelante."""
    cuerpo = bpy.data.objects[quien + '_cuerpo']
    for v in cuerpo.data.vertices:
        x, y, z = v.co
        d = ((x - .177) / .038)**2 + ((z - 1.342) / .041)**2 + ((y + .009) / .085)**2
        if quien == 'joaquin':
            d = ((x - .187) / .052)**2 + ((z - 1.346) / .054)**2 + ((y + .009) / .085)**2
        if d < 1:
            v.co.x -= (.024 if quien == 'joaquin' else .014) * (1 - d)
            v.co.z += .008 * (1 - d)
    cuerpo.data.update()


def ajustar_short(obj):
    """Entallar cada pernera hacia la rodilla. El dobladillo vuelve hacia el muslo."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for signo in (-1, 1):
        def hacia_eje(v):
            return Vector((signo * .133 - v.co.x, -.038 - v.co.y, 0.))

        for v in bm.verts:
            if v.co.x * signo <= 0 or v.co.z > .86:
                continue
            u = transicion((.86 - v.co.z) / .235)
            r = hacia_eje(v)
            # El ruedo azul venía del mismo ancho que la cadera.
            v.co += r.normalized() * (u * (r.length - .078))
            v.co.z -= .005 * u
        bordes = [e for e in bm.edges if e.is_boundary and
                  all(v.co.z < .66 and v.co.x * signo > 0 for v in e.verts)]
        dar_vuelta(bm, bordes, lambda v: hacia_eje(v).normalized() * .019 + Vector((0., 0., .011)))
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def cerrar_pernera(obj, bm, cuerpo, piel, signo):
    """Volver la tela hasta el corte real del muslo, incluso al separar las piernas."""
    def boca(malla):
        return [e for e in malla.edges if e.is_boundary and
                all(signo * v.co.x > 0 and .63 < v.co.z < .71 for v in e.verts)]

    bordes = boca(bm)
    corte = boca(piel)
    # La rodilla tira del costado al sentarse. Redondear la boca y pasar
    # el ruedo al muslo antes de doblar la tela, sin mover el asiento.
    lado = 'Left' if signo > 0 else 'Right'
    muslo = obj.vertex_groups['mixamorig:' + lado + 'UpLeg'].index
    pesos = bm.verts.layers.deform.active
    centro = Vector((signo * .133, -.037, .645))
    anillo = {v for e in bordes for v in e.verts}
    for v in bm.verts:
        if v.co.x * signo <= 0 or v.co.z >= .76:
            continue
        # Repartir el largo para no estirar sólo la franja pintada del ribete.
        if v not in anillo:
            v.co.z -= .021 * transicion((.76 - v.co.z) / .095)
            continue
        r = v.co - centro
        r.z = 0
        v.co = centro + r.normalized() * .084
        v[pesos].clear()
        v[pesos][muslo] = 1.

    def doblar(v):
        return (centro - v.co).normalized() * .004 + Vector((0., 0., .002))

    vuelta = dar_vuelta(bm, bordes, doblar)
    forrar_pernera(obj, bm, cuerpo, piel, bordes, corte, vuelta)


def forrar_pernera(obj, bm, cuerpo, piel, bordes, corte, vuelta, sombra=None):
    pesos = bm.verts.layers.deform.active

    # Copiar la orilla con sus pesos exactos. El corte es irregular y tiene
    # menos vértices que el short. El forro une ambos anillos sin tapar la pierna.
    grupos = piel.verts.layers.deform.active
    base = {}
    for e in corte:
        for v in e.verts:
            if v in base:
                continue
            base[v] = bm.verts.new(v.co)
            for i, peso in v[grupos].items():
                g = obj.vertex_groups[cuerpo.vertex_groups[i].name]
                base[v][pesos][g.index] = peso
    interior = [bm.edges.new(tuple(base[v] for v in e.verts)) for e in corte]
    doblez = [bm.edges.get(tuple(vuelta[v] for v in e.verts)) for e in bordes]
    muestras = {v: v.link_faces[0] for v in vuelta.values()}
    forro = bmesh.ops.bridge_loops(bm, edges=doblez + interior)['faces']
    # Sólo las caras nuevas toman color del revés del dobladillo.
    uv = bm.loops.layers.uv.active
    for cara in forro:
        muestra = sombra or next(muestras[v] for v in cara.verts if v in muestras)
        if sombra:
            a, b, c = [l[uv].uv.copy() for l in muestra.loops][:3]
            puntos = (a, a.lerp(b, .45), b.lerp(c, .5), a.lerp(c, .45))
        else:
            puntos = [l[uv].uv for l in muestra.loops]
        for esquina, punto in zip(cara.loops, puntos):
            esquina[uv].uv = punto
        cara.material_index = muestra.material_index
        cara.smooth = True


def pernera_basquet(obj, bm, cuerpo, piel, signo):
    """El short largo llega a la flexión de la rodilla, con el vivo ya pintado."""
    lado = 'Left' if signo > 0 else 'Right'
    muslo = 'mixamorig:' + lado + 'UpLeg'
    pierna = 'mixamorig:' + lado + 'Leg'
    centro = Vector((signo * .149, -.034, .55))

    # El recorte original sube en zigzag bajo la tela. Cortar la piel
    # en una sección completa antes de volver el dobladillo.
    grupos = piel.verts.layers.deform.active
    g = cuerpo.vertex_groups[muslo].index
    zona = [f for f in piel.faces if all(signo * v.co.x > 0 for v in f.verts)
            and min(v.co.z for v in f.verts) < .56 < max(v.co.z for v in f.verts)]
    geom = set(zona) | {e for f in zona for e in f.edges} | {v for f in zona for v in f.verts}
    bmesh.ops.bisect_plane(piel, geom=list(geom), plane_co=(0, 0, .56), plane_no=(0, 0, 1))
    cubiertos = [v for v in piel.verts if .5601 < v.co.z < .73 and v[grupos].get(g, 0.) > .5]
    bmesh.ops.delete(piel, geom=cubiertos, context='VERTS')

    def boca(malla):
        return [e for e in malla.edges if e.is_boundary and
                all(v.co.x * signo > 0 and .49 < v.co.z < .59 for v in e.verts)]

    bordes, corte = boca(bm), boca(piel)
    anillo = {v for e in bordes for v in e.verts}

    def ajustar(v, pesos, prenda, radio, alto, u):
        r = v.co - centro
        r.z = 0
        r.normalize()
        atras = transicion((r.y + .43) / 1.38)
        p = centro + radio * r
        p.z = alto
        v.co = v.co.lerp(p, u)
        v.co.z += .022 * atras * transicion((.655 - alto) / .09)
        giro = .13 * (1 - atras)
        for nombre, peso in ((muslo, 1 - giro), (pierna, giro)):
            i = prenda.vertex_groups[nombre].index
            v[pesos][i] = (1 - u) * v[pesos].get(i, 0.) + u * peso

    # Redondear también la hilera de piel vecina. Si queda hundida,
    # proyecta una punta oscura desde el dobladillo hasta la rótula.
    for v in piel.verts:
        if v.co.x * signo <= 0 or not .492 < v.co.z < .56 or v.is_boundary:
            continue
        r = v.co - centro
        r.z = 0
        v.co += (r.normalized() * .057 - r) * transicion((v.co.z - .492) / .046)
    for v in {v for e in corte for v in e.verts}:
        ajustar(v, grupos, cuerpo, .059, .568, 1.)
    pesos = bm.verts.layers.deform.active
    for v in bm.verts:
        if signo * v.co.x <= 0 or v.co.z > .68:
            continue
        u = transicion((.68 - v.co.z) / .13)
        alto = .546 if v in anillo else v.co.z
        ajustar(v, pesos, obj, .077, alto, 1. if v in anillo else u)

    # En la corva, repartir el giro entre los dos huesos a lo largo
    # del pliegue. El gemelo no debe pasar al otro lado del forro.
    for malla, capa, prenda in ((bm, pesos, obj), (piel, grupos, cuerpo)):
        i, j = (prenda.vertex_groups[n].index for n in (muslo, pierna))
        for v in malla.verts:
            x, y, z = v.co
            if x * signo <= 0 or not .32 < z < .74:
                continue
            # Reducir la variación del peso justo en el eje de flexión.
            t = (.74 - z) / .42
            giro = 1.5 * t - .5 * transicion(t)
            u = transicion((y + .097) / .085)
            w = v[capa]
            total = w.get(i, 0.) + w.get(j, 0.)
            w[j] = (1 - u) * w.get(j, 0.) + u * total * giro
            w[i] = total - w[j]

    def doblar(v):
        r = centro - v.co
        r.z = 0
        return r.normalized() * .004 + Vector((0., 0., .002))

    # El interior toma azul de la cara delantera, lejos de las rayas.
    punto = Vector((signo * .15, -.13, .69))
    sombra = min(bm.faces, key=lambda f: (f.calc_center_median() - punto).length)
    vuelta = dar_vuelta(bm, bordes, doblar)
    forrar_pernera(obj, bm, cuerpo, piel, bordes, corte, vuelta, sombra)


def cerrar_short(quien):
    obj = bpy.data.objects[quien + '_short']
    cuerpo = bpy.data.objects[quien + '_cuerpo']
    bm, piel = bmesh.new(), bmesh.new()
    try:
        bm.from_mesh(obj.data)
        piel.from_mesh(cuerpo.data)
        for signo in (-1, 1):
            if quien == 'fabricio':
                pernera_basquet(obj, bm, cuerpo, piel, signo)
            else:
                cerrar_pernera(obj, bm, cuerpo, piel, signo)
        if quien == 'fabricio':
            piel.normal_update()
            piel.to_mesh(cuerpo.data)
            cuerpo.data.update()
        bm.normal_update()
        bm.to_mesh(obj.data)
        obj.data.update()
    finally:
        bm.free()
        piel.free()


def ajustar_ruedo(obj, bm, quien):
    """En la espalda la tela acompaña la pelvis. Las perneras siguen girando debajo."""
    grupos = obj.vertex_groups
    cadera = grupos['mixamorig:Hips'].index
    muslos = [grupos['mixamorig:' + lado + 'UpLeg'].index for lado in ('Left', 'Right')]
    pesos = bm.verts.layers.deform.active
    bajo = min(v.co.z for v in bm.verts)
    giro_base = {'nilo': .56, 'ivan': .33, 'joaquin': .30, 'fabricio': .42}[quien]
    for v in bm.verts:
        x, y, z = v.co
        # Transición antes de la costura del costado, sin tirar del frente.
        atras = transicion((y + .012) / .086)
        u = atras * transicion((1.108 - z) / .145)
        if quien == 'fabricio':
            u *= .36
            v.co.x *= 1 - .093 * transicion((1.048 - z) / .182)
            v.co.y -= .012 * transicion((.985 - z) / .122) * transicion(y / .086)
        if quien == 'nilo':
            cinto = transicion((1.007 - z) / .185)
            v.co.x *= 1 - .058 * cinto
            v.co.y -= .033 * cinto * transicion(y / .094)
            # Más abajo ya no queda jean bajo la camisa. Mantener el solape.
            u *= .17 + .83 * transicion((z - .822) / .121)
        if not u:
            continue
        fibra = v[pesos]
        total = sum(fibra.get(g, 0.) for g in [cadera, *muslos])
        if total <= 0:
            continue
        # Repartir parejo a través de la costura central. Evita dos bolsas
        # cuando el personaje separa las rodillas para sentarse.
        giro = giro_base * transicion((1.107 - z) / (1.107 - bajo))
        lado = transicion((x + .073) / .146)
        for g, peso in zip([cadera, *muslos], (1 - giro, giro * lado, giro * (1 - lado))):
            anterior = fibra.get(g, 0.)
            if anterior or peso:
                fibra[g] = anterior + .92 * u * (total * peso - anterior)
        v.co.x *= 1 - .069 * u
        v.co.y -= .008 * u
        v.co.z -= (.026 if quien == 'ivan' else 0.) * u


def bajo_puno_nilo(obj, bm, brazo, eje, signo, largo, ajuste):
    """Cerrar desde el borde real del brazo hasta dentro de la manga recogida."""
    cuerpo = bpy.data.objects['nilo_cuerpo']
    piel = bmesh.new()
    piel.from_mesh(cuerpo.data)
    uv = bm.loops.layers.uv.active
    origen = piel.loops.layers.uv.active
    pesos = bm.verts.layers.deform.active
    grupos = piel.verts.layers.deform.active
    g = obj.vertex_groups[brazo.name].index
    borde = [e for e in piel.edges if e.is_boundary and
             all(v.co.x * signo > .22 and v.co.z > 1.095 and
                 .15 < (v.co - brazo.head_local).dot(eje) < .272 for v in e.verts)]
    # El cuerpo termina en el codo porque antes quedaba oculto. Copiar
    # sólo su borde y sus pesos en la camisa para cerrar sin mover el brazo.
    base, medio, tope = {}, {}, {}
    vecinos = {v: [] for e in borde for v in e.verts}
    for e in borde:
        for v in e.verts:
            vecinos[v].append(e.other_vert(v))
    for v in vecinos:
        base[v] = bm.verts.new(v.co)
        for i, peso in v[grupos].items():
            grupo = obj.vertex_groups[cuerpo.vertex_groups[i].name]
            base[v][pesos][grupo.index] = peso
        d = (v.co + sum((p.co for p in vecinos[v]), Vector())) / 3 - brazo.head_local
        r = (d - eje * d.dot(eje)).normalized() * .044
        medio[v] = bm.verts.new(brazo.head_local + eje * .198 + r)
        medio[v][pesos][g] = 1.
        r.y += ajuste * transicion((-r.y + .025) / .071)
        tope[v] = bm.verts.new(brazo.head_local + eje * (largo - .012) + r)
        tope[v][pesos][g] = 1.
    # Usar el interior de cada triángulo vecino del mismo atlas de piel.
    for e in borde:
        l = e.link_loops[0]
        a, b = l.vert, l.link_loop_next.vert
        ua, ub = l[origen].uv, l.link_loop_next[origen].uv
        c = l.link_loop_prev[origen].uv
        for abajo, arriba in ((base, medio), (medio, tope)):
            f = bm.faces.new((abajo[b], abajo[a], arriba[a], arriba[b]))
            for loop, p in zip(f.loops, (ub, ua, ua.lerp(c, .35), ub.lerp(c, .35))):
                loop[uv].uv = p
            f.smooth = True
    piel.free()


def recoger_puno_nilo(obj, bm, brazo, eje, signo, anillo):
    """Recoger todo el contorno del puño en un plano perpendicular al húmero."""
    # El brazo del teclado se flexiona más que el del mouse. Dejarle
    # espacio por dentro sin inclinar la vuelta clara al girar el codo.
    largo_final, ajuste = (.137, .032) if signo == 1 else (.166, .011)
    pesos = bm.verts.layers.deform.active
    g = obj.vertex_groups[brazo.name].index
    for v in bm.verts:
        if signo * v.co.x < .205 or v.co.z < 1.11:
            continue
        desde = v.co - brazo.head_local
        largo = desde.dot(eje)
        r = desde - eje * largo
        if r.length > .095 or largo < .05:
            continue
        # Pasar gradualmente el peso al brazo y dejar libre el antebrazo.
        u = transicion((largo - .064) / .104)
        grupos = v[pesos]
        for grupo, peso in list(grupos.items()):
            if grupo != g:
                grupos[grupo] = peso * (1 - u)
                grupos[g] = grupos.get(g, 0.) + peso * u
        base = .237 if v in anillo else min(largo, .233)
        t = .05 + (base - .05) * (largo_final - .05) / (.237 - .05)
        r = r.lerp(r.normalized() * .056, .72 * u)
        r.y += ajuste * u * transicion((-r.y + .025) / .071)
        v.co = brazo.head_local + eje * t + r
    bajo_puno_nilo(obj, bm, brazo, eje, signo, largo_final, ajuste)


def terminar_mangas(obj, bm, camisa):
    """Un puño doblado abraza el brazo sin plegarse por la mitad con el codo."""
    for lado, signo in (('Left', 1), ('Right', -1)):
        nombre = 'mixamorig:' + lado
        brazo = obj.parent.data.bones[nombre + 'Arm']
        eje = (brazo.tail_local - brazo.head_local).normalized()
        bordes = [e for e in bm.edges if e.is_boundary and
                  all(signo * v.co.x > .24 and v.co.z > 1.12 for v in e.verts)]
        anillo = {v for e in bordes for v in e.verts}

        def radial(v):
            desde = v.co - brazo.head_local
            return desde - eje * desde.dot(eje)

        if camisa:
            recoger_puno_nilo(obj, bm, brazo, eje, signo, anillo)
            dar_vuelta(bm, bordes, lambda v: -radial(v).normalized() * .023 - eje * .004)
            continue
        for v in bm.verts:
            if signo * v.co.x < .218 or v.co.z < 1.11:
                continue
            largo = (v.co - brazo.head_local).dot(eje)
            if v in anillo:
                r = radial(v)
                v.co += r.normalized() * (.43 * (.056 - r.length))
                v.co += eje * (.56 * (.172 - largo))
            r = radial(v)
            interior = transicion((-r.y + .031) / .068)
            u = transicion((largo - .077) / .095)
            v.co += r.normalized() * (.004 * u)
            v.co -= eje * (.017 * u * interior)
        dar_vuelta(bm, bordes, lambda v: -radial(v).normalized() * .008 - eje * .004)


def exterior_cuello(bm):
    """La pala queda del revés al doblarse. Darle una cara visible desde afuera."""
    pala = []
    for cara in bm.faces:
        x, y, z = cara.calc_center_median()
        if z < 1.426 or abs(x) > .103 or y < -.108:
            continue
        if cara.normal.z < -.2 and x * cara.normal.x + (y + .03) * cara.normal.y < 0:
            pala.append(cara)
    copia = bmesh.ops.duplicate(bm, geom=pala)['geom']
    bmesh.ops.reverse_faces(bm, faces=[f for f in copia if isinstance(f, bmesh.types.BMFace)])
    bm.normal_update()
    for elemento in copia:
        if isinstance(elemento, bmesh.types.BMVert):
            elemento.co += elemento.normal * .0015


def cerrar_camisa_nilo(bm):
    """Forrar la V y mantener el jean por debajo del ruedo al sentarse."""
    escote = [e for e in bm.edges if e.is_boundary and
              all(v.co.z > 1.35 and v.co.y < -.035 and abs(v.co.x) < .11 for v in e.verts)]
    # Seleccionar antes de duplicar la pala para no forrar también su revés.
    exterior_cuello(bm)
    # La vista sigue al cuello al agacharse y entra bajo la piel del pecho.
    dar_vuelta(bm, escote, lambda v: Vector((-.33 * v.co.x, -.32 * v.co.y, -.008)))

    jean = bpy.data.objects['nilo_jean'].data
    for v in jean.vertices:
        x, y, z = v.co
        d = ((abs(x) - .157) / .055)**2 + ((z - .824) / .080)**2 + ((y + .118) / .061)**2
        if d < 1:
            v.co.y += .012 * (1 - d)
            v.co.x -= .08 * x * (1 - d)
    jean.update()


def perfil_pecho(co):
    """Recoger juntos la piel y el cuello para mantener la abertura de la V."""
    x, y, z = co
    centro = transicion((.175 - abs(x)) / .09)
    pecho = transicion((z - 1.245) / .125) * transicion((1.485 - z) / .10)
    co.y += .025 * centro * pecho * transicion((-y - .020) / .061)


def torso_nilo(obj, bm):
    """Tender el canesú entre los omóplatos y soltar la camisa hacia la cintura."""
    piel = bpy.data.objects['nilo_cuerpo'].data
    for v in piel.vertices:
        perfil_pecho(v.co)
        # Quedó una isla de piel bajo el pectoral derecho tras recortar
        # el cuerpo vestido. Mantenerla dentro incluso al encorvarse.
        x, y, z = v.co
        if -.115 < x < -.065 and y < -.10 and 1.27 < z < 1.31:
            v.co.y += .035
    piel.update()
    # Los dos paños siguen la misma curva de la columna. Los hombros y
    # las mangas conservan sus pesos al alejarse del eje del cuerpo.
    pesos = bm.verts.layers.deform.active
    columna = [obj.vertex_groups['mixamorig:Spine' + n].index for n in ('', '1', '2')]
    for v in bm.verts:
        perfil_pecho(v.co)
        x, y, z = v.co
        centro = transicion((.185 - abs(x)) / .094)
        u = centro * transicion((z - 1.055) / .125) * transicion((1.465 - z) / .079)
        if not u:
            continue
        if y > 0:
            fondo = transicion(y / .065)
            perfil = .094 - .018 * transicion((z - 1.31) / .108)
            v.co.y += u * fondo * (perfil - .64 * x*x - y)
        else:
            # Rectificar la caída sin tirar de la V del cuello.
            frente = transicion((-y - .055) / .062) * transicion((1.37 - z) / .065)
            v.co.y += .007 * u * frente * transicion((z - 1.10) / .17)
        fibra = v[pesos]
        total = sum(fibra.values())
        medio = transicion((z - 1.065) / .149)
        alto = transicion((z - 1.214) / .133)
        for g, peso in list(fibra.items()):
            fibra[g] = peso * (1 - u) / total
        for g, peso in zip(columna, (1 - medio, medio - alto, alto)):
            fibra[g] = fibra.get(g, 0.) + u * peso


def suavizar_sisas(malla):
    """Continuar la luz del omóplato sobre la costura hundida de la manga."""
    normales = []
    for loop in malla.loops:
        x, y, z = malla.vertices[loop.vertex_index].co
        d = ((abs(x) - .19) / .077)**2 + ((y - .035) / .078)**2 + ((z - 1.30) / .099)**2
        normal = malla.corner_normals[loop.index].vector
        exterior = Vector((x, .24, .05)).normalized()
        normales.append(normal.lerp(exterior, transicion(1.35 - d * 1.6)).normalized())
    malla.normals_split_custom_set(normales)


def ajustar_costados(bm, quien):
    """Holgura sobre la ropa subdividida en los extremos de cada clip."""
    if quien == 'joaquin':
        # Costado bajo el brazo que se recoge al tomar mate y clavícula opuesta.
        for v in bm.verts:
            x, y, z = v.co
            u = transicion((x - .083) / .088) * transicion((.222 - x) / .035)
            u *= transicion((z - 1.061) / .127) * transicion((1.358 - z) / .061)
            v.co.x -= .044 * u
            v.co.y += .012 * u * transicion((-y - .012) / .079)
            d = ((x + .098) / .042)**2 + ((z - 1.474) / .036)**2 + ((y + .079) / .044)**2
            v.co.y -= .005 * max(0, 1 - d)
            d = ((x - .197) / .040)**2 + ((z - 1.344) / .044)**2 + ((y + .047) / .053)**2
            v.co.y -= .006 * max(0, 1 - d)
    elif quien == 'nilo':
        # Dejar paso a la muñeca por delante de la camisa.
        for v in bm.verts:
            x, y, z = v.co
            u = transicion((x - .06) / .068) * transicion((-y - .04) / .061)
            u *= transicion((z - 1.011) / .135) * transicion((1.373 - z) / .126)
            v.co.x -= .014 * u
            v.co.y += .009 * u
    elif quien == 'fabricio':
        # La sisa acompaña el hombro al estirarse y al volver al sillón.
        for v in bm.verts:
            x, y, z = v.co
            d = ((x - .14) / .059)**2 + ((z - 1.35) / .102)**2 + ((y - .08) / .068)**2
            v.co.x -= .013 * max(0, 1 - d)
            d = ((x + .12) / .05)**2 + ((z - 1.448) / .052)**2 + ((y + .085) / .049)**2
            v.co.y -= .004 * max(0, 1 - d)
            d = ((x - .132) / .048)**2 + ((z - 1.39) / .040)**2 + ((y + .12) / .046)**2
            v.co.y -= .004 * max(0, 1 - d)


def aplicar(quien):
    holgura(quien)
    nombre = {'fabricio': 'musculosa', 'nilo': 'camisa'}.get(quien, 'remera')
    obj = bpy.data.objects[quien + '_' + nombre]
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if nombre == 'remera':
        despejar_axila(quien)
    if quien == 'ivan':
        ajustar_short(bpy.data.objects['ivan_short'])
    elif quien == 'joaquin':
        cerrar_short(quien)
    ajustar_ruedo(obj, bm, quien)
    ajustar_costados(bm, quien)
    if quien == 'nilo':
        torso_nilo(obj, bm)
        bordes = [e for e in bm.edges if e.is_boundary and all(v.co.z < .84 for v in e.verts)]
        dar_vuelta(bm, bordes, lambda v: Vector((-.16 * v.co.x, -.21 * (v.co.y + .03), .009)))
    bm.normal_update()
    if nombre == 'musculosa':
        # En las sisas también se ve el revés cuando levanta el brazo.
        bordes = [e for e in bm.edges if e.is_boundary and all(v.co.z > 1.2 for v in e.verts)]
        dar_vuelta(bm, bordes, lambda v: -v.normal * .004)
    else:
        terminar_mangas(obj, bm, nombre == 'camisa')
        if nombre == 'camisa':
            cerrar_camisa_nilo(bm)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    if nombre == 'camisa':
        suavizar_sisas(obj.data)
