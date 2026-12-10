// Port de domain/ActionPlan.kt: "Tu plan" (comprobaciones de salud + acciones con euros), presupuesto sugerido,
// tus últimos 6 meses y el resumen de la semana.
import type { Account, Expense } from '../data/models'
import type { YearMonth } from '../data/dates'
import { average, ep, fixed, maxBy, maxOf, minusD, range, sumOf, ymBefore, ymLen, ymMinus } from './kt'
import { Classifier, SPEND_TAG_INFO, SPEND_TAG_VALUES, spendTag } from './Spend'
import type { SpendTag } from './Spend'
import { Budgeting } from './Budget'
import type { TagLimits } from './Budget'
import { byTag } from './Insights'
import type { FinanceData } from './Insights'
import { InvisibleMoney } from './Leaks'
import type { Reminder } from './BillReminders'

/** Una comprobación de salud: se cumple o no, con su porqué. */
export interface HealthCheck { title: string; detail: string; ok: boolean }

export type ActionArea = 'RESERVES' | 'SPENDING' | 'SUBSCRIPTIONS' | 'FEES' | 'CASHFLOW' | 'HOUSING'
export const ACTION_AREA_VALUES: ActionArea[] = ['RESERVES', 'SPENDING', 'SUBSCRIPTIONS', 'FEES', 'CASHFLOW', 'HOUSING']
export const ACTION_AREA_INFO: Record<ActionArea, { label: string }> = {
  RESERVES: { label: 'Reservas' }, SPENDING: { label: 'Gastos' }, SUBSCRIPTIONS: { label: 'Suscripciones' },
  FEES: { label: 'Comisiones' }, CASHFLOW: { label: 'Flujo de caja' }, HOUSING: { label: 'Vivienda' },
}

/** Adónde lleva el botón de cada acción. */
export type ActionTarget = 'WEALTH' | 'SUBSCRIPTIONS' | 'LIMITS' | 'INSIGHTS' | 'NONE'

/** Algo concreto que puedes hacer, con lo que te ahorraría (o ganarías) al año como mucho. `id` ya calculado (makeMoneyAction). */
export interface MoneyAction {
  area: ActionArea
  title: string
  detail: string
  yearly: number
  target: ActionTarget
  /** Identificador estable (sin cifras) para guardar si la marcaste como hecha, en marcha o descartada (Settings.actionStates). */
  id: string
}

export function makeMoneyAction(area: ActionArea, title: string, detail: string, yearly: number, target: ActionTarget): MoneyAction {
  return { area, title, detail, yearly, target, id: area + ':' + Classifier.normalize(title.replace(/[0-9]/g, '')).replace(/ /g, '') }
}

/** `yearly` (suma de las acciones) y `passed` (comprobaciones que se cumplen) ya calculados. */
export interface ActionPlan { score: number; checks: HealthCheck[]; actions: MoneyAction[]; yearly: number; passed: number }

export function makeActionPlan(score: number, checks: HealthCheck[], actions: MoneyAction[]): ActionPlan {
  return { score, checks, actions, yearly: sumOf(actions, (a) => a.yearly), passed: checks.filter((c) => c.ok).length }
}

const DELIVERY = ['glovo', 'just eat', 'uber eats', 'deliveroo', 'telepizza', 'dominos', 'domino s']
const isSavingAccount = (a: Account) => a.type === 'BANK_SAVINGS' || a.type === 'FUND' || a.type === 'HOME_SAVINGS'

function tagMonthly(d: FinanceData, tag: SpendTag): number {
  const closed = d.closedMonths(3)
  const months = closed.length === 0 ? [d.thisMonth] : closed
  return sumOf(months, (m) => sumOf(d.spendingIn(m).filter((e) => spendTag(e) === tag), (e) => e.amount)) / months.length
}

export const ActionPlanner = {
  /** Si no tienes cuenta de ahorro con interés, se calcula con un 2 % (lo que suele dar una cuenta remunerada; no es una recomendación). */
  DEFAULT_SAVINGS_RATE: 0.02,

  /** Gasto medio al mes de los últimos meses cerrados (o lo de este mes llevado a mes entero). */
  averageMonthlySpend(d: FinanceData): number {
    const closed = d.closedMonths(3).map((m) => d.spentIn(m)).filter((x) => x > 0)
    if (closed.length > 0) return average(closed)
    const day = Math.max(d.today.day, 1)
    return d.spentIn(d.thisMonth) / day * ymLen(d.thisMonth)
  },

  of(d: FinanceData, limits: TagLimits, fmt: (v: number) => string): ActionPlan {
    const income = d.monthlyIncome
    const spend = ActionPlanner.averageMonthlySpend(d)
    const checks: HealthCheck[] = []
    const pct = (x: number) => `${Math.trunc(x * 100)} %`
    const limitCount = Object.keys(limits).length

    if (income > 0) {
      const rate = (income - spend) / income
      checks.push({ title: 'Ahorras más del 10 % de lo que entra', detail: `Ahora apartas el ${pct(Math.max(rate, 0))} (te sobran ${fmt(Math.max(0, income - spend))} al mes).`, ok: rate >= 0.10 })
      checks.push({ title: 'Gastas menos de lo que entra', detail: `Entran ${fmt(income)} y salen ${fmt(spend)} al mes.`, ok: spend < income })
      const home = tagMonthly(d, 'HOME')
      if (home > 0) checks.push({ title: 'La vivienda, por debajo del 30 %', detail: `Se lleva el ${pct(home / income)} de lo que entra (${fmt(home)} al mes).`, ok: home / income <= 0.30 })
      const car = tagMonthly(d, 'TRANSPORT')
      if (car > 0) checks.push({ title: 'El transporte, por debajo del 20 %', detail: `Se lleva el ${pct(car / income)} de lo que entra (${fmt(car)} al mes).`, ok: car / income <= 0.20 })
    }
    checks.push({
      title: 'Tienes límites por categoría',
      detail: limitCount === 0 ? 'Pon un límite a lo que más se te va: abajo tienes uno sugerido.' : `Tienes ${limitCount} ${limitCount === 1 ? 'límite' : 'límites'} este mes.`,
      ok: limitCount > 0,
    })
    if (spend > 0) {
      const day = d.today.day; const len = ymLen(d.thisMonth)
      const soFar = d.spentIn(d.thisMonth); const pace = spend * day / len
      checks.push({ title: 'Vas a buen ritmo este mes', detail: `Llevas ${fmt(soFar)}; a estas alturas sueles llevar ${fmt(pace)}.`, ok: soFar <= pace * 1.1 })
      const cushion = d.wealth.savings
      checks.push({ title: 'Tienes un colchón de 3 meses', detail: `Tu ahorro (${fmt(cushion)}) cubre ${fixed(cushion / spend, 1)} meses de gastos.`, ok: cushion >= spend * 3 })
    }
    checks.push({ title: 'Sin deudas pendientes', detail: d.wealth.debts > 0 ? `Debes ${fmt(d.wealth.debts)}.` : 'No debes nada.', ok: d.wealth.debts <= 0 })
    const score = checks.length === 0 ? 0 : Math.trunc(100.0 * checks.filter((c) => c.ok).length / checks.length)

    const actions: MoneyAction[] = []
    // Dinero parado en la cuenta del banco (sin interés) por encima de lo que necesitas para el día a día.
    const bank = d.accounts.filter((a) => a.type === 'BANK')
    const idle = sumOf(bank.filter((a) => a.interestRate <= 0), (a) => a.balance) - d.othersHeld - Math.max(spend * 1.5, 300.0)
    if (idle > 300) {
      const best = maxOf(d.accounts.filter((a) => isSavingAccount(a) && a.interestRate > 0), (a) => a.interestRate) ?? null
      const rate = best != null ? best / 100 : ActionPlanner.DEFAULT_SAVINGS_RATE
      const where = best != null ? `tu cuenta de ahorro (al ${fixed(best, 2)} %)` : `una cuenta de ahorro remunerada (hacia el ${Math.trunc(ActionPlanner.DEFAULT_SAVINGS_RATE * 100)} %)`
      actions.push(makeMoneyAction(
        'RESERVES', `Tienes ${fmt(idle)} parados sin rentar`,
        `En el banco hay unos ${fmt(idle)} más de lo que necesitas para mes y medio de gastos. En ${where} te darían unos ${fmt(idle * rate)} al año, con el mismo acceso.`,
        idle * rate, 'WEALTH',
      ))
    }
    // Fugas: suscripciones, comisiones, compras repetidas y subidas de precio.
    const leaks = InvisibleMoney.find(d, fmt)
    const subs = leaks.filter((l) => l.kind === 'SUBSCRIPTION')
    if (subs.length > 0) actions.push(makeMoneyAction(
      'SUBSCRIPTIONS', `Revisa ${subs.length} ${subs.length === 1 ? 'suscripción' : 'suscripciones'}`,
      `Te cuestan ${fmt(sumOf(subs, (l) => l.yearly))} al año: ${subs.slice(0, 3).map((l) => l.name).join(', ')}${subs.length > 3 ? '…' : ''}. Cancela las que ya no uses.`,
      sumOf(subs, (l) => l.yearly), 'SUBSCRIPTIONS',
    ))
    const fees = leaks.filter((l) => l.kind === 'FEE')
    if (fees.length > 0) actions.push(makeMoneyAction(
      'FEES', 'Pagas comisiones al banco',
      `Unos ${fmt(sumOf(fees, (l) => l.yearly))} al año en comisiones. Muchas cuentas no cobran mantenimiento: pregunta en tu banco o mira otra.`,
      sumOf(fees, (l) => l.yearly), 'INSIGHTS',
    ))
    for (const l of leaks.filter((x) => x.kind === 'PRICE_UP').slice(0, 2)) {
      actions.push(makeMoneyAction('SUBSCRIPTIONS', `${l.name} ha subido de precio`, l.detail, l.yearly, 'SUBSCRIPTIONS'))
    }
    for (const l of leaks.filter((x) => x.kind === 'REPEATED').slice(0, 2)) {
      actions.push(makeMoneyAction('SPENDING', l.name, l.detail + '. Si lo reduces a la mitad, te ahorras lo que pone.', l.yearly / 2, 'INSIGHTS'))
    }
    // Comida a domicilio.
    const since = ep(minusD(d.today, 30))
    const month = d.spending.filter((e) => e.epochDay >= since)
    const delivery = sumOf(month.filter((e) => { const n = Classifier.normalize(e.note); return DELIVERY.some((k) => n.includes(k)) }), (e) => e.amount)
    if (delivery >= 20) actions.push(makeMoneyAction(
      'SPENDING', `Pedir comida te cuesta ${fmt(delivery)} al mes`,
      `Son ${fmt(delivery * 12)} al año. Pidiendo la mitad de veces te ahorrarías unos ${fmt(delivery * 6)}.`,
      delivery * 6, 'LIMITS',
    ))
    // Categorías que este mes van muy por encima de lo habitual.
    if (d.closedMonths(3).length > 0) {
      const day = Math.max(d.today.day, 5); const len = ymLen(d.thisMonth)
      for (const [tag, now] of byTag(d.spendingIn(d.thisMonth).filter((e) => !Budgeting.isFixed(e, d.bills)))) {
        const usual = tagMonthly(d, tag); const projected = now / day * len
        if (usual > 0 && projected > usual * 1.3 && projected - usual > 40) actions.push(makeMoneyAction(
          'SPENDING', `${SPEND_TAG_INFO[tag].label} va muy por encima de lo normal`,
          `A este ritmo acabarás el mes en ${fmt(projected)}; sueles gastar ${fmt(usual)}. Frenar ahora te ahorra unos ${fmt(projected - usual)} este mes.`,
          projected - usual, 'LIMITS',
        ))
      }
    }
    // Vivienda alta: aviso sin euros.
    if (income > 0) {
      const home = tagMonthly(d, 'HOME')
      if (home / income > 0.35) actions.push(makeMoneyAction(
        'HOUSING', `La vivienda se lleva el ${pct(home / income)}`,
        'Lo sano es no pasar del 30 %. No es fácil de cambiar, pero tenlo en cuenta si te mudas o renuevas el contrato.',
        0.0, 'NONE',
      ))
    }
    // sortedByDescending: estable.
    return makeActionPlan(score, checks, [...actions].sort((a, b) => b.yearly - a.yearly))
  },
}

// ---------- Presupuesto sugerido ----------

export interface SuggestedLimit { tag: SpendTag; usual: number; suggested: number }

export const SuggestedBudget = {
  /**
   * Un límite por categoría a partir de tus últimos 6 meses cerrados: la mediana de cada mes, redondeada a 10 €,
   * y un 10 % menos en lo que no es necesario (para que el presupuesto ya lleve ahorro dentro). Sin fijos.
   */
  of(d: FinanceData): SuggestedLimit[] {
    const months = d.closedMonths(6)
    if (months.length === 0) return []
    const perTag = SPEND_TAG_VALUES.filter((t) => t !== 'OTHER' && t !== 'HOME' && t !== 'SUBSCRIPTIONS').flatMap((tag): SuggestedLimit[] => {
      const values = months.map((m) => sumOf(d.spendingIn(m).filter((e) => spendTag(e) === tag && !Budgeting.isFixed(e, d.bills)), (e) => e.amount)).sort((a, b) => a - b)
      const n = values.length
      const median = n % 2 === 1 ? values[Math.trunc(n / 2)] : (values[n / 2 - 1] + values[n / 2]) / 2
      if (median < 15) return []
      const target = SPEND_TAG_INFO[tag].need ? median : median * 0.9
      return [{ tag, usual: median, suggested: Math.ceil(target / 10) * 10 }]
    })
    return [...perTag].sort((a, b) => b.usual - a.usual)
  },
}

// ---------- Últimos 6 meses ----------

/** `left` (= income − spent) ya calculado. */
export interface MonthFlow { month: YearMonth; income: number; spent: number; left: number }

export const CashFlowHistory = {
  /** Del más antiguo al actual: lo que entró, lo que salió y lo que sobró cada mes. */
  of(d: FinanceData, n = 6): MonthFlow[] {
    const first = d.firstMonth
    if (first == null) return []
    return range(0, n - 1).reverse().map((i) => ymMinus(d.thisMonth, i)).filter((m) => !ymBefore(m, first)).map((m) => {
      const income = sumOf(d.incomes.filter((i) => !i.notMine && d.inMonth(i.epochDay, m)), (i) => i.amount)
      const spent = d.spentIn(m)
      return { month: m, income, spent, left: income - spent }
    })
  },
}

// ---------- Resumen de la semana ----------

/** `change` ya calculado: (spent − previous) / previous, o null si la semana anterior no hubo gasto. */
export interface WeekRecap {
  spent: number
  previous: number
  received: number
  noSpendDays: number
  topTag: SpendTag | null
  topTagAmount: number
  biggest: Expense | null
  change: number | null
}

export const WeekRecaps = {
  /** Los últimos 7 días (hasta hoy) frente a los 7 anteriores. Sin alquiler ni fijos. */
  of(d: FinanceData): WeekRecap {
    const end = ep(d.today); const start = end - 6
    const variable = d.spending.filter((e) => !Budgeting.isFixed(e, d.bills))
    const week = variable.filter((e) => e.epochDay >= start && e.epochDay <= end)
    const prev = variable.filter((e) => e.epochDay >= start - 7 && e.epochDay <= start - 1)
    const top = byTag(week)[0]
    const days = new Set(week.map((e) => e.epochDay))
    const spent = sumOf(week, (e) => e.amount)
    const previous = sumOf(prev, (e) => e.amount)
    return {
      spent, previous,
      received: sumOf(d.incomes.filter((i) => !i.notMine && i.epochDay >= start && i.epochDay <= end), (i) => i.amount),
      noSpendDays: range(start, end).filter((x) => !days.has(x)).length,
      topTag: top?.[0] ?? null, topTagAmount: top?.[1] ?? 0, biggest: maxBy(week, (e) => e.amount) ?? null,
      change: previous > 0 ? (spent - previous) / previous : null,
    }
  },

  /** El aviso del domingo por la tarde. */
  reminder(d: FinanceData, fmt: (v: number) => string): Reminder {
    const r = WeekRecaps.of(d)
    const title = `Tu semana: ${fmt(r.spent)} gastados`
    const parts: string[] = []
    if (r.change != null) {
      const c = r.change
      parts.push(c <= 0 ? `${Math.trunc(-c * 100)} % menos que la semana anterior.` : `${Math.trunc(c * 100)} % más que la semana anterior.`)
    }
    if (r.topTag != null) parts.push(`Donde más: ${SPEND_TAG_INFO[r.topTag].label} (${fmt(r.topTagAmount)}).`)
    if (r.noSpendDays > 0) parts.push(`${r.noSpendDays} ${r.noSpendDays === 1 ? 'día' : 'días'} sin gastar.`)
    return { key: `week-${ep(d.today)}`, title, text: parts.join(' ') }
  },
}
