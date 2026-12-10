// "Tu plan" (ActionPlanScreen de ActionPlanUi.kt): nota de salud con sus comprobaciones, acciones con lo que te
// ahorrarían al año, presupuesto sugerido de un toque, tus últimos 6 meses, tu semana y la entrada a "Tu futuro".
import { useEffect, useMemo, useState } from 'react'
import { db, useSettings } from '../../../data/store'
import { MONTHS_SHORT } from '../../../data/dates'
import {
  ACTION_AREA_INFO, ActionPlanner, Budgeting, CashFlowHistory, Lessons, MoneyFlows, SPEND_TAG_INFO, SuggestedBudget,
  WeekRecaps, spendTag, usePlanning, type ActionPlan, type ActionTarget, type MonthFlow, type WeekRecap,
} from '../../../domain'
import { Overlay, prefersReducedMotion, useMoney } from '../../components'
import { Icon } from '../../icons'
import { useNav, type OverlayRoute } from '../../nav'
import { MoneyFlowCard } from './cards'
import { Line, PillButton, Section, TextAction, compactK } from './shared'

export function ActionPlanScreen(_: { route: OverlayRoute }) {
  const nav = useNav()
  const money = useMoney()
  const settings = useSettings()
  const p = usePlanning()
  const limits = useMemo(() => Budgeting.parseLimits(settings.tagLimitsRaw), [settings.tagLimitsRaw])
  const plan = useMemo(() => ActionPlanner.of(p.data, limits, money.fmt), [p.data, limits, money.hidden, money.currency]) // eslint-disable-line react-hooks/exhaustive-deps
  const suggested = useMemo(() => SuggestedBudget.of(p.data), [p.data])
  const flows = useMemo(() => CashFlowHistory.of(p.data), [p.data])
  const week = useMemo(() => WeekRecaps.of(p.data), [p.data])
  const flow = useMemo(() => MoneyFlows.of(p.data), [p.data])
  const states = settings.actionStates ?? {}
  const [showClosed, setShowClosed] = useState(false)

  // Las hechas y descartadas se apartan (como en Origin); las "en marcha" siguen a la vista.
  const open = plan.actions.filter((a) => states[a.id] !== 'done' && states[a.id] !== 'dismissed')
  const closed = plan.actions.filter((a) => states[a.id] === 'done' || states[a.id] === 'dismissed')
  const n = open.length

  const onTarget = (t: ActionTarget) => {
    switch (t) {
      case 'WEALTH': nav.closeAllOverlays(); nav.setTab('WEALTH'); break
      case 'LIMITS': nav.closeAllOverlays(); nav.setTab('BUDGET'); break
      case 'SUBSCRIPTIONS':
        // En Android abre Inicio y la hoja de suscripciones; aquí, tras cerrar las pantallas (el historial va aparte).
        nav.closeAllOverlays(); nav.setTab('HOME')
        window.setTimeout(() => nav.edit({ name: 'subscriptions' }), 250)
        break
      case 'INSIGHTS': nav.replace({ name: 'insights' }); break
      case 'NONE': break
    }
  }

  return (
    <Overlay title="Tu plan" onClose={nav.back}>
      <div className="og-hero-text">
        {n === 0
          ? 'Todo en orden: no hemos encontrado nada que mejorar ahora.'
          : `Hemos encontrado ${n} ${n === 1 ? 'acción' : 'acciones'} que pueden ahorrarte hasta ${money.fmt(open.reduce((a, x) => a + x.yearly, 0))} al año`}
      </div>
      <HealthScoreCard plan={plan} />
      {open.length > 0 && <div className="og-h2">Qué hacer</div>}
      {[...open, ...(showClosed ? closed : [])].map((a) => {
        const st = states[a.id] as string | undefined
        return (
          <div key={a.id} className="og-card og-action">
            <div className="row" style={{ gap: 8 }}>
              <div className="grow og-action-area">
                {ACTION_AREA_INFO[a.area].label + (st === 'doing' ? ' · en marcha' : st === 'done' ? ' · hecha' : st === 'dismissed' ? ' · descartada' : '')}
              </div>
              {a.yearly > 0 && <span className="og-gain-chip num">{money.fmt(a.yearly)}/año</span>}
            </div>
            <div className="og-action-title">{a.title}</div>
            <div className="og-action-detail">{a.detail}</div>
            <div className="og-action-row">
              {a.target !== 'NONE' && <TextAction bold color="var(--prado)" onClick={() => onTarget(a.target)}>Ver</TextAction>}
              {st == null || st === 'doing' ? (
                <>
                  {st == null && <TextAction color="var(--muted)" onClick={() => db.setActionState(a.id, 'doing')}>En marcha</TextAction>}
                  <TextAction color="var(--gain)" onClick={() => db.setActionState(a.id, 'done')}>Hecha</TextAction>
                  <TextAction color="var(--muted)" onClick={() => db.setActionState(a.id, 'dismissed')}>Descartar</TextAction>
                </>
              ) : (
                <TextAction color="var(--prado)" onClick={() => db.setActionState(a.id, null)}>Volver a la lista</TextAction>
              )}
            </div>
          </div>
        )
      })}
      {closed.length > 0 && (
        <div>
          <TextAction bold color="var(--prado)" onClick={() => setShowClosed(!showClosed)}>
            {showClosed ? 'Ocultar hechas y descartadas' : `${closed.length} hechas o descartadas · ver`}
          </TextAction>
        </div>
      )}
      <MoneyFlowCard income={flow[0]} flows={flow[1]} />
      {suggested.length > 0 && (
        <Section title="Presupuesto sugerido" sub="Con tus últimos 6 meses: lo normal en cada cosa, con un 10 % menos en lo que no es necesario.">
          {suggested.slice(0, 8).map((s) => (
            <div key={s.tag} className="row" style={{ gap: 0 }}>
              <span className="grow ellipsis" style={{ fontSize: 15 }}>{SPEND_TAG_INFO[s.tag].label}</span>
              <span className="muted num" style={{ fontSize: 13, flexShrink: 0 }}>sueles {money.fmt(s.usual)}</span>
              <span className="num" style={{ fontSize: 15, fontWeight: 600, marginLeft: 12, flexShrink: 0 }}>{money.fmt(s.suggested)}</span>
            </div>
          ))}
          <PillButton onClick={() => db.applySuggestedLimits(suggested)}>Poner estos límites</PillButton>
        </Section>
      )}
      {flows.length > 0 && <CashFlowCard flows={flows} />}
      <WeekCard w={week} />
      <PillButton onClick={() => nav.open({ name: 'week' })}>Ver tu semana en historias</PillButton>
      <button type="button" className="og-card og-press og-link-card" onClick={() => nav.open({ name: 'learn' })}>
        <div className="og-section-title">Aprende</div>
        <div className="og-section-sub">Lecciones de 1 minuto; acierta y la vaca te da leche ({(settings.lessonsDone ?? []).length}/{Lessons.ALL.length})</div>
      </button>
      <button type="button" className="og-card og-press og-link-card og-future-card" onClick={() => nav.open({ name: 'forecast' })}>
        <div className="og-section-title">Tu futuro</div>
        <div className="og-future-text">Mira cómo cambia tu patrimonio si compras casa, tienes un hijo, cambias de trabajo o te jubilas, y qué probabilidad tienes de llegar a tu meta.</div>
      </button>
      <div className="tiny muted" style={{ lineHeight: '18px' }}>Son cálculos con tus datos y reglas fijas; no es asesoramiento financiero ni una recomendación.</div>
    </Overlay>
  )
}

/** Nota de 0 a 100 en un arco de 270° y la lista de comprobaciones (HealthScoreCard). */
function HealthScoreCard({ plan }: { plan: ActionPlan }) {
  const [shown, setShown] = useState(prefersReducedMotion() ? plan.score / 100 : 0)
  useEffect(() => { const id = requestAnimationFrame(() => setShown(plan.score / 100)); return () => cancelAnimationFrame(id) }, [plan.score])
  const color = plan.score >= 75 ? 'var(--gain)' : plan.score >= 50 ? 'var(--prado)' : plan.score >= 30 ? '#F2B705' : 'var(--loss)'
  // Arco de 135° a 405° (en sentido horario desde las 3), como drawArc de Compose.
  const size = 88, sw = 10, r = (size - sw) / 2, cx = size / 2
  const pt = (deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cx + r * Math.sin((deg * Math.PI) / 180)] as const
  const [x0, y0] = pt(135), [x1, y1] = pt(45)
  const arc = `M${x0},${y0} A${r},${r} 0 1 1 ${x1},${y1}`
  return (
    <div className="og-card og-section">
      <div className="row" style={{ gap: 16 }}>
        <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
            <path d={arc} fill="none" stroke="var(--chip)" strokeWidth={sw} strokeLinecap="round" />
            <path d={arc} fill="none" style={{ stroke: color }} strokeWidth={sw} strokeLinecap="round" pathLength={1}
              strokeDasharray={`${Math.max(0.0001, shown)} 2`} className="og-score-arc" opacity={shown <= 0 ? 0 : 1} />
          </svg>
          <div className="og-score num">{plan.score}</div>
        </div>
        <div className="grow">
          <div style={{ fontSize: 18, fontWeight: 700 }}>Salud financiera</div>
          <div className="small muted">Cumples {plan.passed} de {plan.checks.length} comprobaciones</div>
        </div>
      </div>
      {plan.checks.map((c, i) => (
        <div key={i} className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <span className="og-check" style={{ background: c.ok ? 'color-mix(in srgb, var(--gain) 15%, transparent)' : 'color-mix(in srgb, var(--loss) 12%, transparent)', color: c.ok ? 'var(--gain)' : 'var(--loss)' }}>
            <Icon name={c.ok ? 'check' : 'close'} size={16} />
          </span>
          <div className="grow">
            <div style={{ fontSize: 15, fontWeight: 500 }}>{c.title}</div>
            <div className="muted" style={{ fontSize: 13, lineHeight: '18px' }}>{c.detail}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Entró, salió y sobró en cada uno de los últimos 6 meses. */
function CashFlowCard({ flows }: { flows: MonthFlow[] }) {
  const money = useMoney()
  const max = Math.max(1, ...flows.map((f) => Math.max(f.income, f.spent)))
  const total = flows.reduce((a, f) => a + f.left, 0)
  const h = (v: number) => `${Math.min(1, Math.max(0.03, v / max)) * 100}%`
  return (
    <Section title="Tus últimos 6 meses" sub="Lo que entró, lo que salió y lo que sobró">
      <div className="og-cash-bars">
        {flows.map((f, i) => (
          <div key={i} className="og-cash-pair">
            <span style={{ height: h(f.income), background: 'color-mix(in srgb, var(--gain) 80%, transparent)' }} />
            <span style={{ height: h(f.spent), background: 'var(--prado)' }} />
          </div>
        ))}
      </div>
      <div className="og-cash-labels">
        {flows.map((f, i) => (
          <div key={i}>
            <div className="tiny muted">{MONTHS_SHORT[f.month.month - 1]}</div>
            <div className="num" style={{ fontSize: 11, fontWeight: 600, color: f.left >= 0 ? 'var(--gain)' : 'var(--loss)' }}>
              {money.hidden ? '••' : (f.left >= 0 ? '+' : '−') + compactK(Math.abs(f.left))}
            </div>
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="og-dot" style={{ background: 'var(--gain)' }} /><span className="muted" style={{ fontSize: 13 }}>Entró</span>
        <span className="og-dot" style={{ background: 'var(--prado)', marginLeft: 10 }} /><span className="muted" style={{ fontSize: 13 }}>Salió</span>
        <span className="grow" />
        <span className="num" style={{ fontSize: 13, fontWeight: 600, color: total >= 0 ? 'var(--gain)' : 'var(--loss)' }}>Sobró {money.fmt(total)}</span>
      </div>
    </Section>
  )
}

function WeekCard({ w }: { w: WeekRecap }) {
  const money = useMoney()
  const c = w.change
  return (
    <Section title="Tu semana" sub="Los últimos 7 días, sin alquiler ni fijos">
      <div className="og-big num">{money.fmt(w.spent)}</div>
      {c != null && (
        <div className="small" style={{ fontWeight: 600, color: c <= 0 ? 'var(--gain)' : 'var(--loss)' }}>
          {c <= 0 ? `${Math.trunc(-c * 100)} % menos que la semana anterior` : `${Math.trunc(c * 100)} % más que la semana anterior`}
        </div>
      )}
      {w.topTag != null && <Line label="Donde más" value={`${SPEND_TAG_INFO[w.topTag].label} · ${money.fmt(w.topTagAmount)}`} />}
      {w.biggest != null && <Line label="El gasto más grande" value={`${w.biggest.note.trim() || SPEND_TAG_INFO[spendTag(w.biggest)].label} · ${money.fmt(w.biggest.amount)}`} />}
      <Line label="Días sin gastar" value={`${w.noSpendDays}`} />
      {w.received > 0 && <Line label="Entró" value={money.fmt(w.received)} />}
    </Section>
  )
}
