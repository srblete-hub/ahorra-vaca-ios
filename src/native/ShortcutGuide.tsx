// Guía para crear la automatización de Atajos que apunta sola cada pago con Apple Pay.
import { Sheet, Button } from '../ui/components'
import { toast } from '../data/store'
import { IS_NATIVE } from '../data/services/net'

export const SHORTCUT_URL = 'ahorravaca://gasto?importe=[Importe]&comercio=[Comercio]&tarjeta=[Tarjeta]'

export function ShortcutGuideSheet({ onClose }: { onClose: () => void }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText('ahorravaca://gasto?importe=&comercio=&tarjeta='); toast('Enlace copiado') }
    catch { toast('No se pudo copiar: escríbelo a mano') }
  }
  return (
    <Sheet title="Apuntar pagos con Apple Pay" onClose={onClose}>
      <div className="col" style={{ gap: 16 }}>
        <p className="muted">
          iPhone no deja a las apps leer las notificaciones del banco. En su lugar, la app <b>Atajos</b> puede avisar a Ahorra, vaca
          cada vez que pagas con una tarjeta de <b>Wallet</b>, y el gasto se apunta solo (tipo de gasto y cuenta incluidos).
        </p>
        {!IS_NATIVE && (
          <div className="banner"><span>Esto solo funciona en la app instalada (.ipa), no en la versión web de Safari.</span></div>
        )}
        <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <li>Abre <b>Atajos</b> → pestaña <b>Automatización</b> → <b>+</b>.</li>
          <li>Elige <b>Transacción</b> (Wallet), marca tus tarjetas y elige <b>Ejecutar inmediatamente</b>. Toca <b>Siguiente</b>.</li>
          <li>Toca <b>Nuevo atajo en blanco</b> y añade la acción <b>URL</b>. Escribe <code>ahorravaca://gasto?importe=</code> y, detrás, inserta la variable <b>Entrada del atajo</b> → <b>Importe</b>.</li>
          <li>Sigue escribiendo <code>&amp;comercio=</code> + variable <b>Comercio</b>, y <code>&amp;tarjeta=</code> + variable <b>Tarjeta</b> (o «Tarjeta o pase»).</li>
          <li>Añade la acción <b>Abrir URL</b> debajo. Listo.</li>
        </ol>
        <div className="card chip tight small" style={{ wordBreak: 'break-all' }}>{SHORTCUT_URL}</div>
        <Button variant="secondary" icon="copy" onClick={copy}>Copiar el principio del enlace</Button>
        <div className="small muted col" style={{ gap: 8 }}>
          <b style={{ color: 'var(--ink)' }}>Lo que hay que saber</b>
          <span>• Solo vale para pagos con <b>Apple Pay</b> (iPhone o Apple Watch). Pagar con la tarjeta física, Bizum o transferencias no lo activa: apúntalos con el + o pega el aviso del banco.</span>
          <span>• Al pagar se abre Ahorra, vaca un momento para apuntarlo: es como funciona iPhone.</span>
          <span>• La cuenta se elige por el nombre de la tarjeta (si la tarjeta dice «Santander», sale de tu cuenta Santander); si no coincide ninguna, sale de la cuenta principal.</span>
          <span>• Si el mismo importe llega dos veces en 3 minutos, solo se apunta una.</span>
        </div>
      </div>
    </Sheet>
  )
}
