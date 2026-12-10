// Port de ActionPlanTest.kt (más comprobaciones del generador de Kotlin replicado en Forecast.ts).
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import type { Expense, Income } from '../../data/models'
import { makeFinanceData } from '../Insights'
import { ActionPlanner, CashFlowHistory, SuggestedBudget, WeekRecaps } from '../ActionPlan'
import { Forecaster, KotlinRandom, LifeEvent, makeLifeEvent } from '../Forecast'
import { minusD, plusD, plusM, withDayOfMonth } from '../kt'
import { acc, cat, ed, exp, inc } from './helpers'

const f2 = (v: number) => `${v.toFixed(2)} €`

describe('ActionPlanTest', () => {
  const today = ld(2026, 12, 15)

  /** 6 meses: cobra 2.000 €, gasta 1.200 € (600 de alquiler, 300 de súper, 200 de bares, 100 de Glovo). */
  const data = (bank = 8000.0, savings = 1000.0) => {
    const expenses: Expense[] = []; const incomes: Income[] = []
    let id = 1
    for (let m = 1; m <= 6; m++) {
      const start = withDayOfMonth(plusM(today, -m), 1)
      incomes.push(inc(id++, null, 2000.0, 'Nómina', ed(plusD(start, 1)), 1))
      expenses.push(exp(id++, 1, 600.0, 'Alquiler piso', ed(plusD(start, 2))))
      expenses.push(exp(id++, 1, 300.0, 'Mercadona', ed(plusD(start, 5))))
      expenses.push(exp(id++, 1, 200.0, 'Bar Manolo cervezas', ed(plusD(start, 10))))
      expenses.push(exp(id++, 1, 100.0, 'Glovo pedido', ed(plusD(start, 12))))
    }
    expenses.push(exp(id++, 1, 60.0, 'Glovo pedido', ed(minusD(today, 3))))
    return makeFinanceData({
      today, accounts: [acc(1, 'Santander', 'BANK', bank), acc(2, 'Ahorro', 'BANK_SAVINGS', savings, { interestRate: 3.0 })],
      crypto: [], stocks: [], categories: [cat(1, 'Gastos', 70.0)], expenses, incomes, sources: [], bills: [], snapshots: [],
    })
  }

  it('checksAndScore', () => {
    const plan = ActionPlanner.of(data(), {}, f2)
    const byTitle = new Map(plan.checks.map((c) => [c.title, c]))
    expect(byTitle.get('Ahorras más del 10 % de lo que entra')!.ok).toBe(true) // 40 %
    expect(byTitle.get('Gastas menos de lo que entra')!.ok).toBe(true)
    expect(byTitle.get('La vivienda, por debajo del 30 %')!.ok).toBe(true) // 600 / 2000 = 30 %
    expect(byTitle.get('Tienes límites por categoría')!.ok).toBe(false)
    expect(byTitle.get('Tienes un colchón de 3 meses')!.ok).toBe(false) // 1.000 € < 3 × 1.200 €
    expect(plan.score).toBe(Math.trunc(100.0 * plan.passed / plan.checks.length))
  })

  it('idleCashInTheBankIsAnActionAtYourSavingsRate', () => {
    const plan = ActionPlanner.of(data(8000.0), {}, f2)
    const idle = plan.actions.find((a) => a.area === 'RESERVES')!
    // 8.000 − 1,5 × 1.200 (gasto medio) = 6.200 € parados; al 3 % de tu cuenta de ahorro = 186 € al año.
    expect(Math.abs(idle.yearly - 186.0)).toBeLessThanOrEqual(0.5)
    expect(ActionPlanner.of(data(1500.0), {}, () => '').actions.some((a) => a.area === 'RESERVES')).toBe(false)
  })

  it('deliveryIsAnAction', () => {
    const plan = ActionPlanner.of(data(), {}, f2)
    expect(plan.actions.some((a) => a.title.startsWith('Pedir comida'))).toBe(true)
    expect(plan.actions.every((a, i) => i === 0 || plan.actions[i - 1].yearly >= a.yearly)).toBe(true) // ordenadas de más a menos
  })

  it('suggestedBudgetUsesTheMedianAndTrimsWhatIsNotNeeded', () => {
    const s = new Map(SuggestedBudget.of(data()).map((x) => [x.tag, x]))
    expect(s.get('SUPER')!.suggested).toBeCloseTo(300.0, 2) // necesario: igual
    expect(s.get('FOOD')!.suggested).toBeCloseTo(270.0, 2) // bares + Glovo 300 → −10 %
    expect(s.has('HOME')).toBe(false) // el alquiler no lleva límite
  })

  it('cashFlowHistoryHasSixMonths', () => {
    const f = CashFlowHistory.of(data())
    expect(f.length).toBe(6)
    expect(f[0].left).toBeCloseTo(800.0, 2)
    expect(f[f.length - 1].month).toEqual({ year: 2026, month: 12 })
  })

  it('forecastGrowsAndEventsChangeIt', () => {
    const base = { netWorth: 10000.0, invested: 2000.0, monthlyIncome: 2000.0, monthlySpend: 1500.0, events: [], years: 30, target: 100000.0 }
    const r = Forecaster.run(base)
    const last = (l: number[]) => l[l.length - 1]
    expect(last(r.p10) <= last(r.p50) && last(r.p50) <= last(r.p90)).toBe(true)
    expect(last(r.p50)).toBeGreaterThan(10000.0 + 500.0 * 12 * 30) // ahorra 500 €/mes durante 30 años y algo rinde
    const withHome = Forecaster.run({ ...base, events: [makeLifeEvent('HOME', 5, 40000.0)] })
    expect(last(withHome.p50)).toBeLessThan(last(r.p50))
    expect(withHome.successProbability).toBeLessThanOrEqual(r.successProbability)
    // Los hitos se guardan y se leen igual.
    const ev = [makeLifeEvent('CHILD', 2, 400.0), makeLifeEvent('RETIRE', 30, 1200.0)]
    expect(LifeEvent.parseAll(LifeEvent.encodeAll(ev))).toEqual(ev)
  })

  it('weekRecapComparesWithThePreviousWeek', () => {
    const r = WeekRecaps.of(data())
    expect(r.spent).toBeCloseTo(60.0, 2)
    expect(r.topTag).toBe('FOOD')
  })

  // Extra (web): el generador replica kotlin.random.Random(seed) (XorWow) y el Monte Carlo es determinista.
  it('kotlinRandomIsDeterministicAndInRange', () => {
    const a = new KotlinRandom(7); const b = new KotlinRandom(7)
    const xs = Array.from({ length: 1000 }, () => a.nextDouble())
    expect(xs).toEqual(Array.from({ length: 1000 }, () => b.nextDouble()))
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
    // Valores de referencia sacados de kotlin-stdlib 2.2.0 en la JVM: Random(7).nextInt() ×2, nextDouble(); Random(-5).nextDouble().
    const k = new KotlinRandom(7)
    expect(k.nextInt()).toBe(-182312124)
    expect(k.nextInt()).toBe(11901178)
    expect(k.nextDouble()).toBe(0.547970330306276)
    expect(new KotlinRandom(-5).nextDouble()).toBe(0.3869525710697367)
    const base = { netWorth: 5000, invested: 1000, monthlyIncome: 1500, monthlySpend: 1400, events: [] }
    expect(Forecaster.run(base)).toEqual(Forecaster.run(base))
  })
})
