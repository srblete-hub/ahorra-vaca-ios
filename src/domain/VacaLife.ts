// Port de domain/VacaLife.kt: racha de entradas (Visits), leche (Milk), la vaca tamagotchi (VacaPet),
// la tienda de leche (Shop) y la frase del día (DailyPhrase).
// Además, dos ayudas que en Android están en la UI / el ViewModel y aquí son puras:
// milkWallet() (VacaLifeUi.kt) y petTick() / petAllowance() (FinanceViewModel.tickPet y HomeScreen.kt).
import type { LocalDate } from '../data/dates'
import { ep, sumOf } from './kt'
import { HomePhrases } from './HomePhrases'
import type { DayMark } from './Streak'
import { Streaks } from './Streak'
import { Budgeting } from './Budget'
import type { FinanceData } from './Insights'
import { Challenges } from './Extras'
import { Lessons } from './OriginTools'

// ---------- Racha de entradas ----------

/** Días seguidos que has entrado a mirar tus cuentas. */
export interface VisitStreak { current: number; record: number; days: Set<number>; nextGoal: number | null; nextReward: number | null }

export const Visits = {
  /** Metas de racha y los litros de leche que da cada una: [días, litros]. */
  GOALS: [[3, 1], [7, 3], [14, 5], [30, 10], [60, 15], [100, 25], [180, 40], [365, 80]] as ReadonlyArray<readonly [number, number]>,

  parse(raw: string): Set<number> {
    const out = new Set<number>()
    for (const p of raw.split(',')) { const t = p.trim(); if (/^[-+]?\d+$/.test(t)) out.add(Number(t)) }
    return out
  },

  /** Añade hoy y guarda solo los últimos 400 días. */
  add(raw: string, today: number): string {
    const all = Visits.parse(raw)
    all.add(today)
    return [...all].filter((d) => d > today - 400).sort((a, b) => a - b).join(',')
  },

  of(days: Set<number>, today: number): VisitStreak {
    // Si hoy aún no has entrado, la racha sigue viva desde ayer.
    let day = days.has(today) ? today : today - 1
    let current = 0
    while (days.has(day)) { current++; day-- }
    let record = 0; let run = 0; let prev: number | null = null
    for (const d of [...days].sort((a, b) => a - b)) { run = prev != null && d === prev + 1 ? run + 1 : 1; record = Math.max(record, run); prev = d }
    const next = Visits.GOALS.find((g) => g[0] > current)
    return { current, record: Math.max(record, current), days, nextGoal: next?.[0] ?? null, nextReward: next?.[1] ?? null }
  },
}

// ---------- Leche ----------

/** Litros de leche: lo ganado con retos, logros, metas de racha y lecciones, menos lo gastado. `earned`/`balance` ya calculados. */
export interface MilkWallet {
  fromChallenges: number
  fromAchievements: number
  fromStreaks: number
  spent: number
  fromLessons: number
  earned: number
  balance: number
}

export function makeMilkWallet(fromChallenges: number, fromAchievements: number, fromStreaks: number, spent: number, fromLessons = 0): MilkWallet {
  const earned = fromChallenges + fromAchievements + fromStreaks + fromLessons
  return { fromChallenges, fromAchievements, fromStreaks, spent, fromLessons, earned, balance: Math.max(0, earned - spent) }
}

export const Milk = {
  /** Cada logro conseguido da 2 litros. */
  PER_ACHIEVEMENT: 2,

  wallet(challengeLitres: number, achievementsUnlocked: number, visitRecord: number, spent: number, lessonLitres = 0): MilkWallet {
    return makeMilkWallet(
      challengeLitres, achievementsUnlocked * Milk.PER_ACHIEVEMENT,
      sumOf(Visits.GOALS.filter((g) => visitRecord >= g[0]), (g) => g[1]), spent, lessonLitres,
    )
  },
}

/**
 * La leche que tienes (milkWallet de VacaLifeUi.kt): retos cumplidos, logros conseguidos (Planning.achievements
 * con unlocked), récord de racha, lecciones acertadas y lo ya gastado.
 */
export function milkWallet(
  settings: { challengesDone: string; visitsRaw: string; milkSpent: number; lessonsDone: readonly string[] },
  achievementsUnlocked: number,
  today: number,
): MilkWallet {
  const challengeLitres = sumOf(settings.challengesDone.split(';').flatMap((x) => {
    const c = Challenges.byId(x.split('|')[0])
    return c ? [c.litres] : []
  }), (v) => v)
  const record = Visits.of(Visits.parse(settings.visitsRaw), today).record
  return Milk.wallet(challengeLitres, achievementsUnlocked, record, settings.milkSpent, Lessons.litres(new Set(settings.lessonsDone)))
}

// ---------- La vaca (tamagotchi) ----------

export type PetState = 'HAPPY' | 'OK' | 'LOW' | 'WEAK' | 'FAINTED'
export const PET_STATE_VALUES: PetState[] = ['HAPPY', 'OK', 'LOW', 'WEAK', 'FAINTED']
export const PET_STATE_INFO: Record<PetState, { label: string }> = {
  HAPPY: { label: 'Feliz' }, OK: { label: 'Tranquila' }, LOW: { label: 'Pachucha' }, WEAK: { label: 'Muy débil' }, FAINTED: { label: 'Desmayada' },
}

export const VacaPet = {
  MAX: 100,
  /** Salud al empezar. */
  START: 80,
  /** Un día sin entrar a la app. */
  MISSED_DAY: 12,
  /** Un día que te pasaste de lo que te tocaba gastar. */
  OVER_DAY: 8,
  /** Un día bueno (entraste y no te pasaste). */
  GOOD_DAY: 2,
  /** Lo que recupera cada litro de leche. */
  PER_LITRE: 5,
  /** Salud con la que se levanta al revivirla. */
  REVIVE_TO: 30,

  state(health: number): PetState {
    if (health <= 0) return 'FAINTED'
    if (health < 15) return 'WEAK'
    if (health < 40) return 'LOW'
    if (health < 70) return 'OK'
    return 'HAPPY'
  },

  /**
   * Pasa los días cerrados desde `lastDay` hasta ayer: resta por cada día sin entrar o en el que te pasaste,
   * suma un poco por los días buenos. Devuelve [salud nueva, último día ya contado (ayer)].
   * `lastDay` = 0 → la vaca acaba de llegar: empieza hoy.
   */
  advance(health: number, lastDay: number, today: number, visits: Set<number>, mark: (day: number) => DayMark | null | undefined): [number, number] {
    if (lastDay <= 0) return [health, today - 1]
    let h = health
    for (let d = lastDay + 1; d < today; d++) {
      const visited = visits.has(d)
      if (!visited) h -= VacaPet.MISSED_DAY
      const m = mark(d)
      if (m === 'OVER') h -= VacaPet.OVER_DAY
      else if ((m === 'OK' || m === 'NO_SPEND') && visited) h += VacaPet.GOOD_DAY
      h = Math.min(VacaPet.MAX, Math.max(0, h))
    }
    return [h, Math.max(lastDay, today - 1)]
  },

  /** Litros para revivirla (dejarla en REVIVE_TO); 0 si no está por debajo. */
  litresToRevive(health: number): number { return health >= VacaPet.REVIVE_TO ? 0 : Math.trunc((VacaPet.REVIVE_TO - health + VacaPet.PER_LITRE - 1) / VacaPet.PER_LITRE) },

  /** Litros que hacen falta para dejarla al máximo. */
  litresToFull(health: number): number { return Math.trunc((VacaPet.MAX - health + VacaPet.PER_LITRE - 1) / VacaPet.PER_LITRE) },

  /** Darle `litres` de leche (sin pasar de 100). */
  feed(health: number, litres: number): number { return Math.min(VacaPet.MAX, Math.max(0, health + litres * VacaPet.PER_LITRE)) },
}

/** Lo que toca gastar al día para la vaca (HomeScreen.kt): presupuesto del mes / días del mes, o lo de "puedes gastar". */
export function petAllowance(p: { budget: { base: number } | null; safe: { perDay: number }; data: FinanceData }): number {
  const base = p.budget?.base
  if (base != null && base > 0) {
    const t = p.data.today
    const len = new Date(Date.UTC(t.year, t.month, 0)).getUTCDate()
    return base / len
  }
  return p.safe.perDay
}

/**
 * La cuenta de la vaca al abrir Inicio (FinanceViewModel.tickPet): días sin entrar y días que te pasaste le bajan la salud.
 * Devuelve la salud y el día nuevos, o null si no hay nada que contar (ya se contó hasta ayer).
 */
export function petTick(
  st: { petHealth: number; petDay: number; visitsRaw: string },
  data: FinanceData,
  allowance: number,
  today: number = ep(data.today),
): { petHealth: number; petDay: number } | null {
  if (st.petDay !== 0 && st.petDay >= today - 1) return null
  const marks = new Map<number, DayMark>(Streaks.of(data, allowance).week.map(([d, m]) => [ep(d), m]))
  const spentBy = new Map<number, number>()
  for (const e of data.spending.filter((x) => !Budgeting.isFixed(x, data.bills))) spentBy.set(e.epochDay, (spentBy.get(e.epochDay) ?? 0) + e.amount)
  const [h, d] = VacaPet.advance(st.petHealth, st.petDay, today, Visits.parse(st.visitsRaw), (day) => {
    const m = marks.get(day)
    if (m != null) return m
    const spent = spentBy.get(day) ?? 0
    return spent <= 0 ? 'NO_SPEND' : spent <= Math.max(allowance, 1.0) ? 'OK' : 'OVER'
  })
  return { petHealth: h, petDay: d }
}

// ---------- Tienda de leche ----------

export type ShopKind = 'ICON' | 'STYLE'

/** Algo que se canjea por leche: un icono para la pantalla del móvil o un estilo para la app. Colores como 0xAARRGGBB. */
export interface ShopItem { id: string; kind: ShopKind; name: string; description: string; price: number; color: number; color2: number }

const item = (id: string, kind: ShopKind, name: string, description: string, price: number, color: number, color2: number = color): ShopItem =>
  ({ id, kind, name, description, price, color, color2 })

/** 0xAARRGGBB → "#RRGGBB" para CSS. */
export const shopColorCss = (c: number): string => '#' + (c & 0xffffff).toString(16).padStart(6, '0').toUpperCase()

export const Shop = {
  DEFAULT_ICON: 'icon_clasico',
  DEFAULT_STYLE: 'style_pop',

  ITEMS: [
    item('icon_clasico', 'ICON', 'Clásico', 'El de siempre, verde prado', 0, 0xFF0B2E1D),
    item('icon_lima', 'ICON', 'Lima', 'Fondo lima muy vivo', 10, 0xFFA8F06A),
    item('icon_chicle', 'ICON', 'Chicle', 'Rosa chicle', 10, 0xFFFF7FC4),
    item('icon_azul', 'ICON', 'Eléctrico', 'Azul eléctrico', 15, 0xFF1D63E0),
    item('icon_noche', 'ICON', 'Medianoche', 'Negro total', 15, 0xFF141414),
    item('icon_oro', 'ICON', 'Vaca de oro', 'Para los que ahorran en serio', 40, 0xFFF2B705),
    item('style_pop', 'STYLE', 'Cielo', 'Oscuro con cielo azul y letra serif (el de por defecto)', 0, 0xFF0A0A0B, 0xFF4F8CFF),
    item('style_lavanda', 'STYLE', 'Lavanda', 'Blanco y lavanda, en claro', 0, 0xFFFFFFFF, 0xFF7B6CF6),
    item('style_prado', 'STYLE', 'Prado', 'Crema y verde, el estilo de antes', 15, 0xFFF6F1E6, 0xFF2E6B3F),
    item('style_chicle', 'STYLE', 'Chicle', 'Todo en rosa', 20, 0xFFFFF0F7, 0xFFE0356F),
    item('style_limon', 'STYLE', 'Limón', 'Amarillo de verano', 20, 0xFFFFFBE0, 0xFF141414),
    item('style_noche', 'STYLE', 'Noche', 'Oscuro siempre, aunque el móvil vaya en claro', 25, 0xFF111111, 0xFFA8F06A),
  ] as readonly ShopItem[],

  byId(id: string): ShopItem | null { return Shop.ITEMS.find((i) => i.id === id) ?? null },
  owns(owned: readonly string[] | Set<string>, it: ShopItem): boolean {
    return it.price === 0 || (owned instanceof Set ? owned.has(it.id) : owned.includes(it.id))
  },
}

// ---------- Frase del día ----------

export const DailyPhrase = {
  /** Una frase distinta cada día, siempre la misma durante todo el día. */
  of(day: LocalDate): string {
    const n = HomePhrases.ALL.length
    const x = ep(day) * 7919
    return HomePhrases.ALL[((x % n) + n) % n]
  },
}
