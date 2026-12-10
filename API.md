# APIs disponibles (resumen para portar pantallas)

## src/domain (import { X } from '../../domain' — hay barrel index.ts)
Planificación: `src/domain/computePlanning.ts` → `usePlanning(): Planning` (= vm.planning), `useMonthIncome(month)`, `computeMonthIncome(db, month)`,
`planningUpdates(p, settings) → { patch, fresh }` (efectos de init de Kotlin: limitSnapshot, circleHistory, logros nuevos → llamar db.setSettings(patch) en un efecto).
Planning = { wealth, forecast, safe, comparison, achievements, data: FinanceData, bankPlan|null, goal|null, goals, goalList, age|null, budget|null, limits: TagLimits, points, level }.

Convenciones: objetos Kotlin → `Foo.bar()`; enums → uniones de texto + `X_VALUES` + `X_INFO` (SpendTag: SPEND_TAG_VALUES / SPEND_TAG_INFO[t].label/.need/.keywords; también Zone, Status, LeakKind, DayMark, LifeGoal, AllocationPreset).
Pair/Triple → tuplas. Propiedades calculadas → campos ya rellenos; usa las factorías makeWealth/makeForecast/makeSafeToSpend/makeBankPlan/makePulse/makeTagLimit/makeFinanceCircle/makeTypicalMonth/makeDebt (para copy() vuelve a llamar a la factoría).
FinanceData: `makeFinanceData({...})` con wealth, savingIds, spending, thisMonth, firstMonth, monthlyIncome, inMonth(), spendingIn(), spentIn(), receivedIn(), closedMonths(n).
Funciones sueltas: spendTag(e), isSaving(a), isDebt(a), signedBalance(a), monthName(ym), byTag(list). `fmt` siempre (v:number)=>string (pasa useMoney().fmt).

- FinanceMath: Wealth.of; InterestMath.monthlyRate/monthlyInterest/project→Projection; IncomeMath.forMonth→MonthIncome, variableAverage, key; Allocation.rebalance/applyPreset; InterestEarned.of(acc, incomes, transfers, today, since)→{earned, estimated, monthlyNow}
- Spend: Classifier.normalize/guess/classify/bucketFor; NaturalEntry.parse(text, history)→ParsedExpense[]; spendTagOf(name)
- Merchants: Merchants.clean/logoUrl/logoUrls; Duplicates.extras
- Planning: Bills.dueDate/isPaid/monthly; Forecasting.forecast/events/dailyVariableSpend; Spending.safeToSpend; BankPlanning.plan/defaultMain/defaultTarget/dailyHabit; Comparison.compare; Achievements.evaluate/level; levelProgress(level, points)
- Insights: Insights.monthStory/describe/describeTimeTravel/timeTravel/netWorthByMonth/earliestMonthsBack/costOfLiving/radar/habits/whatIfs/health(d,fmt)/shareable/owed/simBase/simulate
- Budget: Budgeting.parseLimits/formatLimits/isBillPayment/isFixed/variable/plan→SpendingBudget; SavingsAdvisor.advise; Advisor.today/nextPayday/nextFixedPayday; SavingProfile.STYLES/split/spendFactor/weights; WealthExplainer.explain; LIFE_GOAL_INFO
- Goals: Goals.status/requiredMonthly/monthsTo/paceOf/monthsLeft; GoalList.parse/format/plan/swapImpact; FinancialAging.evaluate
- Alerts: LimitSnapshot.encode/decode; LimitAlerts.check
- Pulse: PulseCalculator.of/info/spendScore/marginFor; zoneOf
- Signals: RecurringDetector.find; RecoverableMoney.find; WeeklyNudge.find; PaymentOrganizer.analyze; PaycheckDistributor.split; TrendDetector.find; RealPriceCalculator.of; daysUntil
- Leaks: InvisibleMoney.find; Anomalies.find; PurchaseSimulator.compare/goalDelayText; monthsBetween
- Circles: FinancialCircles.of/changeText/encodeHistory/decodeHistory/weekAgo
- Debts: Debts.parse/format/parseTricount/formatTricount/balances→FriendBalance[]/people; makeDebt
- CryptoMoves.check/encode/decode · Streaks.of · TodayLeft.spentToday/of/receipt; UpcomingBills.of; upcomingWhenText
- TypicalSpend.of; SubscriptionChecker.of/savingsHealth · WeeklyReader.of · Wrapped.of(d, ym, transfers?) · Stats.of(d, period)/analytics(d, kind)
- CashPlanner.of(d, cushion) · BuyChecker.of · BuzzAnalyzer.analyze(posts, trending, mine?) · Pepe.brief/QUESTIONS · PepeSuggest.of/weekly/weekKey
- PepeBot.answer(question, {d, cash, goal, userName, fmt})/greeting · Assistant.answer/SUGGESTIONS · NewsImpactAnalyzer.analyze/coinsIn/monthlySpend
- PaymentParser.parse(title, text, isWallet)/parseNumber/signature · BizumParser.parse(title, text)
Nota: los meses cortos llevan punto ("5 nov.") igual que Android.

## src/data/services
- actions.ts: refreshCrypto(quiet?), refreshStocks(quiet?), refreshIfStale(), reloadAsset(symbol, id, isCrypto), useRefreshing().
  Hooks → { data, loading, error, reload }: useAssetHistory(key, isCrypto, id, days, cur?) → {times[], values[]}; useOhlc(...) → Candle[]; useCoinStats(id|null, cur?); useExchanges(coinId|null) → CoinMarket[]; useMarkets(ids) → MarketCoin[] (USD); useNews(force?) → NewsItem[]; useBuzz() → BuzzInputs (luego useMemo(BuzzAnalyzer.analyze(data.posts, data.trending, data.mine))).
- prices.ts: CoinResult{id,symbol,name}, StockResult{ticker,name,exchange,type}, MarketCoin{id,symbol,name,price,change24h,spark}, CoinMarket{exchange,pair,url,trusted}, CoinStats{rank,marketCap,volume24h,high24h,low24h,ath,athChangePct,change7d,change30d,change1y,circulating,maxSupply}, Candle{open,high,low,close}, Quote{price,change}.
  cryptoPrices(ids, cur), cryptoQuotes, cryptoHistory, cryptoOhlc, coinStats, coinExchanges, cryptoMarkets, trending(), searchCoins(q), stockPrice(ticker, cur), stockQuote, stockHistory, stockOhlc, searchStocks(q).
- news.ts: NewsItem{title, source, url, epochMs, summary, topic, imageUrl?}, isAd, pageImage(url).
- Acciones y noticias van por proxies CORS públicos: pueden fallar a ratos → mostrar estado de error amable con "Reintentar".

## Novedades (Android 595294f)
- SpendTag nuevo: `CLOTHES` ("Ropa"), antes de SHOPPING. Clasificador con `MerchantDictionary` (WORDS/FRAGMENTS) y trozos de palabra ("Neocine", "BurgerLab").
- BillReminders: `BillReminders.paidIn/next/upcoming(d, bills?)→NextCharge[]{bill,date,daysFrom(today)}/isSubscription/due(d, daysBefore, done:Set, fmt)→Reminder[]{key,title,text}`; `SubscriptionCatalog.ITEMS` ({name, price}); `billRemind(b)`, `billTrialEnds(b)`.
- Extras: `Trips.all/active(today)/covers(e)/status(d, trip)→TripStatus`; `Trip.parseAll/encodeAll`, `makeTrip`, `tripCovers`, `tripIsActive`; `NightSummary.of(d, perDay|null, fmt)→Reminder`;
  `Challenges.ALL/byId/status(d, c, start, perDay)→ChallengeStatus{day, failedOn, done, end, progress}/suggest(d)`; `RoundUp.lastWeek(today)/of(d, monday?)`;
  `MonthComparer.of(d, ym)→MonthCompare{month, days, now, before, rows:[tag, now, before][]}`; `RevolutAsk.pending(d)`; `Events.encode/parse` (EventPart {note, amount, tag, createdAt}).
- `OthersMoney.held/what/mine/mineIncomes` (Insights.ts); `FinanceData.othersHeld` (CashPlanner ya lo resta del banco).
- `SharedReader.read(text, today?, from='texto'|'ticket')→SharedEntry{amount|null, note, day, income, from}|null`.
- `SpendSearch.TOPICS/topicFor(q)/matches(e, t)/of(d, topic)→SpendSearchResult{label, items, thisMonth, thisYear, total, perMonth, count, average, last}`.
- Statement: `await StatementParser.parse(bytes, fileName)→StatementRow[]{date, concept, amount, balance|null}` (ASÍNCRONO por el .xlsx); `StatementMatcher.compare(rows, expenses, incomes, transfers)→{rows, fresh, matched, lastBalance}`; `MovesExport.csv(expenses, incomes, accountName)`.
- `BillCharger.chargeDue/chargeNow`, `PaymentRecorder.refundNote/refundDuplicate/billAlreadyCharged`, `BillWatch.check(d, settings, hour, perDay, fmt)` (avisos dentro de la app).
- PaymentParser: `NEVER_APPS`, `looksLikeEmail(title, text)`, `parseRefund(title, text)`; los correos y devoluciones ya no son gastos.
- PepeBot: `PepeCtx.rnd?`, `PepeBot.greeting(name, rnd?)`, `PepeBot.tips(ctx)→string[]`, `seededRandom(seed)`.
- store: `db.saveBill(b, payNow?)`, `db.chargeDueBills()`, `db.mergeExpenses(ids, name)`, `db.splitEvent(e)`, `db.assignRevolut(e, tag)`, `db.importStatement(rows, accountId)`, `db.exportCsv()→string`,
  `db.recordRefund(r, accountId?)`, `db.startChallenge/dropChallenge/completeChallenge`, `db.skipRoundUp/moveRoundUp`, `db.startTrip(name, budget, days)/endTrip()`, `db.moveMoney`, `db.setBillRemindDays`, `db.setNightSummary`, `db.say`; `financeDataOf(state)`.

## Novedades e44e4e2 (Android 595294f → e44e4e2: racha, leche, la vaca, tienda, Tu plan, Tu futuro, herramientas de Origin, extracto)
Todo se importa de `'../../domain'` (barrel). Uniones + `X_VALUES` + `X_INFO` como siempre; las propiedades calculadas ya vienen rellenas.

**Datos (`data/models.ts`)**
- `AccountType` + `'PROPERTY' | 'VEHICLE' | 'VALUABLES'` (bienes: "Vivienda (lo que vale)", "Coche o moto (lo que vale)", "Otros bienes (oro, arte, relojes…)"; en `ACCOUNT_TYPES`/`ACCOUNT_TYPE_ORDER`). Iconos Android: House / DirectionsCar / Diamond.
- `Settings` nuevos (nombres de Prefs.kt; los `Set` de Kotlin son arrays): `visitsRaw: string`, `milkSpent: number`, `owned: string[]`, `style: string` ('style_pop'), `appIcon: string` ('icon_clasico'),
  `petHealth: number` (80), `petDay: number` (0), `forecastRaw: string`, `forecastTarget: number`, `forecastRawB: string`, `hiddenIds: number[]`, `rulesRaw: string`, `reviewedAt: number` (ms; 0 = sin empezar),
  `rolloverTags: string[]`, `largeAlert: number` (0 = no avisar), `hiddenAccounts: number[]`, `actionStates: Record<string,string>` ('done'|'doing'|'dismissed'), `fontScale: number` (1), `lessonsDone: string[]`, `noticesRaw: string`.
  Los datos guardados antiguos cargan igual (se completan con DEFAULT_SETTINGS).

**FinanceMath / Spend / Planning / CashPlan / Extras / PaymentParser**
- `Wealth.assets` (bienes), `total = available + savings + invested + assets − debts`; `makeWealth(available, savings, invested, debts?, assets?)`; `isAsset(a)`; `isSaving` excluye bienes.
- `HiddenAccounts.ids: Set<number>` (en FinanceMath.ts): `Wealth.of` no cuenta esas cuentas. Lo sincroniza el almacén (`syncGlobals(settings)`).
- Reglas (en Spend.ts): `SpendRule {contains, tag: SpendTag|null, hide}`, `makeSpendRule(contains, tag, hide)`, `spendRuleMatches(r, note)`, `encodeSpendRule(r)`, `sameSpendRule(a, b)`,
  `SpendRules.all/parse(raw)/encode(list)/match(note)/hides(e)`. **`spendTag(e)` ahora da prioridad a tus reglas.**
- `BankPlanning.defaultMain` ignora bienes. `CashPlanner.of`: un cobro cuyo plazo de este mes ya pasó y no está apuntado ya no cuenta como "va a entrar".
- `YouTubeIncome.matches(note, amount, date: LocalDate)` / `.source(sources) → IncomeSource|null` (Extras.ts). `PaymentParser.firstAmount(text) → number|null`.

**VacaLife.ts** (racha, leche, vaca, tienda, frase)
- `Visits.GOALS: [días, litros][]`, `Visits.parse(raw) → Set<number>`, `Visits.add(raw, today) → string`, `Visits.of(days, today) → VisitStreak {current, record, days, nextGoal|null, nextReward|null}`.
- `Milk.PER_ACHIEVEMENT`, `Milk.wallet(challengeLitres, achievementsUnlocked, visitRecord, spent, lessonLitres?) → MilkWallet {fromChallenges, fromAchievements, fromStreaks, spent, fromLessons, earned, balance}`;
  `milkWallet(settings, achievementsUnlocked, todayEpoch) → MilkWallet` (= milkWallet de VacaLifeUi.kt; achievementsUnlocked = `planning.achievements.filter(a => a.unlocked).length`).
- `PetState` 'HAPPY'|'OK'|'LOW'|'WEAK'|'FAINTED' + `PET_STATE_VALUES/PET_STATE_INFO[s].label` ("Feliz", "Tranquila", "Pachucha", "Muy débil", "Desmayada").
- `VacaPet.MAX/START/MISSED_DAY/OVER_DAY/GOOD_DAY/PER_LITRE/REVIVE_TO`, `.state(h)`, `.advance(h, lastDay, today, visits, mark) → [h, day]`, `.litresToRevive(h)`, `.litresToFull(h)`, `.feed(h, litres)`.
  `petAllowance(planning) → number` (lo que toca al día, como HomeScreen), `petTick(settings, data, allowance, today?) → {petHealth, petDay}|null`.
- `ShopKind` 'ICON'|'STYLE'; `ShopItem {id, kind, name, description, price, color, color2}` (colores 0xAARRGGBB; `shopColorCss(c) → "#RRGGBB"`); `Shop.DEFAULT_ICON/DEFAULT_STYLE/ITEMS/byId(id)/owns(owned, item)`.
- `DailyPhrase.of(date) → string` (una por día, sin repetir en un año); `HomePhrases.ALL` (505 frases).

**OriginTools.ts**
- `ReviewQueue.pending(expenses, reviewedAt) → Expense[]` · `Rollover.carried(d, tag, monthly)` / `Rollover.apply(d, limits, tags) → TagLimits` · `CancelLinks.url(name) → string|null`
- `MoneyFlows.of(d) → [ingresoMedio, MoneyFlow{label, amount, kind 0 fijos|1 día a día|2 sobra}[]]` · `Notice {at(ms), title, text}`, `Notices.parse(raw)/add(raw, n, keep=60)`
- `Lesson {id, title, body[], question, options[], correct, litres}`, `Lessons.ALL/parseDone(raw)/litres(done)` · `WealthSplit.of(wealth) → Slice2{label, amount, kind 0 banco|1 ahorro|2 invertido|3 bienes}[]`
- `ymKey(m) → "2026-12"` · `syncGlobals(settings)` (SpendRules.all + HiddenAccounts.ids; lo llaman el almacén y computePlanning).

**ActionPlan.ts** (Tu plan)
- `HealthCheck {title, detail, ok}`; `ActionArea` + `ACTION_AREA_VALUES/ACTION_AREA_INFO[a].label`; `ActionTarget` 'WEALTH'|'SUBSCRIPTIONS'|'LIMITS'|'INSIGHTS'|'NONE';
  `MoneyAction {area, title, detail, yearly, target, id}` (`makeMoneyAction`); `ActionPlan {score, checks, actions, yearly, passed}`.
- `ActionPlanner.DEFAULT_SAVINGS_RATE`, `.averageMonthlySpend(d)`, `.of(d, limits, fmt) → ActionPlan` (limits = `Budgeting.parseLimits(settings.tagLimitsRaw)`).
- `SuggestedBudget.of(d) → SuggestedLimit{tag, usual, suggested}[]` · `CashFlowHistory.of(d, n=6) → MonthFlow{month, income, spent, left}[]`
- `WeekRecaps.of(d) → WeekRecap{spent, previous, received, noSpendDays, topTag|null, topTagAmount, biggest|null, change|null}` / `.reminder(d, fmt) → Reminder` (clave "week-…").

**Forecast.ts** (Tu futuro; Monte Carlo determinista: `KotlinRandom` replica `kotlin.random.Random(seed)` (XorWow), mismos números que Android)
- `LifeEventKind` + `LIFE_EVENT_KIND_VALUES/LIFE_EVENT_KIND_INFO[k].{label, amountLabel, oneOff}`; `LifeEvent {kind, year, amount, years}`, `makeLifeEvent(kind, year, amount, years=0)`,
  `LifeEvent.encode/activeIn(e, y)/parseAll(raw)/encodeAll(list)`.
- `ForecastInput {netWorth, invested, monthlyIncome, monthlySpend, events, years?=30, target?=0}`; `ForecastResult {p10[], p50[], p90[], successProbability, years}`.
- `Forecaster.INVEST_MEAN/INVEST_SD/SAVINGS_RATE/INFLATION`, `.nominal(euros, years)`, `.yearFlow(input, year)`, `.run(input, runs=1000, seed=7)`.
  Entrada como en Android: `{ netWorth: p.data.wealth.total, invested: p.data.wealth.invested, monthlyIncome: p.data.monthlyIncome, monthlySpend: ActionPlanner.averageMonthlySpend(p.data), events: LifeEvent.parseAll(settings.forecastRaw), target: settings.forecastTarget }`.

**Statement.ts / XlsReader.ts** (extracto)
- `await StatementParser.parseFile(bytes, name) → StatementFile {rows, declaredAvailable|null}` (CSV, .xlsx, .xls BIFF8, tablas HTML). `StatementParser.diagnose(bytes, name) → string` (motivo para "No he podido leer el extracto").
  `StatementParser.declaredAvailable(table)`, `await StatementParser.table(bytes)`, `StatementParser.html(text)`. `XlsReader.isXls(bytes)/read(bytes) → string[][]`.
- `StatementMatcher.DAYS` (4), `.compare(rows, expenses, incomes, transfers, accountId?, declaredAvailable?, today?) → StatementCompare {rows, fresh, matched, lastBalance, pending, availableToday, availableDeclared, repeatedExpenses, repeatedIncomes}`,
  `.lastBalance(rows)`, `.repeatedExpenses(expenses)`, `.repeatedIncomes(incomes)`. Los eventos cuentan pago a pago.

**Pagos / avisos**
- `BillWatch.check(...)` ahora incluye el domingo desde las 19:00 el resumen de la semana (`week-…`).
- `PaymentRecorder.largeAlert(largeAlert, amount, note, tag, now, fmtMoney) → LimitAlert|null` ("Gasto grande: …"); `PaymentRecorder.youTubeIncome(source, incomes, amount, todayEpoch, accountId, now)`.

**computePlanning**: `data` ya no lleva los gastos ocultos (`hiddenIds`) ni los que oculta una regla; `limits` lleva el arrastre (`rolloverTags`); el patrimonio no cuenta `hiddenAccounts` y suma bienes.

**store (`db.*`)**
- `toast(text, action?)`: aviso con botón opcional `{label, run}` (p. ej. "Deshacer"). `startupTasks()` apunta la visita de hoy (racha) y enlaza ingresos de Google Ireland a YouTube; al volver a la app (visible) también se apunta la visita.
- Racha/vaca/tienda: `recordVisit(today?)`, `tickPet(data, allowance)`, `tickPetFrom(planning)` (llamar al abrir Inicio), `feedPet(litres, balance)` (revivir = `feedPet(VacaPet.litresToRevive(h), balance)`),
  `buy(item, balance)`, `setStyle(id)`, `setAppIcon(id)` (en iPhone solo se guarda), `completeLesson(lesson)`.
- Tu plan / futuro: `applySuggestedLimits(list)`, `setForecast(events, target)`, `setForecastB(events)`, `setActionState(id, 'done'|'doing'|'dismissed'|null)`.
- Origin: `setHidden(expenseOrId, hidden)`, `addRule(rule)`, `removeRule(rule)`, `startReviewIfNeeded()`, `markAllReviewed()`, `bulkTag(ids, tag)`, `bulkHide(ids)`, `bulkDelete(ids)` (aviso con "Deshacer") / `undoBulkDelete()`,
  `splitByTag(expense, [tag, amount][])`, `setRollover(tag, on)`, `setLargeAlert(v)`, `setHiddenAccount(id, hidden)`, `setFontScale(v)`.
- Avisos: `addNotice(title, text, at?)`, `notify(title, text)` (aviso abajo + bandeja; úsalo para lo que en Android es notificación, p. ej. los de BillWatch), `clearNotices()`; `checkLargeExpense(amount, note, tag, fmtMoney)` tras apuntar un pago pegado.
- Extracto: `openStatement(file, accountId?) → ImportReview {compare, accountId, balanceBefore}` (pone ya el saldo disponible real), `removeRepeated(expenses, incomes)`, `importStatement(rows, accountId, setBalance?)` (enlaza la nómina de YouTube),
  `recordYouTube(amount)`.
