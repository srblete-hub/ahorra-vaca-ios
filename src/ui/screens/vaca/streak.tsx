// Tu racha (StreakScreen de VacaLifeUi.kt, Android e44e4e2): días seguidos entrando a la app, el calendario del mes
// y las metas de racha que dan leche.
import { useSettings } from '../../../data/store'
import type { LocalDate } from '../../../data/dates'
import { capitalize, dayOfWeek, lengthOfMonth, MONTHS, today as todayDate, toEpochDay, WEEKDAYS_SHORT } from '../../../data/dates'
import { VacaPet, Visits } from '../../../domain'
import { Overlay } from '../../components'
import { Icon } from '../../icons'
import { useNav } from '../../nav'
import { CowHead, faceFor } from '../../cow'
import { MilkChip, VacaTitle } from './shared'

export function StreakScreen() {
  const nav = useNav()
  const s = useSettings()
  const today = todayDate()
  const v = Visits.of(Visits.parse(s.visitsRaw), toEpochDay(today))
  const face = faceFor(VacaPet.state(s.petHealth))
  return (
    <Overlay title={<VacaTitle>Tu racha</VacaTitle>} onClose={nav.back}>
      <div className="vc-streak-hero">
        <CowHead face={face} className="vc-streak-cow" />
        <div className="vc-streak-text">
          <div className="row" style={{ gap: 8 }}>
            <Icon name="fire" size={32} />
            <span className="vc-streak-num">{v.current}</span>
          </div>
          <div className="vc-streak-label">{v.current === 1 ? 'día seguido' : 'días seguidos'}</div>
          <div className="vc-streak-record">Récord: {v.record} {v.record === 1 ? 'día' : 'días'}</div>
        </div>
      </div>
      <p className="vc-body muted">
        Cuenta los días que entras a mirar tus cuentas. Un minuto al día basta: quien mira, gasta mejor. Si un día no entras, la racha vuelve a empezar y la vaca se pone triste.
      </p>
      <VisitCalendar days={v.days} today={today} />
      <div className="vc-card col" style={{ gap: 16 }}>
        <div className="vc-h2">Metas de racha</div>
        <div className="small muted">Cada meta te da leche, una sola vez.</div>
        {Visits.GOALS.map(([days, litres]) => {
          const done = v.record >= days
          return (
            <div key={days} className="row" style={{ gap: 16 }}>
              <span className={`vc-goal-dot${done ? ' done' : ''}`} role={done ? 'img' : undefined} aria-label={done ? 'Conseguida' : undefined}>
                {done ? <Icon name="check" size={24} /> : days}
              </span>
              <div className="grow">
                <div className="vc-goal-t">{days} días seguidos</div>
                {!done && v.nextGoal === days && <div className="small muted">Te faltan {days - v.current}</div>}
              </div>
              <MilkChip litres={litres} />
            </div>
          )
        })}
      </div>
    </Overlay>
  )
}

/** El mes con los días que has entrado marcados (VisitCalendar). */
function VisitCalendar({ days, today }: { days: Set<number>; today: LocalDate }) {
  const len = lengthOfMonth(today.year, today.month)
  const first = { year: today.year, month: today.month, day: 1 }
  const offset = dayOfWeek(first) - 1
  const firstEp = toEpochDay(first)
  const todayEp = toEpochDay(today)
  let count = 0
  for (const d of days) if (d >= firstEp && d < firstEp + len) count++
  const cells: Array<number | null> = [...Array(offset).fill(null), ...Array.from({ length: len }, (_, i) => i + 1)]
  while (cells.length % 7 !== 0) cells.push(null)
  return (
    <div className="vc-card">
      <div className="row">
        <div className="grow vc-h2">{capitalize(MONTHS[today.month - 1])}</div>
        <div className="small muted">{count} {count === 1 ? 'día' : 'días'}</div>
      </div>
      <div className="vc-cal" style={{ marginTop: 16 }} aria-hidden="true">
        {WEEKDAYS_SHORT.map((w) => <div key={w} className="vc-cal-head">{w}</div>)}
      </div>
      <div className="vc-cal" style={{ marginTop: 8 }} role="list" aria-label="Días que has entrado este mes">
        {cells.map((n, i) => {
          if (n == null) return <div key={i} />
          const ep = firstEp + n - 1
          const visited = days.has(ep)
          const isToday = ep === todayEp
          return (
            <div key={i} className="vc-cal-cell" role="listitem" aria-label={`${n}${visited ? ', entraste' : ''}`}>
              <span className={`vc-cal-day${visited ? ' on' : ''}${isToday && !visited ? ' today' : ''}${ep > todayEp ? ' future' : ''}`}>
                {visited ? <Icon name="fire" size={16} /> : n}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
