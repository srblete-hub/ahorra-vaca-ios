// Componentes comunes (equivalen a ui/Components.kt y ui/Brand.kt).
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './icons'
import { useSettings, useToasts } from '../data/store'
import { HIDDEN, money, signedMoney } from '../data/format'
import { amountInput, parseAmount } from '../data/format'

// ---------- Movimiento (Motion.kt) ----------

/**
 * El movimiento de la app, en un solo tono ("nítido"): al pulsar responde al instante, lo que entra tarda
 * un poco más que lo que sale, y los muelles no rebotan. Las mismas cifras están en theme.css (--press-ms…).
 */
export const Motion = {
  /** Respuesta al dedo. */
  PRESS_MS: 120,
  /** Lo que aparece (pantallas, hojas, tarjetas). */
  ENTER_MS: 220,
  /** Lo que se va: siempre más rápido que lo que entra. */
  EXIT_MS: 160,
  /** Curvas (CSS) equivalentes: entrar, salir y muelle sin rebote. */
  EASE_ENTER: 'cubic-bezier(0.2, 0, 0, 1)',
  EASE_EXIT: 'cubic-bezier(0.4, 0, 1, 1)',
  EASE_SETTLE: 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const

/** "Reducir movimiento" en iOS: entonces todo cambia sin moverse. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

// En iOS (Safari / WKWebView) :active solo se pinta si hay algún escuchador de toques: sin esto no hay respuesta al pulsar.
if (typeof document !== 'undefined') document.addEventListener('touchstart', () => {}, { passive: true })

/**
 * Cierre con animación de salida: marca `closing` (la hoja/pantalla se va en EXIT_MS) y luego llama a onClose.
 * Si el padre la desmonta antes (p. ej. al guardar), simplemente desaparece.
 */
function useExit(onClose: () => void): [closing: boolean, close: () => void] {
  const [closing, setClosing] = useState(false)
  const cb = useRef(onClose)
  cb.current = onClose
  const started = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const close = useCallback(() => {
    if (started.current) return
    started.current = true
    // Si tras cerrar sigue montada (el padre decidió no cerrarla), vuelve a su sitio.
    const settle = () => { timer.current = window.setTimeout(() => { started.current = false; setClosing(false) }, 60) }
    if (prefersReducedMotion()) { cb.current(); settle(); return }
    setClosing(true)
    timer.current = window.setTimeout(() => { cb.current(); settle() }, Motion.EXIT_MS)
  }, [])
  return [closing, close]
}

/** Colores fijos por tipo de patrimonio y por categoría (Theme.kt · SeriesColors, estilo Origin). */
export const SERIES_COLORS = ['#4F8CFF', '#FF8FA3', '#F5C542', '#3CCB7F', '#8AB4FF', '#FF9F5A', '#B59CFF', '#2EC4C4']

// ---------- Estilos (Theme.kt · CaudalTheme(style) y la tienda de leche, domain/VacaLife.kt · Shop) ----------

/** Id de estilo, igual que en Android (Prefs `style`, clave "app_style"). */
export type StyleId = 'style_pop' | 'style_lavanda' | 'style_prado' | 'style_chicle' | 'style_limon' | 'style_noche'
/** El de por defecto: Cielo (Shop.DEFAULT_STYLE = "style_pop"). */
export const DEFAULT_STYLE: StyleId = 'style_pop'

export interface StyleInfo {
  id: StyleId
  /** Nombre en la tienda. */
  nombre: string
  descripcion: string
  /** Precio en litros de leche (0 = gratis). */
  precio: number
  /** Claro (Lavanda, Prado, Chicle, Limón): con el móvil en oscuro se pinta Cielo, como en Android. */
  light: boolean
  /** Muestra para la tienda: fondo y acento (los de ShopItem), y tarjeta/tinta del estilo. */
  bg: string
  accent: string
  card: string
  ink: string
}

/** Los estilos, en el orden de la tienda. */
export const STYLES: readonly StyleInfo[] = [
  { id: 'style_pop', nombre: 'Cielo', descripcion: 'Oscuro con cielo azul y letra serif (el de por defecto)', precio: 0, light: false, bg: '#0A0A0B', accent: '#4F8CFF', card: '#151517', ink: '#F4F4F5' },
  { id: 'style_lavanda', nombre: 'Lavanda', descripcion: 'Blanco y lavanda, en claro', precio: 0, light: true, bg: '#FFFFFF', accent: '#7B6CF6', card: '#F5F5F7', ink: '#0E0E10' },
  { id: 'style_prado', nombre: 'Prado', descripcion: 'Crema y verde, el estilo de antes', precio: 15, light: true, bg: '#F6F1E6', accent: '#2E6B3F', card: '#FFFDF8', ink: '#17150F' },
  { id: 'style_chicle', nombre: 'Chicle', descripcion: 'Todo en rosa', precio: 20, light: true, bg: '#FFF0F7', accent: '#E0356F', card: '#F5F5F7', ink: '#0E0E10' },
  { id: 'style_limon', nombre: 'Limón', descripcion: 'Amarillo de verano', precio: 20, light: true, bg: '#FFFBE0', accent: '#141414', card: '#F5F5F7', ink: '#0E0E10' },
  { id: 'style_noche', nombre: 'Noche', descripcion: 'Oscuro siempre, aunque el móvil vaya en claro', precio: 25, light: false, bg: '#111111', accent: '#A8F06A', card: '#17151F', ink: '#F5F4FA' },
]

/** Acepta el id de Android ("style_prado") o el nombre corto ("prado", "cielo", "limón"); lo desconocido, Cielo. */
export function normalizeStyle(id: string | null | undefined): StyleId {
  const k = (id ?? '').trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (!k) return DEFAULT_STYLE
  if (k === 'cielo' || k === 'pop' || k === 'origin') return 'style_pop'
  const full = k.startsWith('style_') ? k : `style_${k}`
  return (STYLES.some((s) => s.id === full) ? full : DEFAULT_STYLE) as StyleId
}

/** Datos del estilo (si no existe, Cielo). */
export function styleInfo(id: string | null | undefined): StyleInfo {
  const n = normalizeStyle(id)
  return STYLES.find((s) => s.id === n) ?? STYLES[0]
}

/**
 * Modo que se pinta de verdad: los estilos oscuros, siempre en oscuro; los claros, en claro salvo que el móvil
 * (o el ajuste `theme` = 'dark') vaya en oscuro, y entonces se pinta Cielo (igual que CaudalTheme).
 */
export function resolveStyleMode(id: string | null | undefined, theme: 'system' | 'light' | 'dark' = 'system'): 'light' | 'dark' {
  const info = styleInfo(id)
  if (!info.light) return 'dark'
  if (theme === 'light') return 'light'
  if (theme === 'dark') return 'dark'
  const sysDark = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
  return sysDark ? 'dark' : 'light'
}

const STYLE_BG: Record<StyleId, string> = { style_pop: '#0A0A0B', style_noche: '#0B0A12', style_lavanda: '#FFFFFF', style_prado: '#F6F1E6', style_chicle: '#FFF0F7', style_limon: '#FFFBE0' }

/**
 * Aplica el estilo a la página: <html data-style="style_…" data-theme="light|dark">, color-scheme y el color de la
 * barra de estado. `theme` es el ajuste antiguo (sistema/claro/oscuro): solo cuenta para los estilos claros.
 */
export function applyStyle(id: string | null | undefined, theme: 'system' | 'light' | 'dark' = 'system'): void {
  if (typeof document === 'undefined') return
  const n = normalizeStyle(id)
  const mode = resolveStyleMode(n, theme)
  const root = document.documentElement
  root.setAttribute('data-style', n)
  root.setAttribute('data-theme', mode)
  root.style.colorScheme = mode
  const bg = mode === 'dark' ? (n === 'style_noche' ? STYLE_BG.style_noche : STYLE_BG.style_pop) : STYLE_BG[n]
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg))
}

/** Hash estable de un texto (como String.hashCode de Kotlin). */
export function hashCode(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h & 0x7fffffff
}
export function colorFor(name: string) { return SERIES_COLORS[hashCode(name) % SERIES_COLORS.length] }

// ---------- Importes ----------

/** Formatea importes respetando "ocultar importes". */
export function useMoney() {
  const s = useSettings()
  const cur = s.currency || 'EUR'
  return {
    hidden: s.hideAmounts,
    currency: cur,
    fmt: (v: number) => (s.hideAmounts ? HIDDEN : money(v, cur)),
    signed: (v: number) => (s.hideAmounts ? HIDDEN : signedMoney(v, cur)),
  }
}

/** Importe grande con los céntimos más pequeños (3.494,50 €). */
export function BigAmount({ value, size = 56, color, style }: { value: number; size?: number; color?: string; style?: CSSProperties }) {
  const m = useMoney()
  const text = m.fmt(value)
  const cut = text.lastIndexOf(',')
  return (
    <div className="hero-num" style={{ fontSize: size, color, ...style }}>
      {m.hidden || cut < 0 ? text : (<>{text.slice(0, cut)}<span className="dec">{text.slice(cut)}</span></>)}
    </div>
  )
}

/** Número que sube animado hasta `value` la primera vez. */
export function AnimatedAmount({ value, size = 56, color }: { value: number; size?: number; color?: string }) {
  const [shown, setShown] = useState(value)
  const from = useRef(0)
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(b); from.current = b; return }
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 900)
      const e = 1 - Math.pow(1 - k, 3)
      setShown(a + (b - a) * e)
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = b
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <BigAmount value={shown} size={size} color={color} />
}

export function gainClass(v: number) { return v > 0.004 ? 'gain' : v < -0.004 ? 'loss' : 'muted' }

// ---------- Estructura ----------

export function Card({ children, className = '', onClick, style }: { children: ReactNode; className?: string; onClick?: () => void; style?: CSSProperties }) {
  return (
    <div className={`card ${onClick ? 'clickable' : ''} ${className}`} onClick={onClick} style={style} role={onClick ? 'button' : undefined}>
      {children}
    </div>
  )
}

export function CardHead({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card-head">
      <div className="grow">
        <div className="title">{title}</div>
        {subtitle && <div className="subtitle">{subtitle}</div>}
      </div>
      {action}
    </div>
  )
}

const SPOTS = [
  'M-10 18c22-14 64-12 78 8 12 18-4 40-26 46-20 6-30 22-50 18-20-4-24-58-2-72Z',
  'M206 -14c30-6 66 6 72 30 6 22-18 32-12 52 6 18-20 30-40 22-22-8-14-30-34-42-22-14-22-56 14-62Z',
  'M118 120c20-10 48-4 56 14 8 16-6 30-24 34-18 4-40-2-44-18-4-12 2-24 12-30Z',
  'M268 148c18-8 44 0 50 18 6 16-10 32-30 32s-36-10-36-24c0-12 6-20 16-26Z',
  'M30 168c10-6 26-4 30 6s-4 20-16 22-24-4-24-12 2-12 10-16Z',
]
/**
 * Las manchas de vaca de la marca. Se mueven muy despacio (cada una deriva unos puntos, gira un pelo y se estira),
 * salvo con `still` o con "Reducir movimiento".
 */
export function Spots({ tone = '#2B2820', still }: { tone?: string; still?: boolean }) {
  return (
    <svg className={`spots${still ? ' still' : ''}`} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {SPOTS.map((d, i) => <path key={i} d={d} fill={tone} />)}
    </svg>
  )
}
/** Tarjeta tinta con manchas (la del banco). */
export function SpottedCard({ children, onClick, style, still }: { children: ReactNode; onClick?: () => void; style?: CSSProperties; still?: boolean }) {
  return (
    <div className={`spotted${onClick ? ' clickable' : ''}`} onClick={onClick} style={style} role={onClick ? 'button' : undefined}>
      <Spots still={still} />
      <div className="content">{children}</div>
    </div>
  )
}

/**
 * Nube para el cielo: [izquierda de reposo (vw), arriba (%), escala, duración (s), retraso (s)].
 * Igual que SkyBackdrop: cuatro óvalos blancos muy suaves que derivan despacio (ciclo de ~60 s).
 */
const CLOUDS: [rest: number, top: number, scale: number, dur: number, delay: number][] = [
  [10, 18, 0.7, 60, -8],
  [55, 32, 0.9, 72, -40],
  [20, 50, 0.8, 66, -25],
  [75, 12, 0.6, 54, -48],
]
/**
 * El cielo de Inicio (SkyBackdrop, como Origin): azul con nubes suaves que se funde con el fondo. Queda fijo detrás
 * del contenido (z-index −1, 620 px + zona segura), así que ponlo como primer hijo de la pantalla de Inicio y usa
 * texto blanco encima (clase `on-sky`). Con "Reducir movimiento" o `still`, las nubes no se mueven.
 */
export function SkyBackdrop({ still, height }: { still?: boolean; height?: number }) {
  return (
    <div className="sky" aria-hidden="true" style={height != null ? { height: `calc(var(--safe-top) + ${height}px)` } : undefined}>
      {CLOUDS.map(([rest, top, scale, dur, delay], i) => (
        <span
          key={i}
          className="cloud"
          style={{
            top: `${top}%`,
            ['--w' as string]: `${70 * scale}%`,
            ['--dur' as string]: `${dur}s`,
            ['--delay' as string]: `${delay}s`,
            ['--rest' as string]: `calc(45vw + ${rest}vw - ${35 * scale}vw)`,
            ...(still ? { animation: 'none', transform: `translateX(calc(45vw + ${rest}vw - ${35 * scale}vw))` } : null),
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

/**
 * Tarjeta de cristal (la de PlanGlassCard): blanco al 14 % con borde al 28 % y radio 24, texto blanco; pensada para ir
 * sobre el cielo. `inner`: la caja de dentro (12 %, borde 20 %, radio 16). Pulsable si lleva `onClick`.
 */
export function GlassCard({ children, onClick, inner, className = '', style, label }: {
  children: ReactNode; onClick?: () => void; inner?: boolean; className?: string; style?: CSSProperties; label?: string
}) {
  return (
    <div
      className={`glass-card${inner ? ' inner' : ''}${onClick ? ' clickable' : ''} ${className}`}
      onClick={onClick}
      style={style}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={label}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } } : undefined}
    >
      {children}
    </div>
  )
}

/**
 * Tarjeta de cristal con el plan (PlanGlassCard): "Hemos encontrado *N acciones* que podrían ahorrarte *X €* al año",
 * la próxima acción y "Ver tu plan →". `yearly` ya formateado (respeta ocultar importes con useMoney().fmt).
 */
export function PlanGlassCard({ actions, yearly, nextTitle, nextDetail, onClick }: {
  actions: number; yearly: string; nextTitle?: string | null; nextDetail?: string | null; onClick: () => void
}) {
  return (
    <GlassCard onClick={onClick} label="Ver tu plan">
      <div className="serif-lg">
        {actions === 0
          ? <>Todo en orden: <em>nada que mejorar</em></>
          : <>Hemos encontrado <em>{actions} {actions === 1 ? 'acción' : 'acciones'}</em> que podrían ahorrarte <em>{yearly}</em> al año</>}
      </div>
      {nextTitle && (
        <GlassCard inner style={{ marginTop: 16 }}>
          <div className="mono-label">Tu próxima acción</div>
          <div className="serif-md" style={{ marginTop: 6 }}>{nextTitle}</div>
          {nextDetail && <div className="glass-detail">{nextDetail}</div>}
        </GlassCard>
      )}
      <div className="glass-link" style={{ marginTop: 12 }}>Ver tu plan <Icon name="arrowForward" size={16} /></div>
    </GlassCard>
  )
}

/** Etiqueta pequeña encima de un dato (Overline = OverlineStyle): JetBrains Mono 11, MAYÚSCULAS espaciadas (las pone el CSS). */
export function Overline({ children, style, className = '' }: { children: ReactNode; style?: CSSProperties; className?: string }) {
  return <div className={`overline ${className}`} style={style}>{children}</div>
}

/** Título de sección (SectionTitle): letra de máquina en mayúsculas, espaciada y gris; acción opcional a la derecha. */
export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="row" style={{ justifyContent: 'space-between', minWidth: 0 }}>
      <div className="section-label">{children}</div>
      {action}
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <IconTile icon={icon} color="var(--data)" size={56} />
      <div className="title" style={{ color: 'var(--ink)' }}>{title}</div>
      {body && <div className="small">{body}</div>}
      {action}
    </div>
  )
}

// ---------- Iconos y logos ----------

/** Icono en un cuadrado redondeado con el color tintado. */
export function IconTile({ icon, color, size = 48, round }: { icon: IconName | string; color: string; size?: number; round?: boolean }) {
  return (
    <div className={`ico ${round ? 'round' : ''}`} style={{ width: size, height: size, borderRadius: round ? '50%' : size / 3, background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>
      <Icon name={icon} size={size / 2} />
    </div>
  )
}

/** Círculo con iniciales (comercios, monedas, tickers). */
export function Initials({ text, color, size = 40, image }: { text: string; color: string; size?: number; image?: string }) {
  const t = text.slice(0, 3).toLocaleUpperCase('es')
  const [broken, setBroken] = useState(false)
  if (image && !broken) {
    return <img src={image} alt="" width={size} height={size} style={{ borderRadius: '50%', flexShrink: 0, background: 'var(--chip)', objectFit: 'cover' }} onError={() => setBroken(true)} />
  }
  return (
    <div className="ico round" style={{ width: size, height: size, background: color, color: '#fff', fontSize: size * (t.length === 1 ? 0.42 : 0.26) }}>
      {t}
    </div>
  )
}

const BANKS: [test: (n: string) => boolean, bg: string, fg: string, text: string][] = [
  [(n) => n.includes('bbva'), '#004481', '#fff', 'BBVA'],
  [(n) => n.includes('santander'), '#EC0000', '#fff', 'S'],
  [(n) => n.split(' ').includes('ing') || n.startsWith('ing'), '#FF6200', '#fff', 'ING'],
  [(n) => n.includes('caixa'), '#007EAE', '#fff', 'CX'],
  [(n) => n.includes('imagin'), '#00C3A5', '#fff', 'im'],
  [(n) => n.includes('sabadell'), '#006DFF', '#fff', 'S'],
  [(n) => n.includes('openbank'), '#E30613', '#fff', 'OB'],
  [(n) => n.includes('revolut'), '#0B0B0C', '#fff', 'R'],
  [(n) => n.includes('n26'), '#36A18B', '#fff', 'N26'],
  [(n) => n.includes('wise'), '#9FE870', '#163300', 'W'],
  [(n) => n.includes('paypal'), '#003087', '#fff', 'P'],
  [(n) => n.includes('trade republic'), '#0B0B0C', '#fff', 'TR'],
  [(n) => n.includes('myinvestor'), '#1D1D1B', '#FFD100', 'MI'],
  [(n) => n.includes('robinhood'), '#CCFF00', '#0B0B0C', 'R'],
  [(n) => n.includes('binance'), '#181A20', '#F0B90B', 'B'],
  [(n) => n.includes('indexa'), '#00A1E0', '#fff', 'IX'],
]
/** Logo redondo de una cuenta: colores de los bancos conocidos, o un color estable por nombre. */
export function AccountLogo({ name, size = 40 }: { name: string; size?: number }) {
  const n = name.toLocaleLowerCase('es')
  const hit = BANKS.find(([t]) => t(n))
  const [bg, fg, text] = hit ? [hit[1], hit[2], hit[3]] : [colorFor(name), '#fff', (name.trim()[0] ?? '?').toLocaleUpperCase('es')]
  return (
    <div className="ico round" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * (text.length === 1 ? 0.42 : 0.27) }}>
      {text}
    </div>
  )
}

/** Foto de perfil o la inicial del nombre. */
export function Avatar({ size = 48, ring }: { size?: number; ring?: string }) {
  const s = useSettings()
  const style: CSSProperties = { width: size, height: size, borderRadius: '50%', flexShrink: 0, overflow: 'hidden', display: 'grid', placeItems: 'center', background: 'var(--gain)', color: '#fff', fontWeight: 800, fontSize: size * 0.42, boxShadow: ring ? `0 0 0 4px ${ring}` : undefined }
  if (s.avatar) return <img src={s.avatar} alt="Foto de perfil" style={{ ...style, objectFit: 'cover' }} />
  return <div style={style}>{(s.userName.trim()[0] ?? '?').toLocaleUpperCase('es')}</div>
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <span style={{ width: size, height: size, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
}

// ---------- Listas ----------

export function ListRow({ leading, title, subtitle, trailing, trailingSub, trailingColor, onClick }: {
  leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; trailingSub?: ReactNode; trailingColor?: string; onClick?: () => void
}) {
  return (
    <div className={`list-item ${onClick ? 'clickable' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined}>
      {leading}
      <div className="grow">
        <div className="t ellipsis">{title}</div>
        {subtitle && <div className="s ellipsis">{subtitle}</div>}
      </div>
      {(trailing != null || trailingSub != null) && (
        <div className="right" style={{ flexShrink: 0, maxWidth: '45%' }}>
          {trailing != null && <div className="t num" style={{ color: trailingColor }}>{trailing}</div>}
          {trailingSub != null && <div className="s ellipsis">{trailingSub}</div>}
        </div>
      )}
    </div>
  )
}

// ---------- Gráficos sencillos ----------

export function ProgressLine({ fraction, color = 'var(--data)', height = 8, track = 'var(--chip)' }: { fraction: number; color?: string; height?: number; track?: string }) {
  const f = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0))
  return (
    <div className="progress" style={{ height, background: track }}>
      <span style={{ width: `${f * 100}%`, background: color }} />
    </div>
  )
}

export interface Slice { value: number; color: string; label?: string }
export function StackedBar({ slices, height = 12 }: { slices: Slice[]; height?: number }) {
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0)
  if (total <= 0) return <div className="bar" style={{ height }} />
  return (
    <div className="bar" style={{ height, background: 'transparent' }}>
      {slices.filter((s) => s.value > 0).map((s, i) => <span key={i} style={{ flex: `${s.value / total} 1 0`, minWidth: height, background: s.color }} />)}
    </div>
  )
}

/** Línea suave con los valores (sparkline o gráfico grande). */
export function LineChart({ values, color = 'var(--data)', height = 120, fill = true, strokeWidth = 2.5 }: { values: number[]; color?: string; height?: number; fill?: boolean; strokeWidth?: number }) {
  const id = useId()
  if (values.length < 2) return <div style={{ height }} />
  const w = 300, h = height, pad = strokeWidth
  const min = Math.min(...values), max = Math.max(...values)
  const range = max - min || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, pad + (h - 2 * pad) * (1 - (v - min) / range)] as const)
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]
    const cx = (x0 + x1) / 2
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`
  }
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" width="100%" height={h} style={{ display: 'block', overflow: 'visible' }} aria-hidden="true">
      {fill && (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.22" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
        </>
      )}
      <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Donut con porciones. */
export function Donut({ slices, size = 160, thickness = 22, children }: { slices: Slice[]; size?: number; thickness?: number; children?: ReactNode }) {
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0)
  const r = (size - thickness) / 2, c = 2 * Math.PI * r
  let acc = 0
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--chip)" strokeWidth={thickness} />
        {total > 0 && slices.filter((s) => s.value > 0).map((s, i) => {
          const len = (s.value / total) * c
          const gap = slices.length > 1 ? Math.min(4, len / 2) : 0
          const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={thickness} strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} />
          acc += len
          return el
        })}
      </svg>
      {children && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>{children}</div>}
    </div>
  )
}

/** Barras verticales sencillas. */
export function Bars({ values, labels, color = 'var(--data)', height = 120, highlight }: { values: number[]; labels?: string[]; color?: string; height?: number; highlight?: number }) {
  const max = Math.max(1, ...values)
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: height + (labels ? 20 : 0) }}>
      {values.map((v, i) => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}>
          <div style={{ width: '100%', height: Math.max(2, (v / max) * height), background: highlight === i || highlight == null ? color : 'var(--chip)', borderRadius: 6 }} />
          {labels && <div className="tiny muted ellipsis" style={{ maxWidth: '100%' }}>{labels[i]}</div>}
        </div>
      ))}
    </div>
  )
}

// ---------- Botones y controles ----------

export function Button({ children, onClick, variant = 'primary', disabled, icon, small, style, type = 'button' }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean; icon?: IconName; small?: boolean; style?: CSSProperties; type?: 'button' | 'submit'
}) {
  return (
    <button type={type} className={`btn ${variant !== 'primary' ? variant : ''} ${small ? 'small' : ''}`} onClick={onClick} disabled={disabled} style={style}>
      {icon && <Icon name={icon} size={20} />}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, onClick, filled, badge, style }: { icon: IconName; label: string; onClick: () => void; filled?: boolean; badge?: boolean; style?: CSSProperties }) {
  return (
    <button type="button" className={`icon-btn ${filled ? 'filled' : ''}`} aria-label={label} title={label} onClick={onClick} style={{ position: 'relative', ...style }}>
      <Icon name={icon} />
      {badge && <span style={{ position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: '50%', background: 'var(--ubre)' }} />}
    </button>
  )
}

export function Pill({ children, on, onClick, tone }: { children: ReactNode; on?: boolean; onClick?: () => void; tone?: 'brand' | 'loss' }) {
  return <button type="button" className={`pill ${on ? 'on' : ''} ${tone ?? ''}`} onClick={onClick}>{children}</button>
}

export function Segmented<T extends string | number>({ options, value, onChange, label }: { options: T[]; value: T; onChange: (v: T) => void; label: (v: T) => string }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button type="button" key={String(o)} role="tab" aria-selected={o === value} className={o === value ? 'on' : ''} onClick={() => onChange(o)}>{label(o)}</button>
      ))}
    </div>
  )
}

export function Switch({ checked, onChange, label, sub }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode }) {
  return (
    <div className="switch-row" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <div className="grow">
        <div style={{ fontWeight: 600 }}>{label}</div>
        {sub && <div className="small muted">{sub}</div>}
      </div>
      <div className={`switch ${checked ? 'on' : ''}`} />
    </div>
  )
}

// ---------- Formularios ----------

export function TextField({ label, value, onChange, placeholder, type = 'text', inputMode, autoFocus, error, hint, maxLength }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; inputMode?: 'text' | 'decimal' | 'numeric' | 'email' | 'search'; autoFocus?: boolean; error?: string | null; hint?: string; maxLength?: number
}) {
  const id = useId()
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className={`field ${error ? 'error' : ''}`}>
        <label htmlFor={id}>{label}</label>
        <input id={id} type={type} value={value} placeholder={placeholder} inputMode={inputMode} autoFocus={autoFocus} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
      </div>
      {error ? <div className="field-error">{error}</div> : hint ? <div className="field-hint">{hint}</div> : null}
    </div>
  )
}

/** Campo de importe: guarda el texto tal cual (acepta coma) y devuelve el número con parseAmount. */
export function AmountField({ label, value, onChange, suffix = '€', autoFocus, hint, error }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; autoFocus?: boolean; hint?: string; error?: string | null }) {
  const id = useId()
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className={`field ${error ? 'error' : ''}`}>
        <label htmlFor={id}>{label}</label>
        <div className="row" style={{ gap: 4 }}>
          <input id={id} inputMode="decimal" value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value.replace(/[^0-9.,-]/g, ''))} />
          {suffix && <span className="muted">{suffix}</span>}
        </div>
      </div>
      {error ? <div className="field-error">{error}</div> : hint ? <div className="field-hint">{hint}</div> : null}
    </div>
  )
}

/** Importe grande centrado (formularios de gasto e ingreso). */
export function BigAmountInput({ value, onChange, symbol = '€', autoFocus = true }: { value: string; onChange: (v: string) => void; symbol?: string; autoFocus?: boolean }) {
  return (
    <div className="row" style={{ justifyContent: 'center', gap: 8, padding: '8px 0' }}>
      <input
        className="amount-input num"
        inputMode="decimal"
        placeholder="0"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
        style={{ border: 0, outline: 'none', background: 'transparent', textAlign: 'right', width: `${Math.max(1, value.length) * 0.62 + 0.4}em`, maxWidth: '75%', padding: 0 }}
      />
      <span style={{ fontSize: 40, fontWeight: 800 }}>{symbol}</span>
    </div>
  )
}

export function SelectField<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const id = useId()
  return (
    <div className="field" style={{ position: 'relative' }}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={String(value)} onChange={(e) => {
        const raw = e.target.value
        const hit = options.find((o) => String(o.value) === raw)
        if (hit) onChange(hit.value)
      }}>
        {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
      <Icon name="chevronDown" size={20} style={{ position: 'absolute', right: 12, bottom: 14, color: 'var(--muted)', pointerEvents: 'none' }} />
    </div>
  )
}

export { parseAmount, amountInput }

// ---------- Hojas, pantallas superpuestas y diálogos ----------

function useLockScroll() {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
}
function useEscape(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
}

/** Hoja que sube desde abajo (formularios). */
export function Sheet({ title, onClose, children, action }: { title: ReactNode; onClose: () => void; children: ReactNode; action?: ReactNode }) {
  useLockScroll()
  const [closing, close] = useExit(onClose)
  useEscape(close)
  const c = closing ? ' closing' : ''
  return createPortal(
    <>
      <div className={`scrim${c}`} onClick={close} />
      <div className={`sheet${c}`} role="dialog" aria-modal="true">
        <div className="sheet-grab" />
        <div className="sheet-head">
          <div className="title">{title}</div>
          <div className="row" style={{ gap: 4 }}>
            {action}
            <IconButton icon="close" label="Cerrar" onClick={close} />
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </>,
    document.body,
  )
}

/** Pantalla completa por encima de las pestañas, con botón de volver. */
export function Overlay({ title, onClose, children, actions }: { title?: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  useLockScroll()
  const [closing, close] = useExit(onClose)
  useEscape(close)
  return createPortal(
    <div className={`overlay${closing ? ' closing' : ''}`} role="dialog" aria-modal="true">
      <div className="overlay-inner">
        <div className="overlay-head">
          <IconButton icon="back" label="Volver" onClick={close} filled />
          <div className="title ellipsis">{title}</div>
          {actions}
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({ title, body, confirm = 'Borrar', danger = true, onConfirm, onClose }: { title: string; body?: ReactNode; confirm?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  const [closing, close] = useExit(onClose)
  useEscape(close)
  const c = closing ? ' closing' : ''
  return createPortal(
    <>
      <div className={`scrim dialog-scrim${c}`} onClick={close} />
      <div className={`dialog${c}`} role="alertdialog" aria-modal="true">
        <div className="title">{title}</div>
        {body && <div className="muted">{body}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="ghost" small onClick={close}>Cancelar</Button>
          <Button small variant={danger ? 'secondary' : 'primary'} style={danger ? { color: 'var(--loss)' } : undefined} onClick={() => { onConfirm(); close() }}>{confirm}</Button>
        </div>
      </div>
    </>,
    document.body,
  )
}

export function Toasts() {
  const list = useToasts()
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="toast" style={t.action ? { display: 'flex', alignItems: 'center', gap: 16, pointerEvents: 'auto' } : undefined}>
          <span style={{ flex: 1 }}>{t.text}</span>
          {t.action && <button type="button" onClick={() => t.action!.run()} style={{ fontWeight: 700, color: 'var(--data)' }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  )
}

/** Aviso de "no es una recomendación". */
export function NotAdvice() {
  return <div className="tiny muted" style={{ textAlign: 'center', padding: '4px 16px' }}>Información orientativa. No es una recomendación de compra ni de venta.</div>
}

export function Money({ value, signed, className, style }: { value: number; signed?: boolean; className?: string; style?: CSSProperties }) {
  const m = useMoney()
  return <span className={`num ${className ?? ''}`} style={style}>{signed ? m.signed(value) : m.fmt(value)}</span>
}
