# RUTA 12: el juego de Nilo

> Estado: hecho el 2026-12-20. Lo pidió Fabri para que el rincón Gamer sea más
> interactivo: lo que juega Nilo en su PC se puede jugar.

## Qué es

La PC gamer del estudio muestra RUTA 12 (`src/scene/pantallas/juego.ts`):
carreras de noche y con lluvia por la ruta que une Corrientes y Misiones, en
seudo 3D, con la ciudad al fondo. Es diseño propio y no imita a ningún juego. Acá se juega de verdad,
con la misma ruta, el mismo cielo, el mismo auto rojo y el mismo tablero, en
Taragüí.

## Cómo se entra y se sale

- **Tocar el monitor de Nilo** (en cualquier lugar desde donde se vea) muestra
  "Jugar a RUTA 12" donde se tocó, como el pool, y fuera de Gamer también "Ir a
  Gamer" (`specs/camaras.md`). La caja invisible está en
  `MONITOR_GAMER` (`abierto.ts`), sacada de `armar-cuarto.py` y
  `setup_gamer.py`: si el setup se mueve en Blender, hay que moverla acá.
- **Parado en Gamer**, el mismo botón queda fijo abajo a la izquierda: es la
  señal de que ahí se juega, y el juego se baja apenas se llega.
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
- **El auto**: acelera hacia 58 tramos/s (232 km/h en el tablero), frena, y la
  curva lo empuja para afuera según la velocidad al cuadrado. En la curva más
  cerrada, a fondo, ni doblando todo se la sostiene: hay que levantar. En el pasto
  el tope es 22, y el alambrado está en x = ±2.
- **Siete rivales**, cada uno con su velocidad (51 a 57) y un poco más lentos
  en las curvas. Si el auto propio les tapa el carril, se abren para el otro lado.
- **Choques**: darle de atrás a un rival deja el auto pegado detrás y al 80% de
  su velocidad, y los dos se abren un poco.
- **Largada** con semáforo de tres segundos; se sale último de ocho. Tres
  vueltas. El puesto es uno más que los que van adelante, y se congela al cruzar
  la meta.
- Paso de hasta 1/120 s para la física y el volante, y `avanzar` no acepta
  más de 0,1 s por llamada. La curva se interpola entre tramos, también al
  dibujar, para evitar saltos al pasar de un tramo al siguiente.

Un piloto que compensa la curva (`piloto`) termina primero en unos 72 s. Una persona
con teclado, que dobla a todo o nada, pierde en las curvas y en los choques.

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
acercarse al horizonte. El asfalto mojado tiene huellas y líneas de borde.
Los rivales son el mismo auto de la pantalla, recoloreado y a escala, con
reducción filtrada cuando están lejos y una aparición gradual en el horizonte.
La ciudad depende del recorrido, y las gotas tienen trayectoria continua.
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
| `src/juegos/ruta/JuegoRuta.tsx` | el diálogo, perezoso |
| `src/juegos/ruta/ZonaRuta.tsx`, `OfertaRuta.tsx`, `abierto.ts` | la entrada desde el estudio |
| `src/juegos/Oferta.tsx`, `tapada.ts` | lo que comparte con el pool |
| `scripts/ver-ruta.mjs` | las capturas y los cuadros jugando |

## Medido

Mediciones de la versión inicial. La revisión de fluidez y detalle queda sin
medir en pantalla.

- Chunk perezoso de 18,7 kB (7,5 kB comprimido).
- El estudio sigue a 60,1 fps, con 32 llamadas por cuadro (`medir-fps.mjs` contra
  `servir-con-csp.mjs`, GTX 1050 Ti, 1600 × 900).
- Jugando: 60 fps y ningún error en consola con la CSP de `vercel.json`.

## Pendiente

- Que Fabri lo juegue y diga si es fácil o difícil: lo ajustan `BASES` (las
  velocidades de los rivales) y `CENTRIFUGA`.
