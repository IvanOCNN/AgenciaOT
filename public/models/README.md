# Modelos

Lo que el sitio baja en tiempo de ejecución. El detalle de cada pipeline está
en las specs; acá sólo dónde va cada cosa.

| carpeta | qué es | spec |
|---|---|---|
| `escena/cuarto.<hash>.glb` | el estudio con la luz horneada; el nombre lo pone `publicar-cuarto.mjs` y lo lee `src/scene/cuarto-publicado.json` | [escena](../../specs/escena.md) |
| `escena/cuarto-contorno.glb` | las líneas de la carga | [escena](../../specs/escena.md) |
| `<nombre>-ps1/` | los cuatro, hechos en Blender; se rehacen en la misma ruta | [personajes](../../specs/personajes.md) |
| `<nombre>-v3/`, `fabricio-v2/` | los cuerpos de antes, sólo con `?gente=v3`; un modelo rehecho va a la ruta siguiente | [personajes](../../specs/personajes.md) |
| `poses/<nombre>/` | las poses de cada uno (`pose-*.glb`) | [personajes](../../specs/personajes.md) |
| `objetos/` | lo que se inspecciona de cerca, cada uno con su `.json` de caja y lugar, y lo que llevan en la mano (`prop-*.glb`) | [inspeccion](../../specs/inspeccion.md) |
| `gato-ps1/` | el gato, su textura y sus clips | [gato](../../specs/gato.md) |

Los `*-textura.webp` son la fuente de los `.ktx2`: el sitio baja el `.ktx2`.
La caché de cada carpeta está en [`deploy.md`](../../specs/deploy.md).
