// Tarjetas de avisos de Inicio: límites, recibos, lectura semanal, anomalías e ingresos variables
// (HomeScreen.kt, MoreCards.kt, StoryCards.kt, SmartCards.kt y FriendsUi.kt).
import { useRef, useState } from 'react'
import type { IncomeSource } from '../../../data/models'
import type { LocalDate } from '../../../data/dates'
import { MONTHS_SHORT } from '../../../data/dates'
import type { Anomaly, LimitAlert, SpendTag, UpcomingBill, WeeklyRead } from '../../../domain'
import { upcomingWhenText } from '../../../domain'
import { Button, SERIES_COLORS, useMoney } from '../../components'
import { Icon } from '../../icons'
import { capFirst } from '../../../domain/kt'
import { MerchantLogo, ORANGE, PillButton, Tile } from './shared'

/** Aviso de límite (los mismos que llegan como notificación en Android). */
export function LimitAlertCard({ a }: { a: LimitAlert }) {
  const tone = a.severe ? 'var(--loss)' : ORANGE
  return (
    <div className="hm-alert" style={{ background: `color-mix(in srgb, ${tone} 12%, var(--card))` }}>
      <div style={{ fontSize: 16, fontWeight: 600, color: a.severe ? 'var(--loss)' : 'var(--ink)' }}>{a.title}</div>
      <div className="small">{a.text}</div>
    </div>
  )
}

/** "Próximos recibos": lo que te van a cobrar en los próximos días y si el banco lo cubre. */
export function UpcomingBillsCard({ bills, bank, today }: { bills: UpcomingBill[]; bank: number; today: LocalDate }) {
  const m = useMoney()
  const total = bills.reduce((a, b) => a + b.amount, 0)
  const ok = bank >= total
  const c = ok ? '#2E6B3F' : '#C2415C'
  return (
    <div className="card tight col">
      <div className="row">
        <div className="grow" style={{ fontWeight: 600 }}>Próximos recibos</div>
        <span className="hm-status" style={{ color: ok ? 'var(--gain)' : 'var(--loss)', background: `color-mix(in srgb, ${c} 12%, transparent)` }}>
          {ok ? 'Cubierto' : `Falta ${m.fmt(total - bank)}`}
        </span>
      </div>
      {bills.map((b, i) => (
        <div key={i} className="row" style={{ gap: 16 }}>
          <MerchantLogo note={b.name} tag="HOME" size={40} />
          <div className="grow">
            <div className="ellipsis" style={{ fontWeight: 500 }}>{b.name}</div>
            <div className="small muted">{capFirst(upcomingWhenText(b, today))}</div>
          </div>
          <div className="num" style={{ fontWeight: 600 }}>−{m.fmt(b.amount)}</div>
        </div>
      ))}
    </div>
  )
}

/** "Lectura semanal": tarjetas deslizables con en qué se te fue el dinero esta semana. */
export function WeeklyReadCard({ r, onLimit, onDetails }: { r: WeeklyRead; onLimit: (t: SpendTag) => void; onDetails: (t: SpendTag) => void }) {
  const [page, setPage] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const range = `${r.from.day}–${r.to.day} ${MONTHS_SHORT[r.to.month - 1]}`.toLocaleUpperCase('es')
  const onScroll = () => {
    const el = scroller.current
    if (!el || !el.firstElementChild) return
    const w = (el.firstElementChild as HTMLElement).offsetWidth + 16
    setPage(Math.round(el.scrollLeft / w))
  }
  return (
    <div className="hm-weekly">
      <div className="hm-weekly-kicker">LECTURA SEMANAL · {range}</div>
      <div className="hm-serif hm-weekly-title">En qué se te fue el dinero sin darte cuenta</div>
      <div className="hm-weekly-pager" ref={scroller} onScroll={onScroll}>
        {r.insights.map((ins, i) => (
          <div key={ins.tag} className="hm-weekly-page">
            <div className={`hm-weekly-num ${ins.up ? 'up' : ''}`}>{i + 1}</div>
            <div className="hm-serif" style={{ fontSize: 22, lineHeight: '28px', marginTop: 16, color: '#17150F' }}>{ins.title}</div>
            <div style={{ fontSize: 14, lineHeight: '20px', color: '#7C7566', marginTop: 8 }}>{ins.detail}</div>
            <div className="col" style={{ marginTop: 16 }}>
              {ins.checks.map((c) => (
                <div key={c} className="row" style={{ gap: 8, fontSize: 14, color: '#17150F' }}><Icon name="check" size={16} />{c}</div>
              ))}
            </div>
            <div className="row" style={{ gap: 8, marginTop: 24 }}>
              {ins.up && <PillButton dark onClick={() => onLimit(ins.tag)}>Poner límite</PillButton>}
              <PillButton onClick={() => onDetails(ins.tag)}>Detalles</PillButton>
            </div>
          </div>
        ))}
      </div>
      {r.insights.length > 1 && (
        <div className="row" style={{ gap: 8, justifyContent: 'center', marginTop: 16 }} aria-hidden="true">
          {r.insights.map((_, i) => <span key={i} className={`hm-dotpage ${i === page ? 'on' : ''}`} />)}
        </div>
      )}
    </div>
  )
}

function Header({ icon, color, title, sub }: { icon: string; color: string; title: string; sub: string }) {
  return (
    <div className="row">
      <Tile icon={icon} color={color} size={40} />
      <div className="grow">
        <div style={{ fontSize: 20, fontWeight: 600 }}>{title}</div>
        <div className="small muted">{sub}</div>
      </div>
    </div>
  )
}

/** Cambios respecto a tu forma normal de gastar. */
export function AnomaliesCard({ list, onOpen }: { list: Anomaly[]; onOpen: (a: Anomaly) => void }) {
  return (
    <div className="card">
      <Header icon="warning" color={ORANGE} title="Algo distinto a lo normal" sub="Comparado contigo mismo, no con otros" />
      {list.length === 0 && <div className="small muted" style={{ marginTop: 8 }}>Todo dentro de lo habitual este mes.</div>}
      {list.map((a, i) => (
        <div key={i} className={`hm-anomaly ${a.expense ? 'clickable' : ''}`} onClick={a.expense ? () => onOpen(a) : undefined} role={a.expense ? 'button' : undefined}>
          <span className="hm-dot" style={{ background: a.severe ? 'var(--loss)' : ORANGE, marginTop: 8 }} />
          <div>
            <div style={{ fontWeight: 500 }}>{a.title}</div>
            <div className="small muted">{a.detail}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** "¿Ya sabes cuánto te paga X este mes?" para los ingresos variables. */
export function ExpectedIncomeNudge({ source, onSet }: { source: IncomeSource; onSet: () => void }) {
  return (
    <div className="card">
      <div className="row">
        <Tile icon="bolt" color={SERIES_COLORS[2]} />
        <div className="grow">
          <div style={{ fontWeight: 600 }}>¿Ya sabes cuánto te paga {source.name} este mes?</div>
          <div className="small muted">Cobras el día {source.dayFrom}. Ponlo y el consejo dejará de estimar.</div>
        </div>
      </div>
      <Button onClick={onSet} style={{ marginTop: 8 }}>Poner importe</Button>
    </div>
  )
}
