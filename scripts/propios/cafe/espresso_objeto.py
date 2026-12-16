"""
La espresso como objeto suelto: la misma máquina de `espresso.py`, en una sola
malla, con su UV propio y lista para llevar una textura de color pintada.

Cambia poco de forma y bastante de reparto: lo que en el estudio era geometría
chica (las agujas, las barras de la rejilla) acá va dibujado, y lo que lleva
dibujo —manómetros, botones, perillas, la placa— recibe más píxeles que una
chapa lisa. Cada cara guarda dos datos: `peso`, cuántas veces más densa va en
la textura, y el UV `calco`, de dónde saca su dibujo en la hoja de `calcos.py`.
"""

import math

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

import cafe_comun as C
import espresso as E

#: El tablero, en su plano: u a lo ancho, v subiendo. Lo leen la malla y los calcos.
MANOMETROS = ((-0.135, -0.010), (0.135, -0.010))
R_ESFERA, R_ARO = 0.0275, 0.0320
BOTONES, PILOTO, V_BOTON, R_BOTON = (-0.014, 0.014, 0.042), -0.042, 0.020, 0.0095
PERILLAS = (-0.405, 0.405)
LLAVE, VERDE = (0.458, -0.014), (0.458, 0.024)
PLACA = ((0.0, -0.027), (0.110, 0.024))
#: El frente del tablero va en tres tramos: de una pieza sería una isla de un metro.
TRAMOS = (-0.485, -0.162, 0.162, 0.485)

#: Cuántas veces más densa va cada pieza en la textura (1: una chapa cualquiera).
PESOS = {'cuerpo': 1.0, 'lateral_izq': 1.3, 'lateral_der': 1.3, 'patas': 0.6, 'bandeja': 1.2, 'grupos': 1.4,
         'picos': 1.0, 'mangos': 1.3, 'vapor': 1.0, 'tablero': 3.2, 'botones': 7.0, 'llave': 5.0, 'manometros': 6.5, 'placa': 6.0,
         'luces': 7.0, 'luces_verde': 5.0, 'chapa': 1.0, 'baranda': 0.7, 'postes': 0.6, 'pocillos': 0.8, 'luz_trabajo': 1.5}


def luz(clave):
    """Un color que brilla: en la textura va pintado tal cual, sin sombra ni mugre."""
    m = bpy.data.materials.get(f'luz_{clave}') or C.T.mat(f'luz_{clave}', C.T.BRILLOS[clave], 0.5)
    m['ot_luz'] = True
    return m


def _bandeja(nombre):
    """La bandeja con la rejilla dibujada: una chapa lisa donde iban las barras."""
    frente, fondo = -E.F, -0.045
    bandeja = C.caja(f'{nombre}_bandeja', (2 * E.XI - 0.004, fondo - frente, 0.028), (0, (frente + fondo) / 2, 0.104), C.mat('acero'), b=0.004)
    return [bandeja]


def _tablero(nombre, base, alto):
    medio = alto / 2 - 0.012
    w0, w1 = -0.002, 0.003
    vs, cs = [], []
    for k, (a, b) in enumerate(zip(TRAMOS, TRAMOS[1:])):
        i = len(vs)
        vs += [(a, -medio, w1), (b, -medio, w1), (b, medio, w1), (a, medio, w1), (a, -medio, w0), (b, -medio, w0), (b, medio, w0), (a, medio, w0)]
        cs += [(i, i + 1, i + 2, i + 3), (i + 4, i + 5, i + 1, i), (i + 3, i + 2, i + 6, i + 7)]
        if k == 0:
            cs.append((i + 4, i, i + 3, i + 7))
        if k == len(TRAMOS) - 2:
            cs.append((i + 1, i + 5, i + 6, i + 2))
    vs = [tuple(base @ Vector(v)) for v in vs]
    objs = [C.T.malla(f'{nombre}_tablero', vs, cs, C.mat('grafito'), col=C.col(), liso=False, cerrada=False)]

    def redondas(radio, lados, lugares, w, material, sufijo):
        partes = [C.cuna(C.circulo(radio, lados), 0.003, w, lugar=p, fondo=False, base=base) for p in lugares]
        return C.piezas(f'{nombre}_{sufijo}', partes, material, liso=50)

    objs.append(redondas(R_BOTON, 10, [(x + d, V_BOTON) for x in E.GRUPOS for d in BOTONES], 0.007, C.mat('cromo'), 'botones'))
    objs.append(redondas(R_BOTON, 10, [(x + PILOTO, V_BOTON) for x in E.GRUPOS], 0.0072, luz('neon'), 'luces'))
    objs.append(redondas(0.006, 8, [VERDE], 0.006, luz('verde'), 'luces_verde'))
    llave = C.cuna([(-0.009, -0.013), (0.009, -0.013), (0.009, 0.013), (-0.009, 0.013)], 0.003, 0.008, lugar=LLAVE, fondo=False, base=base)
    objs.append(C.piezas(f'{nombre}_llave', [llave], C.mat('negro')))

    (pu, pv), (pa, pb) = PLACA
    marco = C.redondo([(-pa / 2, -pb / 2), (pa / 2, -pb / 2), (pa / 2, pb / 2), (-pa / 2, pb / 2)], 0.003, pasos=2)
    objs.append(C.piezas(f'{nombre}_placa', [C.cuna(marco, 0.003, 0.0055, lugar=(pu, pv), fondo=False, base=base)], C.mat('laton'), liso=50))

    # Sin aguja: va dibujada en la esfera, con su escala.
    aro = [(R_ARO - 0.001, 0.0, 0), (R_ARO, 0.006), (R_ESFERA + 0.001, 0.009), (R_ESFERA, 0.0055, 1), (0.0, 0.0055)]
    relojes = [C.en(C.torno(f'{nombre}_manometro', aro, [C.mat('laton'), C.mat('esfera')], lados=20, vivos=(1, 2, 3)), base, u, v, 0.002)
               for u, v in MANOMETROS]
    objs.append(C.unir(f'{nombre}_manometros', relojes))
    return objs


def _peso(parte, c, n, q, nw):
    """El peso de una cara: el de su pieza, salvo lo que lleva dibujo o no se ve."""
    if nw > 0.9 and abs(q.x) <= 0.49 and abs(q.y) <= 0.056 and -0.001 <= q.z <= 0.045:
        if q.z < 0.001:
            return 0.2  # la cara del cuerpo que tapa el tablero
        if any(math.hypot(q.x - u, q.y - v) < R_ARO + 0.001 for u, v in MANOMETROS):
            return PESOS['manometros']
        if any(math.hypot(q.x - u, q.y) < 0.024 for u in PERILLAS) and q.z > 0.02:
            return 5.0
    if parte.startswith('lateral') and abs(n.x) > 0.95 and abs(c.x) < E.XI + 0.0005:
        return 0.3
    if parte == 'cuerpo':
        if n.z < -0.9:
            return 0.3
        if n.z > 0.9 and (abs(c.z - E.POZO) < 0.001 or abs(c.z - 0.100) < 0.002):
            return 0.2  # lo que tapan la chapa del pozo y la bandeja
        if n.y > 0.9:
            return 0.7
    if parte == 'bandeja' and n.z < -0.9:
        return 0.3
    return PESOS.get(parte, 1.0)


def _calco(f, uv, capa, inv, nw):
    """De qué hoja saca su dibujo una cara, y con qué coordenadas."""
    c, n = f.calc_center_median(), f.normal
    q = inv @ c
    if nw > 0.9 and abs(q.x) <= 0.49 and abs(q.y) <= 0.056 and 0.001 <= q.z <= 0.045:
        hoja, donde = 'tablero', lambda p: (inv @ p).xy
    elif n.z > 0.95 and (abs(c.z - (E.POZO + 0.004)) < 0.0008 or abs(c.z - 0.118) < 0.0008):
        hoja, donde = 'arriba', lambda p: p.xy
    elif abs(n.x) > 0.95 and abs(c.x) > E.X - 0.0005:
        s = 1.0 if n.x > 0 else -1.0
        hoja, donde = ('costado_der' if s > 0 else 'costado_izq'), lambda p: (s * p.y, p.z)
    elif n.y > 0.95 and c.y > 0.26:
        hoja, donde = 'espalda', lambda p: (-p.x, p.z)
    else:
        for l in f.loops:
            l[capa].uv = uv(None, 0, 0)
        return
    for l in f.loops:
        l[capa].uv = uv(hoja, *donde(l.vert.co))


def construir(nombre, uv):
    """
    La máquina en una sola malla, apoyada en z 0 y centrada, mirando a -Y.
    `uv(hoja, a, b)` es `calcos.uv`: lleva un punto de una hoja al atlas de calcos.
    """
    base, alto = C.plano_inclinado(*E.TABLERO)
    objs = E._cuerpo(nombre) + E._patas(nombre) + _bandeja(nombre) + E._grupos(nombre) + E._vapor(nombre, base) + _tablero(nombre, base, alto)
    arriba = E._arriba(nombre)
    arriba[0].data.materials[0] = C.mat('acero')  # la chapa del pozo, clara: ahí se lee el dibujo de las ranuras
    arriba[0]['ot_quitar'] = '-z'
    objs += arriba
    objs.append(C.cajas(f'{nombre}_luz_trabajo', [((0.060, 0.005, 0.002), (x, -0.190, 0.2995)) for x in E.GRUPOS], luz('foco')))

    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    peso = bm.faces.layers.float.new('peso')
    inv = base.inverted()
    giro = inv.to_3x3()
    mats, cuenta, lugar, sobran = [], {}, {}, []
    # Primero todas las mallas evaluadas y después lo demás: borrar un dato invalida el grafo.
    mallas = [bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg) for o in objs]
    for o, me in zip(objs, mallas):
        me.transform(o.matrix_world)
        antes = len(bm.faces)
        bm.from_mesh(me)
        indice = []
        for m in o.data.materials:
            if m not in mats:
                mats.append(m)
            indice.append(mats.index(m))
        nuevas = list(bm.faces)[antes:]
        quitar = o.get('ot_quitar', '')
        ejes = [Vector({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[quitar[i + 1]]) * (1 if quitar[i] == '+' else -1)
                for i in range(0, len(quitar), 2)]
        fuera = {f for f in nuevas if any(f.normal.dot(e) > 0.999 for e in ejes)}
        sobran += fuera
        parte = o.name[len(nombre) + 1:]
        for f in nuevas:
            f.material_index = indice[f.material_index]
            c, n = f.calc_center_median(), f.normal
            f[peso] = _peso(parte, c, n, inv @ c, (giro @ n).z)
        cuenta[parte] = sum(len(f.verts) - 2 for f in nuevas if f not in fuera)
        lugar[parte] = sum(f.calc_area() * f[peso] ** 2 for f in nuevas if f not in fuera)
    # Recién ahora: una cara borrada deja un hueco que ocupa la siguiente, y las nuevas ya no serían las últimas.
    bmesh.ops.delete(bm, geom=sobran, context='FACES')
    for o, evaluada in zip(objs, mallas):
        me = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
        bpy.data.meshes.remove(evaluada)

    bm.loops.layers.uv.new('UVMap')
    capa = bm.loops.layers.uv.new('calco')
    for f in bm.faces:
        _calco(f, uv, capa, inv, (giro @ f.normal).z)

    lo = Vector((min(v.co[k] for v in bm.verts) for k in range(3)))
    hi = Vector((max(v.co[k] for v in bm.verts) for k in range(3)))
    corrimiento = Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    bmesh.ops.translate(bm, verts=bm.verts, vec=corrimiento)
    tris = sum(len(f.verts) - 2 for f in bm.faces)

    o = C.T.objeto(nombre, bm, mats, col=C.col())
    o['tris'] = tris
    o['caja'] = [round(hi[k] - lo[k], 4) for k in range(3)]
    o['corrimiento'] = list(corrimiento)
    o['tablero'] = [list(fila) for fila in (Matrix.Translation(corrimiento) @ base)]
    print(f'[objeto] {nombre}: {tris} triángulos, caja {list(o["caja"])}', flush=True)
    total = sum(lugar.values())
    print('[objeto] reparto de la textura: ' + ', '.join(f'{k} {v / total * 100:.0f}%' for k, v in sorted(lugar.items(), key=lambda kv: -kv[1])[:12]),
          flush=True)
    print('[objeto] por pieza: ' + ', '.join(f'{k} {v}' for k, v in sorted(cuenta.items(), key=lambda kv: -kv[1])), flush=True)
    return o
