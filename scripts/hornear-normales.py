"""De una malla densa de Rodin a la liviana de la web, con su normal map.

**El problema que resuelve.** Los personajes se ven planos y no es la resolución
de la textura: es que no hay relieve. El albedo de Rodin trae el sombreado
cocinado y nada más, así que la luz de la cabaña no tiene de qué agarrarse y la
persona queda como una calcomanía. Un normal map devuelve ese relieve sin sumar
un solo triángulo, que es exactamente lo que necesita una escena que ya va
justa de cuadros.

**La idea del recorrido.** En vez de pedirle a Rodin la malla liviana y quedarse
sin detalle que hornear, se le pide **una sola geometría densa** y la liviana se
fabrica acá. Sale el mismo crédito y queda de dónde sacar el relieve.

    blender --background --factory-startup --python scripts/hornear-normales.py -- \
        origen/rodin/fabricio-denso.fbx

    # con destino y presupuesto propios
    blender --background --factory-startup --python scripts/hornear-normales.py -- \
        origen/rodin/fabricio-denso.fbx --tris 28000 --px 2048 --salida origen/horneado

Deja al lado, en `origen/horneado/` salvo que se diga otra cosa:

    <nombre>-liviano.fbx     la malla decimada, sin esqueleto: va a Mixamo
    <nombre>-normal.png      el normal map en espacio tangente

**Los polígonos se bajan acá y no después.** Decimar una malla que ya tiene
esqueleto rompe los pesos de los huesos. El orden es: densa → decimar → hornear
→ riggear.
"""

import os
import sys
import time

import bpy  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

#: Presupuesto por personaje, de specs/rendimiento.md. Los cuatro actuales
#: andan entre 31.000 y 33.000 triángulos y la escena los banca.
TRIS = 30_000

#: 2048 para hornear y bajar a 1024 al publicar. Hornear directo a 1024 come
#: el detalle fino justo donde más se nota, que son los pliegues de la ropa.
PX = 2048

#: Cuánto menos se decima la cabeza que el resto del cuerpo.
#:
#: **La cara es lo único que el normal map no puede devolver.** Los pliegues de
#: la ropa se hornean y se ven igual con la mitad de triángulos, pero la
#: identidad de una cara está en su silueta y sus proporciones, y eso es
#: geometría: si el decimado se lleva los párpados y el tabique, la persona
#: pasa a ser otra y no hay mapa que lo arregle.
#:
#: Va como peso de un grupo de vértices, donde 1 es "decimar normal" y menos es
#: "decimar menos". Medido sobre Fabricio con 30.000 de presupuesto: sin grupo
#: la cabeza queda en 5.378 triángulos y la cara sale facetada, con un ojo
#: convertido en una púa; con 0,5 queda en unos 17.600 y aguanta.
CABEZA_PESO = 0.5

#: Dónde empieza la cabeza, como fracción del alto, y dónde termina el degradado
#: hacia el cuerpo. El corte no puede ser duro: una frontera abrupta entre dos
#: densidades deja una costura visible en el cuello.
CABEZA_DESDE = 0.15
CABEZA_HASTA = 0.26

#: Lo mismo para las manos, que no estaban protegidas y lo necesitan más que la
#: cabeza: una mano es mucha forma en muy poca superficie, así que un decimado
#: repartido por área la deja sin nada. El peso es más bajo que el de la cabeza
#: —protege más— y cuesta poco, porque el área que cubre es chica.
MANO_PESO = 0.22

#: Radios alrededor de la punta del dedo más lejano, en metros: hasta dónde va
#: la protección plena y hasta dónde llega el degradado. 0,13 cubre la mano
#: entera y 0,20 se come la muñeca, que es donde conviene que caiga la costura.
MANO_RADIO = 0.13
MANO_HASTA = 0.20

#: Cuánto se aleja el rayo de la superficie para buscar la malla densa, como
#: fracción del alto del personaje.
#:
#: **Va en proporción y no en unidades fijas.** Rodin exporta el OBJ en
#: centímetros —189 de alto— y el .glb del proyecto viene en metros —1,9—. Un
#: 0,02 fijo son dos centímetros en uno y dos décimas de milímetro en el otro:
#: con el segundo los rayos no llegan a la densa y el mapa sale moteado, que es
#: exactamente lo que pasó la primera vez que se corrió esto.
EXTRUSION = 0.01


def argumentos():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not argv:
        raise SystemExit(__doc__)
    conf = {
        "densa": argv[0],
        "tris": TRIS,
        "px": PX,
        "salida": os.path.join(RAIZ, "origen", "horneado"),
    }
    i = 1
    while i < len(argv):
        if argv[i] == "--tris":
            conf["tris"] = int(argv[i + 1])
        elif argv[i] == "--px":
            conf["px"] = int(argv[i + 1])
        elif argv[i] == "--salida":
            conf["salida"] = argv[i + 1]
        else:
            raise SystemExit("no entiendo " + argv[i])
        i += 2

    # **La salida va absoluta.** Blender resuelve una ruta relativa de imagen
    # contra el .blend —que acá no existe— y no contra el directorio de
    # trabajo, así que el .fbx caía en su lugar y el .png se escribía en la
    # nada sin un solo error. Resolverla acá arregla los dos de una vez.
    conf["salida"] = os.path.abspath(conf["salida"])
    return conf


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    esc = bpy.context.scene
    esc.render.engine = "CYCLES"
    # CPU a propósito: en headless la GPU depende de qué haya en la máquina y
    # un horneado que falla por eso no da un error claro, da un mapa vacío.
    esc.cycles.device = "CPU"
    # Un normal map es geometría, no luz: no hace falta muestrear nada.
    esc.cycles.samples = 1
    esc.cycles.use_denoising = False


def importar(ruta):
    ext = os.path.splitext(ruta)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=ruta)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=ruta, automatic_bone_orientation=True)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=ruta)
    else:
        raise SystemExit("no sé abrir " + ext)
    mallas = [o for o in bpy.data.objects if o.type == "MESH"]
    if not mallas:
        raise SystemExit("el archivo no trae ninguna malla")
    # El pack LOD de Rodin trae el cuerpo cinco veces: la densa es la más fina.
    densa = max(mallas, key=lambda o: len(o.data.vertices))
    for o in mallas:
        if o is not densa:
            bpy.data.objects.remove(o, do_unlink=True)
    # Un esqueleto acá no molesta pero tampoco sirve, y el export lo arrastra.
    for o in [o for o in bpy.data.objects if o.type == "ARMATURE"]:
        bpy.data.objects.remove(o, do_unlink=True)
    for m in densa.modifiers:
        if m.type == "ARMATURE":
            densa.modifiers.remove(m)
    return densa


def contar(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def puntas_de_las_manos(ps):
    """Dónde están las dos manos, sin esqueleto y sin adivinar.

    En pose A el punto más lejos del eje en X es, de cada lado, la punta de un
    dedo. Alcanza con eso: no hace falta rig ni nombres de hueso, que en este
    punto del recorrido todavía no existen.
    """
    return [max(ps, key=lambda p: p.x), min(ps, key=lambda p: p.x)]


def proteger(ob):
    """Un grupo de vértices que le dice al decimado dónde no apurarse.

    El peso va de 1 en el cuerpo a CABEZA_PESO en la cabeza y a MANO_PESO en
    las manos, con degradados para que no queden costuras en el cuello ni en la
    muñeca.

    **Ojo con el sentido del peso**, que es al revés de lo que parece: en
    Decimate, peso alto significa *más* colapso. Poner la cabeza en 1 y el
    cuerpo en 0 —o usar `invert_vertex_group`— deja la cabeza intacta y el
    archivo se va a 130.000 triángulos.

    **Las manos se protegen aparte de la cabeza, y hace falta.** Protegiendo
    sólo la cabeza, sobre Iván a 45.000 triángulos la cabeza se quedaba con
    28.003 —el 62%— y a la mano le llegaban **86 vértices contra 5.752 en la
    densa**. Con esa geometría los dedos dejan de ser dedos: quedan prismas
    facetados con un pliegue entre medio que de lejos se lee como un dedo de
    más. Es el mismo defecto que ya tuvo este proyecto con los cinco LOD
    superpuestos, por otro camino — y son pocos triángulos, porque una mano es
    poca superficie.
    """
    ps = [ob.matrix_world @ v.co for v in ob.data.vertices]
    zs = [p.z for p in ps]
    zmin, zmax = min(zs), max(zs)
    alto = zmax - zmin
    z_pleno = zmax - alto * CABEZA_DESDE
    z_cero = zmax - alto * CABEZA_HASTA
    manos = puntas_de_las_manos(ps)

    g = ob.vertex_groups.new(name="proteger")
    for v in ob.data.vertices:
        p = ps[v.index]
        if p.z >= z_pleno:
            w = CABEZA_PESO
        elif p.z <= z_cero:
            w = 1.0
        else:
            t = (p.z - z_cero) / (z_pleno - z_cero)
            w = 1.0 + t * (CABEZA_PESO - 1.0)

        # La mano gana si pide más protección que lo que ya tenga el vértice.
        d = min((p - m).length for m in manos)
        if d <= MANO_RADIO:
            w = min(w, MANO_PESO)
        elif d < MANO_HASTA:
            t = (d - MANO_RADIO) / (MANO_HASTA - MANO_RADIO)
            w = min(w, MANO_PESO + t * (1.0 - MANO_PESO))
        g.add([v.index], w, "REPLACE")
    return g.name, z_pleno, manos


def decimar(densa, objetivo):
    """La copia liviana, con las UV de Rodin intactas.

    Decimate en modo `COLLAPSE` colapsa aristas y arrastra las UV con ellas, así
    que el atlas que ya vino de Rodin le sigue sirviendo a la liviana. Eso
    importa más de lo que parece: si hubiera que reproyectar las UV, el albedo
    de Rodin dejaría de coincidir y habría que hornearlo también.
    """
    liviana = densa.copy()
    liviana.data = densa.data.copy()
    liviana.name = "liviana"
    bpy.context.collection.objects.link(liviana)

    tenia = contar(densa)
    if tenia <= objetivo:
        print("  la malla ya tiene " + str(tenia) + " triángulos, no se decima")
        return liviana
    grupo, z_cabeza, manos = proteger(liviana)
    mod = liviana.modifiers.new("decimar", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = objetivo / tenia
    mod.use_collapse_triangulate = True
    mod.vertex_group = grupo
    mod.vertex_group_factor = 1.0
    bpy.context.view_layer.objects.active = liviana
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return liviana


def material_de_horneado(liviana, px):
    """Un material con el nodo de imagen que Cycles va a escribir."""
    img = bpy.data.images.new("normal", width=px, height=px, alpha=False, float_buffer=False)
    # El azul del mapa neutro: cualquier texel que el horneado no toque queda
    # como superficie plana y no como un agujero negro.
    img.generated_color = (0.5, 0.5, 1.0, 1.0)

    mat = bpy.data.materials.new("horneado")
    mat.use_nodes = True
    nodo = mat.node_tree.nodes.new("ShaderNodeTexImage")
    nodo.image = img
    # Cycles hornea sobre **el nodo activo** del material del objeto activo.
    # Sin esto el horneado corre, no da error y no escribe nada.
    mat.node_tree.nodes.active = nodo
    nodo.select = True

    liviana.data.materials.clear()
    liviana.data.materials.append(mat)
    return img


def hornear(densa, liviana, fraccion):
    esc = bpy.context.scene
    # El alto manda la escala, y con eso la extrusión queda en las unidades del
    # archivo sin que haya que saber cuáles son.
    alto = max(densa.dimensions)
    extrusion = alto * fraccion
    print("extrusión " + str(round(extrusion, 4)) + " (alto " + str(round(alto, 2)) + ")")
    esc.render.bake.use_selected_to_active = True
    esc.render.bake.cage_extrusion = extrusion
    esc.render.bake.use_cage = False
    # Margen generoso: el sangrado hacia afuera de cada isla es lo que evita
    # las costuras cuando el mipmap empieza a promediar texels vecinos.
    esc.render.bake.margin = 16
    esc.render.bake.normal_space = "TANGENT"

    bpy.ops.object.select_all(action="DESELECT")
    densa.select_set(True)
    liviana.select_set(True)
    bpy.context.view_layer.objects.active = liviana
    bpy.ops.object.bake(type="NORMAL")


def material_final(liviana, normal, origen):
    """El material con el que sale el archivo: albedo, roughness y normal.

    **Sin esto la malla liviana entra gris a AccuRig.** Para hornear hace falta
    un material cuyo único nodo de imagen sea el mapa que Cycles va a escribir,
    así que al terminar hay que devolverle uno de verdad; si no, el archivo
    viaja con ese material de trabajo y ninguna imagen adentro. La spec pide
    justamente comprobar que la textura se vea al importar, y un gris ahí manda
    a buscar un problema que no existe.

    Los mapas de color y de roughness los deja Rodin al lado de la malla densa.
    Si no están, el material igual sale con el normal horneado.
    """
    mat = bpy.data.materials.new("fabricio")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]

    def imagen(archivo, sin_color):
        ruta = os.path.join(origen, archivo)
        if not os.path.exists(ruta):
            return None
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(ruta)
        if sin_color:
            n.image.colorspace_settings.name = "Non-Color"
        return n

    color = imagen("texture_diffuse.png", False)
    if color:
        nt.links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
    rug = imagen("texture_roughness.png", True)
    if rug:
        nt.links.new(rug.outputs["Color"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = 0.0

    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = normal
    n.image.colorspace_settings.name = "Non-Color"
    mapa = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(n.outputs["Color"], mapa.inputs["Color"])
    nt.links.new(mapa.outputs["Normal"], bsdf.inputs["Normal"])

    liviana.data.materials.clear()
    liviana.data.materials.append(mat)
    return [x for x in (color, rug) if x]


def exportar(liviana, destino, nombre):
    bpy.ops.object.select_all(action="DESELECT")
    liviana.select_set(True)
    bpy.context.view_layer.objects.active = liviana
    ruta = os.path.join(destino, nombre + "-liviano.fbx")
    bpy.ops.export_scene.fbx(
        filepath=ruta,
        use_selection=True,
        # Mixamo y AccuRig esperan centímetros y Z arriba, como sale de Rodin.
        global_scale=1.0,
        apply_unit_scale=True,
        bake_space_transform=False,
        object_types={"MESH"},
        use_mesh_modifiers=True,
        mesh_smooth_type="FACE",
        # Autocontenido: las texturas viajan adentro del .fbx. Con COPY a secas
        # quedan referenciadas por ruta absoluta de esta máquina y el archivo se
        # abre gris en cualquier otra.
        path_mode="COPY",
        embed_textures=True,
    )
    return ruta


def main():
    conf = argumentos()
    densa_ruta = conf["densa"]
    if not os.path.exists(densa_ruta):
        raise SystemExit("no existe " + densa_ruta)
    nombre = os.path.splitext(os.path.basename(densa_ruta))[0].replace("-denso", "")
    os.makedirs(conf["salida"], exist_ok=True)

    arranque = time.time()
    limpiar()
    densa = importar(densa_ruta)
    tris_densa = contar(densa)
    print("densa    " + format(tris_densa, ",d").replace(",", ".") + " triángulos")

    liviana = decimar(densa, conf["tris"])
    tris_liviana = contar(liviana)
    liviana.data.calc_loop_triangles()
    zs = [(liviana.matrix_world @ v.co).z for v in liviana.data.vertices]
    corte = max(zs) - (max(zs) - min(zs)) * 0.13
    en_cabeza = sum(1 for t in liviana.data.loop_triangles
                    if (liviana.matrix_world @ t.center).z >= corte)
    ps_liv = [liviana.matrix_world @ v.co for v in liviana.data.vertices]
    puntas = puntas_de_las_manos(ps_liv)
    en_manos = sum(1 for t in liviana.data.loop_triangles
                   if min((liviana.matrix_world @ t.center - m).length for m in puntas) <= MANO_HASTA)
    print("liviana  " + format(tris_liviana, ",d").replace(",", ".") + " triángulos")
    print("  de esos, " + format(en_cabeza, ",d").replace(",", ".") +
          " en la cabeza (" + str(round(en_cabeza / tris_liviana * 100, 1)) + "%)")
    print("           " + format(en_manos, ",d").replace(",", ".") +
          " en las dos manos (" + str(round(en_manos / tris_liviana * 100, 1)) + "%)")

    if tris_densa < tris_liviana * 3:
        print(
            "! la densa tiene menos del triple que la liviana: hay poco detalle\n"
            "  que trasladar. En Rodin conviene confirmar en Triangular alto."
        )

    img = material_de_horneado(liviana, conf["px"])
    hornear(densa, liviana, EXTRUSION)

    normal = os.path.join(conf["salida"], nombre + "-normal.png")
    img.filepath_raw = normal
    img.file_format = "PNG"
    img.save()

    # El material de trabajo ya cumplió: ahora va el de verdad, para que el
    # archivo se abra texturizado en AccuRig, Mixamo o donde sea.
    puestos = material_final(liviana, img, os.path.dirname(os.path.abspath(densa_ruta)))
    print("mapas en el material: normal" + ("".join(", " + n.image.name for n in puestos)))

    fbx = exportar(liviana, conf["salida"], nombre)

    print("")
    print("  " + os.path.relpath(fbx, RAIZ))
    print("  " + os.path.relpath(normal, RAIZ) + "  " + str(conf["px"]) + "px")
    print("  en " + str(round(time.time() - arranque, 1)) + " s")
    print("")
    print("Lo que sigue: riggear el .fbx liviano y publicar el normal junto al albedo.")


main()
