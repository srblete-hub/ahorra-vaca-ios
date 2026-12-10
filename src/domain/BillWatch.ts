// Port de la parte pura de payments/BillWatch.kt: qué avisos de recibos (y el resumen de la noche) tocan ahora,
// sin repetir los ya dados. En Android salen como notificaciones; en la web se pueden enseñar dentro de la app.
import { dow, ep } from './kt'
import { BillReminders } from './BillReminders'
import type { Reminder } from './BillReminders'
import { NightSummary } from './Extras'
import type { FinanceData } from './Insights'
import { WeekRecaps } from './ActionPlan'

export interface BillWatchResult {
  /** Avisos nuevos (cada uno sale una sola vez). */
  reminders: Reminder[]
  /** Nuevo valor de Settings.remindersDone ("clave|día en que se avisó"; se olvidan a los 60 días). */
  remindersDone: string[]
}

export const BillWatch = {
  /**
   * Avisos de recibos y suscripciones, y el resumen de la noche: unos días antes de cada cobro, cuando se acaba una prueba gratis
   * y cuando en el banco queda poco; el domingo desde las 19:00, el resumen de la semana (clave "week-…"). Solo de 9:00 a 23:00 (`hour` = hora actual, 0–23); el resumen, a partir de las 21:00.
   * `perDay` = lo que toca gastar al día (CashPlanner.of(...)?.perDayBefore si es > 0).
   */
  check(
    d: FinanceData,
    settings: { billRemindDays: number; nightSummary: boolean; remindersDone: string[] },
    hour: number,
    perDay: number | null,
    fmt: (v: number) => string,
  ): BillWatchResult {
    const today = ep(d.today)
    const saved = settings.remindersDone.filter((s) => {
      const day = Number(s.slice(s.lastIndexOf('|') + 1))
      return (Number.isFinite(day) ? day : 0) >= today - 60
    })
    if (hour < 9 || hour > 22) return { reminders: [], remindersDone: saved }
    const done = new Set(saved.flatMap((s) => s.slice(0, s.lastIndexOf('|') < 0 ? s.length : s.lastIndexOf('|')).split(',')))
    const reminders = BillReminders.due(d, settings.billRemindDays, done, fmt)
    // Resumen de la noche: a partir de las 21:00, una vez al día.
    if (settings.nightSummary && hour >= 21) {
      const night = NightSummary.of(d, perDay, fmt)
      if (!done.has(night.key)) reminders.push(night)
    }
    // Resumen de la semana: el domingo a partir de las 19:00.
    if (dow(d.today) === 7 && hour >= 19) {
      const week = WeekRecaps.reminder(d, fmt)
      if (!done.has(week.key)) reminders.push(week)
    }
    return { reminders, remindersDone: [...new Set([...saved, ...reminders.map((r) => `${r.key}|${today}`)])] }
  },
}
