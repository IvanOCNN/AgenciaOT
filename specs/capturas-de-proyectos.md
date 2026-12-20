# Capturas de los proyectos

Las fotos reales van en `public/img/proyectos/<id>/`. Son el fondo de la
portada de cada proyecto en el carrusel de "Lo que hicimos", y rotan solas
(ver [`contenido.md`](contenido.md)).

## Cómo agregarlas

1. Guardá las capturas en `public/img/proyectos/<id>/` como `01.webp`,
   `02.webp`…, donde `<id>` es el `id` del proyecto en `src/data/projects.ts`.
2. En ese mismo proyecto, agregá el campo `images` con sus rutas:

```ts
{
  id: 'repuestos-requena',
  // ...
  images: ['/img/proyectos/repuestos-requena/01.webp', '/img/proyectos/repuestos-requena/02.webp'],
}
```

Listo. La portada pasa a rotar las capturas cada 3 s, sin tocar nada más. Si el
proyecto tiene `maqueta`, manda la maqueta y `images` no se usa. Sin ninguna de
las dos, la portada queda sólo tipográfica.

## Recomendaciones

- **Proporción de la tarjeta, 1440 × 950** (`PROPORCION` en
  `src/sitio/carrusel/portadas.ts`, 1,509). Se recortan tipo cover: con otra
  proporción se pierde un borde.
- **WebP**, hasta ~400 KB cada una. Si pesan más, pasalas por
  [squoosh.app](https://squoosh.app) antes de subirlas.
- Sacá las capturas con la ventana **maximizada** y sin la barra de marcadores.

## Importante: anonimizar

Las capturas de Requena muestran **conversaciones reales de clientes**. Antes de
subirlas hay que tapar nombres, teléfonos y fotos de perfil. Publicar datos
personales de los clientes de un cliente es un problema serio, y esta web es
pública.

Lo más práctico es difuminar esas zonas en cualquier editor de imágenes antes de
guardar el archivo en `public/img/proyectos/<id>/`.
