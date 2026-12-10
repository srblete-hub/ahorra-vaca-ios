// Port de domain/Forecast.kt: "Tu futuro" (patrimonio a 30 años con 1.000 futuros, Monte Carlo) y los hitos de vida.
// Determinista igual que en Kotlin: `Random(seed)` de Kotlin es XorWowRandom; aquí se replica ese mismo generador
// (KotlinRandom), así que con la misma semilla salen los mismos números que en Android (salvo el último decimal de ln/cos).

/** Momentos de la vida que cambian tu dinero. */
export type LifeEventKind = 'HOME' | 'CHILD' | 'JOB' | 'CAR' | 'WINDFALL' | 'RETIRE' | 'CUSTOM_IN' | 'CUSTOM_OUT'
export const LIFE_EVENT_KIND_VALUES: LifeEventKind[] = ['HOME', 'CHILD', 'JOB', 'CAR', 'WINDFALL', 'RETIRE', 'CUSTOM_IN', 'CUSTOM_OUT']
export const LIFE_EVENT_KIND_INFO: Record<LifeEventKind, { label: string; amountLabel: string; oneOff: boolean }> = {
  HOME: { label: 'Comprar casa', amountLabel: 'Entrada y gastos de compra', oneOff: true },
  CHILD: { label: 'Tener un hijo', amountLabel: 'Lo que cuesta al mes', oneOff: false },
  JOB: { label: 'Cambiar de trabajo', amountLabel: 'Cuánto más (o menos) cobrarás al mes', oneOff: false },
  CAR: { label: 'Comprar coche', amountLabel: 'Lo que pagas al contado', oneOff: true },
  WINDFALL: { label: 'Dinero extra', amountLabel: 'Herencia, premio, venta…', oneOff: true },
  RETIRE: { label: 'Jubilarme', amountLabel: 'Pensión que esperas al mes', oneOff: false },
  CUSTOM_IN: { label: 'Ingreso extra al mes', amountLabel: 'Cuánto entra de más al mes', oneOff: false },
  CUSTOM_OUT: { label: 'Gasto extra al mes', amountLabel: 'Cuánto sale de más al mes (alquiler nuevo, préstamo…)', oneOff: false },
}

/**
 * Un hito: en qué año desde hoy (0 = este año), el importe que pide (ver LIFE_EVENT_KIND_INFO[kind].amountLabel)
 * y, para los mensuales, cuántos años dura (`years` = 0, para siempre).
 */
export interface LifeEvent { kind: LifeEventKind; year: number; amount: number; years: number }

export function makeLifeEvent(kind: LifeEventKind, year: number, amount: number, years = 0): LifeEvent { return { kind, year, amount, years } }

/** Double.toString() de Kotlin para los importes guardados ("5.0", "40000.0"). */
function ktDouble(v: number): string {
  if (Number.isInteger(v) && Math.abs(v) < 1e7) return v.toFixed(1)
  return String(v)
}

export const LifeEvent = {
  encode(e: LifeEvent): string { return `${e.kind}|${e.year}|${ktDouble(e.amount)}|${e.years}` },
  /** ¿Está activo ese año? */
  activeIn(e: LifeEvent, y: number): boolean { return y >= e.year && (e.years <= 0 || y < e.year + e.years) },
  parseAll(raw: string): LifeEvent[] {
    return raw.split(';').flatMap((p) => {
      const f = p.split('|')
      if (f.length < 3 || f.length > 4) return []
      if (!(LIFE_EVENT_KIND_VALUES as string[]).includes(f[0])) return []
      if (!/^[-+]?\d+$/.test(f[1])) return []
      const amount = f[2].trim() === '' ? NaN : Number(f[2])
      if (!Number.isFinite(amount)) return []
      const years = f[3] != null && /^[-+]?\d+$/.test(f[3]) ? Number(f[3]) : 0
      return [makeLifeEvent(f[0] as LifeEventKind, Number(f[1]), amount, years)]
    })
  },
  encodeAll(list: LifeEvent[]): string { return list.map(LifeEvent.encode).join(';') },
}

export interface ForecastInput {
  /** Patrimonio de hoy y la parte que está invertida (lo demás crece como ahorro). */
  netWorth: number
  invested: number
  monthlyIncome: number
  monthlySpend: number
  events: LifeEvent[]
  /** Por defecto 30. */
  years?: number
  /** Meta de patrimonio (0 = sin meta: el éxito es no quedarse en negativo). */
  target?: number
}

/** `years` (= p50.length − 1) ya calculado. Cada lista va del año 0 (hoy) al último. */
export interface ForecastResult { p10: number[]; p50: number[]; p90: number[]; successProbability: number; years: number }

// ---------- kotlin.random.Random(seed) (XorWowRandom), para que salga igual que en Android ----------

export class KotlinRandom {
  private x: number; private y: number; private z: number; private w: number; private v: number; private addend: number

  constructor(seed: number) {
    const seed1 = seed | 0
    const seed2 = seed1 >> 31
    this.x = seed1; this.y = seed2; this.z = 0; this.w = 0; this.v = ~seed1
    this.addend = (seed1 << 10) ^ (seed2 >>> 4)
    for (let i = 0; i < 64; i++) this.nextInt()
  }

  nextInt(): number {
    let t = this.x
    t = t ^ (t >>> 2)
    this.x = this.y
    this.y = this.z
    this.z = this.w
    const v0 = this.v
    this.w = v0
    t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4)
    this.v = t | 0
    this.addend = (this.addend + 362437) | 0
    return (t + this.addend) | 0
  }

  nextBits(bitCount: number): number {
    // Int.takeUpperBits: ushr(32 − n) and (−n shr 31)
    return (this.nextInt() >>> (32 - bitCount)) & (-bitCount >> 31)
  }

  /** doubleFromParts(nextBits(26), nextBits(27)). */
  nextDouble(): number {
    const hi = this.nextBits(26)
    const lo = this.nextBits(27)
    return (hi * 134217728 + lo) / 9007199254740992
  }
}

/**
 * Proyección del patrimonio año a año con 1.000 futuros posibles (Monte Carlo). Supuestos fijos y prudentes:
 * lo invertido rinde de media un 5 % al año con altibajos (desviación del 15 %) y lo ahorrado un 2 %; sin inflación
 * (importes de hoy). Cada año se suma lo que sobra (lo que entra menos lo que sale) con los hitos que toquen.
 * No es una recomendación ni una garantía: es para ver cómo cambian las cosas con cada decisión.
 */
export const Forecaster = {
  INVEST_MEAN: 0.05,
  INVEST_SD: 0.15,
  SAVINGS_RATE: 0.02,
  /** Inflación para enseñar los importes "del futuro" (los cálculos van en euros de hoy). */
  INFLATION: 0.03,

  /** Un importe en euros de hoy, pasado a euros de dentro de `years` años con un 3 % de inflación. */
  nominal(todayEuros: number, years: number): number { return todayEuros * Math.pow(1 + Forecaster.INFLATION, years) },

  /** Lo que sobra ese año, con los hitos ya aplicados. */
  yearFlow(input: ForecastInput, year: number): number {
    let income = input.monthlyIncome
    let spend = input.monthlySpend
    let oneOff = 0
    for (const e of input.events) {
      switch (e.kind) {
        case 'CHILD': if (LifeEvent.activeIn(e, year)) spend += e.amount; break
        case 'JOB': if (year >= e.year) income += e.amount; break
        case 'CUSTOM_IN': if (LifeEvent.activeIn(e, year)) income += e.amount; break
        case 'CUSTOM_OUT': if (LifeEvent.activeIn(e, year)) spend += e.amount; break
        case 'RETIRE': if (year >= e.year) income = e.amount; break
        case 'HOME': case 'CAR': if (year === e.year) oneOff -= e.amount; break
        case 'WINDFALL': if (year === e.year) oneOff += e.amount; break
      }
    }
    return (income - spend) * 12 + oneOff
  },

  /** Con la misma semilla, el mismo resultado (generador de Kotlin replicado). */
  run(input: ForecastInput, runs = 1000, seed = 7): ForecastResult {
    const years = input.years ?? 30
    const target = input.target ?? 0
    const rnd = new KotlinRandom(seed)
    const share = input.netWorth > 0 ? Math.min(1, Math.max(0, input.invested / input.netWorth)) : 0
    const flows = Array.from({ length: years }, (_, y) => Forecaster.yearFlow(input, y))
    const paths: Float64Array[] = Array.from({ length: runs }, () => new Float64Array(years + 1))
    let success = 0
    for (let r = 0; r < runs; r++) {
      let w = input.netWorth
      let ok = true
      paths[r][0] = w
      for (let y = 1; y <= years; y++) {
        const ret = w > 0 ? share * (Forecaster.INVEST_MEAN + Forecaster.INVEST_SD * gauss(rnd)) + (1 - share) * Forecaster.SAVINGS_RATE : 0
        w = w * (1 + ret) + flows[y - 1]
        if (w < 0) ok = false
        paths[r][y] = w
      }
      if (ok && (target <= 0 || w >= target)) success++
    }
    const pct = (q: number) => {
      const idx = Math.trunc((runs - 1) * q)
      const out: number[] = []
      for (let y = 0; y <= years; y++) {
        const col = new Float64Array(runs)
        for (let r = 0; r < runs; r++) col[r] = paths[r][y]
        col.sort()
        out.push(col[idx])
      }
      return out
    }
    const p50 = pct(0.5)
    return { p10: pct(0.1), p50, p90: pct(0.9), successProbability: success / runs, years: p50.length - 1 }
  },
}

function gauss(r: KotlinRandom): number {
  const u1 = Math.max(r.nextDouble(), 1e-12); const u2 = r.nextDouble()
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
}
