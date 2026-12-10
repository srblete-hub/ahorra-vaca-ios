// Modelos de datos: copia de data/Models.kt de la app Android.
// Los ids son números; las fechas, "epochDay" (días desde 1970-01-01 en hora local, ver dates.ts).

export type AccountType = 'BANK' | 'BANK_SAVINGS' | 'CASH' | 'HOME_SAVINGS' | 'WALLET' | 'FUND' | 'OTHER' | 'DEBT' | 'PROPERTY' | 'VEHICLE' | 'VALUABLES'

export const ACCOUNT_TYPES: Record<AccountType, { label: string; inBank: boolean }> = {
  BANK: { label: 'Cuenta bancaria', inBank: true },
  BANK_SAVINGS: { label: 'Ahorro en el banco', inBank: true },
  CASH: { label: 'Efectivo', inBank: false },
  HOME_SAVINGS: { label: 'Hucha / ahorro en casa', inBank: false },
  WALLET: { label: 'PayPal / monedero digital', inBank: false },
  FUND: { label: 'Fondo o plan de pensiones', inBank: false },
  OTHER: { label: 'Otro sitio', inBank: false },
  /** Lo que debes (préstamo, tarjeta…): el saldo es lo pendiente y resta del patrimonio. */
  DEBT: { label: 'Préstamo o deuda', inBank: false },
  /** Bienes: valen dinero y cuentan en el patrimonio, pero no se gastan. */
  PROPERTY: { label: 'Vivienda (lo que vale)', inBank: false },
  VEHICLE: { label: 'Coche o moto (lo que vale)', inBank: false },
  VALUABLES: { label: 'Otros bienes (oro, arte, relojes…)', inBank: false },
}
export const ACCOUNT_TYPE_ORDER: AccountType[] = ['BANK', 'BANK_SAVINGS', 'CASH', 'HOME_SAVINGS', 'WALLET', 'FUND', 'OTHER', 'DEBT', 'PROPERTY', 'VEHICLE', 'VALUABLES']

export interface Account {
  id: number
  name: string
  type: AccountType
  balance: number
  note: string
  /** TAE en % (0 = no da intereses). */
  interestRate: number
  /** Cada mes se suman los intereses al saldo. */
  autoInterest: boolean
  /** Último mes ya abonado (año·12 + mes − 1). */
  interestFromMonth: number
}

/** Parte del ingreso mensual que se asigna a algo. Las de ahorro no cuentan como "gastable". */
export interface Category {
  id: number
  name: string
  percent: number
  isSavings: boolean
  locked: boolean
}

/** Algo que te paga cada mes: nómina (fija) o autónomo / YouTube (variable), entre los días dayFrom y dayTo. */
export interface IncomeSource {
  id: number
  name: string
  variable: boolean
  amount: number
  dayFrom: number
  dayTo: number
  accountId: number | null
}

/** Un cobro. Si tiene accountId, está sumado al saldo de esa cuenta. Sin sourceId: intereses o extras. */
export interface Income {
  id: number
  sourceId: number | null
  amount: number
  note: string
  epochDay: number
  accountId: number | null
  createdAt: number
  /** Dinero de otra persona (te lo pasan para comprarle algo): no es ingreso tuyo ni cuenta para gastar. Sin valor = false. */
  notMine?: boolean
}

/** Un pago. Si tiene accountId, su importe está descontado del saldo de esa cuenta. */
export interface Expense {
  id: number
  categoryId: number
  amount: number
  note: string
  epochDay: number
  accountId: number | null
  fromCard: boolean
  sourceApp: string
  createdAt: number
  /** Si es el pago de un gasto fijo, cuál. */
  billId: number | null
  /** Tipo de gasto (clave de SpendTag); vacío = se deduce de la descripción. */
  tag: string
  rawText: string
  /** Pagado con dinero de otra persona (las camisetas que te encargaron): no es gasto tuyo. Sin valor = false. */
  notMine?: boolean
}

/** Un gasto repartido entre `people` personas (tú incluido); `settled` de los demás ya te han pagado. */
export interface Split {
  expenseId: number
  people: number
  settled: number
  note: string
}

/** Gasto fijo: mensual el día `day`, o anual el día `day` del mes `month` (1–12). */
export interface RecurringBill {
  id: number
  name: string
  amount: number
  day: number
  yearly: boolean
  month: number
  categoryId: number
  accountId: number | null
  /** Si es una prueba gratis, el día (epochDay) en que se acaba y empiezan a cobrar. */
  trialEnds?: number | null
  /** Avisar antes de cada cobro. Sin valor = true. */
  remind?: boolean
}

/** Dinero movido de una cuenta a otra (no es gasto ni ingreso). */
export interface Transfer {
  id: number
  fromAccountId: number
  toAccountId: number
  amount: number
  note: string
  epochDay: number
  createdAt: number
}

export interface NetWorthSnapshot {
  epochDay: number
  total: number
}

/** coinId es el id de CoinGecko (p. ej. "bitcoin"); los precios van en la moneda de la app. */
export interface CryptoHolding {
  id: number
  coinId: string
  symbol: string
  name: string
  amount: number
  avgBuyPrice: number
  price: number
  updatedAt: number
}

/** ticker con el formato de Yahoo: AAPL, SAN.MC, VWCE.DE… */
export interface StockHolding {
  id: number
  ticker: string
  name: string
  shares: number
  avgBuyPrice: number
  price: number
  updatedAt: number
}

export const NONE = -1

/** Ajustes (equivale a Settings de Prefs.kt). Los campos "Raw" mantienen el mismo formato de texto que en Android. */
export interface Settings {
  userName: string
  currency: string
  monthlyIncome: number
  hideAmounts: boolean
  onboardingDone: boolean
  handle: string
  /** Foto de perfil como data URL (vacío = sin foto). */
  avatar: string
  achievements: Record<string, number>
  shareMoneyAchievements: boolean
  planReserve: number
  planName: string
  bankMainId: number
  bankTargetId: number
  bankSavePct: number
  bankBuffer: number
  autoPaidMonth: number
  birthYear: number
  /** Límites por tipo de gasto ("TRANSPORT:30:W;…"); null = nunca tocado. */
  tagLimitsRaw: string | null
  /** Con cuántos días de antelación avisar de cada cobro (0 = no avisar). */
  billRemindDays: number
  /** Aviso de las 21:00 con el resumen del día. */
  nightSummary: boolean
  /** Viajes ("nombre|presupuesto|inicio|fin;…"). */
  tripsRaw: string
  /** Reto en marcha ("id|día de inicio") y retos cumplidos ("id|día;…"). */
  challengeRaw: string
  challengesDone: string
  /** Semana (lunes, epochDay) de la hucha de redondeo ya pasada o descartada. */
  roundUpWeek: number
  /** Cobro automático de recibos (BillCharger): "seen-<id>" → día (epochDay) desde el que se cobra solo cada recibo. */
  billSeen: Record<string, number>
  /** Avisos ya mostrados (BillWatch): "clave|día en que se avisó"; se olvidan a los 60 días. */
  remindersDone: string[]
  /** Objetivos en orden de prioridad: "nombre|objetivo|inicio|fecha" por línea. */
  goalsRaw: string
  refundIds: number[]
  dayChanges: Record<string, number>
  /** 0 relajado … 3 muy ahorrador; −1 = aún no lo has dicho. */
  savingStyle: number
  lifeGoals: string[]
  limitSnapshot: string | null
  circleHistory: string
  ignoredPayments: string[]
  /** Importe confirmado de un ingreso variable en un mes: "idFuente@2026-11" → €. */
  expectedIncome: Record<string, number>
  debtsRaw: string
  tricountRaw: string
  pepeTipHiddenWeek: string
  savingsLocked: boolean
  weeklyTip: boolean
  reviewedSubs: string[]
  seenNews: string[]
  recentTickers: string[]
  /** Hash del PIN (SHA-256 con sal), vacío = sin PIN. */
  pinHash: string
  pinSalt: string
  /** Tema: 'system' | 'light' | 'dark'. */
  theme: 'system' | 'light' | 'dark'
  // ---- Novedades e44e4e2 (mismos nombres que Prefs.kt; los Set<…> de Kotlin son arrays sin repetidos) ----
  /** Días (epochDay) que has entrado a la app, separados por comas: la racha. */
  visitsRaw: string
  /** Litros de leche ya gastados en la tienda o dando de comer a la vaca. */
  milkSpent: number
  /** Cosas de la tienda ya canjeadas (ids de Shop). */
  owned: string[]
  /** Estilo de la app y icono elegidos (ids de Shop). En iPhone el icono solo se guarda. */
  style: string
  appIcon: string
  /** Salud de la vaca (0–100) y último día ya contado (0 = aún no ha llegado). */
  petHealth: number
  petDay: number
  /** Hitos de "Tu futuro" ("tipo|año|importe|años;…"), la meta de patrimonio y el Plan B. */
  forecastRaw: string
  forecastTarget: number
  forecastRawB: string
  /** Gastos ocultos de tus números (no se borran). */
  hiddenIds: number[]
  /** Reglas "Siempre que ponga…" (SpendRules: "texto|TAG|0/1;…"). */
  rulesRaw: string
  /** Hasta cuándo (createdAt, ms) están revisados los movimientos; 0 = aún no se ha empezado. */
  reviewedAt: number
  /** Categorías (SpendTag) cuyo límite arrastra lo que sobra (o falta) al mes siguiente. */
  rolloverTags: string[]
  /** Avisar de cada gasto de más de este importe (0 = no avisar). */
  largeAlert: number
  /** Cuentas que no cuentan para el patrimonio. */
  hiddenAccounts: number[]
  /** Estado de cada acción de "Tu plan": id → 'done' | 'doing' | 'dismissed'. */
  actionStates: Record<string, string>
  /** Tamaño de la letra (1 = normal). */
  fontScale: number
  /** Lecciones de "Aprende" acertadas. */
  lessonsDone: string[]
  /** Bandeja de avisos (Notices: "mstítulotexto" por línea, el más nuevo primero). */
  noticesRaw: string
}

export const DEFAULT_SETTINGS: Settings = {
  userName: '',
  currency: 'EUR',
  monthlyIncome: 0,
  hideAmounts: false,
  onboardingDone: false,
  handle: '',
  avatar: '',
  achievements: {},
  shareMoneyAchievements: false,
  planReserve: 0,
  planName: '',
  bankMainId: NONE,
  bankTargetId: NONE,
  bankSavePct: 20,
  bankBuffer: 100,
  autoPaidMonth: 0,
  birthYear: 0,
  tagLimitsRaw: null,
  billRemindDays: 2,
  nightSummary: true,
  tripsRaw: '',
  challengeRaw: '',
  challengesDone: '',
  roundUpWeek: 0,
  billSeen: {},
  remindersDone: [],
  goalsRaw: '',
  refundIds: [],
  dayChanges: {},
  savingStyle: -1,
  lifeGoals: [],
  limitSnapshot: null,
  circleHistory: '',
  ignoredPayments: [],
  expectedIncome: {},
  debtsRaw: '',
  tricountRaw: '',
  pepeTipHiddenWeek: '',
  savingsLocked: false,
  weeklyTip: true,
  reviewedSubs: [],
  seenNews: [],
  recentTickers: [],
  pinHash: '',
  pinSalt: '',
  theme: 'system',
  visitsRaw: '',
  milkSpent: 0,
  owned: [],
  style: 'style_pop',
  appIcon: 'icon_clasico',
  petHealth: 80,
  petDay: 0,
  forecastRaw: '',
  forecastTarget: 0,
  forecastRawB: '',
  hiddenIds: [],
  rulesRaw: '',
  reviewedAt: 0,
  rolloverTags: [],
  largeAlert: 0,
  hiddenAccounts: [],
  actionStates: {},
  fontScale: 1,
  lessonsDone: [],
  noticesRaw: '',
}
