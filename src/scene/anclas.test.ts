import { describe, expect, it } from 'vitest'
import { BoxGeometry, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three'
import { buscarMueble, resolverAncla } from './anclas'

/**
 * Un cubo con nombre, centrado donde se le diga.
 *
 * Se le da tamaño 2 para que el medio y las caras caigan en números redondos y
 * las expectativas se lean solas: centro en `y`, base en `y - 1`, tope en `y + 1`.
 */
function mueble(nombre: string, [x, y, z] = [0, 0, 0], lado = 2) {
  const m = new Mesh(new BoxGeometry(lado, lado, lado), new MeshBasicMaterial())
  m.name = nombre
  m.position.set(x, y, z)
  m.updateMatrixWorld(true)
  return m
}

function escena(...hijos: Object3D[]) {
  const raiz = new Object3D()
  for (const h of hijos) raiz.add(h)
  raiz.updateMatrixWorld(true)
  return raiz
}

describe('resolverAncla', () => {
  it('por defecto se cuelga de la base, que es el punto de apoyo', () => {
    const raiz = escena(mueble('sm_table', [1, 5, -2]))
    // Sin `desde`, el contrato dice 'base': el piso del mueble.
    expect(resolverAncla(raiz, { objeto: 'sm_table' })).toEqual(new Vector3(1, 4, -2))
  })

  it('centro da el medio del volumen', () => {
    const raiz = escena(mueble('sm_table', [1, 5, -2]))
    expect(resolverAncla(raiz, { objeto: 'sm_table', desde: 'centro' })).toEqual(
      new Vector3(1, 5, -2),
    )
  })

  it('tope da la cara de arriba, para apoyar cosas encima', () => {
    const raiz = escena(mueble('sm_table', [1, 5, -2]))
    expect(resolverAncla(raiz, { objeto: 'sm_table', desde: 'tope' })).toEqual(
      new Vector3(1, 6, -2),
    )
  })

  it('el offset se suma después de elegir el punto', () => {
    const raiz = escena(mueble('sm_table', [0, 5, 0]))
    expect(resolverAncla(raiz, { objeto: 'sm_table', desde: 'tope', offset: [0.5, 0.1, -0.25] })).toEqual(
      new Vector3(0.5, 6.1, -0.25),
    )
  })

  it('devuelve null si el mueble no está en el modelo', () => {
    // Es el caso que importa: hoy un ancla rota falla en silencio y la cámara
    // se queda mirando al campo. Que dé null es lo que deja detectarlo.
    const raiz = escena(mueble('sm_table'))
    expect(resolverAncla(raiz, { objeto: 'no_existe' })).toBeNull()
  })

  it('devuelve null si el objeto agrupa cosas pero no tiene volumen', () => {
    const vacio = new Object3D()
    vacio.name = 'sm_vacio'
    vacio.add(new Object3D())
    expect(resolverAncla(escena(vacio), { objeto: 'sm_vacio' })).toBeNull()
  })

  it('un Empty sin hijos es un punto: el de los puestos del estudio', () => {
    const vacio = new Object3D()
    vacio.name = 'puesto_1'
    vacio.position.set(1, 0, -2)
    expect(resolverAncla(escena(vacio), { objeto: 'puesto_1' })).toEqual(new Vector3(1, 0, -2))
  })
})

describe('buscarMueble', () => {
  it('con dos del mismo nombre, se queda con el que se dibuja', () => {
    const oculto = mueble('sm_door_2', [5, 0, 0])
    const puerta = new Object3D()
    puerta.visible = false
    puerta.add(oculto)
    const raiz = escena(puerta, mueble('sm_door_2', [1, 0, 0]))
    expect(buscarMueble(raiz, 'sm_door_2')?.position.x).toBe(1)
  })

  it('si sólo hay uno oculto, lo devuelve igual', () => {
    const puerta = new Object3D()
    puerta.visible = false
    puerta.add(mueble('sm_door_2', [5, 0, 0]))
    expect(buscarMueble(escena(puerta), 'sm_door_2')?.position.x).toBe(5)
  })
})
