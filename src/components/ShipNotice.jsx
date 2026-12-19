import { CREAM, MUTED, LINE_STRONG, SANS } from '../tokens.js'
import { noticeLinks } from '../lib/shipNotice.js'

// Avvisa il cliente che la merce è partita, con corriere e tracking:
// WhatsApp o email (dal programma di posta di chi invia). Senza numero o
// email in anagrafica il pulsante resta spento, così si vede cosa manca.
//
//   <ShipNotice notice={orderNotice(order, delivery)} />
export default function ShipNotice({ notice, size = 'sm', style }) {
  const { whatsapp, mail } = noticeLinks(notice)
  const big = size === 'lg'
  const btn = (on) => ({
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
    minHeight: big ? 44 : 28, padding: big ? '0 14px' : '0 10px', borderRadius: big ? 10 : 6,
    border: `1px solid ${LINE_STRONG}`, background: 'transparent', color: on ? CREAM : MUTED, opacity: on ? 1 : 0.45,
    fontFamily: SANS, fontSize: big ? 14 : 12, textDecoration: 'none', whiteSpace: 'nowrap',
    cursor: on ? 'pointer' : 'default', WebkitTapHighlightColor: 'transparent',
  })
  const missing = !notice.tracking ? ' (manca il tracking)' : ''
  return (
    <span style={{ display: 'inline-flex', gap: 6, ...style }}>
      {whatsapp
        ? <a href={whatsapp} target="_blank" rel="noreferrer" title={`Avvisa il cliente su WhatsApp${missing}`} style={btn(true)}>WhatsApp</a>
        : <span title="Numero del cliente mancante" style={btn(false)}>WhatsApp</span>}
      {mail
        ? <a href={mail} title={`Avvisa il cliente per email${missing}`} style={btn(true)}>Email</a>
        : <span title="Email del cliente mancante" style={btn(false)}>Email</span>}
    </span>
  )
}
