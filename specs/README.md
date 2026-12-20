# Cómo funciona este sistema de specs

Trabajamos con **desarrollo guiado por especificación**. La idea es simple: antes
de escribir código se escribe qué tiene que pasar, y el código sale de ahí.

No es burocracia. Es que somos cuatro personas trabajando con asistentes de IA
distintos, y sin un lugar donde esté escrito el destino, cada uno reconstruye el
plan de memoria y termina yendo para otro lado.

---

## Las reglas

**La spec manda.** Si el código y la spec no coinciden, el que está mal es el
código — salvo que hayamos aprendido algo nuevo, y entonces se actualiza la spec.

**La spec se actualiza en el mismo commit que el código.** Nunca después. Una
spec desactualizada hace más daño que no tener ninguna, porque la gente confía
en ella.

**Los números van medidos, no estimados.** Cuando una spec dice "63.914
triángulos", ese número salió de correr una herramienta. Si no lo medimos, se
escribe "sin medir" y listo. Nadie toma decisiones sobre datos inventados.

**Lo que no funcionó también se escribe.** Media spec de rendimiento son cosas
que probamos y salieron mal. Eso ahorra días.

**Las decisiones llevan su porqué.** "Cámara fija" no sirve de nada; "la cámara
la mueve el sitio y no el scroll, porque el scroll tiene que servir para que el
contenido sea responsive" sí.

---

## Qué hay acá

| archivo | qué define |
|---|---|
| [`vision.md`](vision.md) | el producto, las decisiones tomadas y las abiertas |
| [`rendimiento.md`](rendimiento.md) | presupuestos, mediciones reales y trampas |
| [`imagen.md`](imagen.md) | el look de la pasada final, cómo se mide la imagen y sus perillas |
| [`vida.md`](vida.md) | lo que se mueve en el estudio, cuánto y cómo se mide |
| [`inspeccion.md`](inspeccion.md) | mirar un objeto de cerca: el vuelo, la ficha y lo que cuesta |
| [`pool.md`](pool.md) | el pool que se juega tocando la mesa: física, reglas, la compu |
| [`ruta.md`](ruta.md) | RUTA 12, el juego de Nilo: la carrera, los mandos, la entrada desde Gamer |
| [`escena.md`](escena.md) | el estudio, la cámara, la luz, dónde va cada uno |
| [`personajes.md`](personajes.md) | de la foto al personaje animado en la web |
| [`contenido.md`](contenido.md) | qué dice el sitio y en qué orden |
| [`camaras.md`](camaras.md) | los lugares del estudio, cómo se mueve la cámara y el menú |

---

## Cómo agregar una spec

Un archivo por área, en español, con esta forma:

```markdown
# Título

## Qué queremos
El objetivo, en prosa. Sin jerga.

## Decidido
Lo que ya está resuelto, con el porqué de cada cosa.

## Abierto
Lo que falta decidir, y qué hace falta para decidirlo.

## Medido
Números reales, con la fecha en que se midieron.

## Trampas
Lo que probamos y no funcionó, para que nadie lo repita.
```

Si una decisión cambia, no borres la anterior: dejala tachada con el motivo. El
historial de por qué cambiamos de idea vale tanto como la decisión actual.
