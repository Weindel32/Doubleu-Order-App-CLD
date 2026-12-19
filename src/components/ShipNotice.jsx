import { CREAM, MUTED, LINE_STRONG, SANS } from '../tokens.js'
import { useState } from 'react'
import { noticeLinks, noticeSubject } from '../lib/shipNotice.js'
import { authHeader } from '../lib/supabase.js'
import { askConfirm, showAlert } from './ConfirmDialog.jsx'

// Avvisa il cliente che la merce è partita, con corriere e tracking:
// WhatsApp, o email impaginata DOUBLEU inviata dal server (Resend, da
// ordini@doubleutennis.com, con copia a chi invia): non dipende dal
// programma di posta del dispositivo. Senza numero o email in anagrafica
// il pulsante resta spento, così si vede cosa manca.

async function sendEmail(notice, to, setBusy) {
  const ok = await askConfirm({
    title: `Inviare l'avviso a ${to}?`,
    body: [`Oggetto: «${noticeSubject(notice)}»`, notice.tracking ? `Con il numero di spedizione ${notice.tracking} e il link per seguirla.` : 'Manca il numero di tracking: l\'email dirà solo che la merce è partita.', 'Ti arriva una copia; le risposte del cliente arrivano a te.'],
    confirmLabel: 'Invia', tone: 'green',
  })
  if (!ok) return
  setBusy(true)
  try {
    const r = await fetch('/api/ship-notice-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({ ...notice.send, to, copyToMe: true }),
    })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(data.detail ? `${data.error}: ${data.detail}` : (data.error || `Errore ${r.status}`))
    showAlert({ title: 'Avviso inviato', body: [`Email inviata a ${to}.`, data.copy === 'error' ? 'La copia per te non è partita.' : 'Trovi la copia nella tua casella.'] })
  } catch (e) {
    showAlert({ title: 'Email non inviata', body: [String(e.message || e), 'Riprova tra poco o usa WhatsApp.'] })
  } finally { setBusy(false) }
}
//
//   <ShipNotice notice={orderNotice(order, delivery)} />
export default function ShipNotice({ notice, size = 'sm', style }) {
  const { whatsapp, email } = noticeLinks(notice)
  const [busy, setBusy] = useState(false)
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
      {email && notice.send
        ? <button type="button" disabled={busy} onClick={() => sendEmail(notice, email, setBusy)} title={`Invia l'avviso a ${email}${missing}`} style={btn(!busy)}>{busy ? 'Invio…' : 'Email'}</button>
        : <span title="Email del cliente mancante" style={btn(false)}>Email</span>}
    </span>
  )
}
