// "Tu futuro" (ForecastScreen de ActionPlanUi.kt): patrimonio a 30 años con 1.000 futuros posibles (p10–p90),
// hitos de vida, plan A/B, inflación y probabilidad de llegar a tu meta.
import { useMemo, useState } from 'react'
import { db, useSettings } from '../../../data/store'
import {
  ActionPlanner, Forecaster, LIFE_EVENT_KIND_INFO, LIFE_EVENT_KIND_VALUES, LifeEvent, makeLifeEvent, usePlanning,
  type ForecastInput, type LifeEventKind,
} from '../../../domain'
import type { LifeEvent as LifeEventT } from '../../../domain'
import { Overlay, Sheet, TextField, useMoney } from '../../components'
import { Icon } from '../../icons'
import { useNav, type OverlayRoute } from '../../nav'
import { PillButton, Section } from './shared'

export function ForecastScreen(_: { route: OverlayRoute }) {
  const nav = useNav()
  const money = useMoney()
  const settings = useSettings()
  const p = usePlanning()
  const base: ForecastInput = useMemo(() => ({
    netWorth: p.data.wealth.total, invested: p.data.wealth.invested, monthlyIncome: p.data.monthlyIncome,
    monthlySpend: ActionPlanner.averageMonthlySpend(p.data), events: [],
  }), [p.data])
  const eventsA = useMemo(() => LifeEvent.parseAll(settings.forecastRaw ?? ''), [settings.forecastRaw])
  const eventsB = useMemo(() => LifeEvent.parseAll(settings.forecastRawB ?? ''), [settings.forecastRawB])
  const target = settings.forecastTarget ?? 0

  const [adding, setAdding] = useState(false)
  const [editingTarget, setEditingTarget] = useState(false)
  // Plan A y plan B (como los escenarios de Origin) y ver los importes con inflación.
  const [planB, setPlanB] = useState(false)
  const [withInflation, setWithInflation] = useState(false)
  const events = planB ? eventsB : eventsA
  const save = (e: LifeEventT[]) => { if (planB) db.setForecastB(e); else db.setForecast(e, target) }
  const shown = (v: number, year: number) => (withInflation ? Forecaster.nominal(v, year) : v)

  const input: ForecastInput = useMemo(() => ({ ...base, events, target }), [base, events, target])
  const result = useMemo(() => Forecaster.run(input), [input])
  const other = useMemo(() => Forecaster.run({ ...base, events: planB ? eventsA : eventsB, target }), [base, eventsA, eventsB, planB, target])
  const baseline = useMemo(() => Forecaster.run({ ...base, events: [], target }), [base, target])
  const last = <T,>(a: T[]) => a[a.length - 1]
  const years = result.years
  const prob = result.successProbability
  const steps: number[] = []
  for (let y = 0; y <= years; y += 5) steps.push(y)

  return (
    <Overlay title="Tu futuro" onClose={nav.back}>
      <div className="og-ab" role="tablist">
        {([false, true] as const).map((b) => (
          <button key={String(b)} type="button" role="tab" aria-selected={planB === b} className={planB === b ? 'on' : ''} onClick={() => setPlanB(b)}>
            {b ? 'Plan B' : 'Plan A'}
          </button>
        ))}
      </div>

      <div className="og-fc-head">
        <div className="small muted">En {years} años tendrías unos</div>
        <div className="og-fc-num num">{money.fmt(shown(last(result.p50), years))}</div>
        <div className="muted" style={{ fontSize: 13, lineHeight: '18px' }}>
          entre {money.fmt(shown(last(result.p10), years))} y {money.fmt(shown(last(result.p90), years))} según cómo vayan las cosas
        </div>
        {(eventsB.length > 0 || planB) && (() => {
          const diff = last(result.p50) - last(other.p50)
          return (
            <div className="small" style={{ fontWeight: 600, marginTop: 4, color: diff >= 0 ? 'var(--gain)' : 'var(--loss)' }}>
              {planB ? 'Plan B' : 'Plan A'}: {money.fmt(Math.abs(shown(diff, years)))} {diff >= 0 ? 'más' : 'menos'} que {planB ? 'el A' : 'el B'}
            </div>
          )
        })()}
        <button type="button" className="og-text-btn og-infl" onClick={() => setWithInflation(!withInflation)}>
          {withInflation ? 'Con inflación del 3 % (euros de cada año) · tocar para euros de hoy' : 'En euros de hoy · tocar para verlo con inflación del 3 %'}
        </button>
      </div>

      <FanChart p10={result.p10} p50={result.p50} p90={result.p90} target={target} />

      <button type="button" className="og-card og-press og-target" onClick={() => setEditingTarget(true)}>
        <div className="grow" style={{ textAlign: 'left' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{target > 0 ? `Llegar a ${money.fmt(target)}` : 'No quedarte en negativo'}</div>
          <div className="muted" style={{ fontSize: 13 }}>{target > 0 ? 'Tu meta · toca para cambiarla' : 'Toca para ponerte una meta de patrimonio'}</div>
        </div>
        <div className="og-prob num" style={{ color: prob >= 0.7 ? 'var(--gain)' : prob >= 0.4 ? 'var(--prado)' : 'var(--loss)' }}>{Math.trunc(prob * 100)} %</div>
      </button>

      {events.length > 0 && (() => {
        const diff = last(result.p50) - last(baseline.p50)
        return <div style={{ fontSize: 15, lineHeight: '20px' }}>Con tus hitos, a {years} años tendrías {money.fmt(Math.abs(diff))} {diff >= 0 ? 'más' : 'menos'} que sin ellos.</div>
      })()}

      <Section title="Tus hitos" sub="Añade lo que planeas y mira cómo cambia todo">
        {events.map((e, i) => {
          const k = LIFE_EVENT_KIND_INFO[e.kind]
          return (
            <div key={i} className="row" style={{ gap: 8 }}>
              <div className="grow">
                <div style={{ fontSize: 15, fontWeight: 600 }}>{k.label}</div>
                <div className="muted" style={{ fontSize: 13 }}>
                  {(e.year === 0 ? 'Este año' : `Dentro de ${e.year} ${e.year === 1 ? 'año' : 'años'}`) + ' · ' + money.fmt(e.amount) + (k.oneOff ? '' : ' al mes') + (!k.oneOff && e.years > 0 ? ` durante ${e.years} años` : '')}
                </div>
              </div>
              <button type="button" className="og-x" aria-label="Quitar" onClick={() => save(events.filter((_, j) => j !== i))}><Icon name="close" size={16} /></button>
            </div>
          )
        })}
        <PillButton onClick={() => setAdding(true)}>Añadir un hito</PillButton>
      </Section>

      {/* Desglose año a año (cada 5 años): patrimonio y lo que sobra ese año. */}
      <Section title="Año a año" sub="Lo más probable y lo que sobra cada año">
        {steps.map((y) => {
          const flow = Forecaster.yearFlow(input, y)
          return (
            <div key={y} className="row" style={{ gap: 0 }}>
              <span className="grow muted" style={{ fontSize: 15 }}>{y === 0 ? 'Hoy' : `+${y} años`}</span>
              <span className="muted num" style={{ fontSize: 13 }}>{flow >= 0 ? '+' : '−'}{money.fmt(Math.abs(shown(flow, y)))}/año</span>
              <span className="num" style={{ fontSize: 15, fontWeight: 600, marginLeft: 12 }}>{money.fmt(shown(result.p50[y], y))}</span>
            </div>
          )
        })}
      </Section>

      <div className="tiny muted" style={{ lineHeight: '16px' }}>
        Supuestos: entran {money.fmt(base.monthlyIncome)} y salen {money.fmt(base.monthlySpend)} al mes (tu media); lo invertido rinde de media un 5 % al año con altibajos y lo ahorrado un 2 %; importes de hoy, sin inflación. Es una estimación, no una garantía ni una recomendación.
      </div>

      {adding && <AddEventSheet onClose={() => setAdding(false)} onAdd={(e) => { save([...events, e]); setAdding(false) }} />}
      {/* La meta es del plan A (en Android se guardaba junto a los hitos que estuvieras viendo). */}
      {editingTarget && <AmountSheet title="Tu meta de patrimonio" current={target} onClose={() => setEditingTarget(false)} onSave={(v) => { db.setForecast(eventsA, v); setEditingTarget(false) }} />}
    </Overlay>
  )
}

/** Abanico p10–p90 con la línea del escenario más probable y la meta discontinua. */
function FanChart({ p10, p50, p90, target }: { p10: number[]; p50: number[]; p90: number[]; target: number }) {
  const W = 300, H = 200
  const maxV = Math.max(...p90, target, 1), minV = Math.min(...p10, 0)
  const n = p50.length - 1
  const x = (i: number) => (W * i) / Math.max(1, n)
  const y = (v: number) => H * (1 - (v - minV) / (maxV - minV || 1))
  let area = `M${x(0)},${y(p90[0])}`
  for (let i = 1; i <= n; i++) area += ` L${x(i)},${y(p90[i])}`
  for (let i = n; i >= 0; i--) area += ` L${x(i)},${y(p10[i])}`
  area += ' Z'
  let mid = `M${x(0)},${y(p50[0])}`
  for (let i = 1; i <= n; i++) mid += ` L${x(i)},${y(p50[i])}`
  return (
    <div className="og-card og-fan">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} style={{ display: 'block', overflow: 'visible' }} aria-hidden="true">
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={area} style={{ fill: 'var(--pasto)' }} />
        <path d={mid} fill="none" style={{ stroke: 'var(--prado)' }} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {target > 0 && <line x1={0} x2={W} y1={y(target)} y2={y(target)} style={{ stroke: 'var(--gain)' }} strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="og-fan-axis">
        {['Hoy', '+10', '+20', '+30 años'].map((l) => <span key={l}>{l}</span>)}
      </div>
    </div>
  )
}

/** "Añadir un hito": tipo, cuándo, cuánto y (si es al mes) durante cuánto tiempo. */
function AddEventSheet({ onClose, onAdd }: { onClose: () => void; onAdd: (e: LifeEventT) => void }) {
  const [kind, setKind] = useState<LifeEventKind>('HOME')
  const [year, setYear] = useState(3)
  const [amount, setAmount] = useState('')
  const [duration, setDuration] = useState(0)
  const info = LIFE_EVENT_KIND_INFO[kind]
  const text = amount.replace(',', '.')
  const value = /^(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null
  return (
    <Sheet title="Añadir un hito" onClose={onClose}>
      <div className="form" style={{ gap: 16 }}>
        <div className="og-kinds">
          {LIFE_EVENT_KIND_VALUES.map((k) => (
            <button key={k} type="button" className={k === kind ? 'on' : ''} onClick={() => setKind(k)}>{LIFE_EVENT_KIND_INFO[k].label}</button>
          ))}
        </div>
        <div style={{ fontSize: 16, fontWeight: 600 }}>{year === 0 ? 'Este año' : `Dentro de ${year} ${year === 1 ? 'año' : 'años'}`}</div>
        <input className="og-slider" type="range" min={0} max={30} step={1} value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Cuándo" />
        <TextField label={info.amountLabel + (info.oneOff ? '' : ' (€/mes)')} value={amount} inputMode="decimal" onChange={(v) => setAmount(v.replace(/[^0-9.,]/g, ''))} />
        {!info.oneOff && kind !== 'RETIRE' && kind !== 'JOB' && (
          <>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{duration === 0 ? 'Para siempre' : `Durante ${duration} ${duration === 1 ? 'año' : 'años'}`}</div>
            <input className="og-slider" type="range" min={0} max={30} step={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} aria-label="Durante cuánto tiempo" />
          </>
        )}
        <PillButton onClick={() => { if (value != null) onAdd(makeLifeEvent(kind, year, value, duration)) }}>Añadir</PillButton>
      </div>
    </Sheet>
  )
}

function AmountSheet({ title, current, onClose, onSave }: { title: string; current: number; onClose: () => void; onSave: (v: number) => void }) {
  const [text, setText] = useState(current > 0 ? String(Math.trunc(current)) : '')
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="form" style={{ gap: 16 }}>
        <TextField label="Euros (0 = sin meta)" value={text} inputMode="numeric" autoFocus onChange={(v) => setText(v.replace(/\D/g, ''))} />
        <PillButton onClick={() => onSave(text === '' ? 0 : Number(text))}>Guardar</PillButton>
      </div>
    </Sheet>
  )
}
