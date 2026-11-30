// Tarjeta de Inicio "Tus suscripciones" (SubscriptionsCard de SubsUi.kt). La hoja con todas la abre nav.edit({ name: 'subscriptions' }).
import type { LocalDate } from '../../../data/dates'
import { dayOfWeek, ofEpochDay, toEpochDay, WEEKDAYS } from '../../../data/dates'
import type { NextCharge } from '../../../domain'
import { Bills } from '../../../domain'
import { useMoney } from '../../components'
import { Icon } from '../../icons'
import { MerchantLogo } from '../home/shared'
import './extras.css'

/** "hoy", "mañana", "en 3 días", "el lunes 24". */
function whenText(today: LocalDate, date: LocalDate): string {
  const n = toEpochDay(date) - toEpochDay(today)
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n >= 2 && n <= 6) return `en ${n} días`
  return `el ${WEEKDAYS[dayOfWeek(date) - 1]} ${date.day}`
}

/** La línea de debajo del nombre: prueba gratis o cuándo se cobra (y si es urgente). */
function subline(c: NextCharge, today: LocalDate): [string, boolean] {
  const t = c.bill.trialEnds
  if (t != null && t >= toEpochDay(today)) {
    return [`Prueba gratis · acaba ${whenText(today, ofEpochDay(t))}`, t - toEpochDay(today) <= 2]
  }
  return [`Se cobra ${whenText(today, c.date)}`, c.daysFrom(today) <= 1]
}

/** Cuánto pagas en suscripciones y cuál es el próximo cobro. */
export function SubscriptionsCard({ subs, today, pending, onOpen }: { subs: NextCharge[]; today: LocalDate; pending: number; onOpen: () => void }) {
  const m = useMoney()
  const monthly = subs.reduce((a, s) => a + Bills.monthly(s.bill), 0)
  const next = subs[0] ?? null
  const shown = subs.slice(0, 3)
  const [line, urgent] = next ? subline(next, today) : ['', false]
  return (
    <div className="ex-card ex-subs" role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen() } }}>
      <div className="row" style={{ gap: 16 }}>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="ex-head-title">Tus suscripciones</div>
          <div className="small muted">{subs.length === 0 ? 'Apúntalas y te aviso antes de cada cobro' : `${m.fmt(monthly)} al mes · ${m.fmt(monthly * 12)} al año`}</div>
        </div>
        {shown.length > 0 ? (
          <div className="ex-stack" style={{ width: 40 + 24 * (shown.length - 1) }} aria-hidden="true">
            {shown.map((s, i) => (
              <span key={s.bill.id} className="ex-stack-logo" style={{ left: i * 24 }}><MerchantLogo note={s.bill.name} tag="SUBSCRIPTIONS" size={36} /></span>
            ))}
          </div>
        ) : (
          <span className="ex-head-ico" style={{ width: 40, height: 40, background: 'var(--pasto)', color: 'var(--prado)' }}><Icon name="add" size={24} /></span>
        )}
      </div>
      {next && (
        <div className={`ex-subs-next ${urgent ? 'urgent' : ''}`}>
          <Icon name="notificationsActive" size={16} style={{ flexShrink: 0, color: urgent ? 'var(--ubre-fuerte)' : 'var(--muted)' }} />
          <span className="grow ellipsis">{next.bill.name} · {line.charAt(0).toLowerCase() + line.slice(1)}</span>
          <span className="num" style={{ fontWeight: 600, flexShrink: 0 }}>{m.fmt(next.bill.amount)}</span>
        </div>
      )}
      {pending > 0 && (
        <div className="small ex-prado-text" style={{ fontWeight: 500, marginTop: 8 }}>{pending} {pending === 1 ? 'idea' : 'ideas'} para pagar menos</div>
      )}
    </div>
  )
}
