// Port de domain/PepeBot.kt: Pepe, el pastor, contesta dentro de la app. SIN IA: palabras clave y cálculos.
import type { LocalDate } from '../data/dates'
import { dow, ep, fixed, fmtDayDeMonthYear, fmtDayMonthShort, groupBy, maxBy, minBy, monthNameFull, sortedByDesc, sumOf, ymEq, ymMinus, ymOfDate, ymOfDay } from './kt'
import { InterestMath, isSaving } from './FinanceMath'
import { Merchants } from './Merchants'
import { Classifier, SPEND_TAG_INFO, SPEND_TAG_VALUES, spendTag } from './Spend'
import type { SpendTag } from './Spend'
import { Budgeting } from './Budget'
import type { FinanceData } from './Insights'
import type { CashPlan } from './CashPlan'
import type { GoalStatus } from './Goals'
import { TypicalSpend, SubscriptionChecker } from './Typical'
import { TodayLeft, UpcomingBills, upcomingWhenText } from './TodayLeft'
import { WeeklyReader } from './WeeklyRead'

/** Lo que Pepe necesita saber para contestar (PepeBot.Ctx en Kotlin). */
export interface PepeCtx {
  d: FinanceData
  cash: CashPlan | null
  goal: GoalStatus | null
  userName: string
  fmt: (v: number) => string
  /** Para variar las frases (en las pruebas se fija). Por defecto, al azar. */
  rnd?: PepeRandom
}

/** Generador de números al azar (kotlin.random.Random): nextInt(n) da un entero en [0, n). */
export interface PepeRandom { nextInt(until: number): number }
/** Random.Default. */
export const defaultRandom: PepeRandom = { nextInt: (n) => Math.floor(Math.random() * n) }
/** Un generador con semilla fija (para pruebas): mulberry32. */
export function seededRandom(seed: number): PepeRandom {
  let a = seed >>> 0
  return {
    nextInt(n: number) {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
    },
  }
}
const pick = <T>(list: readonly T[], rnd: PepeRandom): T => list[rnd.nextInt(list.length)]
const rndOf = (c: PepeCtx): PepeRandom => c.rnd ?? defaultRandom
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s)

const lowerLabel = (t: SpendTag) => SPEND_TAG_INFO[t].label.toLowerCase()
const ifBlank = (s: string, other: string) => (s.trim() === '' ? other : s)
const short = (d: LocalDate) => fmtDayMonthShort(d).replace('.', '')
const pct = (v: number) => (v >= 0 ? '+' : '−') + `${fixed(Math.abs(v) * 100, 1)} %`

function tagIn(q: string): SpendTag | null {
  for (const t of SPEND_TAG_VALUES.filter((x) => x !== 'OTHER')) if (q.includes(` ${Classifier.normalize(SPEND_TAG_INFO[t].label)}`)) return t
  const words: Array<[SpendTag, string[]]> = [
    ['FOOD', ['comida', 'comer', 'restaurante', 'bares', 'cenas', 'delivery', 'glovo']],
    ['SUPER', ['super', 'mercadona', 'compra']],
    ['LEISURE', ['ocio', 'cine', 'fiesta', 'salir']],
    ['TRANSPORT', ['transporte', 'gasolina', 'uber', 'metro', 'coche']],
    ['CLOTHES', ['ropa', 'zapatillas', 'vinted', 'zara']],
    ['SHOPPING', ['compras', 'amazon']],
    ['SPORT', ['deporte', 'gimnasio', 'gym', 'padel', 'futbol']],
  ]
  return words.find(([, ws]) => ws.some((w) => q.includes(` ${w}`)))?.[0] ?? null
}

/**
 * Pepe, el pastor, contesta dentro de la app. SIN IA: entiende la pregunta por palabras clave y responde
 * con cálculos sobre tus datos (los mismos que usa el resto de la app). Nunca recomienda comprar ni vender inversiones.
 */
export const PepeBot = {
  greeting(name: string, rnd: PepeRandom = defaultRandom): string {
    const n = first(name)
    const who = n.trim() === '' ? '' : `, ${n}`
    const hi = pick([`¡Buenas${who}!`, `¡Hombre${who}! ¿Qué tal?`, `¡Muy buenas${who}!`, `¡Aquí estoy${who}!`], rnd)
    const ask = pick([
      'Pregúntame cómo vas este mes, si llegas a la nómina o en qué recortar.',
      '¿Miramos cuánto te queda hoy, tus recibos o tu objetivo?',
      'Puedes preguntarme cuánto llevas en algo ("¿cuánto gasto en comida?") o si te puedes permitir un capricho ("¿puedo gastarme 40 €?").',
    ], rnd)
    return `${hi} Soy Pepe. ${ask}`
  },

  answer(question: string, c: PepeCtx): string {
    const rnd = rndOf(c)
    const q = ` ${Classifier.normalize(question)} `
    const has = (...w: string[]) => w.some((x) => q.includes(` ${x}`) || q.includes(x))
    const m = /(\d+(?:[.,]\d{1,2})?)/.exec(question)
    const amount = m ? Number(m[1].replace(',', '.')) : null
    if (q.trim() === '') return PepeBot.greeting(c.userName, rnd)
    if (has('hola', 'buenas', 'buenos dias', 'que tal', 'hey') && q.trim().split(' ').length <= 4) return PepeBot.greeting(c.userName, rnd)
    if (has('gracias')) return pick(['A mandar. Aquí estoy, con el cayado y la libreta.', '¡De nada! Para eso está el pastor.', 'No hay de qué. Cuida el rebaño.'], rnd)
    if (has('quien eres', 'que eres', 'eres una ia', 'eres un robot', 'como funcionas')) {
      return 'Soy Pepe, pastor de toda la vida. No soy una IA: echo las cuentas con tus datos de la app, con reglas fijas, y nada sale de tu móvil.'
    }
    if (has('chiste', 'broma', 'algo gracioso')) {
      return pick([
        '¿Sabes por qué las vacas no usan tarjeta? Porque prefieren pagar a pezuña.',
        'Una oveja le dice a otra: "¿ahorras?". Y la otra: "Beeee… lo intento".',
        'Mi perro también ahorra: entierra los huesos para el invierno.',
      ], rnd)
    }
    if (has('consejo', 'recomienda', 'recomiendas', 'que me dices', 'alguna idea', 'sorprendeme')) {
      const t = PepeBot.tips(c)
      return t.length > 0 ? pick(t, rnd) : vary(c, 'save', howMuchToSave(c))
    }
    if (amount != null && has('puedo', 'permitir', 'compro', 'comprar', 'gastarme', 'me gasto', 'capricho')) return canAfford(amount, question, c)
    if (has('queda hoy', 'quedan hoy', 'gastar hoy', 'hoy puedo', 'para hoy', 'llevo hoy', 'gastado hoy')) return vary(c, 'today', today(c))
    if (has('ayer')) return vary(c, 'today', yesterday(c))
    if (has('esta semana', 'la semana', 'semanal')) return vary(c, 'month', week(c))
    if (has('mas caro', 'mayor gasto', 'gasto mas grande', 'mas grande')) return vary(c, 'tag', biggest(c))
    if (has('cartera', 'cripto', 'bitcoin', 'accion', 'invers', 'bolsa')) return portfolio(c)
    if (has('suscrip', 'netflix', 'spotify', 'plataforma')) return subscriptions(c)
    if (has('interes', 'robinhood', 'rentabilidad', 'mis ahorros', 'tengo ahorrado')) return vary(c, 'save', savings(c))
    if (has('ingreso', 'me ha entrado', 'cuanto he cobrado', 'youtube')) return vary(c, 'month', incomes(c))
    if (has('llego', 'fin de mes', 'nomina', 'cobro', 'cuando cobro', 'hasta el')) return vary(c, 'payday', untilPayday(c))
    if (has('recort', 'ahorrar en', 'gasto mucho', 'gastando mucho', 'donde se me va', 'en que se me va', 'en que gasto')) return vary(c, 'cut', cutBack(c))
    if (has('cuanto deberia ahorrar', 'cuanto ahorro', 'cuanto ahorrar', 'ahorrar al mes', 'ahorrar')) return vary(c, 'save', howMuchToSave(c))
    if (has('objetivo', 'meta', 'hucha')) return vary(c, 'goal', goal(c))
    if (has('alquiler', 'fijo', 'recibo', 'factura')) return fixedBills(c)
    const t = tagIn(q)
    if (t != null) return vary(c, 'tag', tagSpend(t, c))
    if (has('como voy', 'resumen', 'este mes', 'que tal voy', 'como va')) return vary(c, 'month', month(c))
    if (has('banco', 'saldo', 'cuanto tengo', 'dinero tengo')) return vary(c, 'bank', bank(c))
    return pick(UNKNOWN, rnd) + ' Prueba con: "¿cómo voy este mes?", "¿llego a la nómina?", ' +
      '"¿en qué puedo recortar?", "¿cuánto gasto en ocio?", "¿puedo gastarme 30 €?" o "dame un consejo".'
  },

  // ---------- Pepe por su cuenta: cosas que le interesa contarte ----------

  /** Recomendaciones que Pepe puede mandar sin que le preguntes, de más a menos urgente. */
  tips(c: PepeCtx): string[] {
    const d = c.d; const f = c.fmt
    const out: string[] = []
    const b = UpcomingBills.of(d, 2)[0]
    if (b) out.push(`Te aviso: ${upcomingWhenText(b, d.today)} pasa ${b.name} (${f(b.amount)}). Deja ese dinero quieto en el banco.`)
    const tl = TodayLeft.of(d, c.cash)
    if (tl) {
      const [perDay, left] = tl
      if (left < 0) out.push(`Hoy ya te has pasado ${f(-left)} de los ${f(perDay)} del día. Mañana, un poco más tranquilo y se compensa.`)
    }
    const up = WeeklyReader.of(d, f)?.insights.find((i) => i.up)
    if (up) out.push(`Esta semana me ha llamado la atención: ${lowerFirst(up.title)}. ${up.detail}`)
    const sc = SubscriptionChecker.of(d)
    if (sc && sc.maxSaving >= 3) out.push(`Revisando tus suscripciones podrías ahorrar hasta ${f(sc.maxSaving)} al mes. ¿Les echas un ojo?`)
    const ty = TypicalSpend.of(d)
    if (ty && ty.diff < -20) out.push(`Vas ${f(-ty.diff)} por debajo de tu mes típico. Buen momento para pasar algo a la hucha.`)
    const g = c.goal
    if (g) {
      const p = g.goal.target > 0 ? Math.round(g.current / g.goal.target * 100) : 0
      if (p >= 1 && p <= 99) out.push(`Tu objetivo «${ifBlank(g.goal.name, 'de ahorro')}» va por el ${p} %. Te faltan ${f(Math.max(0, g.goal.target - g.current))}.`)
    }
    const a = maxBy(d.accounts.filter((x) => isSaving(x) && x.interestRate > 0), (x) => x.balance)
    if (a) {
      const mi = InterestMath.monthlyInterest(a.balance, a.interestRate)
      if (mi >= 1) out.push(`Tu ${a.name} te da unos ${f(mi)} al mes en intereses. El dinero quieto también trabaja.`)
    }
    return out
  },
}

const first = (name: string) => name.trim().split(' ')[0]

// Refranes de pastor para cerrar algunas respuestas (no siempre).
const SAYINGS = [
  'De grano en grano llena la gallina el buche.', 'Quien guarda, halla.', 'Poco a poco se va lejos.',
  'Oveja que bala, bocado que pierde.', 'A buen pastor, buen rebaño.', 'Más vale prevenir que curar.',
  'No por mucho madrugar amanece más temprano.', 'Cuentas claras, vaca contenta.',
]
const OPENERS: Record<string, string[]> = {
  month: ['', 'Vamos a ver… ', 'Te cuento: ', 'Echando la cuenta, '],
  payday: ['', 'He mirado el calendario. ', 'A ver, hasta la nómina… '],
  cut: ['', 'Ahí va lo que veo. ', 'Con la libreta en la mano: '],
  today: ['', 'Para hoy: ', 'Mirando el día: '],
  save: ['', 'Mi consejo: ', 'Lo que yo haría: '],
  tag: ['', 'Mirando tus pagos: ', 'Lo tengo apuntado: '],
  bank: ['', 'Mirando el banco: '],
  goal: ['', 'Tu hucha va así: ', 'Sobre tu objetivo: '],
}

/** Pone una entrada y, a veces, un refrán, para que no conteste siempre igual. */
function vary(c: PepeCtx, kind: string, body: string): string {
  const rnd = rndOf(c)
  const opts = OPENERS[kind]
  const open = opts ? pick(opts, rnd) : ''
  const lower = open.endsWith(': ') || open.endsWith(', ')
  const text = open === '' ? body : open + (lower ? lowerFirst(body) : body)
  return rnd.nextInt(100) < 35 ? `${text} ${pick(SAYINGS, rnd)}` : text
}

const UNKNOWN = [
  'Esa no me la sé, que soy pastor y no adivino.', 'Uy, eso se me escapa del rebaño.', 'Eso no lo llevo apuntado en la libreta.',
]

// ---------- Respuestas ----------

function yesterday(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const y = ep(d.today) - 1
  const list = d.spending.filter((e) => e.epochDay === y && !Budgeting.isFixed(e, d.bills))
  if (list.length === 0) return 'Ayer no gastaste nada. ¡Así da gusto!'
  const top = maxBy(list, (e) => e.amount)!
  return `Ayer gastaste ${f(sumOf(list, (e) => e.amount))} en ${list.length} ${list.length === 1 ? 'pago' : 'pagos'}. El más grande: ${ifBlank(Merchants.clean(top.note), 'sin nombre')}, ${f(top.amount)}.`
}

function week(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const mon = ep(d.today) - (dow(d.today) - 1)
  const spent = sumOf(d.spending.filter((e) => e.epochDay >= mon && e.epochDay <= ep(d.today) && !Budgeting.isFixed(e, d.bills)), (e) => e.amount)
  const ins = WeeklyReader.of(d, f)?.insights[0]
  return `Esta semana llevas ${f(spent)} en el día a día.` + (ins ? ` Lo que más destaca: ${lowerFirst(ins.title)}.` : ' Nada fuera de lo normal.')
}

function biggest(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const e = maxBy(d.spendingIn(ymOfDate(d.today)).filter((x) => !Budgeting.isFixed(x, d.bills)), (x) => x.amount)
  if (!e) return 'Este mes aún no tienes gastos del día a día.'
  return `Tu gasto más grande del mes (sin fijos) es ${ifBlank(Merchants.clean(e.note), 'sin nombre')}: ${f(e.amount)}.`
}

function savings(c: PepeCtx): string {
  const f = c.fmt
  const acc = c.d.accounts.filter((a) => isSaving(a) && a.balance > 0)
  if (acc.length === 0) return 'No tienes cuentas de ahorro apuntadas. Añade la tuya en Patrimonio y te cuento lo que te da.'
  return `Tienes ${f(sumOf(acc, (a) => a.balance))} ahorrados` + acc.filter((a) => a.interestRate > 0).map((a) =>
    `. ${a.name} al ${fixed(a.interestRate, 1)} % te da unos ${f(InterestMath.monthlyInterest(a.balance, a.interestRate))} al mes`).join('') + '. Ese no se toca.'
}

function incomes(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const m = ymOfDate(d.today)
  const list = d.incomes.filter((i) => ymEq(ymOfDay(i.epochDay), m))
  if (list.length === 0) return 'Este mes aún no te ha entrado nada apuntado.'
  return `Este mes te han entrado ${f(sumOf(list, (i) => i.amount))}: ` +
    sortedByDesc(list, (i) => i.amount).slice(0, 3).map((i) => `${ifBlank(i.note, 'ingreso')} ${f(i.amount)}`).join(', ') + '.'
}


function month(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const m = ymOfDate(d.today)
  const variable = d.spendingIn(m).filter((e) => !Budgeting.isFixed(e, d.bills))
  const spent = sumOf(variable, (e) => e.amount)
  const top = maxBy([...groupBy(variable, spendTag).entries()].map(([k, l]): [SpendTag, number] => [k, sumOf(l, (e) => e.amount)]), (p) => p[1])
  const t = TypicalSpend.of(d)
  const vs = t == null ? ''
    : Math.abs(t.diff) < 10 ? 'Vas como en un mes normal a estas alturas.'
      : t.diff > 0 ? `Vas ${f(t.diff)} por encima de tu mes típico a día ${t.today}: ojo, que el rebaño se desmanda.`
        : `Vas ${f(-t.diff)} por debajo de tu mes típico a día ${t.today}. Así me gusta.`
  let s = `En ${monthNameFull(m.month)} llevas ${f(spent)} en el día a día (sin alquiler ni fijos)`
  s += ` y te han entrado ${f(d.receivedIn(m))}.`
  if (top) s += ` Donde más: ${lowerLabel(top[0])}, ${f(top[1])}.`
  if (vs !== '') s += ' ' + vs
  return s
}

function today(c: PepeCtx): string {
  const f = c.fmt
  const spent = TodayLeft.spentToday(c.d)
  const tl = TodayLeft.of(c.d, c.cash)
  if (!tl) return `Hoy llevas ${f(spent)}. Apunta tu nómina y te digo cuánto te toca al día.`
  const [perDay, left] = tl
  const bills = UpcomingBills.of(c.d, 0)
  return (left >= 0 ? `Hoy llevas ${f(spent)} y te quedan ${f(left)} de los ${f(perDay)} que te tocan.`
    : `Hoy llevas ${f(spent)}: te has pasado ${f(-left)} de los ${f(perDay)}. No pasa nada, se descuenta de los próximos días.`) +
    (bills.length > 0 ? ` Ojo, hoy pasa ${bills.map((b) => `${b.name} (${f(b.amount)})`).join(' y ')}.` : '')
}

function untilPayday(c: PepeCtx): string {
  const p = c.cash
  if (!p) return 'Necesito saber cuándo cobras para echar la cuenta: apunta tu nómina en Ingresos.'
  const f = c.fmt
  const min = minBy(p.series, (x) => x[1])
  const days = p.days
  if (p.perDayBefore < 0) {
    return `Así no llegas con ${f(p.cushion)} de colchón a la ${p.paydayName.toLowerCase()} (${short(p.payday)}): te faltarían unos ${f(p.shortfall)}. ` +
      'Toca apretarse el cinto o pasar algo del ahorro.'
  }
  return `Llegas. Tienes ${f(p.balance)} en el banco y faltan ${days} ${days === 1 ? 'día' : 'días'} para la ${p.paydayName.toLowerCase()} (${short(p.payday)}). ` +
    `Puedes gastar unos ${f(p.perDayBefore)} al día y acabarías con ${f(p.cushion)} de colchón.` +
    (min ? ` Lo más bajo será ${f(min[1])} el ${short(min[0])}.` : '')
}

function cutBack(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const tips: string[] = []
  WeeklyReader.of(d, f)?.insights.filter((i) => i.up).slice(0, 2).forEach((i) => tips.push(`${i.title}. ${i.detail}`))
  if (tips.length === 0) {
    const m = ymOfDate(d.today)
    const groups = [...groupBy(d.spendingIn(m).filter((e) => !Budgeting.isFixed(e, d.bills) && !SPEND_TAG_INFO[spendTag(e)].need), spendTag).entries()]
      .map(([k, l]): [SpendTag, number] => [k, sumOf(l, (e) => e.amount)])
    sortedByDesc(groups, (p) => p[1]).slice(0, 2).forEach(([k, v]) => tips.push(`En ${lowerLabel(k)} llevas ${f(v)} este mes.`))
  }
  const sc = SubscriptionChecker.of(d)
  if (sc && sc.maxSaving >= 1) tips.push(`Revisando suscripciones podrías ahorrar hasta ${f(sc.maxSaving)} al mes.`)
  return tips.length === 0 ? 'No veo nada desmadrado: tus gastos van en su sitio. Sigue así, que oveja que no se aleja no se pierde.'
    : 'Yo miraría esto:\n' + tips.map((t) => `• ${t}`).join('\n')
}

function howMuchToSave(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const m = ymMinus(ymOfDate(d.today), 1)
  const last = d.receivedIn(m)
  const inc = last > 0 ? last : d.receivedIn(ymOfDate(d.today))
  if (inc <= 0) return 'Apunta lo que cobras y te digo cuánto apartar.'
  const ten = Math.round(inc * 0.10 / 10) * 10.0
  const twenty = Math.round(inc * 0.20 / 10) * 10.0
  const g = c.goal && c.goal.requiredMonthly > 0 ? c.goal : null
  return `Con lo que te entra (${f(inc)} al mes), lo sano es apartar entre ${f(ten)} y ${f(twenty)} al mes, del 10 al 20 %.` +
    (g ? ` Para llegar a «${ifBlank(g.goal.name, 'tu objetivo')}» a tiempo te harían falta ${f(g.requiredMonthly)} al mes.` : '') +
    ' Mejor nada más cobrar, que lo que no se ve no se gasta.'
}

function goal(c: PepeCtx): string {
  const g = c.goal
  if (!g) return 'Aún no tienes objetivo de ahorro. Créalo en Patrimonio y te digo cuándo llegas.'
  const f = c.fmt
  const p = g.goal.target > 0 ? Math.round(g.current / g.goal.target * 100) : 0
  const left = Math.max(g.goal.target - g.current, 0)
  return `«${ifBlank(g.goal.name, 'Tu objetivo')}»: llevas ${f(g.current)} de ${f(g.goal.target)} (${p} %). Te faltan ${f(left)}.` +
    (g.eta ? ` A tu ritmo llegarías el ${fmtDayDeMonthYear(g.eta)}.` : ' A este ritmo no llegas: mete algo cada semana.')
}

function portfolio(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const items: Array<[string, number, number]> = [
    ...d.crypto.map((h): [string, number, number] => [h.name, h.amount * h.price, h.amount * h.avgBuyPrice]),
    ...d.stocks.map((s): [string, number, number] => [ifBlank(s.name, s.ticker), s.shares * s.price, s.shares * s.avgBuyPrice]),
  ]
  if (items.length === 0) return 'No tienes inversiones apuntadas. Si las tienes, añádelas en Inversión y te digo cómo van.'
  const value = sumOf(items, (i) => i[1]); const cost = sumOf(items, (i) => i[2])
  const withCost = items.filter((i) => i[2] > 0)
  const best = maxBy(withCost, (i) => (i[1] - i[2]) / i[2])
  const worst = minBy(withCost, (i) => (i[1] - i[2]) / i[2])
  let s = `Tu cartera vale ${f(value)}`
  if (cost > 0) s += `, ${value >= cost ? '+' : '−'}${f(Math.abs(value - cost))} (${pct((value - cost) / cost)}) desde que compraste`
  s += '.'
  if (best && worst && best !== worst) s += ` Lo que mejor va: ${best[0]} (${pct((best[1] - best[2]) / best[2])}). Lo que peor: ${worst[0]} (${pct((worst[1] - worst[2]) / worst[2])}).`
  s += ' Yo no te digo qué comprar ni vender: eso es cosa tuya.'
  return s
}

function subscriptions(c: PepeCtx): string {
  const s = SubscriptionChecker.of(c.d)
  if (!s) return 'No veo suscripciones que se repitan cada mes.'
  const f = c.fmt
  return `Pagas ${f(s.monthlyTotal)} al mes en ${s.subs.length} suscripciones (${s.subs.map((x) => x.name).join(', ')}).` +
    (s.actions.length === 0 ? ' Todas en orden.' : '\n' + s.actions.slice(0, 3).map((a) => `• ${a.text}`).join('\n'))
}

function fixedBills(c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  if (d.bills.length === 0) return 'No tienes gastos fijos apuntados. Añade el alquiler y los recibos en Movimientos.'
  const total = sumOf(d.bills, (b) => b.amount)
  return `Tus fijos suman ${f(total)} al mes: ` + sortedByDesc(d.bills, (b) => b.amount).slice(0, 6).map((b) => `${b.name} ${f(b.amount)}`).join(', ') +
    '. No cuentan en tu gasto del día a día.'
}

function bank(c: PepeCtx): string {
  // Liquidez = solo la cuenta del banco (tipo BANK); el ahorro no se cuenta.
  const accounts = c.d.accounts.filter((a) => a.type === 'BANK')
  const f = c.fmt
  return `En el banco tienes ${f(sumOf(accounts, (a) => a.balance))}` + (accounts.length > 1 ? ` (${accounts.map((a) => `${a.name} ${f(a.balance)}`).join(', ')})` : '') +
    '. El ahorro no lo cuento: ese no se toca.'
}

function tagSpend(tag: SpendTag, c: PepeCtx): string {
  const d = c.d; const f = c.fmt
  const m = ymOfDate(d.today)
  const now = d.spendingIn(m).filter((e) => spendTag(e) === tag)
  const before = sumOf(d.spendingIn(ymMinus(m, 1)).filter((e) => spendTag(e) === tag), (e) => e.amount)
  const sum = sumOf(now, (e) => e.amount)
  if (now.length === 0) return `Este mes no llevas nada en ${lowerLabel(tag)}.` + (before > 0 ? ` El mes pasado fueron ${f(before)}.` : '')
  const where = maxBy([...groupBy(now, (e) => ifBlank(Merchants.clean(e.note), 'otros')).entries()].map(([k, l]): [string, number] => [k, sumOf(l, (e) => e.amount)]), (p) => p[1])
  return `En ${lowerLabel(tag)} llevas ${f(sum)} este mes (${now.length} ${now.length === 1 ? 'pago' : 'pagos'}).` +
    (before > 0 ? ` El mes pasado, ${f(before)} en total.` : '') +
    (where ? ` Donde más: ${where[0]}, ${f(where[1])}.` : '')
}

function canAfford(price: number, question: string, c: PepeCtx): string {
  const f = c.fmt
  const p = c.cash
  if (p == null) return 'Apunta tu nómina y tu banco y te digo si cabe.'
  void question
  const perDay = p.perDayBefore
  const days = price / Math.max(perDay, 1.0)
  const payName = p.paydayName.toLowerCase()
  if (perDay <= 0) return `Ahora mismo no: ya vas justo para llegar a la ${payName}. Espérate a cobrar.`
  if (price <= perDay) return `Sí, cabe: son ${f(price)} y hoy te tocan unos ${f(perDay)}. Disfrútalo.`
  if (price <= perDay * 3) return `Cabe, pero equivale a ${Math.round(days)} días de gasto. Si lo compras, aprieta un poco los próximos días.`
  return `Uf, ${f(price)} son unos ${Math.round(days)} días de lo que te toca gastar (${f(perDay)}/día). Yo lo dejaría para después de la ${payName}. ` +
    'Puedes mirarlo más a fondo en "¿Lo compro o no?".'
}
