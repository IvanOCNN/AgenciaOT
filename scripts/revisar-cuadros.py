"""Blender con cuarto.blend. Comprueba cada cuadro a 30 Hz en los cinco clips propios."""
import bpy
import os
import runpy
import sys

base = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, base)
c = runpy.run_path(os.path.join(base, 'chequear-traspaso.py'))
escena = bpy.context.scene
if '--actualizar' in sys.argv:
    # Probar contra el mobiliario exacto del horneado. Sólo se recargan las
    # personas en memoria y se conservan los puestos guardados en el .blend.
    importar = runpy.run_path(os.path.join(base, 'armar-cuarto.py'))['importar']
    for viejo, malla in c['personajes']():
        nombre, puesto = viejo.name, viejo.parent
        datos = (viejo['ot_puesto'], list(viejo['ot_propias']), viejo['ot_reemplaza'])
        bpy.data.objects.remove(malla, do_unlink=True)
        bpy.data.objects.remove(viejo, do_unlink=True)
        nuevo, _ = importar(nombre)
        nuevo.parent = puesto
        nuevo['ot_puesto'], nuevo['ot_propias'], nuevo['ot_reemplaza'] = datos
    bpy.context.view_layer.update()
gente = c['personajes']()
puestos = {p['ot_pose']: p for p in c['puestos']() if p.get('ot_pose')}
dg = bpy.context.evaluated_depsgraph_get()
obs = c['obstaculos'](dg, {m for _, m in gente})
total = 0
errores = 0
for arm, malla in gente:
    for pose in arm['ot_propias']:
        arm.parent = puestos[pose]
        assert c['usar_pose'](arm, pose)
        accion = arm.animation_data.action
        # Las acciones se importan a 24 fps. Escalar los tiempos en memoria
        # para evaluar también las claves entre dos cuadros enteros de Blender.
        factor = 30 * escena.render.fps_base / escena.render.fps
        for curva in c['curvas'](accion):
            for k in curva.keyframe_points:
                k.co_ui.x *= factor
            curva.update()
        bpy.context.view_layer.update()
        n = len(c['cuadros'](arm, 1))
        print(arm.name, pose, n, 'cuadros', flush=True)
        muebles = c['probar'](arm, malla, obs, dg, 1, c['partes'](malla), pose)
        cuerpo = c['probar_cuerpo'](c['Cuerpo'](arm, malla), dg, 1, pose)
        print('muebles', muebles, 'cuerpo', cuerpo, flush=True)
        total += n
        errores += len(muebles) + len(cuerpo)
print('Total', total, 'cuadros,', errores, 'pares con traspaso')
if errores or not total:
    raise RuntimeError('Revisar los contactos del informe')
