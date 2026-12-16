# OT Web

La landing y el portfolio de **OT Web**, estudio de software de Chaco y
Corrientes, Argentina.

No es un sitio común. La portada es una escena 3D: **una cabaña A-frame de
noche, con nieve afuera y los cuatro integrantes adentro trabajando**. Al bajar,
el contenido del sitio en HTML normal.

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
números —distancia, altura y giro— que hay que pegar en `src/scene/lugares.ts`
para dejar ese lugar donde lo pusiste. Es la forma de afinar un encuadre: a ojo,
mirando, no estimando coordenadas.

Con `?debug` en vez de `?ajustar` se ven las medidas reales de la escena sin
tocar la cámara: dónde está el piso y el techo, el rango del espacio, y dónde
quedó cada mueble.

```bash
pnpm run build        # tsc -b && vite build
pnpm run lint
pnpm exec tsc -b --noEmit
```

---

## Cómo está armado el proyecto

Trabajamos con **desarrollo guiado por especificación**: antes de escribir
código se escribe qué tiene que pasar. Somos cuatro personas usando asistentes
de IA distintos, y sin un lugar donde esté escrito el destino cada uno
reconstruye el plan de memoria y termina yendo para otro lado.

**Si venís a programar acá, empezá por [`AGENTS.md`](AGENTS.md).** Y si sos un
agente de IA, ese archivo es obligatorio: tiene las reglas, los comandos y —
sobre todo — la lista de cosas que ya probamos y no funcionaron.

Las especificaciones viven en [`specs/`](specs/):

| spec | de qué trata |
|---|---|
| [`vision.md`](specs/vision.md) | a dónde vamos, qué se decidió y por qué |
| [`rendimiento.md`](specs/rendimiento.md) | presupuestos medidos y trampas conocidas |
| [`escena.md`](specs/escena.md) | la cabaña, la cámara, la luz |
| [`personajes.md`](specs/personajes.md) | de la foto al personaje animado |
| [`contenido.md`](specs/contenido.md) | qué dice el sitio y en qué orden |

La regla: **si cambiás algo que una spec define, actualizá la spec en el mismo
commit.** Una spec que miente hace más daño que no tener ninguna.

---

## Stack

| | |
|---|---|
| Base | Vite 8 · React 19 · TypeScript 6 (strict) |
| 3D | three.js · react-three-fiber · drei |
| Estilos | Tailwind CSS v4, configurado en `src/index.css` |
| Paquetes | **pnpm**, siempre |

Cinco dependencias de producción, a propósito. Antes eran once: se sacaron
`clsx`, `framer-motion`, `gsap`, `lenis`, `lucide-react` y `tailwind-merge`
cuando dejaron de usarse.

---

## Estructura

```
AGENTS.md            reglas para quien programe acá, humano o IA
specs/               las especificaciones

src/
  App.tsx            monta la escena
  scene/             todo lo 3D
    CabinScene.tsx   canvas, luz, cámara, encuadre
    Cabin.tsx        carga el .glb y lo limpia
    CharacterModel.tsx
    ModelBoundary.tsx
    audio/sfx.ts
  data/              contenido, sin lógica de presentación
    team.ts  projects.ts  caseStudies.ts  services.ts  stack.ts

public/models/
  escena/cabana.glb  el espacio
  objetos/           los muebles y cosas que agregamos
  poses/             clips de Mixamo, compartidos por los integrantes
```

---

## Estado

**Andando:** la cabaña carga y se ve, con la luz horneada, la planta baja y el
altillo amueblados, la entrada dibujada en líneas y los cuatro v2 en sus
puestos.

**En curso:** los personajes nuevos. Mientras tanto están los v2, que volvieron
el 2026-11-11.

El detalle de cada cosa está en las specs, y la cola de trabajo en
[`specs/pendientes.md`](specs/pendientes.md).

---

## Un par de números

Para que se entienda qué estamos cuidando:

| | |
|---|---|
| La cabaña entera | 63.914 triángulos |
| Un personaje (los v2) | unos 32.000 triángulos |
| Memoria de video en texturas | 21,1 MB con la gente, tras bajarla de 151 |

Y una lección que costó tiempo: **bajar polígonos no arregla el framerate**.
Pasamos un personaje de 250.000 a 63.000 triángulos y los FPS subieron de 17,3 a
19,1. El costo real estaba en `ContactShadows`, que redibujaba la escena entera
en cada cuadro. Está todo en [`specs/rendimiento.md`](specs/rendimiento.md).
