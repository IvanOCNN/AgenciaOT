import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { runnerImport, type Plugin } from 'vite'
import { diagnosticoEscena } from './vite-plugin-diagnostico.ts'

// Las rutas del rig y sus pistas deben seguir siendo estables en Blender.
// En el navegador, renovar sólo el archivo publicado que cambió.
const versiones = Object.fromEntries(
  readdirSync('public/models', { recursive: true, encoding: 'utf8' })
    .map((ruta) => ruta.replaceAll('\\', '/'))
    .filter((ruta) => /^(?:escena\/cuarto-contorno\.glb|(?:[^/]+-ps1|objetos|poses)\/.+\.(?:glb|ktx2))$/.test(ruta))
    .sort()
    .map((ruta) => ['/models/' + ruta, createHash('sha256').update(readFileSync('public/models/' + ruta)).digest('hex').slice(0, 10)]),
)

/** La precarga del estudio va al `.glb` con hash que dejó `publicar-cuarto.mjs`. */
const cuartoPublicado = (): Plugin => ({
  name: 'cuarto-publicado',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => {
      const { archivo } = JSON.parse(readFileSync('src/scene/cuarto-publicado.json', 'utf8')) as { archivo: string }
      return html.replaceAll('%CUARTO_GLB%', archivo)
        .replaceAll('%CONTORNO_VERSION%', versiones['/models/escena/cuarto-contorno.glb'])
    },
  },
})

/**
 * El sitio sin JavaScript, escrito desde `src/data/`: ver `src/sitio/sinJs.ts`. Se
 * carga con el runner de Vite y no con un import: `src/data/` es código del
 * navegador y el chequeo de tipos de este archivo es el de node.
 */
const sinJs = (): Plugin => {
  let modulo: Promise<{ conSinJs: (html: string) => string }> | undefined
  return {
    name: 'sin-js',
    transformIndexHtml: {
      order: 'pre',
      handler: async (html) => {
        modulo ??= runnerImport<{ conSinJs: (html: string) => string }>('./src/sitio/sinJs.ts', { configFile: false }).then((r) => r.module).catch((e: unknown) => {
          modulo = undefined // que el próximo pedido lo vuelva a intentar
          throw e
        })
        return (await modulo).conSinJs(html)
      },
    },
  }
}

export default defineConfig({
  define: { __VERSIONES_MODELOS__: JSON.stringify(versiones) },
  plugins: [react(), tailwindcss(), diagnosticoEscena(), cuartoPublicado(), sinJs()],
  // Los worktrees y los archivos de despliegue contienen copias de otros commits.
  // Las salidas de Blender pueden contener copias de otros builds y sus
  // pruebas, que apuntan al GLB de la versión que se estaba comparando.
  test: { exclude: [...configDefaults.exclude, '.claude/**', 'blender/salida/**'] },
})
