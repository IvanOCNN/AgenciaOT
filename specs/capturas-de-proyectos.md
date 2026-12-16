# Capturas de los proyectos

Las fotos reales van en `public/projects/`. Son las que se muestran en
los cuadros de la galería y en las fichas de los proyectos.

## Cómo agregarlas

1. Guardá la captura en `public/projects/`, por ejemplo `requena.png`.
2. Abrí `src/data/projects.ts` y agregale el campo `image` al proyecto:

```ts
{
  id: 'repuestos-requena',
  // ...
  image: '/projects/requena.png',
}
```

Listo. El cuadro de la galería y la ficha del proyecto pasan a usar la foto en
lugar del mockup dibujado, sin tocar nada más.

## Recomendaciones

- **Proporción 16:10** (por ejemplo 1600×1000). Es la del marco del cuadro; con
  otra proporción la imagen se recorta.
- **PNG o JPG**, hasta ~400 KB cada una. Si pesan más, pasalas por
  [squoosh.app](https://squoosh.app) antes de subirlas.
- Sacá las capturas con la ventana **maximizada** y sin la barra de marcadores.

## Importante: anonimizar

Las capturas de Requena muestran **conversaciones reales de clientes**. Antes de
subirlas hay que tapar nombres, teléfonos y fotos de perfil. Publicar datos
personales de los clientes de un cliente es un problema serio, y esta web es
pública.

Lo más práctico es difuminar esas zonas en cualquier editor de imágenes antes de
guardar el archivo en `public/projects/`.
