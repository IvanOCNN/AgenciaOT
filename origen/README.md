# Fuentes que no se publican

Lo que entra al pipeline pero **no va al sitio**. `public/` se copia entero al
build, así que un archivo fuente ahí dentro se le baja a cada visitante sin que
nadie lo use.

## `modelos/`

Los originales de los muebles, antes de adelgazarlos con
`scripts/adelgazar-objeto.mjs`. Se guardan porque el adelgazado no es
reversible: sin ellos no se puede volver a correr con otros números.

## Lo que había acá y ya no está

`texturas/`, `accurig/`, `modelos/<quien>-v2/` y `modelos/poses/` eran material
de los personajes. **Se sacaron los cuatro el 2026-09-21** para rehacer el
recorrido desde las fotos; el porqué está en
[`specs/personajes.md`](../specs/personajes.md).

Las carpetas que va a volver a crear el recorrido nuevo —`rodin/`, `horneado/`,
`laminas/` y `accurig/`— siguen listadas en `.gitignore`, así que cuando
aparezcan no se versionan solas.
