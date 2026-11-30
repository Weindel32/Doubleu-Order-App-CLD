import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, CLAY_TEXT, GREEN_TEXT } from '../tokens.js'
import { orderTotal } from '../utils/helpers.js'

const STATUS_STYLE = {
  PREVENTIVO:          { label: 'Preventivo',        color: '#8fbcf0', bg: 'rgba(90,130,184,0.21)', border: 'rgba(90,130,184,0.39)' },
  CONFERMATO:          { label: 'Confermato',        color: GOLD,      bg: 'rgba(184,150,90,0.21)', border: 'rgba(184,150,90,0.39)' },
  'IN PRODUZIONE':     { label: 'In produzione',     color: GOLD,      bg: 'rgba(184,150,90,0.21)', border: 'rgba(184,150,90,0.39)' },
  'CONSEGNA PARZIALE': { label: 'Consegna parziale', color: GREEN_TEXT,     bg: 'rgba(74,158,110,0.21)', border: 'rgba(74,158,110,0.39)' },
  CONSEGNATO:          { label: 'Consegnato',        color: GREEN_TEXT,     bg: 'rgba(74,158,110,0.21)', border: 'rgba(74,158,110,0.39)' },
  ANNULLATO:           { label: 'Annullato',         color: MUTED,     bg: 'rgba(138,154,181,0.17)', border: 'rgba(138,154,181,0.39)' },
}

export function orderStatusInfo(o) {
  if (o.lost)    return { label: 'Perso',      color: CLAY_TEXT, bg: 'rgba(196,98,58,0.21)',  border: 'rgba(196,98,58,0.39)' }
  if (o.standby) return { label: 'In standby', color: GOLD, bg: 'rgba(184,150,90,0.21)', border: 'rgba(184,150,90,0.39)' }
  return STATUS_STYLE[o.status] || { label: o.status, color: MUTED, bg: 'rgba(255,255,255,0.08)', border: BORDER }
}

// Riga di data italiana "gg/mm/aaaa" -> chiave ordinabile "aaaammgg"
const sortKey = (dateStr) => {
  const [d, m, y] = (dateStr || '').split('/')
  return d && m && y ? `${y}${m}${d}` : '00000000'
}

export default function CommercialHistory({ orders = [], emptyText = 'Nessun ordine o preventivo collegato', onOpen }) {
  if (orders.length === 0) {
    return <div style={{ fontSize: 12, color: MUTED, fontStyle: 'italic', textAlign: 'center', padding: '16px 0' }}>{emptyText}</div>
  }
  const sorted = [...orders].sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {sorted.map(o => {
        const st = orderStatusInfo(o)
        const note = o.lost ? o.lostReason : o.standby ? o.standbyReason : null
        // Perso dopo uno standby: il motivo dello standby resta come storico
        const standbyNote = o.lost && o.standby ? `Era in standby${o.standbyReason ? `: ${o.standbyReason}` : ''}` : null
        return (
          <div key={o.id} style={{ padding: '10px 14px', background: 'rgba(255,255,255,0.05)', borderRadius: 6, border: `1px solid ${BORDER}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, color: CREAM }}>{o.id}</div>
                <div style={{ fontSize: 11, color: MUTED, marginTop: 2 }}>{o.date}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                <span style={{ fontSize: 12, color: CREAM }}>€ {orderTotal(o).toLocaleString('it-IT', { maximumFractionDigits: 0 })}</span>
                <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 2, fontSize: 11, letterSpacing: 1.5, background: st.bg, color: st.color, border: `1px solid ${st.border}` }}>
                  {st.label}
                </span>
                {onOpen && (
                  <button style={{ padding: '4px 10px', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', fontWeight: 600, border: 'none', borderRadius: 3, cursor: 'pointer', background: GOLD, color: '#1a2744' }}
                    onClick={() => onOpen(o)}>
                    Apri
                  </button>
                )}
              </div>
            </div>
            {note && (
              <div style={{ fontSize: 11, color: MUTED, marginTop: 6, lineHeight: 1.5, overflowWrap: 'break-word' }}>
                {note}
              </div>
            )}
            {standbyNote && (
              <div style={{ fontSize: 11, color: MUTED, marginTop: note ? 2 : 6, lineHeight: 1.5, overflowWrap: 'break-word', fontStyle: 'italic' }}>
                {standbyNote}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
