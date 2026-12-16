import { useEffect, useRef } from 'react'
import { costoEscena } from './costo'
import { useThree } from '@react-three/fiber'
import { Box3, Raycaster, Vector2 } from 'three'
import type { WebGLRenderer } from 'three'
import { NOMBRE_ESPACIO, resolverAncla, type Ancla } from './anclas'
import { lugares } from './lugares'
import { puestosCuarto as puestos } from './estudio'

/**
 * Mide la escena, la muestra en pantalla y la manda al servidor.
 *
 * Lo del servidor no es capricho: un agente de IA no ve el contenido WebGL, y
 * con su pestaña en segundo plano el navegador le congela el motor 3D. Este
 * envío hace que la escena corriendo en **la pantalla de la persona** deje sus
 * medidas en `diagnostico.txt`, que el agente sí puede leer.
 *
 * Sin esto, ubicar cámaras y gente es adivinar. Y adivinar ya nos dejó las
 * vistas afuera del espacio.
 */
export function Diagnostico({
  onMedir,
  listo = false,
}: {
  onMedir: (t: string) => void
  /**
   * Si la escena ya terminó de entrar.
   *
   * **El rendimiento no se mide hasta que esto sea true**, y la diferencia no
   * es un matiz: midiendo apenas aparecía el espacio salían 4,1 FPS y 245 ms por
   * cuadro en una escena que, ya cargada, va fluida. No era el costo de dibujar
   * la escena, era el de terminar de armarla: los cuatro FBX todavía bajando,
   * los shaders compilando y las texturas KTX2 descomprimiéndose, todo sobre el
   * hilo principal y con el `dpr` abajo, en RESOLUCION_CARGA.
   *
   * El delator quedó en los propios reportes: una corrida decía 18 texturas
   * vivas y otra 35. La primera estaba midiendo una escena a medio cargar.
   */
  listo?: boolean
}) {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)

  // Qué objeto cae en un píxel, para poder atribuir un artefacto en vez de
  // adivinarlo. Sólo en dev: window.__quePasaEn(x, y).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const rayo = new Raycaster()
    Object.assign(window, {
      __quePasaEn: (x: number, y: number) => {
        const c = gl.domElement
        rayo.setFromCamera(
          new Vector2((x / c.clientWidth) * 2 - 1, -(y / c.clientHeight) * 2 + 1),
          camera,
        )
        return rayo.intersectObjects(scene.children, true).slice(0, 3).map((i) => ({
          nombre: i.object.name || '(sin nombre)',
          tipo: i.object.type,
          material: (i.object as { material?: { type?: string } }).material?.type,
          dist: +i.distance.toFixed(2),
        }))
      },
    })
  }, [scene, camera, gl])

  /** El informe de geometría, que se arma antes y se completa con el de FPS. */
  const base = useRef<string | null>(null)

  useEffect(() => {
    let intentos = 0
    const id = setInterval(() => {
      if (++intentos > 60) {
        clearInterval(id)
        onMedir('no apareció el estudio')
        return
      }

      const espacio = scene.getObjectByName(NOMBRE_ESPACIO)
      if (!espacio) return

      const total = new Box3().setFromObject(espacio)
      const l: string[] = [
        'ESTUDIO COMPLETO:',
        `  X ${total.min.x.toFixed(1)} a ${total.max.x.toFixed(1)}`,
        `  Y ${total.min.y.toFixed(1)} a ${total.max.y.toFixed(1)}`,
        `  Z ${total.min.z.toFixed(1)} a ${total.max.z.toFixed(1)}`,
        '',
        'ANCLAS QUE USA LA ESCENA:',
      ]
      const donde = (ancla: Ancla) => {
        const p = resolverAncla(espacio, ancla)
        return p ? `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}` : 'NO ENCONTRADA'
      }
      for (const lu of lugares) l.push(`  lugar  ${lu.id.padEnd(12)} -> ${lu.ancla.objeto.padEnd(16)} ${donde(lu.ancla)}`)
      for (const p of puestos) l.push(`  puesto ${p.id.padEnd(12)} -> ${p.ancla.objeto.padEnd(16)} ${donde(p.ancla)}`)

      const texto = l.join('\n')
      clearInterval(id)
      base.current = texto
      onMedir(`${texto}\n\nRENDIMIENTO:\n  esperando a que la escena termine de entrar…`)

      // Se lo dejamos al servidor para que un agente pueda leerlo.
      void fetch('/__diagnostico', { method: 'POST', body: texto }).catch(() => {})
    }, 300)

    return () => clearInterval(id)
  }, [scene, gl, onMedir])

  // El rendimiento va aparte y **después**, porque medirlo durante la carga da
  // el costo de armar la escena y no el de dibujarla. Es lo único de esta
  // escena que no se puede deducir leyendo el código, así que el número tiene
  // que valer.
  useEffect(() => {
    if (!listo || base.current === null) return

    let vivo = true
    // Un respiro antes de promediar: cuando `listo` se enciende, el `dpr` recién
    // sube a su valor definitivo y el primer cuadro a resolución completa
    // arrastra la compilación de los shaders que faltaban. Medir ese cuadro
    // ensucia el promedio con un costo que se paga una sola vez.
    const arranque = setTimeout(() => {
      if (!vivo) return
      void medirConFoco(
        gl,
        // Mientras tanto, en pantalla, para no mirar un cartel quieto sin saber
        // si quedó colgado.
        (estado) => vivo && onMedir(`${base.current}\n\nRENDIMIENTO:\n  ${estado}`),
        () => vivo,
      ).then((perf) => {
        if (!vivo) return
        const completo = `${base.current}\n\n${perf}`
        onMedir(completo)
        void fetch('/__diagnostico', { method: 'POST', body: completo }).catch(() => {})
      })
    }, ASENTARSE)

    return () => {
      vivo = false
      clearTimeout(arranque)
    }
  }, [listo, gl, onMedir])

  return null
}

/** Cuánto se espera, tras la entrada, a que la escena se asiente. En ms. */
const ASENTARSE = 1500

/** Cuánto se promedia, en segundos. Corto: es una intro, no un benchmark. */
const MUESTRA = 4

/**
 * Cuántos cuadros por segundo, cuántas llamadas de dibujo y cuántos triángulos.
 *
 * Sale de `renderer.info`, que three ya lleva y reinicia en cada render, así
 * que no hay que hookear WebGL para saberlo.
 *
 * **Sólo vale con la ventana enfocada.** Chrome estrangula `requestAnimationFrame`
 * cuando la pestaña no está activa, y ahí el número de FPS no significa nada
 * —y el promedio por cuadro tampoco, porque se divide por menos cuadros de los
 * que de verdad se dibujaron—. Por eso el reporte dice si había foco: si dice
 * que no, hay que descartarlo y volver a medir.
 */
/**
 * Mide, y si durante la muestra se perdió el foco, vuelve a intentar.
 *
 * Sin esto, medir bien exigía una coreografía imposible: abrir la pestaña,
 * dejarla quieta el tiempo justo y no volver a la otra ventana para avisar que
 * ya estaba. Cada aviso arruinaba la medición que el aviso venía a anunciar.
 * Cuatro corridas seguidas se perdieron así.
 *
 * Ahora la muestra sucia se descarta y se espera al foco de nuevo. Se puede
 * abrir la pestaña, dejarla, y volver cuando sea: el número que quede escrito
 * es de una corrida limpia.
 */
async function medirConFoco(
  gl: WebGLRenderer,
  avisar: (estado: string) => void,
  vivo: () => boolean,
): Promise<string> {
  for (let intento = 1; intento <= INTENTOS && vivo(); intento++) {
    if (!document.hasFocus()) {
      avisar('esperando a que la ventana tenga el foco… (dejá esta pestaña al frente)')
      await esperarFoco(vivo)
      if (!vivo()) break
    }

    avisar(`midiendo ${MUESTRA}s… no cambies de ventana (intento ${intento} de ${INTENTOS})`)
    const r = await medirRendimiento(gl)
    if (r.limpia) return r.texto

    // Se perdió el foco en el medio: no sirve, se tira y se vuelve a empezar.
    avisar('se perdió el foco durante la muestra, reintentando…')
  }

  // Se agotaron los intentos: se devuelve igual la última, con la advertencia
  // puesta, que es mejor que no devolver nada.
  const r = await medirRendimiento(gl)
  return r.texto
}

/** Cuántas veces se reintenta antes de rendirse y reportar con la advertencia. */
const INTENTOS = 8

/**
 * Qué placa está dibujando esto, de verdad.
 *
 * **Es la primera pregunta a hacer cuando los números no cierran**, y no estaba.
 * Un cuadro de 14 segundos con sólo 21 ms de despacho no describe una escena
 * pesada: describe una escena que no está usando la placa. Windows cae en
 * software —SwiftShader, o el "Microsoft Basic Render Driver"— cuando la
 * aceleración por hardware está apagada en el navegador o el driver está en la
 * lista negra, y ahí cada píxel lo calcula el procesador.
 *
 * La diferencia importa porque cambia qué hay que arreglar: con software
 * rendering, bajar polígonos no alcanza y el problema no es del sitio.
 */
function describirGPU(gl: WebGLRenderer): string[] {
  try {
    const ctx = gl.getContext()
    const info = ctx.getExtension('WEBGL_debug_renderer_info')
    const placa = info
      ? String(ctx.getParameter(info.UNMASKED_RENDERER_WEBGL))
      : String(ctx.getParameter(ctx.RENDERER))

    // Los nombres con los que se presenta el renderizado por software.
    const porSoftware = /swiftshader|llvmpipe|softpipe|basic render|microsoft basic|mesa offscreen/i

    return [
      `  placa              ${placa}`,
      porSoftware.test(placa)
        ? '  ⚠ POR SOFTWARE: no está usando la placa de video. El problema no es la escena.'
        : '  aceleración        por hardware',
    ]
  } catch {
    return ['  placa              (no se pudo leer)']
  }
}

/** Resuelve cuando la ventana recupera el foco. */
function esperarFoco(vivo: () => boolean): Promise<void> {
  return new Promise((listo) => {
    if (document.hasFocus()) return listo()
    const revisar = () => {
      if (!vivo() || document.hasFocus()) {
        window.removeEventListener('focus', revisar)
        clearInterval(id)
        listo()
      }
    }
    window.addEventListener('focus', revisar)
    // El evento `focus` no siempre llega —volver a la ventana con alt-tab desde
    // otra aplicación no siempre lo dispara—, así que además se pregunta.
    const id = setInterval(revisar, 400)
  })
}

function medirRendimiento(gl: WebGLRenderer): Promise<{ texto: string; limpia: boolean }> {
  return new Promise((listo) => {
    let cuadros = 0
    let llamadas = 0
    let triangulos = 0
    let msRender = 0
    let sinFoco = 0
    const t0 = performance.now()

    const tic = () => {
      cuadros++
      // De `costoEscena` y no de `gl.info.render`: ver el porqué en Post.tsx.
      llamadas += costoEscena.llamadas
      triangulos += costoEscena.triangulos
      msRender += costoEscena.ms
      if (!document.hasFocus()) sinFoco++

      if (performance.now() - t0 < MUESTRA * 1000) {
        requestAnimationFrame(tic)
        return
      }

      const seg = (performance.now() - t0) / 1000
      const fps = cuadros / seg
      listo({
        limpia: sinFoco === 0,
        texto: [
          'RENDIMIENTO:',
          `  fps                ${fps.toFixed(1)}`,
          `  llamadas / cuadro  ${Math.round(llamadas / cuadros)}`,
          // Lo que tardan las dos pasadas de gl.render contra lo que dura el
          // cuadro entero. Si el render es casi todo, el problema es lo que se
          // dibuja; si es una fracción, está en otro lado.
          `  ms de render       ${(msRender / cuadros).toFixed(1)} de ${(1000 / fps).toFixed(1)} del cuadro`,
          `  triángulos/cuadro  ${Math.round(triangulos / cuadros).toLocaleString('es-AR')}`,
          `  geometrías vivas   ${gl.info.memory.geometries}`,
          `  texturas vivas     ${gl.info.memory.textures}`,
          `  programas          ${gl.info.programs?.length ?? 0}`,
          // Con el lienzo va el dpr: 306x228 en una ventana grande significa que
          // se midió durante la carga, con RESOLUCION_CARGA puesta, y entonces
          // el número no es el del sitio andando.
          `  lienzo             ${gl.domElement.width} x ${gl.domElement.height} (dpr ${gl.getPixelRatio().toFixed(2)})`,
          `  muestra            ${cuadros} cuadros en ${seg.toFixed(1)}s`,
          ...describirGPU(gl),
          sinFoco
            ? `  ⚠ SIN FOCO en ${sinFoco} de ${cuadros} cuadros: estos números NO valen.`
            : '  foco             sí (los números valen)',
        ].join('\n'),
      })
    }

    requestAnimationFrame(tic)
  })
}
