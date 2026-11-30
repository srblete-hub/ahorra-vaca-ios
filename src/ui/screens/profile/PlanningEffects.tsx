// Efectos del init de FinanceViewModel.kt: guarda límites y círculos de hoy, apunta los logros nuevos y los celebra.
// Además, lo que en Android hace BillWatch con notificaciones (avisos de recibos y el resumen de la noche): en la web
// no hay notificaciones, así que salen como avisos dentro de la app, cada uno una sola vez (Settings.remindersDone).
import { useEffect, useRef, useState } from 'react'
import { db, getState, toast } from '../../../data/store'
import { BillWatch, CashPlanner, planningUpdates, usePlanning, type Achievement } from '../../../domain'
import { useMoney } from '../../components'
import { CelebrationDialog } from './common'

/** Cada cuánto se vuelve a mirar si toca algún aviso con la app abierta (en Android, la alarma de más o menos cada hora). */
const WATCH_EVERY_MS = 10 * 60 * 1000

/** Se monta una vez en App. No pinta nada salvo el diálogo de "¡Nuevo logro!" cuando toca. */
export function PlanningEffects() {
  const p = usePlanning()
  const { fmt } = useMoney()
  const fmtRef = useRef(fmt)
  fmtRef.current = fmt
  const [celebrate, setCelebrate] = useState<Achievement[]>([])
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const { patch, fresh } = planningUpdates(p, getState().settings)
    if (Object.keys(patch).length > 0) db.setSettings(patch)
    if (fresh.length > 0) setCelebrate((c) => [...c, ...fresh.filter((a) => !c.some((x) => x.id === a.id))])
  }, [p])

  // Se vuelve a comprobar cada rato y al volver a la app (por si cruza las 21:00 con la app abierta).
  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    const id = window.setInterval(bump, WATCH_EVERY_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') bump() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible) }
  }, [])

  // BillWatch.check: recibos que vienen, pruebas gratis que se acaban, poco en el banco y el resumen de la noche.
  useEffect(() => {
    const settings = getState().settings
    if (!settings.onboardingDone) return
    const perDay = CashPlanner.of(p.data, settings.bankBuffer)?.perDayBefore
    const { reminders, remindersDone } = BillWatch.check(p.data, settings, new Date().getHours(), perDay != null && perDay > 0 ? perDay : null, (v) => fmtRef.current(v))
    if (JSON.stringify(remindersDone) !== JSON.stringify(settings.remindersDone)) db.setSettings({ remindersDone })
    reminders.forEach((r) => toast(`${r.title}. ${r.text}`))
  }, [p.data, tick])

  if (celebrate.length === 0) return null
  return <CelebrationDialog list={celebrate} onClose={() => setCelebrate([])} />
}
