"""Holgura bajo la ropa al levantar los brazos en los clips propios."""
import bpy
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


def aplicar(quien):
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
