# Capturas de los proyectos

Las imágenes de cada proyecto van en `public/img/proyectos/<id>/`. Se ven en
"Lo que hicimos": la primera, en la lista; todas, en su página (ver
[`contenido.md`](contenido.md)).

## Cómo agregarlas

1. Guardá las imágenes en `public/img/proyectos/<id>/` como `01.webp`,
   `02.webp`…, donde `<id>` es el `id` del proyecto en `src/data/projects.ts`.
2. En ese mismo proyecto, sumalas a `gallery` en el orden en que se ven, con qué
   muestra cada una en los tres idiomas:

```ts
gallery: [
  { src: '/img/proyectos/mobot/01.webp', alt: t('Inventario de una torre', 'Tower inventory', 'Estoque de uma torre') },
],
```

El orden arma la página: dos a la mitad, una entera, y de nuevo.

## Recomendaciones

- **16:10** en la página del proyecto y 16:9 en la lista. Se recortan por abajo:
  lo importante, arriba.
- **WebP**, hasta ~400 KB cada una. Las enteras, de 1920 px de ancho; las de a
  dos, de 1200. Si pesan más, pasalas por [squoosh.app](https://squoosh.app).
- Lo que va contra un costado (un carrito a la derecha, un título a la izquierda) se recorta
  antes a 16:10: el sitio recorta parejo de los dos lados.
- Sacá las capturas con la ventana **maximizada** y sin la barra de marcadores.

## Importante: anonimizar

Las capturas de Requena y de mobot muestran **conversaciones y contactos reales**,
y la compra de CADAMA, el teléfono de la tienda (tapado en `05.webp`). Antes de
subirlas hay que tapar nombres, teléfonos y fotos de perfil. Publicar datos
personales de los clientes de un cliente es un problema serio, y esta web es
pública.

Lo más práctico es difuminar esas zonas en cualquier editor de imágenes antes de
guardar el archivo en `public/img/proyectos/<id>/`.
