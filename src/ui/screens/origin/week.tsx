// "Tu semana en historias" (WeekStoriesScreen de OriginUi.kt): el resumen de la semana en 5 páginas a pantalla
// completa. Se pasa deslizando (como el pager de Android) o tocando: a la derecha la siguiente, a la izquierda la anterior.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { useSettings } from '../../../data/store'
import { WEEKDAYS_SHORT, dayOfWeek, ofEpochDay, toEpochDay } from '../../../data/dates'
import { BillReminders, Budgeting, SPEND_TAG_INFO, WeekRecaps, spendTag, usePlanning } from '../../../domain'
import { prefersReducedMotion, useMoney } from '../../components'
import { Icon } from '../../icons'
import { useNav, type OverlayRoute } from '../../nav'
import './origin.css'

const PAGES = 5
const GREEN = '#7CF0A8', PINK = '#FF9FB1', LILAC = '#A99CFF'

export function WeekStoriesScreen(_: { route: OverlayRoute }) {
  const nav = useNav()
  const money = useMoney()
  const settings = useSettings()
  const p = usePlanning()
  const d = p.data
  const week = useMemo(() => WeekRecaps.of(d), [d])
  const todayEp = toEpochDay(d.today)
  const days = useMemo(() => [6, 5, 4, 3, 2, 1, 0].map((i) => {
    const day = todayEp - i
    return [day, d.spending.filter((e) => e.epochDay === day && !Budgeting.isFixed(e, d.bills)).reduce((a, e) => a + e.amount, 0)] as const
  }), [d, todayEp])
  const netWorth = useMemo(() => [...[...d.snapshots].sort((a, b) => a.epochDay - b.epochDay).slice(-60).map((s) => s.total), d.wealth.total], [d])
  const upcoming = useMemo(() => BillReminders.upcoming(d).filter((c) => { const n = c.daysFrom(d.today); return n >= 0 && n <= 7 }), [d])
  const portfolio = useMemo(() => {
    const invested = d.wealth.invested
    if (invested <= 0) return null
    const dc = settings.dayChanges ?? {}
    const part = (v: number, ch: number | undefined) => v * ((ch ?? 0) / (100 + (ch ?? 0)))
    const today = d.stocks.reduce((a, s) => a + part(s.shares * s.price, dc[s.ticker]), 0) + d.crypto.reduce((a, c) => a + part(c.amount * c.price, dc[c.symbol]), 0)
    return [invested, today] as const
  }, [d, settings.dayChanges])

  const pager = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  const go = (i: number) => {
    const el = pager.current
    if (!el || i < 0 || i >= PAGES) return
    el.scrollTo({ left: i * el.clientWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }
  const onTap = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    go(e.clientX - r.left < r.width * 0.3 ? page - 1 : page + 1)
  }

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') nav.back()
      else if (e.key === 'ArrowRight') go(page + 1)
      else if (e.key === 'ArrowLeft') go(page - 1)
    }
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', key) }
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const signed = (v: number) => (money.hidden ? money.fmt(v) : (v >= 0 ? '+' : '−') + money.fmt(Math.abs(v)))
  const maxDay = Math.max(1, ...days.map(([, v]) => v))

  const pages = [
    <>
      <div className="og-st-soft">Tu semana</div>
      <div className="og-st-num num" style={{ fontSize: 48 }}>{money.fmt(week.spent)}</div>
      <div className="og-st-soft" style={{ fontSize: 16 }}>gastados en 7 días (sin fijos)</div>
      {week.change != null && (
        <div style={{ fontSize: 18, fontWeight: 600, color: week.change <= 0 ? GREEN : PINK }}>
          {week.change <= 0 ? `${Math.trunc(-week.change * 100)} % menos que la semana anterior 👏` : `${Math.trunc(week.change * 100)} % más que la semana anterior`}
        </div>
      )}
      {week.topTag != null && <div style={{ fontSize: 16 }}>Donde más: {SPEND_TAG_INFO[week.topTag].label} · {money.fmt(week.topTagAmount)}</div>}
    </>,
    <>
      <div className="og-st-soft">Día a día</div>
      <div className="og-st-num" style={{ fontSize: 32 }}>{week.noSpendDays} {week.noSpendDays === 1 ? 'día' : 'días'} sin gastar</div>
      <div className="og-st-bars">
        {days.map(([day, v]) => <span key={day} style={{ height: `${Math.min(1, Math.max(0.04, v / maxDay)) * 100}%`, background: v <= 0 ? GREEN : LILAC }} />)}
      </div>
      <div className="og-st-days">
        {days.map(([day]) => <span key={day}>{WEEKDAYS_SHORT[dayOfWeek(ofEpochDay(day)) - 1]}</span>)}
      </div>
      {week.biggest != null && <div style={{ fontSize: 15 }}>El más grande: {week.biggest.note.trim() || SPEND_TAG_INFO[spendTag(week.biggest)].label} · {money.fmt(week.biggest.amount)}</div>}
    </>,
    <>
      <div className="og-st-soft">Tu patrimonio</div>
      <div className="og-st-num num" style={{ fontSize: 40 }}>{money.fmt(netWorth[netWorth.length - 1] ?? 0)}</div>
      {netWorth.length >= 2 && (() => {
        const ch = netWorth[netWorth.length - 1] - netWorth[0]
        const min = Math.min(...netWorth), mx = Math.max(min + 1, ...netWorth)
        const W = 300, H = 160
        const path = netWorth.map((v, i) => `${i === 0 ? 'M' : 'L'}${(W * i) / (netWorth.length - 1)},${H * (1 - (v - min) / (mx - min))}`).join(' ')
        return (
          <>
            <div style={{ fontSize: 16, color: ch >= 0 ? GREEN : PINK }}>{signed(ch)} en los últimos meses</div>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} style={{ display: 'block', overflow: 'visible' }} aria-hidden="true">
              <path d={path} fill="none" stroke={LILAC} strokeWidth={4} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
          </>
        )
      })()}
    </>,
    <>
      <div className="og-st-soft">Lo que viene</div>
      <div className="og-st-num" style={{ fontSize: 32 }}>{upcoming.length === 0 ? 'Nada esta semana' : `${upcoming.length} ${upcoming.length === 1 ? 'cobro' : 'cobros'} en 7 días`}</div>
      {upcoming.slice(0, 6).map((c, i) => (
        <div key={i} className="row" style={{ fontSize: 16, gap: 8 }}>
          <span className="grow ellipsis">{c.bill.name}</span>
          <span className="og-st-soft num" style={{ fontSize: 16 }}>{money.fmt(c.bill.amount)}</span>
        </div>
      ))}
      {week.received > 0 && <div style={{ fontSize: 15, color: GREEN }}>Esta semana entraron {money.fmt(week.received)}</div>}
    </>,
    <>
      <div className="og-st-soft">Tu cartera</div>
      {portfolio == null
        ? <div className="og-st-num" style={{ fontSize: 24 }}>No tienes inversiones apuntadas</div>
        : (
          <>
            <div className="og-st-num num" style={{ fontSize: 40 }}>{money.fmt(portfolio[0])}</div>
            <div style={{ fontSize: 18, color: portfolio[1] >= 0 ? GREEN : PINK }}>{signed(portfolio[1])} hoy</div>
          </>
        )}
      <div className="og-st-soft" style={{ fontSize: 13 }}>Solo para mirar: no es una recomendación de inversión.</div>
    </>,
  ]

  return createPortal(
    <div className="og-stories" role="dialog" aria-modal="true" aria-label="Tu semana en historias">
      <div
        ref={pager}
        className="og-st-pager"
        onScroll={(e) => { const el = e.currentTarget; setPage(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))) }}
        onClick={onTap}
      >
        {pages.map((content, i) => (
          <section key={i} className="og-st-page" aria-hidden={i !== page}>
            <div className="og-st-content">{content}</div>
          </section>
        ))}
      </div>
      {/* Barritas de progreso arriba, como en las historias. */}
      <div className="og-st-progress">
        {Array.from({ length: PAGES }, (_, i) => <span key={i} style={{ opacity: i <= page ? 0.9 : 0.25 }} />)}
      </div>
      <button type="button" className="og-st-close" aria-label="Cerrar" onClick={nav.back}><Icon name="close" size={20} /></button>
    </div>,
    document.body,
  )
}
