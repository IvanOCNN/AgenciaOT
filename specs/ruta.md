# RUTA 12: el juego de Nilo

> Estado: hecho el 2026-12-20. Lo pidió Fabri para que el rincón Gamer sea más
> interactivo: lo que juega Nilo en su PC se puede jugar.

## Qué es

La PC gamer del estudio muestra RUTA 12 (`src/scene/pantallas/juego.ts`):
carreras de noche y con lluvia por la ruta que une Corrientes y Misiones, en
seudo 3D, con la ciudad al fondo. Es diseño propio y no imita a ningún juego. Acá se juega de verdad,
con la misma ruta, el mismo cielo, el mismo auto rojo y el mismo tablero, en
Taragüí.

La oferta, el menú, los mandos, los avisos del tablero, los resultados y los
anuncios para lectores de pantalla siguen el idioma de la página (español,
inglés o portugués de Brasil). El nombre RUTA 12 y los mejores tiempos se
comparten entre idiomas. En los menús, Salir queda arriba de la pantalla
para que el título no se superponga con el botón en el celular vertical.

## Cómo se entra y se sale

- Sólo en Gamer se puede jugar. Tocar el monitor mueve el botón
  «Jugar a RUTA 12» al punto del toque. La caja invisible está en
  `MONITOR_GAMER` (`abierto.ts`), sacada de `armar-cuarto.py` y
  `setup_gamer.py`: si el setup se mueve en Blender, hay que moverla acá.
- **Parado en Gamer**, el mismo botón queda fijo abajo a la izquierda: es la
  señal de que ahí se juega, y el juego se baja apenas se llega.
- El botón usa el mismo fondo negro al 65 % que el pool y tiene foco visible.
- Se sale con Esc o con "Salir". La carrera queda **en pausa** donde estaba y al
  volver se sigue o se larga de nuevo. El foco vuelve como en el pool
  ([`pool.md`](pool.md)): al botón que lo abrió o al de la oferta.
- Mientras se juega, la escena 3D no dibuja (`frameloop="never"`).
- `?ruta=no` apaga la entrada.

## La carrera

`carrera.ts`, sin React ni DOM. Las distancias van en *tramos* y lo lateral en
medios anchos de asfalto (x = ±1 es el borde).

- **La ruta**: trece tramos de largo y curva (1350 en total). Cada curva entra y
  sale en 30 tramos con una curva suave, así el volante no salta. Empieza y
  termina derecha, en la meta (un damero).
- **El auto**: acelera hacia 58 tramos/s (232 km/h), con más empuje a baja
  velocidad. La dirección tiene inercia lateral corta y más autoridad a
  velocidades medias; en el pasto pierde agarre y velocidad (tope de 22).
  La curva lo empuja hacia afuera según la velocidad al cuadrado.
  En las curvas cerradas conviene frenar antes y acelerar a la salida.
- **Siete rivales**, con distinta velocidad (51 a 57), que anticipan las curvas,
  buscan un carril libre para pasar y levantan si quedan bloqueados. El tráfico
  se vuelve a encontrar al sacar una vuelta. Todos deciden sobre el mismo
  estado del tráfico. Después se resuelven los alcances, también en cadena,
  con un mínimo de 1,5 tramos para los rivales que comparten carril.
- **Choques**: de atrás se pierde velocidad y se mantiene la separación
  longitudinal; de costado se pierde velocidad y se separan lateralmente. El
  alambrado frena el auto y produce un sacudón.
- **Largada** con semáforo de tres segundos; se sale último de ocho. Tres
  vueltas. El puesto es uno más que los que van adelante, y se congela al cruzar
  la meta.
- Paso de hasta 1/120 s para la física y el volante, y `avanzar` no acepta
  más de 0,1 s por llamada. La curva se interpola entre tramos, también al
  dibujar, para evitar saltos al pasar de un tramo al siguiente.

El piloto de muestra anticipa el frenado y compensa la curva. El tiempo y la
dificultad para una persona quedan por probar jugando.

## Los mandos

- **Teclado**: ← → (o A D) doblan, ↑ (W) acelera, ↓ (S) frena, P pausa, Enter
  larga o sigue. Con teclas el volante va de a poco (`VOLANTE` en `partida.ts`),
  si no el auto salta de lado.
- **Dedo**: botones ◀ ▶ abajo a la izquierda y FRENO abajo a la derecha; acelera
  solo. Aparecen con un puntero grueso o con el primer toque, y entonces la
  velocidad sube debajo del cronómetro para que FRENO no la tape.
- Cada tecla o dedo es una *fuente* (`apretar` / `soltar` en `partida.ts`): un mando
  sigue mientras quede algo apretado. Al perder el foco o al cerrar se suelta todo.

## El dibujo

`dibujo.ts`: un renglón de pasto, banquina y asfalto por fila del búfer, como la
pantalla del estudio, pero con la curva de verdad: el corrimiento a cada
profundidad es la doble suma de la curva que viene (`prepararCurvas`). La ruta
y los autos comparten la proyección al centro de cada fila. Las franjas se
promedian sobre la distancia que abarca cada fila para que no titilen al
acercarse al horizonte. El asfalto mojado tiene huellas, líneas de borde y un haz
de luz en bandas. La banquina tiene postes reflectantes, árboles, faroles y
señales de curva, ubicados en la pista y proyectados junto con los autos.
Los autos tienen sprites propios de pixel art, con carrocería en tres tonos,
vidrios, ruedas, luces de freno y tres siluetas. El propio se inclina con la
dirección, la cámara cede un poco al volante y las ruedas levantan agua.
Las luces se reflejan en el asfalto.
Los sprites se reducen con filtrado a distancia y aparecen gradualmente en el
horizonte. La ciudad tiene edificios en dos planos y siluetas del monte.
Su desplazamiento depende del recorrido y las gotas tienen trayectoria continua.
El tablero muestra una barra de velocidad y advierte del pasto y de las curvas
cerradas que vienen.
El reloj de los efectos avanza junto a la carrera y se congela en pausa.
El búfer apunta a 210 de alto y se estira por un entero de píxeles
(`vista.ts`). El cuadro va siempre apaisado: en un celular parado queda en el medio, con
los botones abajo. La geometría de cada tamaño y los sprites de los autos se
guardan para reutilizarlos al dibujar.

Detrás del menú corre una carrera de muestra que maneja el piloto: se ve como
la pantalla de Nilo.

## El sonido

`sonido.ts`, sintetizado: un serrucho grave que sube con la velocidad, tres pitidos
de semáforo, el golpe del choque y los de vuelta y llegada. Respeta el silencio del
sitio.

## Archivos

| archivo | qué |
|---|---|
| `src/juegos/ruta/carrera.ts` | la carrera, pura |
| `src/juegos/ruta/partida.ts` | menú, pausa, fin, mandos y mejor tiempo (en `localStorage`) |
| `src/juegos/ruta/dibujo.ts`, `proyeccion.ts`, `vista.ts` | el lienzo y las cuentas de perspectiva |
| `src/juegos/ruta/autos.ts`, `banquina.ts` | los sprites, el agua y los objetos de banquina |
| `src/juegos/ruta/JuegoRuta.tsx` | el diálogo, perezoso |
| `src/juegos/ruta/ZonaRuta.tsx`, `OfertaRuta.tsx`, `abierto.ts` | la entrada desde el estudio |
| `src/juegos/Oferta.tsx`, `tapada.ts` | lo que comparte con el pool |
| `scripts/ver-ruta.mjs` | las capturas y los cuadros jugando |

## Medido

Mediciones de la versión inicial. La revisión de conducción y pixel art queda sin
medir en pantalla.

- Chunk perezoso de 18,7 kB (7,5 kB comprimido).
- El estudio sigue a 60,1 fps, con 32 llamadas por cuadro (`medir-fps.mjs` contra
  `servir-con-csp.mjs`, GTX 1050 Ti, 1600 × 900).
- Jugando: 60 fps y ningún error en consola con la CSP de `vercel.json`.

## Pendiente

- Que Fabri lo juegue y diga si es fácil o difícil: lo ajustan `BASES` (las
  velocidades de los rivales) y `CENTRIFUGA`.
