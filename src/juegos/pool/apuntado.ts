/** El arrastre en unidades de mesa, desde donde se agarró la blanca. */
export function apuntarDesdeArrastre(dx: number, dy: number, maximo: number, anguloAnterior: number) {
  const tiron = Math.hypot(dx, dy)
  return {
    angulo: tiron > 0 ? Math.atan2(-dy, -dx) : anguloAnterior,
    fuerza: Math.min(1, tiron / maximo),
  }
}
