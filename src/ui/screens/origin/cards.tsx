// Tarjetas reutilizables de OriginUi.kt: reparto del patrimonio (AllocationCard), "¿Adónde va tu dinero?"
// (MoneyFlowCard) y "Tu cartera hoy" (MarketBriefCard). Se pueden usar desde otras pantallas.
import type { MoneyFlow, Slice2 } from '../../../domain'
import { useMoney } from '../../components'
import { fix } from './shared'
import './origin.css'

// ---------- Reparto del patrimonio ----------

const ALLOC_COLORS = ['var(--prado)', '#3CC98A', '#5AA9FF', '#F5C542']

/** "Cómo está repartido": donut con banco, ahorro, invertido y bienes (WealthSplit.of(wealth)). */
export function AllocationCard({ slices }: { slices: Slice2[] }) {
  const money = useMoney()
  if (slices.length === 0) return null
  const total = slices.reduce((a, s) => a + s.amount, 0)
  const size = 120, sw = 20, r = (size - sw) / 2, c = 2 * Math.PI * r
  let start = 0
  return (
    <div className="og-card og-section">
      <div className="og-card-title">Cómo está repartido</div>
      <div className="row" style={{ gap: 20, alignItems: 'center' }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)', flexShrink: 0 }} aria-hidden="true">
          {total > 0 && slices.map((s, i) => {
            const len = (s.amount / total) * c
            const gap = (1.5 / 360) * c
            const el = (
              <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={sw}
                style={{ stroke: ALLOC_COLORS[s.kind % ALLOC_COLORS.length] }}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-start} />
            )
            start += len
            return el
          })}
        </svg>
        <div className="col" style={{ gap: 8, minWidth: 0 }}>
          {slices.map((s, i) => (
            <div key={i} className="row" style={{ gap: 8, alignItems: 'center', minWidth: 0 }}>
              <span className="og-dot" style={{ background: ALLOC_COLORS[s.kind % ALLOC_COLORS.length] }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14 }}>{s.label}</div>
                <div className="tiny muted">{money.fmt(s.amount)} · {total > 0 ? Math.trunc((s.amount / total) * 100) : 0} %</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------- ¿Adónde va tu dinero? ----------

const FLOW_COLORS = ['#FF8FA3', 'var(--prado)', '#3CC98A']
const IN_COLOR = '#3CC98A'

/** Flujo tipo Sankey: de lo que entra (MoneyFlows.of(d)) a fijos, día a día y lo que sobra. */
export function MoneyFlowCard({ income, flows }: { income: number; flows: MoneyFlow[] }) {
  const money = useMoney()
  if (income <= 0 || flows.length === 0) return null
  const total = Math.max(income, flows.reduce((a, f) => a + f.amount, 0))
  const rowH = 36
  // El lienzo mide 300 de ancho (se estira al de la tarjeta); las barras y las bandas van en esas unidades.
  const W = 300, h = rowH * flows.length, barW = 14, leftX = 0, rightX = W * 0.42, midX = (leftX + rightX) / 2
  const inH = h * (income / total)
  let yIn = (h - inH) / 2
  const slot = h / flows.length
  const bands = flows.map((f, i) => {
    const bandH = Math.max(2, h * (f.amount / total))
    const yOut = slot * i + (slot - bandH) / 2
    const d = `M${leftX + barW},${yIn} C${midX},${yIn} ${midX},${yOut} ${rightX},${yOut} L${rightX},${yOut + bandH} C${midX},${yOut + bandH} ${midX},${yIn + bandH} ${leftX + barW},${yIn + bandH} Z`
    const out = { d, yOut, bandH, color: FLOW_COLORS[f.kind] ?? FLOW_COLORS[1] }
    yIn += bandH
    return out
  })
  return (
    <div className="og-card og-section">
      <div className="og-section-title">¿Adónde va tu dinero?</div>
      <div className="og-section-sub" style={{ marginTop: -8 }}>Lo que entra de media al mes ({money.fmt(income)}) y adónde va</div>
      <div style={{ position: 'relative', height: h }}>
        <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" width="100%" height={h} style={{ position: 'absolute', inset: 0, display: 'block' }} aria-hidden="true">
          <rect x={leftX} y={(h - inH) / 2} width={barW} height={inH} fill={IN_COLOR} />
          {bands.map((b, i) => (
            <g key={i}>
              <path d={b.d} style={{ fill: b.color }} fillOpacity={0.35} />
              <rect x={rightX} y={b.yOut} width={barW / 2} height={b.bandH} style={{ fill: b.color }} />
            </g>
          ))}
        </svg>
        <div style={{ position: 'absolute', inset: 0 }}>
          {flows.map((f, i) => (
            <div key={i} className="og-flow-row" style={{ height: rowH }}>
              <span className="og-flow-label">{f.label}</span>
              <span className="og-flow-amount num">{money.fmt(f.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------- Tu cartera hoy ----------

/**
 * Resumen del día de lo invertido: cuánto has ganado o perdido hoy y lo que más se ha movido.
 * `holdings`: [símbolo, valor en euros, cambio del día en % (o null si no se sabe)].
 */
export function MarketBriefCard({ holdings }: { holdings: [symbol: string, value: number, dayPct: number | null | undefined][] }) {
  const money = useMoney()
  const withChange = holdings.filter((h): h is [string, number, number] => h[2] != null && h[1] > 0)
  if (withChange.length === 0) return null
  const today = withChange.reduce((a, [, v, pct]) => a + (v - v / (1 + pct / 100)), 0)
  const total = holdings.reduce((a, h) => a + h[1], 0)
  const top = withChange.reduce((best, h) => (Math.abs(h[2]) > Math.abs(best[2]) ? h : best))
  const up = today >= 0
  const amount = money.hidden ? money.fmt(Math.abs(today)) : (up ? '+' : '−') + money.fmt(Math.abs(today))
  return (
    <div className="og-card og-brief">
      <div className="small muted">Tu cartera hoy</div>
      <div className="og-brief-num num" style={{ color: up ? 'var(--gain)' : 'var(--loss)' }}>{amount}</div>
      <div className="small" style={{ lineHeight: '20px' }}>
        {up ? '+' : ''}{fix((today / Math.max(1, total - today)) * 100, 2)} % en 24 h · lo que más se ha movido: {top[0]} ({top[2] >= 0 ? '+' : ''}{fix(top[2], 1)} %)
      </div>
      <div className="tiny muted">Solo para mirar: no es una recomendación de comprar ni vender.</div>
    </div>
  )
}
