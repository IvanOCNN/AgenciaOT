# Agencia OT

La landing y el portfolio de **OT Web**, estudio de software de Chaco y
Corrientes, Argentina.

No es un sitio común. La portada es una escena 3D: **nuestro estudio de
noche, con la ciudad y la lluvia afuera y los cuatro integrantes adentro
trabajando**, en look PS1 y horneado en Blender. Anda un gato, hay objetos que
se miran de cerca y dos juegos: el pool, tocando la mesa, y RUTA 12, tocando el
monitor de la PC gamer. Al bajar, el contenido del sitio en HTML normal; sin
JavaScript, una versión en texto.

---

## Empezar

```bash
pnpm install
pnpm run dev          # http://localhost:5173
```

Para trabajar la escena:

```
http://localhost:5173/?ajustar
```

Ese parámetro da control de cámara con el mouse y muestra en vivo los tres
números —distancia, altura y giro— que hay que pegar en `lugaresCuarto`, en
`src/scene/estudio.ts`, para dejar ese lugar donde lo pusiste. Es la forma de
afinar un encuadre: a ojo, mirando, no estimando coordenadas.

Con `?debug` en vez de `?ajustar` se ven las medidas reales de la escena sin
tocar la cámara: dónde está el piso y el techo, el rango del espacio, y dónde
quedó cada mueble. El resto de los parámetros de URL está en
[`AGENTS.md`](AGENTS.md#comandos).

```bash
pnpm run build        # tsc -b && vite build
pnpm run lint
pnpm run test
pnpm exec tsc -b --noEmit
```

---

## Cómo está armado el proyecto

Trabajamos con **desarrollo guiado por especificación**: antes de escribir
código se escribe qué tiene que pasar. Somos cuatro personas usando asistentes
de IA distintos, y sin un lugar donde esté escrito el destino cada uno
reconstruye el plan de memoria y termina yendo para otro lado.

**Si venís a programar acá, empezá por [`AGENTS.md`](AGENTS.md).** Y si sos un
agente de IA, ese archivo es obligatorio: tiene las reglas, los comandos, la
estructura, los parámetros de URL y —sobre todo— la lista de cosas que ya
probamos y no funcionaron.

Las especificaciones viven en [`specs/`](specs/); la tabla completa está en
[`specs/README.md`](specs/README.md). Los scripts de Blender, publicación y
medición tienen su índice en [`scripts/README.md`](scripts/README.md).

La regla: **si cambiás algo que una spec define, actualizá la spec en el mismo
commit.** Una spec que miente hace más daño que no tener ninguna.

---

## Stack

| | |
|---|---|
| Base | Vite 8 · React 19 · TypeScript 6 (strict) |
| 3D | three.js · react-three-fiber · drei |
| Estilos | Tailwind CSS v4, configurado en `src/index.css` |
| Assets | Blender 5.3 · gltf-transform · KTX2 |
| Pruebas | Vitest · Playwright para ver y medir la escena |
| Paquetes | **pnpm**, siempre |
| Deploy | Vercel: ver [`specs/deploy.md`](specs/deploy.md) |

Cinco dependencias de producción, a propósito: `react`, `react-dom`, `three`,
`@react-three/fiber` y `@react-three/drei`. Antes eran once: se sacaron `clsx`,
`framer-motion`, `gsap`, `lenis`, `lucide-react` y `tailwind-merge` cuando
dejaron de usarse.

---

## Estructura

```
AGENTS.md            reglas para quien programe acá, humano o IA; la estructura en detalle
specs/               las especificaciones
scripts/             Blender, publicación, verificación y medición (scripts/README.md)
origen/              las fuentes que no se publican (origen/README.md)

src/
  App.tsx            monta el sitio
  sitio/             el HTML: barra, secciones, carrusel, el sitio sin JS
  scene/             todo lo 3D: el estudio, la cámara, la luz, la gente, el gato
  juegos/            el pool y RUTA 12, que se cargan perezosos
  data/              contenido, sin lógica de presentación
    team.ts  projects.ts  caseStudies.ts  services.ts  objetos.ts

public/models/
  escena/            el estudio, con la luz horneada adentro (cuarto.<hash>.glb)
  objetos/           lo que se mira de cerca y lo que la gente lleva en la mano
  poses/             las poses compartidas y los clips propios
  <nombre>-ps1/      los cuatro, PS1
  gato-ps1/          el gato
```

---

## Estado

**Andando:** el estudio en PS1, con la luz horneada, la entrada dibujada en
líneas, la vida de afuera y de adentro, los cuatro en sus puestos, el gato, la
inspección con su estante, las zonas tocables, el pool y RUTA 12.

El detalle de cada cosa está en las specs, y la cola de trabajo en
[`specs/pendientes.md`](specs/pendientes.md).

---

## Un par de números

Para que se entienda qué estamos cuidando. Las cifras al día, con su fecha, en
[`specs/rendimiento.md`](specs/rendimiento.md).

| | |
|---|---|
| Memoria de video, texturas y búferes | tope de 32 MB (`medir-vram.mjs`) |
| El estudio publicado | unos 5,3 MB |

Y una lección que costó tiempo: **bajar polígonos no arregla el framerate**.
Pasamos un personaje de 250.000 a 63.000 triángulos y los FPS subieron de 17,3 a
19,1. El costo real estaba en `ContactShadows`, que redibujaba la escena entera
en cada cuadro. Está todo en [`specs/rendimiento.md`](specs/rendimiento.md).

---

## Licencia

Todos los derechos reservados: se puede leer el código, no reutilizarlo. Ver
[`LICENSE`](LICENSE).

Helvena, la tipografía de los títulos, es de Envato y su licencia no deja
repartir el archivo: no está en este repo. Sin ella los títulos salen en
Helvetica o Arial.
