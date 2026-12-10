// Lo gastado cada día de los últimos 7 (DailySpendBars de AaveUi.kt, Android e44e4e2).
import { useEffect, useMemo, useState } from 'react'
import { capitalize as cap, dayOfWeek, plusDays, toEpochDay, WEEKDAYS, WEEKDAYS_SHORT } from '../../../data/dates'
import type { FinanceData } from '../../../domain'
import { Budgeting } from '../../../domain'
import { useMoney } from '../../components'

/**
 * Sin alquiler ni fijos. La barra de hoy, o la que toques, en azul fuerte, con una tarjetita encima con el día y el importe.
 */
export function DailySpendBars({ d }: { d: FinanceData }) {
  const m = useMoney()
  const days = useMemo(() => {
    const spent = new Map<number, number>()
    for (const e of d.spending) if (!Budgeting.isFixed(e, d.bills)) spent.set(e.epochDay, (spent.get(e.epochDay) ?? 0) + e.amount)
    return [6, 5, 4, 3, 2, 1, 0].map((n) => {
      const day = plusDays(d.today, -n)
      return [day, spent.get(toEpochDay(day)) ?? 0] as const
    })
  }, [d])
  const [picked, setPicked] = useState(days.length - 1)
  useEffect(() => { setPicked(days.length - 1) }, [days])
  const max = Math.max(1, ...days.map((x) => x[1]))
  const [day, value] = days[picked]
  const name = picked === days.length - 1 ? 'Hoy' : cap(WEEKDAYS[dayOfWeek(day) - 1])
  return (
    <div className="hm-bars">
      <div className="hm-bars-tip" aria-live="polite">
        <span className="hm-dot" style={{ background: 'var(--data)' }} />
        <span className="ellipsis">{name} · {value > 0 ? '−' + m.fmt(value) : 'sin gastos'}</span>
      </div>
      <div className="hm-bars-row">
        {days.map(([dd, v], i) => (
          <button key={i} type="button" className={`hm-bar${i === picked ? ' on' : ''}`}
            style={{ height: `${Math.min(1, Math.max(0.06, v / max)) * 100}%` }}
            aria-label={`${cap(WEEKDAYS[dayOfWeek(dd) - 1])}: ${v > 0 ? m.fmt(v) : 'sin gastos'}`} aria-pressed={i === picked}
            onClick={() => setPicked(i)} />
        ))}
      </div>
      <div className="hm-bars-labels" aria-hidden="true">
        {days.map(([dd], i) => <span key={i} className={i === picked ? 'on' : ''}>{WEEKDAYS_SHORT[dayOfWeek(dd) - 1]}</span>)}
      </div>
    </div>
  )
}
