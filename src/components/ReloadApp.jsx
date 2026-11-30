import { useEffect, useState } from 'react'
import { GOLD, CREAM, NAVY, BORDER } from '../tokens.js'

// Pulsante «Aggiorna»: ricarica l'app scaricando l'ultima versione
// pubblicata. Serve nelle app installate (Dock del Mac, schermata Home),
// dove non c'è la barra del browser. I moduli ordine/preventivo hanno già
// la bozza e l'avviso alla chiusura, quindi niente va perso senza chiedere.
// Dopo il ricaricamento un avviso dice se la versione è cambiata.
const KEY = 'du-order-prev-version'

export function reloadApp() {
  try { sessionStorage.setItem(KEY, __APP_VERSION__) } catch { /* privata */ }
  window.location.reload()
}

const RefreshIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} aria-hidden="true">
    <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5"/>
    <path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/>
  </svg>
)

// Sidebar desktop: stesso stile di «Cambia password»
export function ReloadButton() {
  return (
    <button onClick={reloadApp} title="Aggiorna l'app all'ultima versione" style={{
      marginTop: 16, width: '100%', padding: '8px', background: 'transparent',
      border: `1px solid ${GOLD}66`, borderRadius: 4, color: GOLD, fontSize: 11, letterSpacing: 2,
      textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Josefin Sans', sans-serif",
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    }}>
      <RefreshIcon size={13}/> Aggiorna
    </button>
  )
}

export { RefreshIcon }

// Avviso dopo il ricaricamento. La chiave si toglie solo quando l'avviso
// compare: in sviluppo StrictMode esegue l'effetto due volte.
export function ReloadNotice() {
  const [text, setText] = useState(null)
  useEffect(() => {
    let prev = null
    try { prev = sessionStorage.getItem(KEY) } catch { /* privata */ }
    if (!prev) return
    const msg = prev === __APP_VERSION__ ? `Già all'ultima versione (v${__APP_VERSION__})` : `App aggiornata: v${prev} → v${__APP_VERSION__}`
    const show = setTimeout(() => {
      try { sessionStorage.removeItem(KEY) } catch { /* privata */ }
      setText(msg)
    }, 0)
    const hide = setTimeout(() => setText(null), 4500)
    return () => { clearTimeout(show); clearTimeout(hide) }
  }, [])
  if (!text) return null
  return (
    <div role="status" style={{
      position: 'fixed', left: '50%', transform: 'translateX(-50%)',
      bottom: 'calc(80px + env(safe-area-inset-bottom))', zIndex: 1000,
      padding: '10px 18px', borderRadius: 999, background: NAVY, color: CREAM,
      border: `1px solid ${BORDER}`, boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
      fontFamily: "'Josefin Sans', sans-serif", fontSize: 13, letterSpacing: 1, whiteSpace: 'nowrap',
    }}>
      <span style={{ color: GOLD, marginRight: 8 }}>✓</span>{text}
    </div>
  )
}
