import { useState, useEffect, useRef } from 'react'
import { MUTED, CREAM, BORDER, RAISED, FAINT, SURFACE_2, LINE, LINE_STRONG } from '../tokens.js'

const groupLabelStyle = { fontSize: 11, letterSpacing: 2, color: MUTED, padding: '10px 14px 4px' }
const rowStyle = { padding: '9px 14px', cursor: 'pointer', fontSize: 13, color: CREAM, display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }

// Ricerca unica per nome/codice su clienti, prospect e ordini, con
// risultati raggruppati per tipo. Il click su un cliente o un prospect
// apre direttamente la sua scheda (storico commerciale unificato),
// non una semplice card anagrafica; il click su un ordine lo apre
// per la modifica.
export default function GlobalSearch({ clients = [], prospects = [], orders = [], onOpenClient, onOpenProspect, onOpenOrder }) {
  const [query, setQuery] = useState('')
  const [open, setOpen]   = useState(false)
  const inputRef = useRef(null)

  // ⌘K / Ctrl+K porta il cursore nella ricerca da qualunque pagina
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

  const q = query.trim().toLowerCase()
  const matchClients   = q ? clients.filter(c => (c.name || '').toLowerCase().includes(q)).slice(0, 6) : []
  const matchProspects = q ? prospects.filter(p => (p.name || '').toLowerCase().includes(q)).slice(0, 6) : []
  const matchOrders    = q ? orders.filter(o => o.id.toLowerCase().includes(q) || (o.client || '').toLowerCase().includes(q)).slice(0, 6) : []
  const hasResults = matchClients.length + matchProspects.length + matchOrders.length > 0

  const select = (fn, arg) => { fn(arg); setQuery(''); setOpen(false) }

  return (
    <div style={{ position: 'relative', flex: '0 1 420px', minWidth: 220 }}>
      <label className="du-field" style={{ display: 'flex', alignItems: 'center', gap: 10, height: 40, padding: '0 14px', boxSizing: 'border-box', borderRadius: 10, background: SURFACE_2, border: `1px solid ${LINE}`, color: FAINT, fontSize: 13 }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ flexShrink: 0 }}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input
          ref={inputRef}
          className="du-bare"
          aria-label="Cerca"
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={e => { if (e.key === 'Escape') { setQuery(''); e.currentTarget.blur() } }}
          placeholder="Cerca cliente, ordine, prospect…"
          style={{ flex: 1, minWidth: 0, background: 'none', border: 0, outline: 0, color: CREAM, font: 'inherit', padding: 0 }}
        />
        <span aria-hidden="true" style={{ fontSize: 11, border: `1px solid ${LINE_STRONG}`, borderRadius: 5, padding: '2px 6px', whiteSpace: 'nowrap' }}>{isMac ? '⌘K' : 'Ctrl K'}</span>
      </label>
      {open && q && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6, background: RAISED, border: `1px solid ${BORDER}`, borderRadius: 8, zIndex: 300, maxHeight: 420, overflowY: 'auto', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
          {!hasResults ? (
            <div style={{ padding: 14, fontSize: 12, color: MUTED, fontStyle: 'italic' }}>Nessun risultato</div>
          ) : (
            <>
              {matchClients.length > 0 && (
                <>
                  <div style={groupLabelStyle}>CLIENTI</div>
                  {matchClients.map(c => (
                    <div key={c.id} style={rowStyle} onMouseDown={() => select(onOpenClient, c.id)}>
                      <span>{c.name}</span>
                    </div>
                  ))}
                </>
              )}
              {matchProspects.length > 0 && (
                <>
                  <div style={groupLabelStyle}>PROSPECT</div>
                  {matchProspects.map(p => (
                    <div key={p.id} style={rowStyle} onMouseDown={() => select(onOpenProspect, p.id)}>
                      <span>{p.name}</span>
                    </div>
                  ))}
                </>
              )}
              {matchOrders.length > 0 && (
                <>
                  <div style={groupLabelStyle}>ORDINI</div>
                  {matchOrders.map(o => (
                    <div key={o.id} style={rowStyle} onMouseDown={() => select(onOpenOrder, o)}>
                      <span style={{ whiteSpace: 'nowrap', color: MUTED, fontSize: 11 }}>{o.id}</span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.client}</span>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
