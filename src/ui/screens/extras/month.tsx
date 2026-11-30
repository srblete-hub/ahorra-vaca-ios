// Port de MonthCompareCard (ui/screens/ExtrasUi.kt): este mes frente al anterior, por tipo de gasto y sin fijos.
import { MONTHS } from '../../../data/dates'
import { SPEND_TAG_INFO, type MonthCompare } from '../../../domain'
import { useMoney } from '../../components'
import { Icon } from '../../icons'
import { TAG_COLOR, TAG_ICON } from '../budget/spend'
import './month-search.css'

export function MonthCompareCard({ c }: { c: MonthCompare }) {
  const money = useMoney()
  const prev = MONTHS[(c.month.month + 10) % 12]
  const diff = c.now - c.before
  return (
    <div className="xc-card">
      <div>
        <div className="xc-title">Frente a {prev}</div>
        <div className="xc-sub">
          {(c.days != null ? `Del 1 al ${c.days} de cada mes, sin fijos. ` : 'Mes completo, sin fijos. ') +
            (Math.abs(diff) < 1 ? 'Vas igual.' : diff > 0 ? `Llevas ${money.fmt(diff)} más.` : `Llevas ${money.fmt(-diff)} menos.`)}
        </div>
      </div>
      {c.rows.slice(0, 6).map(([tag, now, before]) => {
        const d = now - before
        const up = d > 0.5
        const down = d < -0.5
        const color = TAG_COLOR[tag]
        return (
          <div key={tag} className="xc-row">
            <div className="xc-tile" style={{ background: `color-mix(in srgb, ${color} 13%, transparent)`, color }}>
              <Icon name={TAG_ICON[tag]} size={24} />
            </div>
            <div className="xc-grow">
              <div className="xc-label">{SPEND_TAG_INFO[tag].label}</div>
              <div className="xc-sub">{money.fmt(now)} · antes {money.fmt(before)}</div>
            </div>
            {up || down ? (
              <div className={`xc-delta ${up ? 'up' : 'down'}`}>
                <Icon name={up ? 'trendingUp' : 'trendingDown'} size={16} />
                <span>{(up ? '+' : '−') + money.fmt(Math.abs(d))}</span>
              </div>
            ) : (
              <span className="xc-sub">Igual</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
