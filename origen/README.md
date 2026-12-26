# Fuentes que no se publican

Lo que entra al pipeline pero **no va al sitio**. `public/` se copia entero al
build, así que un archivo fuente ahí dentro se le baja a cada visitante sin que
nadie lo use.

## `landing/`

Las fotos retiradas del portfolio y del equipo se guardan fuera de `public/`
para que no se copien al sitio. La demo de cada proyecto reemplazó la foto
de la mano y el timelapse quedó como única vista del cowork.

## `texturas/`

Los PNG de las texturas PS1 del estudio: son la fuente, y `texturas.py` sólo
pinta las que faltan. Ver [`specs/escena.md`](../specs/escena.md#las-texturas-son-ps1).
`posters.png` la arma `scripts/posters.mjs`.

## Lo que había acá y ya no está

`modelos/` (los FBX de Rodin, Meshy y Mixamo y los muebles comprados) y
`posters/` (los originales de los cinco pósters de artistas) **no se pueden
redistribuir**: no están en este repo ni en su historial. `posters.mjs`,
`posters-sueltos.mjs` y los scripts de Mixamo los siguen nombrando.

Las `texturas/` de los personajes, `accurig/`, `modelos/<quien>-v2/` y `modelos/poses/` eran material
de los personajes. **Se sacaron los cuatro el 2026-09-21** para rehacer el
recorrido desde las fotos; el porqué está en
[`specs/personajes.md`](../specs/personajes.md).

Las carpetas que va a volver a crear el recorrido nuevo —`rodin/`, `horneado/`,
`laminas/` y `accurig/`— siguen listadas en `.gitignore`, así que cuando
aparezcan no se versionan solas.
