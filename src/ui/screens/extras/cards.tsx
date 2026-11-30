// Tarjetas de Inicio de ExtrasUi.kt: modo viaje, retos de la vaca, hucha de redondeo, la pregunta de Revolut
// y "Tus límites del mes". Las hojas (viaje, límite, búsqueda…) las abre nav.edit; comparar meses y la búsqueda están en month.tsx / search.tsx.
import type { ReactNode } from 'react'
import type { Expense } from '../../../data/models'
import { dayOfWeek, ofEpochDay, WEEKDAYS } from '../../../data/dates'
import type { Challenge, ChallengeStatus, SpendTag, TagBudget, TripStatus } from '../../../domain'
import { SPEND_TAG_INFO } from '../../../domain'
import { useMoney } from '../../components'
import { Icon } from '../../icons'
import { TAG_COLOR, TAG_ICON } from '../budget/spend'
import './extras.css'

/** Tarjeta blanca de radio 32 con 16 entre bloques (CardBox). */
export function CardBox({ children }: { children: ReactNode }) {
  return <div className="ex-card">{children}</div>
}

/** Icono en círculo, título y subtítulo. */
export function ExHeader({ icon, bg, tint, title, sub }: { icon: string; bg: string; tint: string; title: string; sub: string }) {
  return (
    <div className="ex-head">
      <div className="ex-head-ico" style={{ background: bg, color: tint }}><Icon name={icon} size={24} /></div>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="ex-head-title">{title}</div>
        <div className="small muted">{sub}</div>
      </div>
    </div>
  )
}

/** Pastilla de acción: prado (principal) o gris. */
export function ExPill({ children, primary, onClick }: { children: ReactNode; primary?: boolean; onClick: () => void }) {
  return <button className={`ex-pill ${primary ? 'primary' : ''}`} onClick={onClick}>{children}</button>
}

/** Barra de progreso en segmentos (uno por día del reto o un 4 % del presupuesto). */
function SegmentBar({ filled, total, color }: { filled: number; total: number; color: string }) {
  return (
    <div className="ex-segs" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={filled}>
      {Array.from({ length: total }, (_, i) => <span key={i} style={i < filled ? { background: color } : undefined} />)}
    </div>
  )
}

const litresText = (n: number) => `${n} ${n === 1 ? 'litro' : 'litros'}`

// ---------- Modo viaje ----------

export function TripCard({ s, onEnd }: { s: TripStatus; onEnd: () => void }) {
  const m = useMoney()
  const over = s.left < 0
  const filled = Math.min(25, Math.max(0, Math.trunc(s.spent / Math.max(s.trip.budget, 1) * 25)))
  return (
    <CardBox>
      <ExHeader icon="plane" bg="var(--pasto)" tint="var(--prado)" title={s.trip.name}
        sub={`Modo viaje · ${s.daysLeft === 1 ? 'último día' : `quedan ${s.daysLeft} días`}`} />
      <div>
        <div className="row" style={{ alignItems: 'baseline', gap: 0, flexWrap: 'wrap' }}>
          <span className="num" style={{ fontSize: 32, fontWeight: 800, color: over ? 'var(--ubre-fuerte)' : 'var(--ink)' }}>{m.fmt(Math.abs(s.left))}</span>
          <span className="muted" style={{ fontSize: 16 }}>{over ? ' por encima' : ' te quedan'}</span>
        </div>
        <div className="small muted">
          {`Llevas ${m.fmt(s.spent)} de ${m.fmt(s.trip.budget)}` + (!over && s.daysLeft > 0 ? ` · ${m.fmt(s.perDayLeft)} al día` : '')}
        </div>
      </div>
      <SegmentBar filled={filled} total={25} color={over ? 'var(--ubre)' : 'var(--prado)'} />
      <div className="tiny muted">Lo que gastes estos días va aparte: no cuenta en tu media ni en lo que te queda cada día.</div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><ExPill onClick={onEnd}>Terminar viaje</ExPill></div>
    </CardBox>
  )
}

// ---------- Retos de la vaca ----------

export function ChallengeCard({ active, suggestions, litres, onStart, onDrop }: {
  active: ChallengeStatus | null; suggestions: Challenge[]; litres: number; onStart: (c: Challenge) => void; onDrop: () => void
}) {
  return (
    <CardBox>
      <ExHeader icon="localDrink" bg="var(--pasto)" tint="var(--prado)" title="Retos de la vaca"
        sub={litres > 0 ? `La vaca te ha dado ${litresText(litres)} de leche` : 'Cumple uno y la vaca te da leche'} />
      {active ? (
        <>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{active.challenge.title}</div>
          {active.failedOn ? (
            <>
              <div className="small" style={{ color: 'var(--ubre-fuerte)' }}>
                Se rompió el {WEEKDAYS[dayOfWeek(active.failedOn) - 1]} {active.failedOn.day}. No pasa nada: vuelve a intentarlo.
              </div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <ExPill primary onClick={() => onStart(active.challenge)}>Volver a empezar</ExPill>
                <ExPill onClick={onDrop}>Elegir otro</ExPill>
              </div>
            </>
          ) : (
            <>
              <div className="small muted">Día {active.day} de {active.challenge.days} · {active.challenge.hint}</div>
              <SegmentBar filled={active.day - 1} total={active.challenge.days} color="var(--prado)" />
              <div className="row" style={{ gap: 8 }}>
                <span className="grow small ex-prado-text" style={{ fontWeight: 500 }}>Al acabar: {litresText(active.challenge.litres)} de leche</span>
                <ExPill onClick={onDrop}>Dejarlo</ExPill>
              </div>
            </>
          )}
        </>
      ) : suggestions.map((c) => (
        <div key={c.id} className="row" style={{ gap: 8 }}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 500 }}>{c.title}</div>
            <div className="small muted">{c.hint} · {litresText(c.litres)}</div>
          </div>
          <ExPill primary onClick={() => onStart(c)}>Empezar</ExPill>
        </div>
      ))}
    </CardBox>
  )
}

// ---------- Hucha de redondeo ----------

export function RoundUpCard({ amount, saved, onMove, onSkip }: { amount: number; saved: number; onMove: () => void; onSkip: () => void }) {
  const m = useMoney()
  return (
    <CardBox>
      <ExHeader icon="savings" bg="var(--ubre-suave)" tint="var(--ubre-fuerte)" title="Hucha de redondeo"
        sub={saved > 0 ? `Llevas ${m.fmt(saved)} en la hucha` : 'Los céntimos también cuentan'} />
      <div style={{ fontSize: 16 }}>
        Si redondeas al euro tus gastos de la semana pasada salen {m.fmt(amount)}. Pásalos al ahorro y ni lo notarás.
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <ExPill primary onClick={onMove}>Pasar {m.fmt(amount)}</ExPill>
        <ExPill onClick={onSkip}>Esta semana no</ExPill>
      </div>
    </CardBox>
  )
}

// ---------- Revolut: ¿en qué lo gastaste? ----------

const REVOLUT_OPTIONS: SpendTag[] = ['FOOD', 'LEISURE', 'CLOTHES', 'SUPER', 'TRANSPORT', 'SHOPPING', 'TRAVEL', 'OTHER']

export function RevolutAskCard({ e, onPick, onTransfer }: { e: Expense; onPick: (t: SpendTag) => void; onTransfer: () => void }) {
  const m = useMoney()
  const d = ofEpochDay(e.epochDay)
  return (
    <CardBox>
      <ExHeader icon="savings" bg="var(--pasto)" tint="var(--prado)" title="¿En qué gastaste lo de Revolut?" sub={`${m.fmt(e.amount)} el ${d.day}/${d.month}`} />
      <div className="ex-flow">
        {REVOLUT_OPTIONS.map((t) => (
          <button key={t} className="ex-tag-chip" style={{ background: `color-mix(in srgb, ${TAG_COLOR[t]} 13%, transparent)` }} onClick={() => onPick(t)}>
            <span style={{ color: TAG_COLOR[t], display: 'inline-flex' }}><Icon name={TAG_ICON[t]} size={16} /></span>
            {SPEND_TAG_INFO[t].label}
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <span className="grow tiny muted">Si solo lo moviste a tu cuenta de Revolut, no es un gasto.</span>
        <ExPill onClick={onTransfer}>Era un traspaso</ExPill>
      </div>
    </CardBox>
  )
}

// ---------- Tus límites por categoría ----------

/** Cuánto llevas en cada tipo de gasto este mes frente a tu límite (los que pusiste tú primero). */
export function TagLimitsCard({ items, onEdit }: { items: TagBudget[]; onEdit: (t: SpendTag) => void }) {
  const m = useMoney()
  const seen = new Set<SpendTag>()
  const shown = [
    ...items.filter((b) => b.fixedByYou != null),
    ...items.filter((b) => b.fixedByYou == null && b.monthly > 0).sort((a, b) => b.spent / b.monthly - a.spent / a.monthly),
  ].filter((b) => (seen.has(b.tag) ? false : (seen.add(b.tag), true))).slice(0, 5)
  if (shown.length === 0) return null
  return (
    <CardBox>
      <div style={{ fontSize: 20, fontWeight: 600 }}>Tus límites del mes</div>
      {shown.map((b) => {
        const frac = b.monthly > 0 ? b.spent / b.monthly : 0
        const over = frac > 1
        const c = TAG_COLOR[b.tag]
        return (
          <button key={b.tag} className="ex-limit" onClick={() => onEdit(b.tag)}>
            <div className="row" style={{ gap: 16 }}>
              <span className="ex-limit-ico" style={{ background: `color-mix(in srgb, ${c} 13%, transparent)`, color: c }}><Icon name={TAG_ICON[b.tag]} size={16} /></span>
              <span className="grow ellipsis" style={{ fontSize: 16, fontWeight: 500 }}>{SPEND_TAG_INFO[b.tag].label + (b.fixedByYou != null ? '' : ' · sugerido')}</span>
              <span className="num small" style={{ fontWeight: 600, color: over ? 'var(--ubre-fuerte)' : 'var(--ink)', flexShrink: 0 }}>{m.fmt(b.spent)} de {m.fmt(b.monthly)}</span>
            </div>
            <div className="ex-limit-bar"><span style={{ width: `${Math.min(1, Math.max(0, frac)) * 100}%`, background: over ? 'var(--ubre)' : c }} /></div>
          </button>
        )
      })}
    </CardBox>
  )
}
