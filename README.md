<div align="center">

# Agencia OT

**El sitio de OT Web, un estudio de software argentino.<br>La portada es nuestro estudio, en 3D, y se puede recorrer.**

[**agenciaot.com**](https://agenciaot.com) · [Español](https://agenciaot.com/?idioma=es) · [English](https://agenciaot.com/?idioma=en) · [Português](https://agenciaot.com/?idioma=pt)

[![CI](https://github.com/IvanOCNN/AgenciaOT/actions/workflows/ci.yml/badge.svg)](https://github.com/IvanOCNN/AgenciaOT/actions/workflows/ci.yml)

<a href="https://agenciaot.com"><img src="docs/portada.webp" alt="El estudio de noche: ventanales con lluvia, la mesa de trabajo, el sillón, el pool y un gato en el medio" width="100%"></a>

</div>

Es de noche y llueve. Los cuatro estamos adentro, cada uno en su puesto, y un
gato da vueltas por el estudio. Desde el menú vas de un rincón a otro; al bajar
aparece el resto del sitio, en HTML común: servicios, proyectos, equipo y
contacto.

## Qué podés hacer

- **Recorrerlo.** Hay siete lugares: Inicio, Servicios, Equipo, Gamer, Pool, Cocina y Estante.
- **Jugar al pool.** Tocá la mesa. Se juega de a dos o contra la compu, con física propia.
- **Correr en RUTA 12.** Tocá el monitor de la PC gamer. Son carreras en pixel art, bajo la lluvia.
- **Mirar las cosas de cerca.** La cafetera, el mate, los pósters y lo que hay en el estante tienen su ficha.
- **Buscar al gato.** Camina, se sienta, se lame y duerme.

| | |
|:---:|:---:|
| <img src="docs/equipo.webp" alt="La mesa de trabajo, con las pantallas prendidas y el termo"> | <img src="docs/gamer.webp" alt="El rincón gamer, con el gato al lado de la silla"> |
| **Equipo** | **Gamer** |
| <img src="docs/cocina.webp" alt="La cocina, con la isla de madera y alguien haciendo café"> | <img src="docs/servicios.webp" alt="El sillón junto al ventanal, con alguien tomando mate"> |
| **Cocina** | **Servicios** |
| <img src="docs/pool.webp" alt="El juego de pool visto desde arriba, antes del saque"> | <img src="docs/ruta.webp" alt="RUTA 12: un auto rojo de noche, bajo la lluvia"> |
| **El pool** | **RUTA 12** |

## Cómo está hecho

**La escena se arma en Blender y se dibuja con three.js.** Los muebles los
modelamos nosotros, y los personajes parten de MPFB, un generador de cuerpos
libre. La luz va horneada en las texturas: el navegador no calcula sombras.

**El look es de PlayStation 1.** Se dibuja a menos resolución que la pantalla,
con colores de 15 bits, trama y vértices que se ajustan a la grilla. Es una
pasada de shaders propia: [`ps1.ts`](src/scene/ps1.ts) y
[`Post.tsx`](src/scene/Post.tsx).

**La carga es parte del diseño.** Primero aparece el plano del estudio en
líneas, y los cuadraditos lo van llenando de color a medida que está listo.

<img src="docs/entrada.webp" alt="La entrada a mitad de camino: líneas blancas sobre negro que se llenan con el estudio en color" width="100%">

**Casi todo lo que se mueve sale de código.** La lluvia en el vidrio, los autos,
las ventanas de la ciudad, la tele y las pantallas de las computadoras.

**También anda sin 3D.** Sin WebGL queda una portada plana, y sin JavaScript,
una versión en texto que se escribe en cada build.

### Los números

Medido el 20 de diciembre de 2026 en una GTX 1050 Ti, una placa de 2016.

| | |
|---|---|
| Cuadros por segundo, a 1600 × 900 | **60** |
| Llamadas de dibujo por cuadro | **36** |
| Triángulos por cuadro | **168.380** |
| Memoria de video del estudio | **25,4 MB**, con un tope de 32 |

Cómo se midió, y todo lo que probamos y no funcionó, está en
[`specs/rendimiento.md`](specs/rendimiento.md). Una muestra: bajamos un personaje
de 250.000 a 63.000 triángulos y apenas pasamos de 17 a 19 FPS. El problema era
una sombra que redibujaba la escena entera en cada cuadro.

### Con qué

| | |
|---|---|
| Base | React 19 · TypeScript · Vite 8 |
| 3D | three.js · React Three Fiber · drei |
| Estilos | Tailwind CSS 4 |
| Modelos | Blender · glTF · KTX2 |
| Pruebas | Vitest · Playwright |
| Publicación | Railway · Cloudflare |

En producción son cinco dependencias: `react`, `react-dom`, `three`,
`@react-three/fiber` y `@react-three/drei`.

## Correrlo en tu máquina

Hace falta [Node](https://nodejs.org) 24.19 o más nuevo y
[pnpm](https://pnpm.io/installation) 11.

```bash
git clone https://github.com/IvanOCNN/AgenciaOT.git
cd AgenciaOT
pnpm install
pnpm run dev        # http://localhost:5173
```

Algunos parámetros para curiosear, que se suman a la dirección:

| | |
|---|---|
| `?sinps1` | el mismo estudio sin el look de PlayStation |
| `?entrada=0.5` | la carga, congelada a la mitad |
| `?ajustar` | cámara libre con el mouse |
| `?debug` | las medidas de la escena |

La lista completa está en [`AGENTS.md`](AGENTS.md#comandos).

## Por dónde empezar a leer

| | |
|---|---|
| [`src/scene/`](src/scene/) | el estudio: cámara, luz, personajes, gato, lluvia |
| [`src/juegos/`](src/juegos/) | el pool y RUTA 12 |
| [`src/sitio/`](src/sitio/) | el HTML: la barra y las secciones |
| [`src/data/`](src/data/) | los textos, los proyectos y el equipo |
| [`scripts/`](scripts/README.md) | lo que se corre en Blender, y cómo se mide |
| [`specs/`](specs/README.md) | qué tiene que hacer cada cosa, y por qué |

Trabajamos con especificaciones: primero se escribe qué tiene que pasar y
después se programa. Si cambia el código, cambia la spec en el mismo commit.
Las reglas para trabajar en el repo están en [`AGENTS.md`](AGENTS.md).

## Quiénes somos

| | |
|---|---|
| [Ivan O. Connor](https://github.com/IvanOCNN) | Full-stack · Producto |
| [Fabricio Thompson](https://github.com/fabrithompson) | Full-stack · Backend y datos |
| [Joaquín Brocal](https://github.com/JoaBrocal) | Full-stack · DevOps |
| [Danilo Agustín Benitez](https://github.com/DaniloAgustinBenitez) | Full-stack · Frontend y APIs |

Hacemos sistemas a medida, del problema a producción. Si tenés uno en mente,
escribinos a [otempresa@otempresa.com](mailto:otempresa@otempresa.com) o por
[WhatsApp](https://wa.me/5493624318297).

## Licencia

Todos los derechos reservados. Podés leer el código, pero no copiarlo ni usarlo
en otro proyecto sin permiso: ver [`LICENSE`](LICENSE). Las bibliotecas, las
tipografías, los pósters y el resto del material de terceros son de sus autores.

La tipografía de los títulos del sitio no se puede redistribuir y no está acá:
si lo corrés en tu máquina, los títulos salen en Helvetica o Arial.

---

<details>
<summary><b>In English</b></summary>

<br>

This is the website of OT Web, a software studio from Argentina. The home page
is our studio in 3D: you can walk around it, play pool, race in RUTA 12 and look
at things up close. It is built with React, three.js and Blender, with baked
lighting and a PlayStation 1 look, and it runs at 60 FPS on a GTX 1050 Ti.

Visit it at [agenciaot.com](https://agenciaot.com/?idioma=en). To run it locally
you need Node 24.19+ and pnpm 11: `pnpm install`, then `pnpm run dev`.

All rights reserved: you may read the code, but not copy or reuse it without
permission. See [`LICENSE`](LICENSE).

</details>
