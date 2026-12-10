// La vaca de cuerpo entero (VacaFullBody de VacaBody.kt, Android e44e4e2): frisona de perfil, original, con patas,
// pezuñas, ubre, cola, cabeza negra con lucero blanco y hocico rosa. Lienzo de 200 × 140, mismas cifras que el Canvas.
// Respira (2,8 s), mueve la cola (2,2 s), rumia (0,7 s) y parpadea (4,6 s) con CSS; quieta con "Reducir movimiento" o `still`.
// Postura según su salud: de pie, cabeza gacha (pachucha) o tumbada (desmayada).
import type { CSSProperties } from 'react'
import { arc, oval, useSvgId, type CowFace, type CowPosture } from './geom'
import './cow.css'

const COAT = '#FFFDF8'
const COAT_SHADE = '#E9DED3'
const PATCH = '#26231D'
const PATCH_SHADE = '#14120E'
const MUZZLE = '#F0B9BE'
const MUZZLE_DEEP = '#D98C95'
const HOOF = '#4A4038'
const HORN = '#EADDB8'
const UDDER = '#F4B6BF'
const EYE_INK = '#15120E'

export function CowBody({ posture = 'STANDING', face = 'HAPPY', size, still, className = '', style, label }: {
  posture?: CowPosture
  face?: CowFace
  /** Ancho en px (o medida CSS); el alto sale de la proporción 200 × 140. Sin él ocupa el ancho de su caja. */
  size?: number | string
  still?: boolean
  className?: string
  style?: CSSProperties
  label?: string
}) {
  const id = useSvgId('cowb')
  const lying = posture === 'LYING'
  const drop = lying ? 26 : 0
  const headAngle = posture === 'STANDING' ? 0 : posture === 'HEAD_DOWN' ? 22 : 30
  const vars = {
    // Cola: ±10 de vaivén al final (±4 tumbada) ≈ un giro de ±11,8° (±4,8°) desde el arranque (42, 52).
    ['--cow-tail' as string]: lying ? '4.8deg' : '11.8deg',
    // Rumia: la cabeza baja 1,5° de pie y 1° gacha; tumbada no rumia.
    ['--cow-chew' as string]: posture === 'STANDING' ? '1.5deg' : posture === 'HEAD_DOWN' ? '1deg' : '0deg',
  } as CSSProperties
  return (
    <svg viewBox="0 0 200 140" width={size ?? '100%'} overflow="visible"
      className={`cow${still ? ' cow-still' : ''}${lying ? ' cow-lying' : ''} ${className}`}
      style={{ display: 'block', aspectRatio: '200 / 140', height: 'auto', ...vars, ...style }}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id={`${id}-b`} gradientUnits="userSpaceOnUse" cx="88" cy="48" r="80">
          <stop offset="0" stopColor="#FFFFFF" /><stop offset="0.5" stopColor={COAT} /><stop offset="1" stopColor={COAT_SHADE} />
        </radialGradient>
        <linearGradient id={`${id}-sh`} gradientUnits="userSpaceOnUse" x1="0" y1="76" x2="0" y2="102">
          <stop offset="0" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id={`${id}-h`} gradientUnits="userSpaceOnUse" x1="150" y1="34" x2="190" y2="80">
          <stop offset="0" stopColor={PATCH} /><stop offset="1" stopColor={PATCH_SHADE} />
        </linearGradient>
        <linearGradient id={`${id}-m`} gradientUnits="userSpaceOnUse" x1="0" y1="62" x2="0" y2="82">
          <stop offset="0" stopColor={MUZZLE} /><stop offset="1" stopColor={MUZZLE_DEEP} />
        </linearGradient>
        <clipPath id={`${id}-cb`}><path d={BODY} /></clipPath>
        <clipPath id={`${id}-ch`}><path d={HEAD} /></clipPath>
      </defs>

      {/* Sombra en el suelo. */}
      <ellipse {...oval(24, 122, 160, 14)} fill="#000" fillOpacity="0.16" />

      {/* Patas del lado de allá (más oscuras). */}
      {!lying && <><Leg x={50} top={84} bottom={124} far /><Leg x={134} top={86} bottom={124} far /></>}

      <g transform={`translate(0 ${drop})`}>
        {/* Cola (detrás del cuerpo): se balancea. */}
        <g className="cow-tail">
          <path d="M42 52 C30 62 28 82 30 100" fill="none" stroke={COAT_SHADE} strokeWidth="3.4" strokeLinecap="round" />
          <ellipse {...oval(26, 96, 9, 14)} fill={PATCH} />
        </g>
        {/* Cuerpo: un barril con volumen que respira. */}
        <g className="cow-body-breathe">
          <path d={BODY} fill={`url(#${id}-b)`} />
          <g clipPath={`url(#${id}-cb)`}>
            <path fill={PATCH} d="M58 34 C80 30 96 40 92 56 C88 70 70 74 60 64 C50 56 46 40 58 34 Z" />
            <path fill={PATCH} d="M112 36 C130 34 146 44 142 60 C138 72 122 70 114 62 C106 54 102 40 112 36 Z" />
            <path fill={PATCH} d="M96 80 C108 74 124 80 122 92 C120 102 100 104 94 96 Z" />
            <path fill={PATCH} d="M36 70 C46 66 54 74 50 86 C46 96 34 94 32 84 Z" />
            <rect x="30" y="76" width="140" height="30" fill={`url(#${id}-sh)`} />
            <ellipse {...oval(70, 37, 50, 8)} fill="#FFFFFF" fillOpacity="0.35" />
          </g>
        </g>
        {/* Ubre. */}
        {!lying && (
          <>
            <ellipse {...oval(62, 92, 24, 13)} fill={UDDER} />
            {[66, 72, 78].map((x) => <rect key={x} x={x} y="103" width="3" height="5" rx="1.5" fill={MUZZLE_DEEP} />)}
          </>
        )}
      </g>

      {!lying ? (
        <><Leg x={62} top={88} bottom={126} /><Leg x={124} top={90} bottom={126} /></>
      ) : (
        // Patas dobladas bajo el cuerpo.
        <>
          <rect x="54" y="116" width="30" height="9" rx="4.5" fill={COAT} /><rect x="80" y="116" width="7" height="9" rx="3" fill={HOOF} />
          <rect x="118" y="116" width="28" height="9" rx="4.5" fill={COAT} /><rect x="143" y="116" width="7" height="9" rx="3" fill={HOOF} />
        </>
      )}

      {/* Cabeza y cuello: rumia, gacha si está pachucha, apoyada en el suelo si está tumbada. */}
      <g transform={`translate(0 ${drop * 0.85}) rotate(${headAngle} 146 52)`}>
        <g className="cow-chew">
          {/* Cuello. */}
          <path fill={PATCH} d="M136 42 C146 38 154 40 158 46 L156 74 C148 78 140 72 138 64 Z" />
          {/* Oreja de atrás y cuerno. */}
          <path fill={HORN} d="M158 36 Q162 24 168 22 Q166 30 164 38 Z" />
          <path d={HEAD} fill={`url(#${id}-h)`} />
          {/* Lucero blanco por la frente y la cara. */}
          <g clipPath={`url(#${id}-ch)`}>
            <path fill={COAT} d="M166 31 C174 34 178 44 180 56 C182 64 186 70 190 72 L176 80 C172 66 168 50 162 38 Z" />
          </g>
          {/* Oreja de delante. */}
          <g transform="rotate(-28 152 44)">
            <ellipse {...oval(136, 40, 18, 9)} fill={PATCH} />
            <ellipse {...oval(139, 42, 12, 5)} fill={MUZZLE} fillOpacity="0.8" />
          </g>
          {/* Hocico (se mueve un poco al rumiar). */}
          <ellipse className="cow-jaw" {...oval(174, 62, 20, 17)} fill={`url(#${id}-m)`} />
          <ellipse {...oval(185, 66, 4, 5)} fill={MUZZLE_DEEP} fillOpacity="0.9" />
          <path className="cow-mouth" d={arc(177, 74, 10, 4, 20, 120)} fill="none" stroke={EYE_INK} strokeOpacity="0.6" strokeWidth="1.2" strokeLinecap="round" />
          <BodyEye face={face} />
        </g>
      </g>
    </svg>
  )
}

/** El ojo, sobre lo negro (a la izquierda del lucero), según el humor. */
function BodyEye({ face }: { face: CowFace }) {
  const x = 160, y = 50
  return (
    <g>
      {face === 'HAPPY' && <path d={arc(x - 4.5, y - 2, 9, 7, 200, 140)} fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />}
      {face === 'FAINTED' && (
        <g stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round">
          <line x1={x - 4} y1={y - 4} x2={x + 4} y2={y + 4} />
          <line x1={x + 4} y1={y - 4} x2={x - 4} y2={y + 4} />
        </g>
      )}
      {face === 'TIRED' && (
        <>
          <ellipse {...oval(x - 4, y - 1, 8, 4)} fill="#FFFFFF" />
          <circle cx={x} cy={y + 1} r="1.8" fill={EYE_INK} />
          <line x1={x - 5} y1={y - 3} x2={x + 4} y2={y - 1} stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {face === 'GRUMPY' && (
        <>
          <ellipse {...oval(x - 4.5, y - 2, 9, 6)} fill="#FFFFFF" />
          <circle cx={x + 0.5} cy={y + 1} r="2.2" fill={EYE_INK} />
          <rect x={x - 5} y={y - 4} width="10" height="3.5" fill={PATCH} />
          <line x1={x - 5} y1={y - 0.5} x2={x + 5} y2={y - 1.5} stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {face === 'NEUTRAL' && (
        <>
          <ellipse className="cow-blink-b" {...oval(x - 4.5, y - 3.5, 9, 7)} fill="#FFFFFF" />
          <circle className="cow-blink-p" cx={x + 0.5} cy={y} r="2.6" fill={EYE_INK} />
          <circle className="cow-blink-dot-b" cx={x - 0.5} cy={y - 1} r="0.9" fill="#FFFFFF" />
        </>
      )}
      {/* Pestañas. */}
      {face !== 'FAINTED' && <line x1={x + 3} y1={y - 4} x2={x + 5} y2={y - 6} stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.8" strokeLinecap="round" />}
    </g>
  )
}

/** Una pata con su rodilla y la pezuña. */
function Leg({ x, top, bottom, far }: { x: number; top: number; bottom: number; far?: boolean }) {
  const d = `M${x} ${top} L${x + 11} ${top} L${x + 10} ${bottom - 14} Q${x + 11} ${bottom - 10} ${x + 10} ${bottom - 6} ` +
    `L${x + 1} ${bottom - 6} Q${x} ${bottom - 10} ${x + 1} ${bottom - 14} Z`
  return (
    <g>
      <path d={d} fill={far ? COAT_SHADE : COAT} />
      {!far && <path d={d} fill="none" stroke="#000" strokeOpacity="0.08" strokeWidth="0.8" />}
      <rect x={x} y={bottom - 7} width="11.5" height="7" rx="2.5" fill={far ? '#3A322B' : HOOF} />
    </g>
  )
}

const BODY = 'M40 60 C40 42 60 35 90 36 C118 37 140 39 150 52 C158 63 156 84 146 92 C128 101 70 101 52 94 C42 90 38 76 40 60 Z'
const HEAD = 'M152 38 C160 30 176 30 182 40 C188 50 192 62 190 70 C187 80 170 82 162 76 C154 70 148 52 152 38 Z'
