import { writeFileSync } from 'node:fs'
import type { Plugin, PreviewServer, ViteDevServer } from 'vite'

/**
 * Recibe el diagnóstico de la escena y lo deja en un archivo.
 *
 * Existe por una limitación concreta: un agente de IA no puede ver el contenido
 * WebGL, y si su pestaña está en segundo plano el navegador congela el motor 3D,
 * así que tampoco puede medir nada por su cuenta.
 *
 * Con esto, la escena que corre en **la pantalla de la persona** manda sus
 * medidas al servidor de desarrollo y quedan en `diagnostico.txt`, que el
 * agente sí puede leer. Es la forma de que alguien que no ve pueda igual
 * trabajar sobre datos reales en vez de adivinar coordenadas.
 *
 * **Escucha en `dev` y también en `preview`,** y eso no es un detalle: los
 * únicos números de rendimiento que valen salen de `preview`, porque en `dev`
 * React monta la escena dos veces y las medidas mienten. Cuando esto corría
 * sólo en `dev`, pedir una medición confiable era pedir algo imposible: el
 * servidor que recibía el dato no era el que había que medir.
 *
 * Es un middleware de servidor: no entra en el bundle ni sale a producción.
 */
/**
 * Las formas en que esta misma máquina se presenta. Aparecen por dos vías y no
 * coinciden: `remoteAddress` del socket da `::1`, y el `hostname` de una URL
 * IPv6 conserva los corchetes (`[::1]`). Van las dos.
 */
const LOCALES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1', '[::1]', 'localhost'])

/** El host de un `Origin`, sin esquema ni puerto. Devuelve '' si no parsea. */
function hostDe(origen: string): string {
  try {
    return new URL(origen).hostname
  } catch {
    return ''
  }
}

export function diagnosticoEscena(archivo = 'diagnostico.txt'): Plugin {
  const recibir = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use('/__diagnostico', (req, res) => {
      // Esto escribe un archivo en el disco de quien desarrolla, así que sólo
      // puede venir de esta máquina. Con `--host` —lo habitual para probar
      // desde el celular— el servidor queda abierto a toda la red local, y sin
      // estas guardas cualquier equipo, o cualquier página abierta en el
      // navegador vía un POST cross-origin, podría sobreescribir el archivo.
      if (req.method !== 'POST') {
        res.statusCode = 405
        return res.end()
      }

      // El pedido tiene que salir de esta misma máquina.
      const desde = req.socket.remoteAddress ?? ''
      if (!LOCALES.has(desde)) {
        res.statusCode = 403
        return res.end()
      }

      // Un pedido cross-origin trae `Origin`; el de la escena, del mismo sitio,
      // no lo manda. Alcanza para descartar el POST desde una página cualquiera
      // que el navegador tenga abierta mientras corre el servidor.
      const origen = req.headers.origin
      if (origen && !LOCALES.has(hostDe(origen))) {
        res.statusCode = 403
        return res.end()
      }

      let cuerpo = ''
      req.on('data', (c) => {
        cuerpo += c
        // Cortamos si alguien manda de más: esto es una herramienta, no una API.
        if (cuerpo.length > 64_000) req.destroy()
      })
      req.on('end', () => {
        try {
          writeFileSync(archivo, `${new Date().toISOString()}\n\n${cuerpo}\n`)
          server.config.logger.info(`[ot] diagnóstico guardado en ${archivo}`)
        } catch {
          /* si no se puede escribir, no vale romper el servidor */
        }
        res.statusCode = 204
        res.end()
      })
    })
  }

  return {
    name: 'ot-diagnostico-escena',
    configureServer: recibir,
    configurePreviewServer: recibir,
  }
}
