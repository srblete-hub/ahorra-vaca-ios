// Port de SpendSearchCard (ui/screens/ExtrasUi.kt): "¿Cuánto llevo gastado en…?" con temas a un toque o texto libre.
import { useState } from 'react'
import { useNav } from '../../nav'
import './month-search.css'

const TOPICS = ['Gasolina', 'Cine', 'Comida a domicilio', 'Café', 'Taxi y Uber', 'Parking', 'Súper', 'Ropa']

/** Tarjeta de Inicio: temas a un toque (gasolina, cine…) o escribir cualquier cosa. Abre la hoja del resultado. */
export function SpendSearchCard({ onSearch }: { onSearch?: (q: string) => void }) {
  const nav = useNav()
  const [q, setQ] = useState('')
  const search = onSearch ?? ((query: string) => nav.edit({ name: 'spendSearch', query }))
  const submit = () => { if (q.trim() !== '') search(q) }
  return (
    <div className="xc-card">
      <div>
        <div className="xc-title">¿Cuánto llevo gastado en…?</div>
        <div className="xc-sub">Busca por el comercio, aunque el pago esté mal etiquetado</div>
      </div>
      <div className="xs-chips">
        {TOPICS.map((t) => <button key={t} type="button" className="xs-chip" onClick={() => search(t)}>{t}</button>)}
      </div>
      <form className="xs-form" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <input
          className="xs-input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="O escribe: Zara, palomitas, Juanpa…" aria-label="Buscar gasto" enterKeyHint="search"
        />
        <button type="submit" className="xs-go">Buscar</button>
      </form>
    </div>
  )
}
