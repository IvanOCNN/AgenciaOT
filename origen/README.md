# Fuentes que no se publican

Lo que entra al pipeline pero **no va al sitio**. `public/` se copia entero al
build, así que un archivo fuente ahí dentro se le baja a cada visitante sin que
nadie lo use.

## `landing/`

Las fotos retiradas del portfolio y del equipo se guardan fuera de `public/`
para que no se copien al sitio. La demo de cada proyecto reemplazó la foto
de la mano y el timelapse quedó como única vista del cowork.

## `modelos/`

Los originales de los muebles, antes de adelgazarlos con
`scripts/adelgazar-objeto.mjs`. Se guardan porque el adelgazado no es
reversible: sin ellos no se puede volver a correr con otros números.

## `texturas/`

Los PNG de las texturas PS1 del estudio: son la fuente, y `texturas.py` sólo
pinta las que faltan. Ver [`specs/escena.md`](../specs/escena.md#las-texturas-son-ps1).
`posters.png` la arma `scripts/posters.mjs`.

## `posters/`

Las cuatro imágenes de artistas que mandó Fabri el 2026-12-18 para colgar:
The Beatles, Michael Jackson, Nirvana y Justin Bieber. **Son de terceros**, lo
único del estudio que no es propio. `scripts/posters.mjs` las recorta y las
pasa a la lámina.

## Lo que había acá y ya no está

Las `texturas/` de los personajes, `accurig/`, `modelos/<quien>-v2/` y `modelos/poses/` eran material
de los personajes. **Se sacaron los cuatro el 2026-09-21** para rehacer el
recorrido desde las fotos; el porqué está en
[`specs/personajes.md`](../specs/personajes.md).

Las carpetas que va a volver a crear el recorrido nuevo —`rodin/`, `horneado/`,
`laminas/` y `accurig/`— siguen listadas en `.gitignore`, así que cuando
aparezcan no se versionan solas.
