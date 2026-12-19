import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { CREAM, MUTED, LINE_STRONG, SANS, RAISED, BORDER, OVERLAY, BRASS, INK, GOLD } from '../tokens.js'
import { noticeLinks } from '../lib/shipNotice.js'
import { authHeader } from '../lib/supabase.js'
import { showAlert } from './ConfirmDialog.jsx'

// Avvisa il cliente che la merce è partita, con corriere e tracking:
// WhatsApp, o email impaginata DOUBLEU inviata dal server (Resend, da
// info@doubleutennis.com, api/ship-notice-email.js): non dipende dal
// programma di posta del dispositivo. Prima dell'invio si vede l'anteprima
// esatta generata dal server. Senza numero o email in anagrafica il
// pulsante resta spento, così si vede cosa manca.
//
//   <ShipNotice notice={orderNotice(order, delivery)} />

async function callApi(body) {
  const r = await fetch('/api/ship-notice-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.detail ? `${data.error}: ${data.detail}` : (data.error || `Errore ${r.status}`))
  return data
}

function PreviewModal({ preview, sending, onSend, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !sending) onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [sending, onClose])
  const row = (k, v) => (
    <div style={{ display: 'flex', gap: 10, fontSize: 13, lineHeight: 1.5, minWidth: 0 }}>
      <span style={{ color: MUTED, width: 64, flexShrink: 0 }}>{k}</span>
      <span style={{ color: CREAM, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</span>
    </div>
  )
  const btn = { minHeight: 44, padding: '0 20px', fontSize: 14, borderRadius: 10, fontFamily: 'inherit', cursor: 'pointer' }
  return createPortal(
    <div onClick={() => !sending && onClose()} style={{ position: 'fixed', inset: 0, background: OVERLAY, zIndex: 3000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'min(16px, 3vw)' }}>
      <div role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{
        background: RAISED, border: `1px solid ${BORDER}`, borderTop: `2px solid ${GOLD}`, borderRadius: 12,
        width: 680, maxWidth: '100%', height: 'min(92vh, 1000px)', display: 'flex', flexDirection: 'column',
        boxShadow: '0 18px 50px rgba(0,0,0,0.45)', fontFamily: SANS, overflow: 'hidden' }}>
        <div style={{ padding: '16px 18px 12px', borderBottom: `1px solid ${BORDER}` }}>
          <div style={{ fontSize: 10, letterSpacing: 3, color: MUTED, marginBottom: 4 }}>ANTEPRIMA EMAIL</div>
          <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, color: CREAM, marginBottom: 10 }}>Avviso di spedizione</div>
          {row('Da', preview.from)}
          {row('A', preview.to)}
          {row('Oggetto', preview.subject)}
          {row('Risposte', preview.replyTo)}
        </div>
        <iframe title="Anteprima email" srcDoc={preview.html} sandbox=""
          style={{ flex: 1, width: '100%', border: 0, background: '#f4efe6' }}/>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '12px 18px', borderTop: `1px solid ${BORDER}`,
          paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <button type="button" disabled={sending} onClick={onClose}
            style={{ ...btn, background: 'transparent', border: `1px solid ${LINE_STRONG}`, color: CREAM }}>Annulla</button>
          <button type="button" disabled={sending} onClick={onSend}
            style={{ ...btn, fontWeight: 600, background: BRASS, border: `1px solid ${BRASS}`, color: INK, opacity: sending ? 0.6 : 1 }}>
            {sending ? 'Invio…' : `Invia a ${preview.to}`}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default function ShipNotice({ notice, size = 'sm', style }) {
  const { whatsapp, email } = noticeLinks(notice)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const [sending, setSending] = useState(false)
  const big = size === 'lg'
  const btn = (on) => ({
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
    minHeight: big ? 44 : 28, padding: big ? '0 14px' : '0 10px', borderRadius: big ? 10 : 6,
    border: `1px solid ${LINE_STRONG}`, background: 'transparent', color: on ? CREAM : MUTED, opacity: on ? 1 : 0.45,
    fontFamily: SANS, fontSize: big ? 14 : 12, textDecoration: 'none', whiteSpace: 'nowrap',
    cursor: on ? 'pointer' : 'default', WebkitTapHighlightColor: 'transparent',
  })
  const missing = !notice.tracking ? ' (manca il tracking)' : ''

  const openPreview = async () => {
    setBusy(true)
    try { setPreview(await callApi({ ...notice.send, to: email, preview: true })) }
    catch (e) { showAlert({ title: 'Anteprima non disponibile', body: [String(e.message || e)] }) }
    finally { setBusy(false) }
  }
  const send = async () => {
    setSending(true)
    try {
      const data = await callApi({ ...notice.send, to: email })
      setPreview(null)
      showAlert({ title: 'Avviso inviato', body: [`Email inviata a ${email}.`,
        data.copy === 'error' ? 'La copia d\'archivio non è partita.' : `Copia d'archivio a ${data.copyTo}.`] })
    } catch (e) {
      showAlert({ title: 'Email non inviata', body: [String(e.message || e), 'Riprova tra poco o usa WhatsApp.'] })
    } finally { setSending(false) }
  }

  return (
    <span style={{ display: 'inline-flex', gap: 6, ...style }}>
      {whatsapp
        ? <a href={whatsapp} target="_blank" rel="noreferrer" title={`Avvisa il cliente su WhatsApp${missing}`} style={btn(true)}>WhatsApp</a>
        : <span title="Numero del cliente mancante" style={btn(false)}>WhatsApp</span>}
      {email && notice.send
        ? <button type="button" disabled={busy} onClick={openPreview} title={`Anteprima e invio a ${email}${missing}`} style={btn(!busy)}>{busy ? 'Apro…' : 'Email'}</button>
        : <span title="Email del cliente mancante" style={btn(false)}>Email</span>}
      {preview && <PreviewModal preview={preview} sending={sending} onSend={send} onClose={() => setPreview(null)}/>}
    </span>
  )
}
