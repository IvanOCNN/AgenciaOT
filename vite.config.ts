import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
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

export default defineConfig({
  plugins: [react(), tailwindcss(), diagnosticoEscena(), cuartoPublicado()],
  // `.claude` guarda los worktrees de las sesiones: sus tests son de otra rama.
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
})
