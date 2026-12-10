// Piezas comunes de la racha, la leche y el prado (VacaLifeUi.kt, Android e44e4e2).
import { useMemo } from 'react'
import { useSettings } from '../../../data/store'
import { todayEpoch } from '../../../data/dates'
import type { MilkWallet } from '../../../domain'
import { milkWallet, usePlanning } from '../../../domain'
import { Icon } from '../../icons'
import './vaca.css'

/** Los litros que llevas (retos + logros + metas de racha + lecciones − lo gastado), como milkWallet de VacaLifeUi.kt. */
export function useMilkWallet(): MilkWallet {
  const s = useSettings()
  const p = usePlanning()
  const unlocked = p.achievements.filter((a) => a.unlocked).length
  return useMemo(() => milkWallet(s, unlocked, todayEpoch()),
    [s.challengesDone, s.visitsRaw, s.milkSpent, s.lessonsDone, unlocked]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Título de las pantallas de la vaca: serif 24 (ScreenList de VacaLifeUi.kt). */
export function VacaTitle({ children }: { children: string }) {
  return <span className="vc-title">{children}</span>
}

/** "💧 12 l": la gota en amarillo heno y los litros (MilkChip). `dark`: sobre tinta. */
export function MilkChip({ litres, dark, plus }: { litres: number; dark?: boolean; plus?: boolean }) {
  return (
    <span className={`vc-milkchip${dark ? ' dark' : ''}`}>
      <span className="vc-drop"><Icon name="waterDrop" size={16} /></span>
      {plus ? '+' : ''}{litres} l
    </span>
  )
}
