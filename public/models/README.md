# Modelos del equipo

Una carpeta por integrante, con la malla, las animaciones y la textura.

    fabricio/
      fabricio-base.fbx          malla + esqueleto (se baja "With Skin")
      fabricio-idle.fbx          reposo
      fabricio-walk.fbx          caminata
      fabricio-run.fbx           carrera (Shift)
      fabricio-jump.fbx          salto (Espacio)
      fabricio-seleccionado.fbx  al confirmar en el selector
      fabricio-cambio.fbx        al tocar "Cambiar personaje"
      fabricio-textura.webp      color

## Convención

- El **sufijo del nombre** es lo que el juego usa para identificar cada clip:
  `-walk` es la caminata, `-jump` el salto, y así. Está mapeado en
  `CLIP_ALIASES`, dentro de `src/game/CharacterModel.tsx`.
- La **base** se baja *With Skin* (trae la malla). Todas las demás van
  *Without Skin*: solo la animación, unos 250 KB cada una. Bajarlas con skin
  repite la malla entera y multiplica el peso al pedo.
- La **textura** se aplica aparte porque los FBX de Mixamo vienen sin ella.
  Se genera desde el GLB de Rodin con:

      pnpm dlx sharp-cli --input textura.png --output nombre-textura.webp resize 2048 2048 --quality 92

Los GLB originales de Rodin no viven acá: son de 15 a 45 MB y no se usan en
tiempo de ejecución. Están fuera del repo, en `Downloads/mixamo/originales/`.

Mientras un integrante no tenga sus archivos, se deja `modelPath: ''` y
`modelPending: true`: el juego le dibuja una silueta con un signo de pregunta.

## Animaciones que quedaron sin conectar

El pack de Fabricio trae además strafes (caminar de costado) y giros de 90°.
No están declarados en `team.ts` porque el personaje siempre rota hacia donde
se mueve, así que nunca se dispararían. Quedan en la carpeta por si más
adelante cambiamos el esquema de movimiento.

## Sin modelos de terceros

Desde el 2026-12-15 no hay ninguno: los muebles del estudio son propios y se
arman en Blender (`scripts/propios/`), y con la cabaña de `?cabana` se fueron
los que había comprado, sus créditos del pie y esta tabla. Lo que queda en
`objetos/` es `espresso-ot.glb`, la espresso de la inspección, que también es
propia (`scripts/propios/cafe/`).
