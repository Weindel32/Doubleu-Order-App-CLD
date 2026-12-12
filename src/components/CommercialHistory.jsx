import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, CLAY_TEXT, GREEN_TEXT, RAISED, LINE_STRONG, SUCCESS_SOFT, SUCCESS_LINE, ALERT_SOFT, ALERT_LINE, SURFACE_2, INK } from '../tokens.js'
import { orderTotal } from '../utils/helpers.js'

const STATUS_STYLE = {
  PREVENTIVO:          { label: 'Preventivo',        color: MUTED, bg: RAISED, border: LINE_STRONG },
  CONFERMATO:          { label: 'Confermato',        color: MUTED,      bg: RAISED, border: LINE_STRONG },
  'IN PRODUZIONE':     { label: 'In produzione',     color: MUTED,      bg: RAISED, border: LINE_STRONG },
  'CONSEGNA PARZIALE': { label: 'Consegna parziale', color: GREEN_TEXT,     bg: SUCCESS_SOFT, border: SUCCESS_LINE },
  CONSEGNATO:          { label: 'Consegnato',        color: GREEN_TEXT,     bg: SUCCESS_SOFT, border: SUCCESS_LINE },
  ANNULLATO:           { label: 'Annullato',         color: MUTED,     bg: RAISED, border: LINE_STRONG },
}

export function orderStatusInfo(o) {
  if (o.lost)    return { label: 'Perso',      color: CLAY_TEXT, bg: ALERT_SOFT,  border: ALERT_LINE }
  if (o.standby) return { label: 'In standby', color: MUTED, bg: RAISED, border: LINE_STRONG }
  return STATUS_STYLE[o.status] || { label: o.status, color: MUTED, bg: SURFACE_2, border: BORDER }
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
          <div key={o.id} style={{ padding: '10px 14px', background: SURFACE_2, borderRadius: 6, border: `1px solid ${BORDER}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ whiteSpace: 'nowrap', fontSize: 12, color: CREAM }}>{o.id}</div>
                <div style={{ fontSize: 11, color: MUTED, marginTop: 2 }}>{o.date}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                <span style={{ fontSize: 12, color: CREAM }}>€ {orderTotal(o).toLocaleString('it-IT', { maximumFractionDigits: 0 })}</span>
                <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 2, fontSize: 11, letterSpacing: 1.5, background: st.bg, color: st.color, border: `1px solid ${st.border}` }}>
                  {st.label}
                </span>
                {onOpen && (
                  <button style={{ padding: '4px 10px', fontSize: 10, fontWeight: 600, border: 'none', borderRadius: 3, cursor: 'pointer', background: GOLD, color: INK }}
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
