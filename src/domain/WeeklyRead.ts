// Port de domain/WeeklyRead.kt: "Lectura semanal" de en qué se te fue el dinero.
import type { Expense } from '../data/models'
import type { LocalDate } from '../data/dates'
import { dow, ep, fixed, groupBy, maxBy, minusD, minusWeeks, monday, plusD, range, sumOf } from './kt'
import { Merchants } from './Merchants'
import { SPEND_TAG_INFO, SPEND_TAG_VALUES, spendTag } from './Spend'
import type { SpendTag } from './Spend'
import { Budgeting } from './Budget'
import type { FinanceData } from './Insights'

/** Un hallazgo de la semana: título, explicación, comprobaciones y la categoría a la que afecta. */
export interface WeeklyInsight { tag: SpendTag; title: string; detail: string; checks: string[]; suggestedWeekly: number | null; up: boolean }

/** "Lectura semanal": en qué se te fue el dinero esta semana frente a lo normal. Sin IA. */
export interface WeeklyRead { from: LocalDate; to: LocalDate; insights: WeeklyInsight[] }

function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b)
  if (s.length === 0) return 0
  const h = Math.trunc(s.length / 2)
  return s.length % 2 === 1 ? s[h] : (s[h - 1] + s[h]) / 2
}

export const WeeklyReader = {
  /**
   * Gastos que van "a golpes": no se gastan cada semana (la gasolina, la ropa, un viaje…). Compararlos semana a
   * semana engaña: una semana sin repostar y otra con 30 € darían "+100 %". Estos se miran por meses.
   */
  LUMPY: new Set<SpendTag>([
    'TRANSPORT', 'CLOTHES', 'SHOPPING', 'TRAVEL', 'HEALTH', 'SPORT', 'GIFTS', 'EDUCATION', 'PETS', 'HOME', 'SUBSCRIPTIONS',
  ]),

  of(d: FinanceData, fmt: (v: number) => string): WeeklyRead | null {
    const today = d.today
    const mon = monday(today)
    const variable = d.spending.filter((e) => !Budgeting.isFixed(e, d.bills))
    if (d.expenses.length === 0) return null
    const first = Math.min(...d.expenses.map((e) => e.epochDay))
    const sumIn = (tag: SpendTag, from: LocalDate, to: LocalDate): Expense[] =>
      variable.filter((e) => spendTag(e) === tag && e.epochDay >= ep(from) && e.epochDay <= ep(to))
    const total = (l: Expense[]) => sumOf(l, (e) => e.amount)

    // Semanas anteriores completas que ya existían en la app.
    const weeks = range(1, 8).map((i) => minusWeeks(mon, i)).filter((w) => ep(w) >= first)
    const partOfWeek = dow(today) / 7.0

    const insights: WeeklyInsight[] = []
    for (const tag of SPEND_TAG_VALUES.filter((t) => t !== 'OTHER')) {
      const label = SPEND_TAG_INFO[tag].label
      if (WeeklyReader.LUMPY.has(tag)) {
        // Últimos 30 días frente a la media de los tres periodos de 30 días anteriores.
        const periods = range(1, 3).map((i) => minusD(today, 30 * i)).filter((end) => ep(minusD(end, 29)) >= first)
        if (periods.length < 2) continue
        const now = sumIn(tag, minusD(today, 29), today)
        const spent = total(now)
        const avg = sumOf(periods, (end) => total(sumIn(tag, minusD(end, 29), end))) / periods.length
        const diff = spent - avg
        if (Math.abs(diff) < 25) continue
        // Que caigan dos repostajes en un mes es normal: solo cuenta si un pago es mucho mayor de lo habitual
        // o si hay bastantes más pagos de los que sueles hacer.
        const lo = ep(minusD(today, 30 * periods.length + 29)), hi = ep(minusD(today, 29))
        const before = variable.filter((e) => spendTag(e) === tag && e.epochDay >= lo && e.epochDay < hi)
        const usualTicket = median(before.map((e) => e.amount))
        const usualCount = before.length / periods.length
        const bigTicket = now.some((e) => usualTicket > 0 && e.amount > usualTicket * 2 && e.amount - usualTicket >= 25)
        const manyMore = now.length >= usualCount + 2
        const muchLess = diff < 0 && avg > 0 && -diff / avg >= 0.5
        if (!bigTicket && !manyMore && !muchLess) continue
        const up = diff > 0
        const top = maxBy(now, (e) => e.amount)
        const merchant = top ? (Merchants.clean(top.note).trim() === '' ? 'un pago' : Merchants.clean(top.note)) : ''
        insights.push({
          tag,
          title: up ? `${label}: ${fmt(diff)} más este mes` : `${label}: ${fmt(-diff)} menos este mes`,
          detail: `En los últimos 30 días llevas ${fmt(spent)} y lo normal son unos ${fmt(avg)}` +
            (top && up && top.amount >= diff * 0.6 ? `. Casi todo es ${merchant} (${fmt(top.amount)})` : '') + '.',
          checks: ['Se mide por meses: es un gasto que no se hace cada semana', `Media de ${periods.length} meses`],
          suggestedWeekly: up ? Math.ceil(avg / 4.33 / 5) * 5 : null, up,
        })
      } else {
        // Gasto de diario: esta semana frente a la mediana de tus semanas (un mes raro no la tuerce).
        if (weeks.length < 3) continue
        const perWeek = weeks.map((w) => total(sumIn(tag, w, plusD(w, 6))))
        // Solo si es un gasto habitual: aparece en al menos la mitad de las semanas.
        if (perWeek.filter((v) => v > 0).length * 2 < perWeek.length) continue
        const now = sumIn(tag, mon, today)
        const spent = total(now)
        const usual = median(perWeek)
        const expected = usual * partOfWeek
        const diff = spent - expected
        if (Math.abs(diff) < 15) continue
        const pct = expected >= 20 ? diff / expected * 100 : null
        if (pct != null && Math.abs(pct) < 30) continue
        const up = diff > 0
        const night = now.filter((e) => { const h = new Date(e.createdAt).getHours(); return h >= 22 || h < 5 }).length
        const topPlace = maxBy([...groupBy(now, (e) => Merchants.clean(e.note)).entries()], ([, v]) => v.length)
        const checks: string[] = []
        if (up && night * 2 > now.length && now.length >= 3) checks.push('Sobre todo de noche')
        checks.push(`Frente a tu semana habitual (${weeks.length} semanas)`)
        const limit = up ? Math.ceil(usual / 5) * 5 : null
        if (limit != null && limit > 0) checks.push(`Límite sugerido: ${fmt(limit)}/semana`)
        insights.push({
          tag,
          title: pct == null && up ? `${label}: ${fmt(diff)} más esta semana`
            : pct == null ? `${label}: ${fmt(-diff)} menos esta semana`
              : up ? `${label} sube un ${fixed(pct, 0)} % esta semana`
                : `${label} baja un ${fixed(Math.abs(pct), 0)} % esta semana`,
          detail: `${now.length} ${now.length === 1 ? 'pago' : 'pagos'}` +
            (topPlace && topPlace[1].length >= 2 ? `, sobre todo en ${topPlace[0]}` : '') +
            (up ? `. Son ${fmt(diff)} más que en tu semana habitual a estas alturas.` : `. Llevas ${fmt(-diff)} menos que en una semana habitual.`),
          checks, suggestedWeekly: limit, up,
        })
      }
    }
    // sortedByDescending { up }: primero las subidas, orden estable.
    const sorted = [...insights].sort((a, b) => Number(b.up) - Number(a.up))
    if (sorted.length === 0) return null
    return { from: mon, to: today, insights: sorted.slice(0, 5) }
  },
}
