// Pestaña Inicio (HomeScreen.kt, Android 595294f) y las pantallas que se abren desde ella: "¿Me lo compro?" y el chat.
// Orden: En el banco, viaje, últimos movimientos, suscripciones, Revolut, Pepe, edad financiera, gasto de la semana + ritmo del mes,
// avisos, límites, búsqueda, recibos, Pepe te recomienda, lectura semanal, hucha, retos, ingresos variables, anomalías, atajos y futuro.
// Los avisos de recibos (BillWatch) salen como avisos dentro de la app desde PlanningEffects (Perfil), no aquí.
import { useEffect, useMemo, useState } from 'react'
import { db, useDB, useSettings } from '../../data/store'
import { ofEpochDay, sameMonth, thisMonth, today as todayDate, ymOfEpoch } from '../../data/dates'
import {
  Anomalies, BillReminders, CashPlanner, Challenges, IncomeMath, LimitAlerts, OthersMoney, PepeBot, PepeSuggest, PulseCalculator, RevolutAsk, RoundUp,
  SubscriptionChecker, TodayLeft, Trips, TypicalSpend, UpcomingBills, usePlanning, WeeklyReader, isSaving,
} from '../../domain'
import type { PepeCtx } from '../../domain'
import { ep, lenOfMonth } from '../../domain/kt'
import { SERIES_COLORS, useMoney } from '../components'
import { ScreenHeader } from '../header'
import { Icon } from '../icons'
import { useNav } from '../nav'
import { BankHero, SetupCard } from './home/hero'
import { PulseHeader, PulseInfoSheet } from './home/pulse'
import { PepeCard, PepeChat, PepeTipCard } from './home/pepe'
import { AnomaliesCard, ExpectedIncomeNudge, LimitAlertCard, UpcomingBillsCard, WeeklyReadCard } from './home/cards'
import { FinancialAgeMini } from './home/age'
import { DetectedCard, FutureMiniCard, RecentMovesCard, ShortcutCard } from './home/lists'
import { BrandCard } from './home/shared'
import { ChallengeCard, RevolutAskCard, RoundUpCard, TagLimitsCard, TripCard } from './extras/cards'
import { SubscriptionsCard } from './extras/subs'
import { SpendSearchCard } from './extras/search'

export { PurchaseScreen } from './home/purchase'
export { ChatScreen } from './home/chat'

function greeting(): string {
  const h = new Date().getHours()
  return h >= 6 && h <= 13 ? 'Buenos días' : h >= 14 && h <= 20 ? 'Buenas tardes' : 'Buenas noches'
}

export function HomeScreen() {
  const nav = useNav()
  const s = useSettings()
  const m = useMoney()
  const p = usePlanning()
  const accounts = useDB((x) => x.accounts)
  const categories = useDB((x) => x.categories)
  const allExpenses = useDB((x) => x.expenses)
  const allIncomes = useDB((x) => x.incomes)
  const transfers = useDB((x) => x.transfers)
  const crypto = useDB((x) => x.crypto)
  const stocks = useDB((x) => x.stocks)
  const snapshots = useDB((x) => x.snapshots)

  const [pulseInfo, setPulseInfo] = useState<string | null>(null)
  const [pepeAsk, setPepeAsk] = useState<string | null>(null)

  const now = todayDate()
  const wealth = p.wealth
  const hasMoney = accounts.length > 0 || crypto.length > 0 || stocks.length > 0

  // Foto diaria del patrimonio (lo demás del init del ViewModel lo hace PlanningEffects).
  useEffect(() => { if (hasMoney) db.recordNetWorth(wealth.total) }, [wealth.total, hasMoney])

  const derived = useMemo(() => {
    const d = p.data
    const pulse = PulseCalculator.of(d, p.budget, p.bankPlan, m.fmt)
    const typical = TypicalSpend.of(d)
    const len = lenOfMonth(d.today)
    const alerts = p.budget ? LimitAlerts.check(d.today, d.expenses, d.bills, d.savingIds, {
      perDay: p.bankPlan?.perDay ?? p.safe.perDay,
      weekOptimal: p.budget.base / len * 7,
      tagMonthly: Object.fromEntries(p.budget.items.filter((it) => it.monthly >= 20).map((it) => [it.tag, it.monthly])),
    }, m.fmt) : []
    const cash = CashPlanner.of(d, s.bankBuffer)
    const left = TodayLeft.of(d, cash)
    const ctx: PepeCtx = { d, cash, goal: p.goals[0] ?? null, userName: s.userName, fmt: m.fmt }
    const pepeTip = PepeBot.tips(ctx)[0] ?? null
    const tip = cash ? PepeSuggest.of(d, cash, p.goals[0] ?? null, m.fmt) : null
    const upcoming = UpcomingBills.of(d)
    const bankTotal = d.accounts.filter((a) => a.type === 'BANK').reduce((a, x) => a + x.balance, 0)
    const weekly = WeeklyReader.of(d, m.fmt)
    const subs = BillReminders.upcoming(d, d.bills.filter((b) => BillReminders.isSubscription(b)))
    const subsCheck = SubscriptionChecker.of(d)
    const anomalies = Anomalies.find(d, m.fmt)
    const trip = Trips.active(d.today)
    const tripStatus = trip ? Trips.status(d, trip) : null
    const revolut = RevolutAsk.pending(d)[0] ?? null
    // Hucha de redondeo: los céntimos de la semana pasada, al ahorro.
    const roundWeek = ep(RoundUp.lastWeek(d.today))
    const round = RoundUp.of(d)
    const bankId = d.accounts.find((a) => a.type === 'BANK')?.id ?? null
    const saveId = d.accounts.filter((a) => isSaving(a)).reduce<typeof d.accounts[number] | null>((best, a) => (!best || a.balance > best.balance ? a : best), null)?.id ?? null
    // Retos de la vaca.
    const perDay = cash?.perDayBefore ?? 0
    const raw = s.challengeRaw.split('|')
    const ch = raw.length === 2 ? Challenges.byId(raw[0]) : null
    const startDay = raw.length === 2 && /^-?\d+$/.test(raw[1].trim()) ? Number(raw[1].trim()) : null
    const challenge = ch && startDay != null ? Challenges.status(d, ch, ofEpochDay(startDay), perDay) : null
    const litres = s.challengesDone.split(';').reduce((a, x) => a + (Challenges.byId(x.split('|')[0])?.litres ?? 0), 0)
    const suggestions = Challenges.suggest(d)
    return {
      pulse, typical, alerts, ctx, pepeTip, tip, upcoming, bankTotal, weekly, subs, subsCheck, anomalies, tripStatus, revolut,
      todayLeft: left ? left[1] : null, roundWeek, round, bankId, saveId, challenge, litres, suggestions,
    }
  }, [p, m.hidden, s.bankBuffer, s.userName, s.challengeRaw, s.challengesDone]) // eslint-disable-line react-hooks/exhaustive-deps

  const othersWhat = useMemo(() => OthersMoney.what(allIncomes)[0] ?? null, [allIncomes])
  const roundSaved = useMemo(() => transfers.filter((t) => t.note === 'Hucha de redondeo').reduce((a, t) => a + t.amount, 0), [transfers])

  // Reto cumplido: la vaca da su leche (una vez).
  const challengeDone = derived.challenge?.done === true ? derived.challenge.challenge : null
  useEffect(() => { if (challengeDone) db.completeChallenge(challengeDone) }, [s.challengeRaw]) // eslint-disable-line react-hooks/exhaustive-deps

  const weekKey = PepeSuggest.weekKey(now)
  const nudges = now.day >= 3 ? p.data.sources.filter((src) =>
    src.variable && IncomeMath.confirmedFor(src, thisMonth()) == null && now.day <= src.dayTo &&
    !allIncomes.some((i) => i.sourceId === src.id && sameMonth(ymOfEpoch(i.epochDay), thisMonth()))) : []
  const detected = allExpenses.find((e) => e.fromCard && sameMonth(ymOfEpoch(e.epochDay), thisMonth()) && Date.now() - e.createdAt < 24 * 3600_000) ?? null
  const usesPaste = allExpenses.some((e) => e.fromCard || e.sourceApp !== '')
  const pendingSubs = derived.subsCheck ? derived.subsCheck.actions.filter((a) => !s.reviewedSubs.includes(a.key)).length : 0

  return (
    <div className="screen hm">
      <ScreenHeader title={s.userName.trim() ? `Hola, ${s.userName.trim()}` : greeting()} />

      {!hasMoney ? <SetupCard /> : (
        <>
          <BankHero wealth={wealth} accounts={accounts} snapshots={snapshots} todayLeft={derived.todayLeft}
            othersHeld={p.data.othersHeld} othersWhat={othersWhat} />

          {derived.tripStatus && <TripCard s={derived.tripStatus} onEnd={() => db.endTrip()} />}

          <RecentMovesCard expenses={allExpenses} incomes={allIncomes} transfers={transfers} accounts={accounts}
            onMerge={(ids, n) => db.mergeExpenses(ids, n)} />

          <SubscriptionsCard subs={derived.subs} today={p.data.today} pending={pendingSubs} onOpen={() => nav.edit({ name: 'subscriptions' })} />

          {derived.revolut && (
            <RevolutAskCard key={derived.revolut.id} e={derived.revolut}
              onPick={(tag) => db.assignRevolut(derived.revolut!, tag)}
              onTransfer={() => nav.edit({ name: 'convertTransfer', expenseId: derived.revolut!.id })} />
          )}

          <PepeCard tip={derived.pepeTip} onAsk={(q) => setPepeAsk(q)} />

          <FinancialAgeMini age={p.age} onClick={() => nav.open({ name: 'age' })} />

          <PulseHeader p={derived.pulse} typical={derived.typical} onOpen={(k) => (k === 'rhythm' ? nav.setTab('BUDGET') : setPulseInfo(k))} />
          {derived.alerts.map((a) => <LimitAlertCard key={a.key} a={a} />)}

          {p.budget && <TagLimitsCard items={p.budget.items} onEdit={(tag) => nav.edit({ name: 'tagLimit', tag })} />}

          <SpendSearchCard />

          {derived.upcoming.length > 0 && <UpcomingBillsCard bills={derived.upcoming} bank={derived.bankTotal} today={p.data.today} />}

          {derived.tip && s.weeklyTip && s.pepeTipHiddenWeek !== weekKey && (
            <PepeTipCard tip={derived.tip}
              onMove={() => { const t = derived.tip!; db.moveMoney(t.fromId, t.toId, t.amount, 'Pepe: al ahorro') }}
              onLater={() => db.setSettings({ pepeTipHiddenWeek: weekKey })} />
          )}
          {derived.weekly && (
            <WeeklyReadCard r={derived.weekly} onLimit={(tag) => nav.edit({ name: 'tagLimit', tag })} onDetails={(tag) => nav.edit({ name: 'tagDetail', tag })} />
          )}

          {derived.round >= 0.5 && s.roundUpWeek !== derived.roundWeek && derived.bankId != null && derived.saveId != null && (
            <RoundUpCard amount={derived.round} saved={roundSaved}
              onMove={() => db.moveRoundUp(derived.bankId!, derived.saveId!, derived.round, derived.roundWeek)}
              onSkip={() => db.skipRoundUp(derived.roundWeek)} />
          )}

          <ChallengeCard active={derived.challenge && !derived.challenge.done ? derived.challenge : null} suggestions={derived.suggestions} litres={derived.litres}
            onStart={(c) => db.startChallenge(c.id)} onDrop={() => db.dropChallenge()} />

          {nudges.map((src) => <ExpectedIncomeNudge key={src.id} source={src} onSet={() => nav.edit({ name: 'expectedIncome', sourceId: src.id, month: thisMonth() })} />)}

          {derived.anomalies.length > 0 && <AnomaliesCard list={derived.anomalies} onOpen={(a) => a.expense && nav.edit({ name: 'expense', expense: a.expense })} />}

          <div className="grid2">
            <ShortcutCard title="¿Me lo compro?" sub="Mira cómo te afecta" icon="cart" color={SERIES_COLORS[4]} onClick={() => nav.open({ name: 'purchase' })} />
            <ShortcutCard title="Análisis" sub="Salud, fugas, hábitos…" icon="insights" color={SERIES_COLORS[1]} onClick={() => nav.open({ name: 'insights' })} />
          </div>

          <FutureMiniCard points={p.forecast.points.slice(0, 31)} onOpen={() => nav.open({ name: 'future' })} />
        </>
      )}

      {!usesPaste && (
        <BrandCard>
          <div className="hm-brand-title">Pega el aviso<br /><span style={{ color: '#34C77B' }}>y se apunta solo.</span></div>
          <div className="small" style={{ marginTop: 8, color: 'rgba(255,255,255,.8)' }}>
            Copia la notificación de tu banco o de Apple Pay después de pagar y pégala aquí: Ahorra, vaca saca el comercio y el importe, lo añade a tus movimientos y lo descuenta de tu cuenta.
          </div>
          <button className="hm-white-btn" onClick={() => nav.edit({ name: 'pastePayment' })}><Icon name="creditCard" size={16} /> Pegar aviso</button>
        </BrandCard>
      )}

      {detected && <DetectedCard e={detected} categories={categories} />}

      {pulseInfo && <PulseInfoSheet k={pulseInfo} p={derived.pulse} onClose={() => setPulseInfo(null)} />}
      {pepeAsk != null && (
        <PepeChat ctx={derived.ctx} first={pepeAsk.trim() || null} onClose={() => setPepeAsk(null)} />
      )}
    </div>
  )
}
