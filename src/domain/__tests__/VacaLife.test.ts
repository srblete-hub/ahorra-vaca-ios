// Port de VacaLifeTest.kt.
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import type { DayMark } from '../Streak'
import { DailyPhrase, Milk, milkWallet, Shop, VacaPet, Visits } from '../VacaLife'
import { HomePhrases } from '../HomePhrases'
import { ed } from './helpers'
import { plusD } from '../kt'

describe('VacaLifeTest', () => {
  const today = ed(ld(2026, 12, 1))

  it('streakCountsConsecutiveVisitsAndSurvivesUntilYouOpenToday', () => {
    const days = new Set([today - 1, today - 2, today - 3, today - 6, today - 7])
    const s = Visits.of(days, today)
    expect(s.current).toBe(3) // hoy aún no has entrado: sigue viva desde ayer
    expect(s.record).toBe(3)
    expect(Visits.of(new Set([...days, today]), today).current).toBe(4)
    expect(Visits.of(new Set([today - 2]), today).current).toBe(0)
    expect(s.nextGoal).toBe(7)
  })

  it('visitsKeepOnlyTheLast400Days', () => {
    const raw = Visits.add(`${today - 500},${today - 1}`, today)
    expect(Visits.parse(raw)).toEqual(new Set([today - 1, today]))
  })

  it('milkAddsChallengesAchievementsAndStreakGoals', () => {
    const w = Milk.wallet(6, 3, 14, 10)
    expect(w.earned).toBe(6 + 3 * Milk.PER_ACHIEVEMENT + (1 + 3 + 5))
    expect(w.balance).toBe(w.earned - 10)
    expect(Milk.wallet(0, 0, 0, 50).balance).toBe(0)
  })

  it('cowLosesHealthWhenYouSkipOrOverspendAndMilkHeals', () => {
    const visits = new Set([today - 3, today - 1])
    // Días cerrados: -3 entraste y bien (+2), -2 no entraste (−12), -1 entraste pero te pasaste (−8).
    const marks = new Map<number, DayMark>([[today - 3, 'OK'], [today - 2, 'NO_SPEND'], [today - 1, 'OVER']])
    const [h, last] = VacaPet.advance(80, today - 4, today, visits, (d) => marks.get(d))
    expect(h).toBe(80 + 2 - 12 - 8)
    expect(last).toBe(today - 1)
    expect(VacaPet.state(h)).toBe('OK')
    // Una semana sin entrar: se desmaya, pero no baja de 0.
    const [h2] = VacaPet.advance(30, today - 8, today, new Set(), () => null)
    expect(h2).toBe(0)
    expect(VacaPet.state(h2)).toBe('FAINTED')
    expect(VacaPet.litresToFull(0)).toBe(20)
    expect(VacaPet.litresToRevive(0)).toBe(6) // 6 l → 30 de salud: se levanta
    expect(VacaPet.litresToRevive(45)).toBe(0)
    expect(VacaPet.feed(0, 5)).toBe(25)
    expect(VacaPet.feed(90, 5)).toBe(100)
  })

  it('aNewCowStartsTodayWithoutPenalties', () => {
    expect(VacaPet.advance(VacaPet.START, 0, today, new Set(), () => 'OVER')).toEqual([VacaPet.START, today - 1])
  })

  it('thereAreAtLeast500DifferentPhrasesAndOneChangesEachDay', () => {
    expect(HomePhrases.ALL.length).toBeGreaterThanOrEqual(500)
    expect(new Set(HomePhrases.ALL).size).toBe(HomePhrases.ALL.length)
    // Ninguna habla de la hora del día (el saludo es "Hola") y caben en tres líneas.
    expect(HomePhrases.ALL.some((p) => p.includes('Buenos días') || p.includes('Buenas noches') || p.includes('esta mañana'))).toBe(false)
    expect(HomePhrases.ALL.every((p) => p.length <= 72)).toBe(true)
    // Un año entero sin repetir frase.
    const year = Array.from({ length: 365 }, (_, i) => DailyPhrase.of(plusD(ld(2027, 1, 1), i)))
    expect(new Set(year).size).toBe(365)
  })

  it('shopHasFreeDefaults', () => {
    expect(Shop.byId(Shop.DEFAULT_ICON)!.price).toBe(0)
    expect(Shop.byId(Shop.DEFAULT_STYLE)!.price).toBe(0)
    expect(Shop.owns([], Shop.byId(Shop.DEFAULT_ICON)!)).toBe(true)
    expect(Shop.owns([], Shop.byId('icon_oro')!)).toBe(false)
  })

  // Extra (web): la leche que pinta la UI (milkWallet de VacaLifeUi.kt).
  it('milkWalletFromSettings', () => {
    const w = milkWallet({ challengesDone: 'no-existe|1', visitsRaw: `${today - 2},${today - 1},${today}`, milkSpent: 0, lessonsDone: ['colchon'] }, 1, today)
    expect(w.fromStreaks).toBe(1) // récord de 3 días
    expect(w.fromAchievements).toBe(2)
    expect(w.fromLessons).toBe(1)
    expect(w.balance).toBe(4)
  })
})
