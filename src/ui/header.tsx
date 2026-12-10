// Cabecera común de las pestañas (ScreenTitle + HeaderPill de Components.kt, estilo Origin).
import type { ReactNode } from 'react'
import { db, useSettings } from '../data/store'
import { useNav } from './nav'
import { Icon } from './icons'

/**
 * Cápsula de cristal con los botones de la cabecera (como en Android): ocultar importes, añadir, avisos, noticias y ajustes.
 * La campana abre la bandeja de avisos (overlay `inbox`); `onBell` la sustituye.
 */
export function HeaderActions({ onBell }: { onBell?: () => void } = {}) {
  const nav = useNav()
  const s = useSettings()
  return (
    <div className="head-actions">
      <button type="button" className="icon-btn" aria-label={s.hideAmounts ? 'Mostrar importes' : 'Ocultar importes'} onClick={() => db.setSettings({ hideAmounts: !s.hideAmounts })}>
        <Icon name={s.hideAmounts ? 'eyeOffOutline' : 'eyeOutline'} />
      </button>
      <button type="button" className="icon-btn" aria-label="Añadir" onClick={() => nav.edit({ name: 'chooser' })}><Icon name="add" /></button>
      <button type="button" className="icon-btn" aria-label="Avisos" onClick={onBell ?? (() => nav.open({ name: 'inbox' }))}><Icon name="notificationsNone" /></button>
      <button type="button" className="icon-btn" aria-label="Noticias" onClick={() => nav.open({ name: 'news' })}><Icon name="newsOutline" /></button>
      <button type="button" className="icon-btn" aria-label="Ajustes" onClick={() => nav.open({ name: 'settings' })}><Icon name="settingsOutline" /></button>
    </div>
  )
}

/**
 * Título grande de pestaña (serif 40, como Origin) con la cápsula de botones arriba a la derecha.
 * - `brand`: algo a la izquierda de la cápsula (en Inicio, la marca "ahorra, vaca" en serif).
 * - `onSky`: texto y cápsula en blanco, para ir sobre el cielo de Inicio (`SkyBackdrop`).
 * - `title` puede llevar <em> para la cursiva de resaltar.
 */
export function ScreenHeader({ title, subtitle, children, brand, onSky, onBell }: {
  title: ReactNode; subtitle?: ReactNode; children?: ReactNode; brand?: ReactNode; onSky?: boolean; onBell?: () => void
}) {
  return (
    <div className={`col${onSky ? ' on-sky' : ''}`} style={{ gap: 8, minWidth: 0 }}>
      <div className="head-top">
        {brand != null && <div className="head-brand">{brand}</div>}
        <HeaderActions onBell={onBell} />
      </div>
      <div className="screen-head" style={{ paddingTop: 16 }}>
        <div className="grow">
          <h1 className="big-title">{title}</h1>
          {subtitle && <div className="subtitle" style={{ marginTop: 4 }}>{subtitle}</div>}
        </div>
        {children}
      </div>
    </div>
  )
}
