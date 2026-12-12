import { useState, useEffect, useRef } from 'react'
import { CREAM, MUTED, FAINT, RAISED, ALERT, LINE_SOFT, LINE_STRONG, ICON_BORDER, SIDEBAR_HOVER, SANS, btnStyle } from '../tokens.js'

// Menu «⋯» di una riga di tabella (DESIGN §5): bottone 34×34, voci in
// sans 13px, le azioni distruttive in ALERT e in fondo, separate.
// items: { label, onClick, danger } oppure { section } per un separatore
// con titolo (titolo vuoto = solo linea).
export default function RowMenu({ items, label = 'Altre azioni', buttonLabel, size = 34 }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  const btnRef = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    const shut = () => setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    window.addEventListener('scroll', shut, true)
    window.addEventListener('resize', shut)
    return () => {
      document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc)
      window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut)
    }
  }, [open])
  // Posizione fissa: la tabella sta in un box con overflow, che taglierebbe il menu.
  // Si apre verso l'alto quando sotto non c'è spazio.
  const toggle = () => {
    if (!open) {
      const r = btnRef.current.getBoundingClientRect()
      const up = window.innerHeight - r.bottom < 300 && r.top > 300
      setPos({ right: window.innerWidth - r.right, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
    }
    setOpen(!open)
  }
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {buttonLabel ? (
        // Variante con testo (es. "Scarica PDF"): bottone secondario che apre lo stesso menu.
        <button aria-haspopup="menu" aria-expanded={open} onClick={toggle} ref={btnRef} style={{ ...btnStyle(false), background: open ? RAISED : 'transparent' }}>{buttonLabel}</button>
      ) : (
      <button aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle} ref={btnRef} style={{
        width: size, height: size, borderRadius: size > 34 ? 10 : 8, fontSize: 16, lineHeight: 1, padding: 0,
        border: `1px solid ${open ? LINE_STRONG : ICON_BORDER}`, background: open ? RAISED : 'transparent', color: open ? CREAM : MUTED,
      }}>⋯</button>
      )}
      {open && pos && (
        <div role="menu" style={{
          position: 'fixed', ...pos, zIndex: 500, minWidth: 210, padding: 6, boxSizing: 'border-box',
          background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 12, boxShadow: '0 12px 32px rgba(0,0,0,0.45)', textAlign: 'left',
        }}>
          {items.map((it, i) => it.section !== undefined ? (
            <div key={i} style={{ borderTop: i ? `1px solid ${LINE_SOFT}` : 'none', margin: i ? '6px 0 0' : 0, padding: it.section.trim() ? '10px 12px 4px' : '6px 0 0', fontSize: 11, letterSpacing: '0.12em', color: FAINT, textTransform: 'uppercase' }}>{it.section.trim()}</div>
          ) : (
            <button key={i} role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick() }} title={it.title} style={{
              display: 'block', width: '100%', textAlign: 'left', padding: '9px 12px', fontSize: 13, borderRadius: 8,
              background: 'transparent', border: 'none', color: it.danger ? ALERT : CREAM, fontFamily: SANS, whiteSpace: 'nowrap', opacity: it.disabled ? 0.4 : 1, cursor: it.disabled ? 'default' : 'pointer',
            }}
              onMouseEnter={e => e.currentTarget.style.background = SIDEBAR_HOVER}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}
