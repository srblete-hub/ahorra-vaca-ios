// Piezas comunes de "Tu plan", "Tu futuro" y las pantallas tipo Origin (PlanList, Section, PillButton y Line de
// ActionPlanUi.kt / OriginUi.kt). Prefijo de clases: og-.
import type { CSSProperties, ReactNode } from 'react'
import './origin.css'

/** Tarjeta con título y subtítulo (Section de ActionPlanUi.kt). */
export function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="og-card og-section">
      <div>
        <div className="og-section-title">{title}</div>
        {sub && <div className="og-section-sub">{sub}</div>}
      </div>
      {children}
    </div>
  )
}

/** Píldora de botón azul (PillButton / Pill oscuro). `soft`: la clara (Pill dark = false). */
export function PillButton({ children, onClick, soft, full = true, style, disabled }: {
  children: ReactNode; onClick: () => void; soft?: boolean; full?: boolean; style?: CSSProperties; disabled?: boolean
}) {
  return (
    <button type="button" className={`og-pill${soft ? ' soft' : ''}${full ? ' full' : ''}`} onClick={onClick} style={style} disabled={disabled}>
      {children}
    </button>
  )
}

/** Etiqueta a la izquierda y valor a la derecha (Line). */
export function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="og-line">
      <span className="og-line-label">{label}</span>
      <span className="og-line-value">{value}</span>
    </div>
  )
}

/** "%.Nf" con el Locale es-ES de Kotlin: coma decimal y sin separador de miles. */
export function fix(v: number, digits: number): string {
  return v.toFixed(digits).replace('.', ',')
}

/** compact() de ActionPlanUi.kt: 1.234 → "1,2k"; por debajo de mil, la parte entera. */
export function compactK(v: number): string {
  return v >= 1000 ? `${fix(v / 1000, 1)}k` : `${Math.trunc(v)}`
}

/** Botón de texto (los "Ver", "Hecha", "Descartar"… de Android). */
export function TextAction({ children, onClick, color, bold }: { children: ReactNode; onClick: () => void; color?: string; bold?: boolean }) {
  return (
    <button type="button" className="og-text-btn" style={{ color, fontWeight: bold ? 600 : 400 }} onClick={onClick}>{children}</button>
  )
}
