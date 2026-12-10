// Port de domain/OriginTools.kt: funciones que vienen de Origin, adaptadas a España, gratis y sin IA.
// Para no crear importaciones circulares, dos piezas de OriginTools.kt viven en otro archivo (y se exportan igual desde '../domain'):
//  - SpendRule / SpendRules (reglas "Siempre que ponga…") → Spend.ts, junto a spendTag().
//  - HiddenAccounts (cuentas fuera del patrimonio) → FinanceMath.ts, junto a Wealth.of().
import type { Expense, Settings } from '../data/models'
import type { YearMonth } from '../data/dates'
import { sumOf, ymBefore, ymMinus } from './kt'
import { Classifier, spendTag, SPEND_TAG_INFO, SpendRules } from './Spend'
import type { SpendTag } from './Spend'
import { Budgeting, makeTagLimit } from './Budget'
import type { TagLimits } from './Budget'
import { byTag } from './Insights'
import type { FinanceData } from './Insights'
import type { Wealth } from './FinanceMath'
import { HiddenAccounts } from './FinanceMath'

// ---------- Revisar movimientos nuevos ----------

export const ReviewQueue = {
  /** Gastos apuntados después de la última revisión (los más nuevos primero). */
  pending(expenses: Expense[], reviewedAt: number): Expense[] {
    return reviewedAt <= 0 ? [] : expenses.filter((e) => e.createdAt > reviewedAt).sort((a, b) => b.createdAt - a.createdAt)
  },
}

// ---------- Arrastre de límites al mes siguiente ----------

export const Rollover = {
  /**
   * Lo que se arrastra a este mes en un límite: lo que sobró el mes pasado (o lo que te pasaste, en negativo).
   * Con 100 € de límite y 80 gastados, este mes tienes 120; con 130 gastados, 70.
   */
  carried(d: FinanceData, tag: SpendTag, monthly: number): number {
    const prev = ymMinus(d.thisMonth, 1)
    if (d.firstMonth == null || ymBefore(prev, d.firstMonth)) return 0
    const spent = sumOf(Budgeting.variable(d, prev).filter((e) => spendTag(e) === tag), (e) => e.amount)
    return monthly - spent
  },

  /** Los límites de este mes con el arrastre ya sumado (nunca por debajo de 0). `tags` = Settings.rolloverTags. */
  apply(d: FinanceData, limits: TagLimits, tags: Iterable<SpendTag | string>): TagLimits {
    const on = new Set<string>(tags)
    const out: TagLimits = {}
    for (const [tag, l] of Object.entries(limits) as Array<[SpendTag, NonNullable<TagLimits[SpendTag]>]>) {
      out[tag] = !on.has(tag) ? l : makeTagLimit(Math.max(0, l.monthly + Rollover.carried(d, tag, l.monthly)), false)
    }
    return out
  },
}

// ---------- Darse de baja de suscripciones ----------

/** Páginas para darse de baja de las suscripciones más comunes en España. */
const LINKS: Array<[string, string]> = [
  ['netflix', 'https://www.netflix.com/cancelplan'],
  ['spotify', 'https://www.spotify.com/es/account/subscription/'],
  ['disney', 'https://www.disneyplus.com/es-es/account/subscription'],
  ['hbo', 'https://www.max.com/es/es/account'],
  ['max', 'https://www.max.com/es/es/account'],
  ['prime', 'https://www.amazon.es/mc/pipelines/cancellation'],
  ['amazon', 'https://www.amazon.es/mc/pipelines/cancellation'],
  ['apple', 'https://support.apple.com/es-es/118428'],
  ['icloud', 'https://support.apple.com/es-es/118428'],
  ['youtube', 'https://www.youtube.com/paid_memberships'],
  ['google one', 'https://one.google.com/settings'],
  ['dazn', 'https://www.dazn.com/es-ES/myaccount'],
  ['movistar', 'https://www.movistar.es/mimovistar-cliente/'],
  ['filmin', 'https://www.filmin.es/usuario/suscripcion'],
  ['skyshowtime', 'https://www.skyshowtime.com/es/account'],
  ['atresplayer', 'https://www.atresplayer.com/usuario/suscripciones/'],
  ['chatgpt', 'https://chatgpt.com/#settings/Subscription'],
  ['openai', 'https://chatgpt.com/#settings/Subscription'],
  ['claude', 'https://claude.ai/settings/billing'],
  ['playstation', 'https://www.playstation.com/es-es/support/subscriptions/cancel-playstation-plus/'],
  ['xbox', 'https://account.microsoft.com/services'],
  ['microsoft', 'https://account.microsoft.com/services'],
  ['adobe', 'https://account.adobe.com/plans'],
  ['canva', 'https://www.canva.com/settings/billing-and-teams'],
  ['duolingo', 'https://www.duolingo.com/settings/subscription'],
  ['audible', 'https://www.audible.es/account/overview'],
  ['kindle', 'https://www.amazon.es/kindle-dbs/ku/ku-central'],
  ['twitch', 'https://www.twitch.tv/subscriptions'],
  ['tinder', 'https://tinder.com/app/settings'],
  ['basic fit', 'https://www.basic-fit.com/es-es/mi-cuenta'],
  ['basic-fit', 'https://www.basic-fit.com/es-es/mi-cuenta'],
]

export const CancelLinks = {
  url(name: string): string | null {
    const n = Classifier.normalize(name)
    return LINKS.find(([k]) => n.includes(Classifier.normalize(k)))?.[1] ?? null
  },
}

// ---------- ¿Adónde va tu dinero? (flujo tipo Sankey) ----------

/** kind: 0 = fijos, 1 = día a día, 2 = ahorro / sobra. */
export interface MoneyFlow { label: string; amount: number; kind: number }

export const MoneyFlows = {
  /** Lo que entró de media al mes y adónde fue: [ingreso medio, flujos] (fijos, las categorías del día a día y lo que sobró). */
  of(d: FinanceData): [number, MoneyFlow[]] {
    const closed = d.closedMonths(3)
    const months = closed.length === 0 ? [d.thisMonth] : closed
    const income = sumOf(months, (m) => d.receivedIn(m)) / months.length
    const fixed = sumOf(months, (m) => sumOf(d.spendingIn(m).filter((e) => Budgeting.isFixed(e, d.bills)), (e) => e.amount)) / months.length
    const variable = byTag(months.flatMap((m) => Budgeting.variable(d, m))).map(([t, v]): [SpendTag, number] => [t, v / months.length])
    const top = variable.slice(0, 5)
    const rest = sumOf(variable.slice(5), (p) => p[1])
    const out: MoneyFlow[] = []
    if (fixed > 0) out.push({ label: 'Fijos (alquiler, recibos)', amount: fixed, kind: 0 })
    for (const [t, v] of top) out.push({ label: SPEND_TAG_INFO[t].label, amount: v, kind: 1 })
    if (rest > 0) out.push({ label: 'Otros', amount: rest, kind: 1 })
    const left = income - sumOf(out, (f) => f.amount)
    if (left > 0) out.push({ label: 'Te sobra', amount: left, kind: 2 })
    return [income, out]
  },
}

// ---------- Avisos (bandeja) ----------

/** `at` en milisegundos. */
export interface Notice { at: number; title: string; text: string }

export const Notices = {
  parse(raw: string): Notice[] {
    return raw.split('\n').flatMap((l) => {
      const f = l.split('\u001F')
      if (f.length !== 3 || !/^[-+]?\d+$/.test(f[0])) return []
      return [{ at: Number(f[0]), title: f[1], text: f[2] }]
    })
  },
  add(raw: string, n: Notice, keep = 60): string {
    return [n, ...Notices.parse(raw)].slice(0, keep)
      .map((x) => `${x.at}\u001F${x.title.replace(/\n/g, ' ')}\u001F${x.text.replace(/\n/g, ' ')}`).join('\n')
  },
}

// ---------- Aprende (lecciones cortas; acertar da leche) ----------

export interface Lesson { id: string; title: string; body: string[]; question: string; options: string[]; correct: number; litres: number }

const lesson = (id: string, title: string, body: string[], question: string, options: string[], correct: number, litres = 1): Lesson =>
  ({ id, title, body, question, options, correct, litres })

export const Lessons = {
  ALL: [
    lesson(
      'colchon', 'El colchón de emergencia',
      ['Es dinero apartado para sustos: una avería, quedarte sin trabajo, el dentista.', 'Lo normal es tener de 3 a 6 meses de gastos, en una cuenta aparte a la que llegues rápido pero que no uses para el día a día.'],
      '¿Cuántos meses de gastos se suele recomendar tener en el colchón?', ['Medio mes', 'De 3 a 6 meses', 'Dos años'], 1,
    ),
    lesson(
      '50-30-20', 'La regla 50/30/20',
      ['Una forma sencilla de repartir lo que cobras: 50 % para lo necesario (casa, súper, transporte), 30 % para tus gustos y 20 % para ahorrar o pagar deudas.', 'No es una ley: es un punto de partida para ver si algo se te va de las manos.'],
      'Según la regla 50/30/20, ¿qué parte va al ahorro?', ['El 20 %', 'El 50 %', 'Lo que sobre'], 0,
    ),
    lesson(
      'interes-compuesto', 'El interés compuesto',
      ['Cuando tus ahorros dan intereses y esos intereses también dan intereses, el dinero crece cada vez más rápido.', '1.000 € al 4 % son 1.040 € al año; a los 20 años, unos 2.191 €, sin poner nada más.'],
      '¿Qué hace que el interés compuesto crezca cada vez más rápido?', ['Que los intereses también generan intereses', 'Que el banco te regala dinero', 'Que ahorras más cada mes'], 0,
    ),
    lesson(
      'inflacion', 'La inflación',
      ['Si los precios suben un 3 % al año, 100 € de hoy compran lo que 97 € dentro de un año.', 'Por eso el dinero parado en una cuenta sin intereses pierde valor poco a poco.'],
      'Si la inflación es del 3 % y tu cuenta da un 0 %, ¿qué pasa con tu dinero?', ['Gana valor', 'Pierde poder de compra', 'No cambia nada'], 1,
    ),
    lesson(
      'tae-tin', 'TAE y TIN',
      ['El TIN es el interés "limpio". La TAE incluye además comisiones y cada cuánto se pagan los intereses.', 'Para comparar dos cuentas o dos préstamos, mira siempre la TAE.'],
      '¿Qué número sirve para comparar préstamos o cuentas entre sí?', ['El TIN', 'La TAE', 'La cuota'], 1,
    ),
    lesson(
      'suscripciones', 'Las suscripciones que se olvidan',
      ['Son pagos pequeños que se renuevan solos y suman mucho: 5 suscripciones de 10 € son 600 € al año.', 'Revisa cada pocos meses cuáles usas de verdad y date de baja del resto.'],
      '5 suscripciones de 10 € al mes, ¿cuánto suman al año?', ['50 €', '120 €', '600 €'], 2,
    ),
    lesson(
      'deudas', 'Qué deuda pagar primero',
      ['Si tienes varias deudas, lo que más ahorra es pagar primero la que tiene el interés más alto (método avalancha).', 'Otra opción es empezar por la más pequeña para ganar ánimo (bola de nieve): cuesta algo más, pero motiva.'],
      '¿Qué deuda conviene pagar antes para ahorrar más en intereses?', ['La más pequeña', 'La de interés más alto', 'La más antigua'], 1,
    ),
    lesson(
      'fondos-indexados', 'Diversificar',
      ['No poner todos los huevos en la misma cesta: repartir lo que inviertes entre muchas empresas y países baja el riesgo de que una sola caída te hunda.', 'Esto es educación financiera, no una recomendación de inversión.'],
      '¿Para qué sirve diversificar?', ['Para ganar seguro', 'Para bajar el riesgo de que una sola cosa te hunda', 'Para pagar menos impuestos'], 1,
    ),
    lesson(
      'impulso', 'Las compras por impulso',
      ['Un truco que funciona: si algo no es necesario, espera 24 horas (o una semana si es caro) antes de comprarlo.', 'Muchas veces, al día siguiente ya no te apetece tanto.'],
      '¿Qué truco ayuda a evitar compras por impulso?', ['Comprar rápido antes de que se acabe', 'Esperar 24 horas antes de comprar', 'Pagar con tarjeta de crédito'], 1,
    ),
    lesson(
      'nomina', 'Pagarte a ti primero',
      ['Nada más cobrar, aparta lo que quieres ahorrar (mejor si es automático). Luego vive con el resto.', 'Ahorrar "lo que sobre" a final de mes suele acabar en nada.'],
      '¿Cuándo es mejor apartar el ahorro?', ['A final de mes, con lo que sobre', 'Nada más cobrar', 'Cuando haya una oferta'], 1,
    ),
  ] as readonly Lesson[],

  parseDone(raw: string): Set<string> { return new Set(raw.split(',').filter((x) => x.trim() !== '')) },
  /** Leche ganada con lecciones acertadas. */
  litres(done: Iterable<string>): number {
    const set = new Set(done)
    return sumOf(Lessons.ALL.filter((l) => set.has(l.id)), (l) => l.litres)
  },
}

// ---------- Reparto del patrimonio ----------

/** kind: 0 = en el banco, 1 = ahorrado, 2 = invertido, 3 = bienes. */
export interface Slice2 { label: string; amount: number; kind: number }

export const WealthSplit = {
  of(w: Wealth): Slice2[] {
    return [
      { label: 'En el banco', amount: w.available, kind: 0 }, { label: 'Ahorrado', amount: w.savings, kind: 1 },
      { label: 'Invertido', amount: w.invested, kind: 2 }, { label: 'Bienes', amount: w.assets, kind: 3 },
    ].filter((s) => s.amount > 0)
  },
}

/** Mes con dos dígitos para guardar estados de acciones por mes (YearMonth.key()): "2026-12". */
export const ymKey = (m: YearMonth): string => `${m.year}-${String(m.month).padStart(2, '0')}`

// ---------- Valores globales (los pone Prefs en Android) ----------

/**
 * Pone los valores globales que en Android pone Prefs al leer los ajustes: SpendRules.all (de rulesRaw) y
 * HiddenAccounts.ids (de hiddenAccounts). Solo vuelve a leer si han cambiado.
 */
let lastRules: string | null = null
let lastHidden: number[] | null = null
export function syncGlobals(s: Pick<Settings, 'rulesRaw' | 'hiddenAccounts'>) {
  const rules = s.rulesRaw ?? ''
  if (rules !== lastRules) { SpendRules.all = SpendRules.parse(rules); lastRules = rules }
  const hidden = s.hiddenAccounts ?? []
  if (hidden !== lastHidden) { HiddenAccounts.ids = new Set(hidden); lastHidden = hidden }
}

