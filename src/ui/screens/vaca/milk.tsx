// Leche (MilkScreen de VacaLifeUi.kt, Android e44e4e2): lo que tienes, "La vaca" (la entrada al prado) y "Canjear"
// (la tienda: iconos para el móvil y estilos de la app). En la app de iPhone el icono cambia de verdad (iconos alternativos de iOS).
import { useState } from 'react'
import { db, useSettings } from '../../../data/store'
import type { ShopItem } from '../../../domain'
import { PET_STATE_INFO, Shop, shopColorCss, VacaPet } from '../../../domain'
import { Overlay } from '../../components'
import { Icon } from '../../icons'
import { useNav, type OverlayRoute } from '../../nav'
import { CowBody, CowHead, faceFor, postureFor } from '../../cow'
import { MilkChip, useMilkWallet, VacaTitle } from './shared'

export function MilkScreen({ route }: { route: Extract<OverlayRoute, { name: 'milk' }> }) {
  const nav = useNav()
  const s = useSettings()
  const wallet = useMilkWallet()
  // En Android se abre siempre en "Canjear" (startTab = 1); "vaca" abre la primera pestaña.
  const [tab, setTab] = useState<0 | 1>(route?.tab === 'vaca' ? 0 : 1)
  const use = (it: ShopItem) => (it.kind === 'STYLE' ? db.setStyle(it.id) : db.setAppIcon(it.id))
  const buy = (it: ShopItem) => db.buy(it, wallet.balance)
  return (
    <Overlay title={<VacaTitle>Leche</VacaTitle>} onClose={nav.back}>
      <div className="vc-milk-head">
        <div className="grow">
          <div className="vc-milk-k">Tienes</div>
          <div className="vc-milk-v">{wallet.balance} {wallet.balance === 1 ? 'litro' : 'litros'}</div>
          <div className="vc-milk-k small-k">Retos {wallet.fromChallenges} l · Logros {wallet.fromAchievements} l · Racha {wallet.fromStreaks} l</div>
        </div>
        <CowHead face="HAPPY" milk size={96} style={{ flexShrink: 0 }} />
      </div>

      <div className="vc-tabs" role="tablist">
        {(['La vaca', 'Canjear'] as const).map((label, i) => (
          <button key={label} type="button" role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i as 0 | 1)}>{label}</button>
        ))}
      </div>

      {tab === 0 ? <PradoEntry health={s.petHealth} onPet={() => nav.replace({ name: 'pet' })} /> : (
        <>
          <div className="vc-h2">Iconos para tu móvil</div>
          <div className="small muted">Cambia el icono de la app en la pantalla de inicio. Al cambiarlo, el móvil puede tardar unos segundos en mostrarlo.</div>
          <div className="vc-icon-grid">
            {Shop.ITEMS.filter((it) => it.kind === 'ICON').map((it) => {
              const owned = Shop.owns(s.owned, it)
              const inUse = s.appIcon === it.id
              const enabled = !inUse && (owned || it.price <= wallet.balance)
              return (
                <button key={it.id} type="button" className={`vc-shop-tile${inUse ? ' in-use' : ''}`} disabled={!enabled}
                  aria-label={`${it.name}: ${status(it, owned, inUse, wallet.balance)}`}
                  onClick={() => (owned ? use(it) : buy(it))}>
                  <span className="vc-shop-icon" style={{ background: shopColorCss(it.color) }}><CowHead face="HAPPY" size={48} /></span>
                  <span className="vc-shop-name ellipsis">{it.name}</span>
                  <ShopStatus item={it} owned={owned} inUse={inUse} balance={wallet.balance} />
                </button>
              )
            })}
          </div>
          <div className="vc-h2" style={{ paddingTop: 8 }}>Estilos de la app</div>
          {Shop.ITEMS.filter((it) => it.kind === 'STYLE').map((it) => {
            const owned = Shop.owns(s.owned, it)
            const inUse = (s.style || Shop.DEFAULT_STYLE) === it.id
            const enabled = !inUse && (owned || it.price <= wallet.balance)
            return (
              <button key={it.id} type="button" className={`vc-style-row${inUse ? ' in-use' : ''}`} disabled={!enabled}
                aria-label={`${it.name}: ${status(it, owned, inUse, wallet.balance)}`}
                onClick={() => (owned ? use(it) : buy(it))}>
                <span className="vc-style-swatch" style={{ background: shopColorCss(it.color) }}>
                  <span style={{ background: shopColorCss(it.color2) }} />
                </span>
                <span className="grow" style={{ textAlign: 'left' }}>
                  <span className="vc-style-name">{it.name}</span>
                  <span className="vc-style-desc">{it.description}</span>
                </span>
                <ShopStatus item={it} owned={owned} inUse={inUse} balance={wallet.balance} />
              </button>
            )
          })}
        </>
      )}
    </Overlay>
  )
}

function status(it: ShopItem, owned: boolean, inUse: boolean, balance: number): string {
  if (inUse) return 'En uso'
  if (owned) return 'Usar'
  return it.price > balance ? `${it.price} l, te falta leche` : `${it.price} l`
}

/** "En uso", "Usar", el candado con el precio o la gota con el precio (ShopStatus). */
function ShopStatus({ item, owned, inUse, balance }: { item: ShopItem; owned: boolean; inUse: boolean; balance: number }) {
  if (inUse) return <span className="vc-status">En uso</span>
  if (owned) return <span className="vc-status use">Usar</span>
  if (item.price > balance) return <span className="vc-status locked"><Icon name="lock" size={12} />{item.price} l</span>
  return <MilkChip litres={item.price} dark />
}

/** La entrada al prado: la vaca con su salud y el botón para ir a cuidarla (PradoEntry). */
function PradoEntry({ health, onPet }: { health: number; onPet: () => void }) {
  const state = VacaPet.state(health)
  return (
    <div className="vc-card vc-prado-entry">
      <CowBody posture={postureFor(state)} face={faceFor(state)} size={240} style={{ maxWidth: '100%' }} label={`La vaca: ${PET_STATE_INFO[state].label}`} />
      <div className="vc-state">{PET_STATE_INFO[state].label}</div>
      <div className="small muted">Salud {health}/100</div>
      <button type="button" className="vc-cta" onClick={onPet}>Entrar al prado</button>
    </div>
  )
}
