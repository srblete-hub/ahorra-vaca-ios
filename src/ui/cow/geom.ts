// Ayudas para traducir el Canvas de Compose a SVG con las mismas cifras.
import { useId } from 'react'

/** Cara de la vaca (VacaMood de VacaHero.kt). */
export type CowFace = 'HAPPY' | 'GRUMPY' | 'NEUTRAL' | 'TIRED' | 'FAINTED'
/** Postura de la vaca de cuerpo entero (VacaPose de VacaBody.kt). */
export type CowPosture = 'STANDING' | 'HEAD_DOWN' | 'LYING'

/**
 * drawArc(startAngle, sweepAngle, useCenter = false, topLeft, size) de Compose como trazo SVG.
 * Los ángulos van en grados, en el sentido de las agujas del reloj desde las 3 (igual en SVG con y hacia abajo).
 */
export function arc(x: number, y: number, w: number, h: number, start: number, sweep: number): string {
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry
  const pt = (deg: number) => {
    const r = (deg * Math.PI) / 180
    return `${round(cx + rx * Math.cos(r))} ${round(cy + ry * Math.sin(r))}`
  }
  return `M${pt(start)} A${rx} ${ry} 0 ${Math.abs(sweep) > 180 ? 1 : 0} ${sweep >= 0 ? 1 : 0} ${pt(start + sweep)}`
}

const round = (v: number) => Math.round(v * 1000) / 1000

/** drawOval(topLeft, size) → atributos de <ellipse>. */
export function oval(x: number, y: number, w: number, h: number) {
  return { cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2 }
}

/** Id único y válido para url(#…) dentro del SVG (useId lleva dos puntos). */
export function useSvgId(prefix: string): string {
  return prefix + useId().replace(/[^a-zA-Z0-9_-]/g, '')
}
