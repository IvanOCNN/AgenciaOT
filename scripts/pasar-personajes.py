"""
Pasa la gente y sus poses de FBX a glTF comprimido.

**Por qué.** Los cuatro integrantes y las cuatro poses son **15,7 MB de FBX**:
`fabricio-idle.fbx` pesa 3,4 MB él solo. Medido con la red a 6 Mbps, eso deja la
entrada en dieciséis segundos y hace que la gente aparezca *después* del
barrido: hay una espera máxima de nueve segundos que se rinde y deja entrar el
color sin ellos.

FBX guarda la malla en texto binario sin comprimir y repite datos del esqueleto
en cada capa. glTF con Draco cuantiza las posiciones y comprime los índices, que
es exactamente lo que sobra acá.

**Dos tipos de archivo, y la división importa.** Los personajes llevan malla y
esqueleto y **ninguna animación**; las poses llevan el esqueleto y **sólo la
animación**, sin malla. Es la misma división que ya tenía el proyecto en FBX, y
la que hace que las cuatro poses se bajen una vez y sirvan para los cuatro.

Las texturas no viajan adentro: `data/team.ts` las trae aparte por `texturePath`
y la escena se las aplica al montar, así que exportarlas otra vez sería pagarlas
dos veces. La de un v3 sale del FBX en WebP y de ahí a KTX2, que es la que baja
el sitio: ver `scripts/texturas-gente-ktx2.mjs`.

    blender --background --factory-startup --python scripts/pasar-personajes.py

Lee los .fbx de `origen/modelos/` y deja los .glb en `public/models/`. Con
`-- --solo <nombre>` convierte uno solo.
"""

import os
import re
import shutil
import subprocess
import sys

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Matrix  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
#: Los .fbx viven en `origen/`, que no se publica; los .glb van a `public/`.
FUENTES = os.path.join(RAIZ, 'origen', 'modelos')
MODELOS = os.path.join(RAIZ, 'public', 'models')

#: Los cuatro integrantes: malla y esqueleto, sin animación. Los v3 salen de
#: Meshy y traen la textura adentro del FBX: ver specs/personajes.md.
PERSONAJES = [
    ('fabricio-v2', 'fabricio-idle'),
    ('ivan-v3', 'ivan-idle'),
    ('joaquin-v3', 'joaquin-idle'),
    ('nilo-v3', 'nilo-idle'),
]

#: Lado de la textura que viaja, el de los v2. En KTX2 son 0,33 MB de placa por
#: persona; a 1024 serían 1,3: ver specs/personajes.md.
LADO_TEXTURA = 512

#: Las cuatro poses: esqueleto y animación, sin malla.
POSES = [
    'pose-tipeando',
    'pose-cafe',
    'pose-telefono',
    'pose-sentado',
    #: Las dos que pidió Fabricio con el living y el altillo nuevos: alguien
    #: durmiendo en el sillón y alguien recostado en el puff mirando la tele.
    'pose-durmiendo',
    'pose-recostado',
    'pose-viendo',
]


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def importar(ruta):
    bpy.ops.import_scene.fbx(filepath=ruta, automatic_bone_orientation=True)
    # **La escena a 60 cuadros por segundo, que es como vienen los clips.**
    #
    # El exportador de glTF escribe los tiempos como `cuadro / fps de la
    # escena`, y Blender arranca en 24. Con eso las poses salían al doble de
    # largo: `pose-cafe` pasaba de 8 a 15,2 segundos. No es sólo que se vieran
    # en cámara lenta —el recorte del café, que corta los cuadros 120 a 239,
    # caía en otro lado del clip y el personaje quedaba parado al lado del
    # sillón en vez de sentado tomando.
    bpy.context.scene.render.fps = 60


def pesar(ruta):
    return os.path.getsize(ruta) / 1024


def exportar(salida, con_animacion, con_malla):
    """Exporta la escena entera a un .glb.

    `export_animation_mode='ACTIONS'` saca una animación de glTF por cada acción
    de Blender, que es lo que hace que el clip llegue con su nombre y no como
    "Animation 0".
    """
    bpy.ops.export_scene.gltf(
        filepath=salida,
        export_format='GLB',
        export_apply=False,
        # Sin imágenes: las texturas van por `texturePath` en data/team.ts.
        export_image_format='NONE',
        export_animations=con_animacion,
        export_animation_mode='ACTIONS' if con_animacion else 'ACTIONS',
        export_skins=True,
        export_morph=False,
        # **Draco para las mallas, y sólo para ellas.**
        #
        # El primer intento comprimió todo con meshopt, que sale gratis porque
        # su decodificador viene adentro de three. No sirve para cuerpos: para
        # comprimir, meshopt normaliza las posiciones al rango [-1, 1] y deja la
        # escala real en la transformación del nodo, y un `SkinnedMesh` de three
        # **ignora su propia matriz** —la pose sale de los huesos y la bind
        # matrix—, así que el personaje quedaba de cuatro milímetros. Medido: la
        # caja del modelo daba 0,004 y la escena lo agrandaba 436 veces.
        #
        # Draco no tiene ese problema porque descomprime a las posiciones
        # originales. Cuesta un decodificador aparte, en `public/draco/`.
        export_draco_mesh_compression_enable=con_malla,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )


def sin_animacion():
    """Saca todas las acciones, para que el personaje viaje sin clips."""
    for o in bpy.data.objects:
        if o.animation_data:
            o.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)


def solo_lod0():
    """Deja el LOD0 y tira los otros cuatro: se dibuja uno solo y pesaban el doble."""
    mallas = [o for o in bpy.data.objects if o.type == 'MESH']
    if not any(re.search(r'LOD0$', o.name) for o in mallas):
        return
    for o in mallas:
        if re.search(r'LOD[1-9]$', o.name):
            bpy.data.objects.remove(o, do_unlink=True)


def a_centimetros():
    """Deja el esqueleto en centímetros, como el de las poses.

    Las poses traen la traslación de cada hueso en centímetros, con la armadura
    a escala 0,01. Un rig en metros (el de los v3, que se le mandó a Mixamo en
    metros) las recibe cien veces más grandes y el cuerpo explota. Se escalan
    huesos y malla por 100 y la armadura por 0,01: se ve igual, cambia la unidad.
    """
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if arm is None or arm.scale.x < 0.5:
        return
    arm.data.transform(Matrix.Scale(100, 4))
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.parent == arm:
            o.data.transform(Matrix.Scale(100, 4))
            o.location *= 100
    arm.scale = (0.01, 0.01, 0.01)
    print('[pasar] esqueleto pasado a centímetros')


def separar_pies():
    """Cada vértice de pierna o pie queda con los huesos de su lado.

    Con los pies juntos en la foto, Mixamo le pesa parte de un zapato al otro
    pie; al abrirlos en una pose, ese pedazo queda estirado entre los dos y
    barre el piso bajo la silla. El peso del otro lado pasa al hueso gemelo.
    """
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if arm is None or 'mixamorig:LeftFoot' not in arm.data.bones:
        return
    x = {lado: (arm.matrix_world @ arm.data.bones[f'mixamorig:{lado}Foot'].head_local).x for lado in ('Left', 'Right')}
    bajos = ('Leg', 'Foot', 'ToeBase', 'Toe_End')
    movidos = 0
    for o in (o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm):
        grupos = o.vertex_groups
        lado_de = {}
        for g in grupos:
            hueso = g.name.split(':')[-1]
            for lado in ('Left', 'Right'):
                if hueso.startswith(lado) and hueso.endswith(bajos) and 'UpLeg' not in hueso:
                    lado_de[g.index] = lado
        for v in o.data.vertices:
            xv = (o.matrix_world @ v.co).x
            propio = min(x, key=lambda lado: abs(xv - x[lado]))
            ajenos = [(g.group, g.weight) for g in v.groups if lado_de.get(g.group, propio) != propio and g.weight > 0]
            for gi, w in ajenos:
                otro = 'Right' if propio == 'Left' else 'Left'
                gemelo = grupos.get(grupos[gi].name.replace(otro, propio))
                grupos[gi].remove([v.index])
                if gemelo is not None:
                    previo = next((g.weight for g in v.groups if g.group == gemelo.index), 0.0)
                    gemelo.add([v.index], previo + w, 'REPLACE')
                movidos += 1
    print(f'[pasar] pesos de pie cruzados, pasados a su lado: {movidos}')


def textura_adentro(salida):
    """Si el FBX trae la textura empaquetada, la deja al lado del .glb en WebP."""
    imagenes = [i for i in bpy.data.images if i.packed_file is not None]
    if not imagenes:
        return
    img = imagenes[0]
    img.scale(LADO_TEXTURA, LADO_TEXTURA)
    ajustes = bpy.context.scene.render.image_settings
    ajustes.file_format = 'WEBP'
    ajustes.quality = 90
    img.save_render(salida, scene=bpy.context.scene)
    print(f'[pasar] textura          {pesar(salida):8.0f} KB')
    a_ktx2(os.path.basename(salida).removesuffix('-textura.webp'))


def a_ktx2(quien):
    """El sitio baja el .ktx2 de al lado; el WebP queda como fuente."""
    paso = ['scripts/texturas-gente-ktx2.mjs', quien]
    node = shutil.which('node')
    if node is None or subprocess.run([node, *paso], cwd=RAIZ).returncode != 0:
        print(f'[pasar] FALTA EL KTX2: node {" ".join(paso)}')


def sin_malla():
    """Saca las mallas, para que la pose viaje sólo con su esqueleto."""
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)


#: Si se pasa `-- --solo <nombre>`, se convierte sólo ese y nada más.
#:
#: Sin esto, agregar **una** pose reescribe los ocho .glb, y como el
#: exportador no es determinista byte a byte, el commit se llena de archivos
#: binarios que cambiaron sin que nadie los tocara.
def solo_pedido():
    if '--solo' not in sys.argv:
        return None
    return sys.argv[sys.argv.index('--solo') + 1]


def main():
    solo = solo_pedido()
    total_antes = 0.0
    total_despues = 0.0

    for carpeta, nombre in PERSONAJES:
        if solo and nombre != solo:
            continue
        entrada = os.path.join(FUENTES, carpeta, f'{nombre}.fbx')
        salida = os.path.join(MODELOS, carpeta, f'{nombre}.glb')
        limpiar()
        importar(entrada)
        sin_animacion()
        solo_lod0()
        a_centimetros()
        if not carpeta.endswith('-v2'):
            separar_pies()
        exportar(salida, con_animacion=False, con_malla=True)
        # Las de `-v2/` no se tocan: se sirven `immutable` y su textura salió por otro lado.
        if not carpeta.endswith('-v2'):
            textura_adentro(os.path.join(MODELOS, carpeta, f'{nombre.split("-")[0]}-textura.webp'))
        antes, despues = pesar(entrada), pesar(salida)
        total_antes += antes
        total_despues += despues
        print(f'[pasar] {nombre:18s} {antes:8.0f} KB -> {despues:7.0f} KB')

    for nombre in POSES:
        if solo and nombre != solo:
            continue
        entrada = os.path.join(FUENTES, 'poses', f'{nombre}.fbx')
        salida = os.path.join(MODELOS, 'poses', f'{nombre}.glb')
        limpiar()
        importar(entrada)
        sin_malla()

        # El nombre del clip sale del nombre de la acción, y la escena lo busca
        # por él: `pose-tipeando` tiene que llegar como `tipeando`, que es lo
        # que `clipNameFromPath` devolvía con el FBX.
        corto = nombre.replace('pose-', '')
        for a in bpy.data.actions:
            a.name = corto

        exportar(salida, con_animacion=True, con_malla=False)
        antes, despues = pesar(entrada), pesar(salida)
        total_antes += antes
        total_despues += despues
        print(f'[pasar] {nombre:18s} {antes:8.0f} KB -> {despues:7.0f} KB')

    print(f'[pasar] {"TOTAL":18s} {total_antes:8.0f} KB -> {total_despues:7.0f} KB')


main()
