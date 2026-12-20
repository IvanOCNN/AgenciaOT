import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { runnerImport, type Plugin } from 'vite'
import { diagnosticoEscena } from './vite-plugin-diagnostico.ts'

/** La precarga del estudio va al `.glb` con hash que dejó `publicar-cuarto.mjs`. */
const cuartoPublicado = (): Plugin => ({
  name: 'cuarto-publicado',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => {
      const { archivo } = JSON.parse(readFileSync('src/scene/cuarto-publicado.json', 'utf8')) as { archivo: string }
      return html.replaceAll('%CUARTO_GLB%', archivo)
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
  plugins: [react(), tailwindcss(), diagnosticoEscena(), cuartoPublicado(), sinJs()],
  // `.claude` guarda los worktrees de las sesiones: sus tests son de otra rama.
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
})
