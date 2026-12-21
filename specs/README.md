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
| [`escena.md`](escena.md) | el estudio, la cámara, la luz, dónde va cada uno; los scripts de Blender en orden |
| [`imagen.md`](imagen.md) | el look de la pasada final, cómo se mide la imagen y sus perillas |
| [`camaras.md`](camaras.md) | los lugares del estudio, cómo se mueve la cámara, el menú y las zonas tocables |
| [`vida.md`](vida.md) | lo que se mueve en el estudio, cuánto y cómo se mide |
| [`personajes.md`](personajes.md) | los cuatro: los PS1 de Blender, las poses y el camino de antes |
| [`gato.md`](gato.md) | el gato: el modelo, sus clips, su recorrido y que no atraviese nada |
| [`inspeccion.md`](inspeccion.md) | mirar un objeto de cerca: el vuelo, la ficha, el estante y lo que cuesta |
| [`pool.md`](pool.md) | el pool que se juega tocando la mesa: física, reglas, la compu |
| [`ruta.md`](ruta.md) | RUTA 12, el juego de Nilo: la carrera, los mandos, la entrada desde Gamer |
| [`contenido.md`](contenido.md) | qué dice el sitio y en qué orden; el sitio sin JavaScript |
| [`capturas-de-proyectos.md`](capturas-de-proyectos.md) | las fotos de los proyectos: dónde van y cómo anonimizarlas |
| [`deploy.md`](deploy.md) | dónde se publica y por qué cada header |
| [`pendientes.md`](pendientes.md) | la cola de trabajo, en orden |

Las reglas del repo, la estructura de `src/`, los comandos, los parámetros de
URL y lo que ya se probó y no funcionó están en [`AGENTS.md`](../AGENTS.md):
empezá por ahí. Los scripts, por propósito, en
[`scripts/README.md`](../scripts/README.md).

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
