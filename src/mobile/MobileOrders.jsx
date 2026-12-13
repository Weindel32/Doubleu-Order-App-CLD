import { useState, useEffect, useRef } from 'react'
import { BRASS, MUTED, CREAM, ALERT, LINE, SURFACE, ORDER_STATUSES, SURFACE_2, RAISED, statusLabel, FAINT, SANS, NUMS } from '../tokens.js'
import { badgeStyle } from '../tokens.js'
import { listStyle, rowStyle, nameStyle, metaStyle } from './ui.jsx'
import { daysUntilDelivery, paymentSummary } from '../utils/helpers.js'

function fmt(n) {
  return '€' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

const FILTERS = ['Attivi', 'Tutti', ...ORDER_STATUSES]

// Ricerca senza accenti e maiuscole: "citta" trova "Città".
const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function MobileOrders({ orders, onSelectOrder, filter, onFilterChange }) {
  const [query, setQuery] = useState('')
  const q = norm(query.trim())
  // Il filtro attivo (es. arrivando da "Stato ordini" in Home) resta in vista nel segmento.
  const segRef = useRef(null)
  useEffect(() => {
    const box = segRef.current, el = box?.querySelector('[aria-pressed="true"]')
    if (el) box.scrollLeft = Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2)
  }, [filter])

  // Con una ricerca si cerca in tutti gli ordini, a prescindere dal filtro:
  // un ordine consegnato non deve sparire solo perche' il filtro e' "Attivi".
  const filtered = orders.filter(o => {
    if (q) return [o.client, o.id, o.clientContact, o.clientCity, o.invoiceNumber].some(v => norm(v).includes(q))
    if (filter === 'Tutti') return true
    if (filter === 'Attivi') return o.status !== 'CONSEGNATO' && o.status !== 'ANNULLATO'
    return o.status === filter
  })

  return (
    <div style={{ padding: '8px 16px 20px' }}>

      {/* Ricerca */}
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <input type="text" inputMode="search" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Cerca club, n. ordine, referente…" autoCapitalize="none" autoCorrect="off" enterKeyHint="search"
          aria-label="Cerca ordini"
          style={{
            width: '100%', minHeight: 48, boxSizing: 'border-box', padding: '12px 44px 12px 14px',
            background: SURFACE_2, border: `1px solid ${query ? BRASS : LINE}`, borderRadius: 10,
            color: CREAM, fontSize: 16, outline: 'none', fontFamily: SANS,
            WebkitAppearance: 'none', appearance: 'none',
          }}/>
        {query && (
          <button onClick={() => setQuery('')} aria-label="Cancella ricerca" style={{
            position: 'absolute', right: 0, top: 0, width: 46, height: 48, background: 'none', border: 'none',
            color: MUTED, fontSize: 22, cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
          }}>×</button>
        )}
      </div>

      {/* Filtri: segmento che scorre in orizzontale */}
      <div ref={segRef} role="group" aria-label="Filtra ordini" style={{
        position: 'relative', display: 'flex', gap: 4, padding: 4, overflowX: 'auto', background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 10,
        scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch',
      }}>
        {FILTERS.map(f => {
          const active = !q && filter === f
          return (
            <button key={f} aria-pressed={active} onClick={() => { setQuery(''); onFilterChange(f) }} style={{
              flexShrink: 0, minHeight: 44, padding: '0 14px', borderRadius: 7, border: 'none',
              background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED,
              fontSize: 14, fontWeight: 500, cursor: 'pointer', fontFamily: SANS, whiteSpace: 'nowrap',
              WebkitTapHighlightColor: 'transparent',
            }}>{ORDER_STATUSES.includes(f) ? statusLabel(f) : f}</button>
          )
        })}
      </div>

      <div style={{ fontSize: 13, color: FAINT, margin: '16px 0 8px', fontVariantNumeric: NUMS }}>
        {q ? `${filtered.length} ${filtered.length === 1 ? 'risultato' : 'risultati'} in tutti gli ordini` : `${filtered.length} ordini`}
      </div>

      <div style={listStyle}>
        {filtered.map(o => {
          const days = daysUntilDelivery(o)
          const { residual, pending } = paymentSummary(o)
          return (
            <button type="button" key={o.id} onClick={() => onSelectOrder(o)} style={rowStyle()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={nameStyle}>{o.client}</div>
                <span style={{ ...badgeStyle(o.status), flexShrink: 0 }}>{statusLabel(o.status)}</span>
              </div>
              <div style={metaStyle}>{o.id} · {o.date}</div>
              {(o.deliveryDate || pending > 0 || residual > 0) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginTop: 4, fontSize: 13, fontVariantNumeric: NUMS }}>
                  {o.deliveryDate ? (
                    <span style={{ color: days !== null && days <= 3 ? ALERT : MUTED }}>
                      Consegna {o.deliveryDate}
                      {days !== null && ` · ${days < 0 ? `-${Math.abs(days)}g` : `+${days}g`}`}
                    </span>
                  ) : <span />}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
                    {pending > 0 && <span style={{ color: MUTED }}>Atteso {fmt(pending)}</span>}
                    {residual > 0 && <span style={{ color: MUTED }}>Residuo {fmt(residual)}</span>}
                  </div>
                </div>
              )}
            </button>
          )
        })}
      </div>

      {filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px 0', fontSize: 15, color: MUTED }}>
          Nessun ordine
        </div>
      )}
    </div>
  )
}
