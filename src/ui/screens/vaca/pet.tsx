// El prado (PetGameScreen de PetGameUi.kt, Android e44e4e2): la vaca como un juego. El cielo sigue su salud (sol, nubes,
// lluvia, tormenta; de noche, estrellas). Se le da leche arrastrando la botella hasta ella (o tocándola): corazones y un salto.
// Tocarla la acaricia. Desmayada se revive con VacaPet.litresToRevive. Abajo: cómo vas hoy y "Gana más leche".
import { tick } from '../../../native/haptics'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { db, useSettings } from '../../../data/store'
import { ofEpochDay, todayEpoch, toEpochDay } from '../../../data/dates'
import type { PetState } from '../../../domain'
import { Budgeting, CashPlanner, Challenges, Milk, PET_STATE_INFO, petAllowance, usePlanning, VacaPet, Visits } from '../../../domain'
import { prefersReducedMotion, Sheet, useMoney } from '../../components'
import { Icon } from '../../icons'
import { useNav } from '../../nav'
import { CowBody, faceFor, postureFor } from '../../cow'
import { useMilkWallet } from './shared'
import { MeadowScene } from './meadow'

/** Lo que llevas gastado hoy (sin fijos) frente a lo que te toca: decide cómo amanece la vaca mañana. */
interface PetToday { spent: number; allowance: number }
/** Una forma de ganar leche ahora mismo, con su progreso. */
interface PetQuest { title: string; detail: string; litres: number; progress: number; actionLabel?: string; action?: () => void }
interface Particle { id: number; kind: 0 | 1; x: number; y: number; dx: number; delay: number }

const MUUS = ['¡Muu!', 'Muuu ♥', '¿Me das leche?', '¡Qué gustito!', 'Hoy, gastos con cabeza', 'Muu muu', '¡Gracias por venir!']
const pick = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]
const buzz = () => { tick() }

export function PetGameScreen() {
  const nav = useNav()
  const s = useSettings()
  const p = usePlanning()
  const wallet = useMilkWallet()
  const health = s.petHealth
  const state = VacaPet.state(health)
  const visits = Visits.of(Visits.parse(s.visitsRaw), todayEpoch())

  // Cómo vas hoy y las misiones (lo que calcula MainScreen.kt para Overlay.PET).
  const today: PetToday = useMemo(() => {
    const t = toEpochDay(p.data.today)
    const spent = p.data.spending.filter((e) => !Budgeting.isFixed(e, p.data.bills) && e.epochDay === t).reduce((a, e) => a + e.amount, 0)
    return { spent, allowance: petAllowance(p) }
  }, [p])
  const quests: PetQuest[] = useMemo(() => {
    const out: PetQuest[] = []
    const perDay = CashPlanner.of(p.data, s.bankBuffer)?.perDayBefore ?? 0
    const raw = s.challengeRaw.split('|')
    const ch = raw.length === 2 ? Challenges.byId(raw[0]) : null
    const start = raw.length === 2 && /^-?\d+$/.test(raw[1].trim()) ? Number(raw[1].trim()) : null
    const active = ch && start != null ? Challenges.status(p.data, ch, ofEpochDay(start), perDay) : null
    if (active && !active.done && active.failedOn == null) {
      out.push({ title: `Reto: ${active.challenge.title}`, detail: `Día ${active.day} de ${active.challenge.days}`, litres: active.challenge.litres, progress: active.progress })
    } else {
      const c = Challenges.suggest(p.data)[0]
      if (c) out.push({ title: `Reto: ${c.title}`, detail: c.hint, litres: c.litres, progress: 0, actionLabel: 'Empezar reto', action: () => db.startChallenge(c.id) })
    }
    if (visits.nextGoal != null) {
      const g = visits.nextGoal
      out.push({ title: `Racha de ${g} días`, detail: `Llevas ${visits.current}. Entra cada día a mirar tus cuentas.`, litres: visits.nextReward ?? 0, progress: visits.current / g })
    }
    p.achievements.filter((a) => !a.unlocked).sort((a, b) => b.progress - a.progress).slice(0, 3).forEach((a) => {
      out.push({ title: `Logro: ${a.title}`, detail: a.description, litres: Milk.PER_ACHIEVEMENT, progress: a.progress })
    })
    return out
  }, [p, s.bankBuffer, s.challengeRaw, visits.nextGoal, visits.current, visits.nextReward])

  // Cuánta leche da cada toque de botella.
  const toFull = VacaPet.litresToFull(health)
  const toRevive = VacaPet.litresToRevive(health)
  const options = useMemo(() => {
    const l: Array<[string, number]> = []
    if (state === 'FAINTED') l.push(['Revivir', toRevive])
    l.push(['1 l', 1], ['5 l', 5])
    if (toFull > 0 && state !== 'FAINTED') l.push(['Llenar', toFull])
    return l.filter((o) => o[1] > 0)
  }, [state, toRevive, toFull])
  const [picked, setPicked] = useState(0)
  useEffect(() => { setPicked(0) }, [state])
  const amount = options[picked]?.[1] ?? 0
  const canFeed = amount >= 1 && amount <= wallet.balance && toFull > 0

  const cowRef = useRef<HTMLDivElement>(null)
  const jumpRef = useRef<HTMLDivElement>(null)
  const [particles, setParticles] = useState<Particle[]>([])
  const pid = useRef(0)
  const [bubble, setBubble] = useState<{ text: string; key: number } | null>(null)
  const [questsOpen, setQuestsOpen] = useState(false)

  useEffect(() => {
    if (!bubble) return
    const t = window.setTimeout(() => setBubble(null), 2200)
    return () => window.clearTimeout(t)
  }, [bubble])
  const say = (text: string) => setBubble((b) => ({ text, key: (b?.key ?? 0) + 1 }))

  const burst = useCallback((n: number, kind: 0 | 1) => {
    const r = cowRef.current?.getBoundingClientRect()
    if (!r) return
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2
    const add: Particle[] = Array.from({ length: n }, (_, i) => ({
      id: ++pid.current, kind, x: cx + (Math.random() - 0.5) * r.width * 0.6, y: cy - r.height * 0.1, dx: (Math.random() - 0.5) * 160, delay: i * 60,
    }))
    setParticles((cur) => [...cur, ...add])
  }, [])

  const feed = () => {
    if (!canFeed) { buzz(); say(wallet.balance < amount ? 'No tienes leche… ¡completa un reto!' : 'Ya estoy llena ♥'); return }
    db.feedPet(amount, wallet.balance)
    buzz()
    burst(amount >= 5 ? 10 : 5, 0); burst(4, 1)
    say(state === 'FAINTED' ? '¡He vuelto! Gracias ♥' : pick(['¡Ñam!', '¡Qué rica!', 'Muuu ♥']))
    // Un salto: sube en 180 ms y vuelve con un muelle que rebota un poco.
    if (!prefersReducedMotion()) jumpRef.current?.animate?.([
      { transform: 'translateY(0)', offset: 0 },
      { transform: 'translateY(-48px)', offset: 0.25, easing: 'cubic-bezier(0.2, 0, 0.6, 1)' },
      { transform: 'translateY(0)', offset: 0.6 },
      { transform: 'translateY(-10px)', offset: 0.78 },
      { transform: 'translateY(0)', offset: 1 },
    ], { duration: 720, easing: 'ease-out' })
  }
  const pet = () => {
    buzz()
    burst(3, 0)
    say(state === 'FAINTED' ? 'Zzz… (dame leche)' : pick(MUUS))
  }

  // Pantalla completa: sin desplazar lo de detrás, Escape (teclado) vuelve.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !questsOpen) nav.back() }
    window.addEventListener('keydown', k)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', k) }
  }, [nav, questsOpen])

  // La vaca cabe en el hueco que queda (344 de ancho como mucho).
  const areaRef = useRef<HTMLDivElement>(null)
  const [cowW, setCowW] = useState(344)
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const fit = () => setCowW(Math.max(180, Math.min(344, el.clientWidth - 16, ((el.clientHeight - 8) * 200) / 140)))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const over = today.spent > today.allowance
  return createPortal(
    <div className="overlay vc-pet" role="dialog" aria-modal="true" aria-label="El prado">
      <MeadowScene state={state} />
      <div className="vc-pet-col">
        {/* Cabecera: volver, salud y leche. */}
        <div className="vc-pet-top">
          <button type="button" className="vc-glass-btn" aria-label="Volver" onClick={nav.back}><Icon name="back" size={22} /></button>
          <span className="grow" />
          <button type="button" className="vc-pet-milk" aria-label={`${wallet.balance} litros. Canjear`} onClick={() => nav.replace({ name: 'milk', tab: 'canjear' })}>
            <span className="vc-drop big"><Icon name="waterDrop" size={18} /></span>
            <span>{wallet.balance} l</span>
            <Icon name="storefront" size={20} style={{ color: 'var(--prado)' }} />
          </button>
        </div>
        <div className="vc-pet-status">
          <div className="row">
            <div className="grow">
              <div className="vc-pet-state">{PET_STATE_INFO[state].label}</div>
              <div className="vc-pet-days">{visits.days.size} {visits.days.size === 1 ? 'día' : 'días'} en el prado · racha de {visits.current}</div>
            </div>
            <Hearts health={health} />
          </div>
          <HealthBar health={health} />
        </div>

        {/* La vaca en el prado. */}
        <div className="vc-pet-area" ref={areaRef}>
          <div className="vc-pet-sway" style={{ width: cowW }}>
            <div ref={jumpRef}>
              <div ref={cowRef} className="vc-pet-cow" role="button" tabIndex={0} aria-label="La vaca" onClick={pet}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pet() } }}>
                <CowBody posture={postureFor(state)} face={faceFor(state, over)} />
              </div>
            </div>
            {state === 'FAINTED' && <Zzz />}
          </div>
          {bubble && <div key={bubble.key} className="vc-bubble" role="status">{bubble.text}</div>}
        </div>

        {/* Panel de abajo: dar leche. */}
        <div className="vc-pet-panel">
          <div className="row" style={{ gap: 16 }}>
            <Bottle enabled={canFeed} cowRef={cowRef} onDrop={feed} />
            <div className="grow">
              <div className="vc-feed-t">{state === 'FAINTED' ? 'Se ha desmayado' : toFull === 0 ? 'Está llena' : 'Dale leche'}</div>
              <div className="vc-feed-s">
                {wallet.balance === 0 ? 'No te queda leche: gánala con retos, logros y tu racha.'
                  : state === 'FAINTED' ? `Con ${toRevive} l se levanta. Arrastra la botella hasta ella.`
                    : `Arrastra la botella hasta la vaca. Cada litro le da ${VacaPet.PER_LITRE} de salud.`}
              </div>
            </div>
          </div>
          <div className="vc-options" role="radiogroup" aria-label="Cuánta leche">
            {options.map(([label, l], i) => {
              const on = i === picked
              return (
                <button key={label} type="button" role="radio" aria-checked={on} className={`vc-option${on ? ' on' : ''}${l <= wallet.balance ? '' : ' poor'}`} onClick={() => setPicked(i)}>
                  <span className="vc-option-t">{label}</span>
                  <span className="vc-option-s">{label === '1 l' || label === '5 l' ? `+${l * VacaPet.PER_LITRE}` : `${l} l`}</span>
                </button>
              )
            })}
          </div>
          <TodayLine t={today} />
          <button type="button" className="vc-quests-btn" onClick={() => setQuestsOpen(true)}>
            <Icon name="waterDrop" size={20} />
            <span className="grow" style={{ textAlign: 'left' }}>Gana más leche</span>
            <span className="vc-quests-n">{quests.length} misiones</span>
          </button>
        </div>
      </div>

      {/* Corazones y gotas por encima de todo. */}
      {particles.map((pt) => (
        <span key={pt.id} className={`vc-particle k${pt.kind}`} aria-hidden="true"
          style={{ left: pt.x, top: pt.y, animationDelay: `${pt.delay}ms`, ['--dx' as string]: `${pt.dx}px` }}
          onAnimationEnd={() => setParticles((cur) => cur.filter((x) => x.id !== pt.id))}>
          <Icon name={pt.kind === 0 ? 'heart' : 'waterDrop'} size={pt.kind === 0 ? 28 : 20} />
        </span>
      ))}

      {questsOpen && (
        <Sheet title="Gana más leche" onClose={() => setQuestsOpen(false)}>
          <div className="col" style={{ gap: 12 }}>
            <div className="small muted">La leche es lo que salva a la vaca los días que se te va la mano. Guárdala para cuando la necesite.</div>
            {quests.map((q, i) => <QuestRow key={i} q={q} onAction={() => setQuestsOpen(false)} />)}
          </div>
        </Sheet>
      )}
    </div>,
    document.body,
  )
}

/** Cinco corazones, 20 de salud cada uno. */
function Hearts({ health }: { health: number }) {
  return (
    <div className="vc-hearts" role="img" aria-label={`Salud ${health} de 100`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const full = health >= (i + 1) * 20 - 10
        return <Icon key={i} name={full ? 'heart' : 'favoriteBorder'} size={22} style={{ color: full ? '#FF5A7A' : '#C9C9D1' }} />
      })}
    </div>
  )
}

const HEALTH_COLOR: Record<PetState, string> = { HAPPY: '#3CC98A', OK: '#4F8CFF', LOW: '#F2B705', WEAK: '#F87171', FAINTED: '#F87171' }

function HealthBar({ health }: { health: number }) {
  return (
    <div className="row" style={{ gap: 8, marginTop: 12 }}>
      <div className="vc-hbar"><span style={{ width: `${Math.max(0, Math.min(100, health))}%`, background: HEALTH_COLOR[VacaPet.state(health)] }} /></div>
      <span className="vc-hbar-n">{health}/100</span>
    </div>
  )
}

/** Las "z" que suben cuando está desmayada. */
function Zzz() {
  return (
    <div className="vc-zzz" aria-hidden="true">
      {[0, 1, 2].map((i) => <span key={i} style={{ fontSize: 16 + i * 6, animationDelay: `${-i * 600}ms` }}>z</span>)}
    </div>
  )
}

/** La botella de leche: se arrastra con el dedo hasta la vaca (o se toca) y vuelve a su sitio al soltarla. */
function Bottle({ enabled, cowRef, onDrop }: { enabled: boolean; cowRef: RefObject<HTMLDivElement | null>; onDrop: () => void }) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const start = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null)
  const ref = useRef<HTMLButtonElement>(null)
  const down = (e: RPointerEvent<HTMLButtonElement>) => {
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* nada */ }
  }
  const move = (e: RPointerEvent<HTMLButtonElement>) => {
    const st = start.current
    if (!st || st.id !== e.pointerId) return
    const dx = e.clientX - st.x, dy = e.clientY - st.y
    if (!st.moved && Math.hypot(dx, dy) < 6) return
    st.moved = true
    setDrag({ x: dx, y: dy })
  }
  const up = (e: RPointerEvent<HTMLButtonElement>) => {
    const st = start.current
    start.current = null
    if (!st || st.id !== e.pointerId) return
    if (!st.moved) { onDrop(); setDrag(null); return }
    // El centro de la botella al soltar: dentro de la vaca (con 24 de margen) = le das la leche.
    const b = ref.current?.getBoundingClientRect()
    const c = cowRef.current?.getBoundingClientRect()
    if (b && c) {
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2
      if (cx >= c.left - 24 && cx <= c.right + 24 && cy >= c.top - 24 && cy <= c.bottom + 24) onDrop()
    }
    setDrag(null)
  }
  const cancel = () => { start.current = null; setDrag(null) }
  const lifted = drag != null
  return (
    <button ref={ref} type="button" className={`vc-bottle${enabled ? ' on' : ''}${lifted ? ' lifted' : ''}`} aria-label="Botella de leche"
      style={{ transform: lifted ? `translate(${drag.x}px, ${drag.y}px) scale(1.15) rotate(-12deg)` : undefined }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
      onClick={(e) => { if (e.detail === 0) onDrop() /* teclado; con el dedo ya lo hace onPointerUp */ }}>
      <MilkBottle full={enabled} />
    </button>
  )
}

function MilkBottle({ full }: { full: boolean }) {
  const d = 'M25 45 Q25 32 38 27 L38 16 L62 16 L62 27 Q75 32 75 45 L75 90 Q75 97 68 97 L32 97 Q25 97 25 90 Z'
  return (
    <svg viewBox="0 0 100 100" width="44" height="44" aria-hidden="true">
      <path d={d} fill={full ? '#FFFFFF' : '#F0F0F3'} />
      <path d={d} fill="none" stroke="#000" strokeOpacity="0.13" strokeWidth="4.5" />
      <rect x="35" y="6" width="30" height="12" rx="9" fill="#4F8CFF" />
      <rect x="25" y="56" width="50" height="18" fill="#F7B7C3" />
    </svg>
  )
}

function TodayLine({ t }: { t: PetToday }) {
  const m = useMoney()
  const over = t.spent > t.allowance
  return (
    <div className={`vc-today${over ? ' over' : ''}`}>
      {over
        ? `Hoy llevas ${m.fmt(t.spent)} de ${m.fmt(t.allowance)}: si no frenas, mañana la vaca perderá ${VacaPet.OVER_DAY} de salud.`
        : `Hoy vas bien: llevas ${m.fmt(t.spent)} de ${m.fmt(t.allowance)}. Si sigues así, mañana gana ${VacaPet.GOOD_DAY}.`}
    </div>
  )
}

function QuestRow({ q, onAction }: { q: PetQuest; onAction: () => void }) {
  return (
    <div className="vc-quest">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="vc-quest-t">{q.title}</div>
          <div className="vc-quest-d">{q.detail}</div>
        </div>
        <span className="vc-quest-chip"><span className="vc-drop sm"><Icon name="waterDrop" size={12} /></span>+{q.litres} l</span>
      </div>
      <div className="vc-qbar"><span style={{ width: `${Math.max(0, Math.min(1, q.progress)) * 100}%` }} /></div>
      {q.action && q.actionLabel && (
        <button type="button" className="vc-cta small" onClick={() => { q.action!(); onAction() }}>{q.actionLabel}</button>
      )}
    </div>
  )
}
