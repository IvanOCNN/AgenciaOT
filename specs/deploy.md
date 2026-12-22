# Deploy

Cómo se publica el sitio y por qué cada header es el que es.

Hasta ahora esto no estaba escrito en ningún lado: no había `vercel.json`, ni
`netlify.toml`, ni `Dockerfile`, ni `_headers`. La forma de publicar vivía en la
cabeza de una persona, y los headers que `AGENTS.md` exige —CSP, HSTS,
X-Content-Type-Options, X-Frame-Options— no tenían dónde existir.

---

## Plataforma

Vite calcula una versión por archivo a partir del contenido de cada GLB o
KTX2 mutable de la escena. La precarga del contorno y las descargas de three
usan la misma consulta `?v=`. Así el navegador renueva sólo lo que cambió
aunque la copia anterior todavía tenga un día de caché. El cuarto horneado
conserva el hash en el nombre.

**Vercel.** La configuración está en [`vercel.json`](../vercel.json), versionada
con el resto del repo.

```
build     pnpm run build   (tsc -b && vite build)
salida    dist/
```

La versión de Node la fija `engines` en `package.json` y `.nvmrc`. Vercel lee
las dos, así que la que corre en el deploy es la misma que corre en las cuatro
máquinas del equipo.

**Dónde está publicado** (2026-12-14): el proyecto `ot-web` del equipo O'T
(`otarg`) en Vercel, en https://ot-web-gold.vercel.app. No hay integración con
GitHub ni dominio: se sube a mano con `vercel deploy --prod` desde una copia
limpia de `main` (`git archive`), así no viaja nada que no esté commiteado.

La carpeta de trabajo se vincula con `vercel link --scope otarg --project ot-web`.
La configuración local de Vercel y las variables de entorno quedan fuera
de Git. La copia limpia para producción debe apuntar al mismo proyecto.

---

## Los headers de seguridad

### La CSP, línea por línea

La política es `default-src 'self'`: por defecto no se carga nada de afuera.
Todo lo que se abre a partir de ahí está abierto por una razón concreta.

| Directiva | Por qué |
|---|---|
| `script-src 'wasm-unsafe-eval'` | Las texturas están en KTX2 y las transcribe `basis_transcoder.wasm` (`public/basis/`). Instanciar WebAssembly cuenta como evaluación de código. **No alcanza solo:** ver la fila de abajo. |
| `script-src 'unsafe-eval'` | **Sin esto el estudio sale negro.** El pegamento de JavaScript del transcoder (`basis_transcoder.js`, embind) arma funciones con `new Function` en `craftInvokerFunction`, dentro del worker `blob:` del `KTX2Loader`. Servido con estos headers y sin el permiso: 4 `EvalError` y el cuadro negro. El riesgo es acotado: el sitio es estático, no tiene formularios que procesen nada ni datos de usuarios, y `default-src 'self'` sigue sin dejar entrar scripts de afuera. Lo aprobó Fabri el 2026-12-14. |
| `script-src blob:` y `worker-src blob:` | `KTX2Loader` levanta su pool de workers desde una URL `blob:`. Medido sobre el bundle: 4 `createObjectURL` y 2 `new Worker` en el chunk de la escena. Sin esto, el transcoding no arranca. |
| `style-src 'unsafe-inline'` | Tailwind y React inyectan estilos en el documento. Es la concesión de siempre y la de menor riesgo: no permite ejecutar código. |
| `img-src data: blob:` | three genera texturas y previews en memoria. |
| `font-src 'self'` | Ya no hace falta nada más: las tres tipografías se sirven desde el repo. |
| `media-src 'self'` | El timelapse de la sección de equipo (`/video/`) y la música del casete, servida desde el mismo sitio. |
| `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` | El piso de siempre: nada de plugins, nadie reescribe la base, nadie nos mete en un iframe. |

**Si algo de la escena deja de verse después de tocar esto, mirá la consola
primero.** Una CSP que bloquea no rompe con un error de JavaScript: bloquea en
silencio del lado del navegador, y se ve como "la textura no cargó".

**La CSP no se prueba con `pnpm run preview`:** no manda los headers de
`vercel.json`. Por eso el `'unsafe-eval'` faltó hasta el primer deploy.
`node scripts/servir-con-csp.mjs` sirve `dist/` con ellos (y `CSP_EXTRA`
suma fuentes a `script-src`, para ver qué destraba qué).

### El resto

- **HSTS** — dos años, con subdominios y `preload`.
- **X-Content-Type-Options: nosniff** — que nadie adivine el tipo de un `.glb`.
- **X-Frame-Options: DENY** — junto con `frame-ancestors`, para navegadores viejos.
- **Referrer-Policy: strict-origin-when-cross-origin** — no filtramos la ruta al salir.
- **Permissions-Policy** — cámara, micrófono, ubicación y pagos apagados. No se usan.
- **Cross-Origin-Opener-Policy: same-origin** — aísla la ventana del sitio de las que la abren o que ella abre.

---

## Caché

Vite copia `public/` verbatim, así que acá conviven dos clases de archivo y no
se pueden tratar igual.

| Ruta | Caché | Por qué |
|---|---|---|
| `/assets/*` | 1 año, `immutable` | Vite les pone hash en el nombre. Un archivo nuevo es un nombre nuevo. |
| `/fonts/*` | 1 año, `immutable` | No cambian nunca. |
| `/models/*-vN/*` | 1 año, `immutable` | **La versión está en la ruta.** Un personaje re-exportado va a la siguiente (`-v3`, `-v4`…), no pisa al anterior. Esa convención es lo que hace seguro el `immutable`. La regla toma cualquier número: un modelo rehecho no necesita tocar `vercel.json`. |
| `/models/escena/cuarto.<hash>.glb` | 1 año, `immutable` | **El estudio lleva el hash de su contenido en el nombre** (`publicar-cuarto.mjs`): un horneado nuevo es un archivo nuevo. Antes se llamaba siempre `cuarto.glb` y quien volvía después de un horneado podía recibir el viejo con el JS nuevo. |
| `/models/(objetos\|poses\|gato-ps1\|fabricio-ps1\|ivan-ps1\|joaquin-ps1\|nilo-ps1)/*` y `/models/escena/cuarto-*` | 1 día + `stale-while-revalidate` | **Estos no tienen versión en el nombre.** Los PS1 se rehacen en la misma ruta mientras se ajustan: con `immutable` un visitante se quedaría con el cuerpo viejo y los ajustes de pose nuevos. `cuarto-contorno.glb` re-exportado se llama igual, y con `immutable` un visitante se quedaría con el viejo hasta un año: sólo cambiarían las líneas de la carga. En `objetos/` quedan los modelos de la inspección. `gato-ps1/` también: el gato se rehace en la misma ruta. |
| `/basis/*`, `/draco/*` | 1 semana | Vienen de three y cambian cuando cambia three. El de Draco quedaba sin regla —se revalidaba en cada visita— y está en el camino de la gente. |
| `/img,/team,/video` | 1 semana | |
| `/index.html` | `must-revalidate` | Es lo que apunta a todo lo demás. Si se cachea, el deploy no se ve. |

**Las reglas de `vercel.json` no se superponen**: la de `escena` nombra `cuarto-*`, y la del hash, `cuarto.` más diez hexadecimales y `.glb`: un `cuarto.glb` suelto no se lleva el `immutable`. La documentación de Vercel no dice cuál gana cuando dos fijan el mismo header, así que no se deja a la suerte. Los patrones se probaron con `path-to-regexp` 6.1, el que usa Vercel; el header de verdad se miró con `curl -I` el 2026-12-20: `public, max-age=31536000, immutable`.

**Cómo sabe el sitio qué hash tiene el estudio.** `publicar-cuarto.mjs` escribe
la ruta en `src/scene/cuarto-publicado.json` y borra el `.glb` anterior.
`Cuarto.tsx` la importa, y la precarga de `index.html` dice `%CUARTO_GLB%`,
que completa un plugin de `vite.config.ts` (también en `dev`). `estudio.test.ts`
abre el archivo que nombra el JSON: si no se publicó, falla.

---

## Lo que todavía no está

- **Analítica** (P6). No hay ninguna, así que no sabemos si alguien entra ni si
  llega al mail. Está sin decidir qué herramienta.
- **El dominio. Todavía no hay, y `otweb.com` no es nuestro.** Estaba escrito
  en todos lados y el 2026-09-25 se comprobó que resuelve a un servidor ajeno
  (213.165.239.57, no Vercel) con correo propio: el mail de contacto le llegaba
  a otra gente. El mail pasó a `otempresa@otempresa.com` (Google Workspace sobre
  `otempresa.com`) y se sacaron las referencias. **Cuando haya dominio:**
  - volver a poner en `index.html` el `<link rel="canonical">` y `og:url`;
  - pasar a absolutas `og:image`, `twitter:image` y el `logo` y la `image` del
    JSON-LD —los scrapers de WhatsApp o LinkedIn no resuelven rutas relativas,
    así que hoy la tarjeta no sale al compartir—;
  - volver a crear `public/sitemap.xml`, sumar su línea `Sitemap:` en
    `robots.txt` y su regla de caché en `vercel.json`.

  **Y el nombre va aparte del dominio**, en más lugares: el mismo `index.html`,
  el texto que `scripts/og-image.mjs` dibuja **adentro** de la tarjeta —que hay
  que volver a generar con `node scripts/og-image.mjs` (deja también el
  `logo.png` del JSON-LD y el `apple-touch-icon.png`, todos con el trazado de
  `Marca.tsx`; `contenido.test.ts` falla si `index.html` pide un archivo que no
  está), o la
  imagen sigue diciendo el nombre viejo mientras el título dice el nuevo—, y en
  el sitio de abajo: el nombre accesible del logo en
  `Barra.tsx`, `MenuMovil.tsx`, `Sitio.tsx`, `sinJs.ts` y `EscenaBoundary.tsx`,
  y la firma de `Contacto.tsx` (hoy dice «OT Development»). `Hero.tsx` sólo dibuja
  el logo en vector, sin nombre.

  **Ojo al buscarlo:** en JSX el apóstrofo se escribe `&apos;`, así que buscar
  `O'T` literal no encuentra esos lugares. Pasó: el renombre los salteó y el pie
  siguió diciendo el nombre viejo una vuelta entera.
