import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props {
  /** Qué dibujar si el modelo no se pudo cargar. */
  fallback: ReactNode
  /** Nombre del integrante, para que el aviso en consola sea útil. */
  label?: string
  children: ReactNode
}

interface State {
  failed: boolean
}

/**
 * Aísla la carga de un modelo 3D.
 *
 * Un FBX corrupto, mal exportado o que falte hacía caer todo el árbol de
 * React y dejaba la pantalla en negro. Con esto, el personaje que falla se
 * dibuja como silueta y el resto del juego sigue funcionando.
 */
export class ModelBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn(
      `[OT Web] No se pudo cargar el modelo${this.props.label ? ` de ${this.props.label}` : ''}. ` +
        'Se muestra la silueta en su lugar.',
      error.message,
      info.componentStack,
    )
  }

  componentDidUpdate(prev: Props) {
    // Al cambiar de personaje se vuelve a intentar
    if (prev.label !== this.props.label && this.state.failed) {
      this.setState({ failed: false })
    }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
