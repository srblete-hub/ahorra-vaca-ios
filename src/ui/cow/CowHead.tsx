// La vaca de la marca como personaje (VacaCharacter de VacaHero.kt, Android e44e4e2): blandita, con volumen, manchas,
// cuernos y hocico rosa. Mismo lienzo de 100 × 100 y mismas cifras que el Canvas de Compose.
// Respira despacio (2,6 s) y parpadea cada 4,2 s con CSS; quieta con "Reducir movimiento" o `still`.
import type { CSSProperties } from 'react'
import { arc, oval, useSvgId, type CowFace } from './geom'
import './cow.css'

const CREAM = '#F3E3B5'
const PINK = '#F7B7C3'
const PINK_DEEP = '#E0607A'
const INK = '#17150F'
const SPOT = '#2B2820'
const PRADO = '#4F8CFF'

export function CowHead({ face = 'NEUTRAL', size, milk, still, className = '', style, label }: {
  face?: CowFace
  /** Lado en px (o cualquier medida CSS). Sin él ocupa el ancho de su caja (cuadrada). */
  size?: number | string
  /** Sujeta una botella de leche. */
  milk?: boolean
  still?: boolean
  className?: string
  style?: CSSProperties
  /** Texto para lectores de pantalla; sin él es decorativa. */
  label?: string
}) {
  const id = useSvgId('cowh')
  const dim = size == null ? '100%' : size
  const eyes: Array<[number, number]> = [[37, 52], [63, 52]]
  return (
    <svg viewBox="0 0 100 100" width={dim} height={size == null ? undefined : dim} overflow="visible"
      className={`cow${still ? ' cow-still' : ''} ${className}`} style={{ display: 'block', aspectRatio: '1', ...style }}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id={`${id}-b`} gradientUnits="userSpaceOnUse" cx="38" cy="38" r="70">
          <stop offset="0" stopColor="#FFFFFF" /><stop offset="0.5" stopColor="#FFF8EE" /><stop offset="1" stopColor="#F3DCD3" />
        </radialGradient>
        <linearGradient id={`${id}-s`} gradientUnits="userSpaceOnUse" x1="0" y1="78" x2="0" y2="96">
          <stop offset="0" stopColor={PINK_DEEP} stopOpacity="0" /><stop offset="1" stopColor={PINK_DEEP} stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={`${id}-m`} gradientUnits="userSpaceOnUse" x1="0" y1="62" x2="0" y2="82">
          <stop offset="0" stopColor={PINK} /><stop offset="1" stopColor="#F2A0AF" />
        </linearGradient>
        <clipPath id={`${id}-c`}><path d={BODY} /></clipPath>
      </defs>
      {/* Respira: baja 1,2 y se estira un 2 % desde la base (50, 92). */}
      <g className="cow-head-breathe">
        {/* Orejas, por detrás. */}
        {[-1, 1].map((s) => (
          <g key={s} transform={`rotate(${s * 28} ${50 + s * 37} 42)`}>
            <ellipse {...oval(50 + s * 37 - 9, 36, 18, 11)} fill="#FFFDF8" />
            <ellipse {...oval(50 + s * 37 - 6, 38.5, 12, 6)} fill={PINK} />
          </g>
        ))}
        {/* Cuernos en forma de cono. */}
        {[-1, 1].map((s) => (
          <path key={s} fill={CREAM}
            d={`M${50 + s * 21} 27 Q${50 + s * 24} 16 ${50 + s * 28} 11 Q${50 + s * 19} 13 ${50 + s * 12} 24 Z`} />
        ))}
        {/* Cuerpo: una judía blandita con volumen. */}
        <path d={BODY} fill={`url(#${id}-b)`} />
        <g clipPath={`url(#${id}-c)`}>
          <path fill={SPOT} d="M62 18 C80 16 92 30 88 44 C84 52 72 46 68 38 C62 30 54 24 62 18 Z" />
          <path fill={SPOT} d="M10 64 C18 58 28 66 26 76 C24 86 12 88 8 80 Z" />
          <circle cx="30" cy="32" r="4.5" fill={SPOT} />
          <ellipse {...oval(10, 76, 80, 22)} fill={`url(#${id}-s)`} />
        </g>
        {/* Brillo. */}
        <ellipse {...oval(24, 26, 16, 7)} fill="#FFFFFF" fillOpacity="0.75" transform="rotate(-24 32 30)" />
        {/* Mejillas. */}
        <circle cx="25" cy="62" r="5" fill={PINK} fillOpacity="0.55" />
        <circle cx="75" cy="62" r="5" fill={PINK} fillOpacity="0.55" />
        {/* Ojos según el humor. */}
        {face === 'HAPPY' && eyes.map(([x, y], i) => (
          <path key={i} d={arc(x - 6, y - 3, 12, 10, 200, 140)} fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        ))}
        {face === 'GRUMPY' && eyes.map(([x, y], i) => {
          const tilt = i === 0 ? -1.5 : 1.5
          return (
            <g key={i}>
              <ellipse className="cow-blink" {...oval(x - 7, y - 6, 14, 12)} fill="#FFFFFF" />
              <circle cx={x + (i === 0 ? 1 : -1)} cy={y + 1.5} r="3.4" fill={INK} />
              {/* Párpado a media asta, un poco inclinado (cara de "ya, claro"). */}
              <path d={`M${x - 8} ${y - 7} L${x + 8} ${y - 7} L${x + 8} ${y + tilt} L${x - 8} ${y - tilt} Z`} fill="#FFF8EE" />
              <line x1={x - 7.5} y1={y - tilt} x2={x + 7.5} y2={y + tilt} stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
            </g>
          )
        })}
        {face === 'NEUTRAL' && eyes.map(([x, y], i) => (
          <g key={i}>
            <ellipse className="cow-blink" {...oval(x - 4.6, y - 5.4, 9.2, 10.8)} fill={INK} />
            <circle className="cow-blink-dot" cx={x - 1.6} cy={y - 2} r="1.6" fill="#FFFFFF" />
          </g>
        ))}
        {/* Pachucha: ojos caídos, medio cerrados, y ojeras. */}
        {face === 'TIRED' && eyes.map(([x, y], i) => {
          const tilt = i === 0 ? 2 : -2
          return (
            <g key={i}>
              <path d={arc(x - 6, y - 6, 12, 10, 20, 140)} fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
              <path d={arc(x - 5, y + 1, 10, 6, 20, 140)} fill="none" stroke="#B9A7C9" strokeWidth="1.6" strokeLinecap="round" />
              <line x1={x - 6} y1={y - 9 - tilt} x2={x + 6} y2={y - 9 + tilt} stroke={INK} strokeWidth="2" strokeLinecap="round" />
            </g>
          )
        })}
        {/* Desmayada: ojos en cruz. */}
        {face === 'FAINTED' && eyes.map(([x, y], i) => (
          <g key={i} stroke={INK} strokeWidth="3" strokeLinecap="round">
            <line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} />
            <line x1={x + 5} y1={y - 5} x2={x - 5} y2={y + 5} />
          </g>
        ))}
        {/* Hocico. */}
        <ellipse {...oval(33, 62, 34, 20)} fill={`url(#${id}-m)`} />
        <ellipse {...oval(40, 69, 5, 6)} fill={PINK_DEEP} fillOpacity="0.75" />
        <ellipse {...oval(55, 69, 5, 6)} fill={PINK_DEEP} fillOpacity="0.75" />
        {/* Boca. */}
        {face === 'HAPPY' && <path d={arc(45, 80, 10, 6, 20, 140)} fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />}
        {face === 'GRUMPY' && <line x1="46" y1="86" x2="54" y2="86" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />}
        {face === 'NEUTRAL' && <path d={arc(46.5, 81, 7, 4, 30, 120)} fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />}
        {face === 'TIRED' && <path d={arc(45, 84, 10, 6, 200, 140)} fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />}
        {face === 'FAINTED' && <ellipse {...oval(47, 83, 6, 5)} fill="none" stroke={INK} strokeWidth="2" />}
        {/* Botella de leche entre las pezuñas. */}
        {milk && (
          <g>
            <path d={BOTTLE} fill="#FFFFFF" />
            <path d={BOTTLE} fill="none" stroke={INK} strokeOpacity="0.12" strokeWidth="0.8" />
            <rect x="63.5" y="57" width="9" height="4" rx="1.5" fill={PRADO} />
            <rect x="60" y="78" width="16" height="7" fill={PINK} />
            <ellipse {...oval(54, 80, 10, 8)} fill="#FFFDF8" />
            <ellipse {...oval(72, 80, 10, 8)} fill="#FFFDF8" />
            <ellipse {...oval(55.5, 85.5, 7, 2.6)} fill={SPOT} />
            <ellipse {...oval(73.5, 85.5, 7, 2.6)} fill={SPOT} />
          </g>
        )}
      </g>
    </svg>
  )
}

const BODY = 'M50 20 C78 20 88 40 88 60 C88 82 72 94 50 94 C28 94 12 82 12 60 C12 40 22 20 50 20 Z'
const BOTTLE = 'M60 74 L60 70 Q60 66 64 64 L64 60 L72 60 L72 64 Q76 66 76 70 L76 92 Q76 95 73 95 L63 95 Q60 95 60 92 Z'
