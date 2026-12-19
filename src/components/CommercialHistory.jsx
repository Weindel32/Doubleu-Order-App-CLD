import { MUTED, CREAM, BORDER, CLAY_TEXT, GREEN_TEXT, RAISED, LINE_STRONG, SUCCESS_SOFT, SUCCESS_LINE, ALERT_SOFT, ALERT_LINE, SURFACE_2 } from '../tokens.js'
import { orderTotal, formatEuro } from '../utils/helpers.js'
import { marginLine } from '../lib/kitMargin.js'
import { FAINT, LINE, LINE_SOFT, ALERT, STATUS_COLORS, NUMS, chipStyle, btnStyle } from '../tokens.js'

// Pallino del chip: stato dell'ordine, o Perso / In standby.
const dotOf = (o) => o.lost ? ALERT : o.standby ? FAINT : (STATUS_COLORS[o.status] || STATUS_COLORS.PREVENTIVO).dot

const STATUS_STYLE = {
  PREVENTIVO:          { label: 'Preventivo',        color: MUTED, bg: RAISED, border: LINE_STRONG },
  CONFERMATO:          { label: 'Confermato',        color: MUTED,      bg: RAISED, border: LINE_STRONG },
  'IN PRODUZIONE':     { label: 'In produzione',     color: MUTED,      bg: RAISED, border: LINE_STRONG },
  'CONSEGNA PARZIALE': { label: 'Consegna parziale', color: GREEN_TEXT,     bg: SUCCESS_SOFT, border: SUCCESS_LINE },
  SPEDITO:             { label: 'Spedito',           color: MUTED,      bg: RAISED, border: LINE_STRONG },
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

// margins: { [codice]: margine da Kit Builder } (src/lib/kitMargin.js), facoltativo.
export default function CommercialHistory({ orders = [], emptyText = 'Nessun ordine o preventivo collegato', onOpen, margins = {} }) {
  if (orders.length === 0) {
    return <div style={{ fontSize: 13, color: FAINT, textAlign: 'center', padding: '16px 0' }}>{emptyText}</div>
  }
  const sorted = [...orders].sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)))
  return (
    <div style={{ borderTop: `1px solid ${LINE}` }}>
      {sorted.map(o => {
        const st = orderStatusInfo(o)
        const note = o.lost ? o.lostReason : o.standby ? o.standbyReason : null
        // Perso dopo uno standby: il motivo dello standby resta come storico
        const standbyNote = o.lost && o.standby ? `Era in standby${o.standbyReason ? `: ${o.standbyReason}` : ''}` : null
        const margin = marginLine(margins[o.id])
        return (
          <div key={o.id} style={{ padding: '14px 4px', borderBottom: `1px solid ${LINE_SOFT}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ whiteSpace: 'nowrap', fontSize: 14, fontWeight: 500, color: CREAM, fontVariantNumeric: NUMS }}>{o.id}</div>
                <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3, fontVariantNumeric: NUMS }}>{o.date}</div>
                {margin && <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3, fontVariantNumeric: NUMS }} title="Calcolato in Kit Builder">{margin}</div>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0, marginLeft: 'auto' }}>
                <span style={{ fontSize: 14, fontWeight: 500, color: CREAM, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>{formatEuro(orderTotal(o), 0)}</span>
                <span style={chipStyle(dotOf(o))}>{st.label}</span>
                {onOpen && (
                  <button style={{ ...btnStyle(false), minHeight: 32, padding: '0 14px' }} onClick={() => onOpen(o)}>
                    Apri
                  </button>
                )}
              </div>
            </div>
            {note && (
              <div style={{ fontSize: 13, color: MUTED, marginTop: 8, lineHeight: 1.5, overflowWrap: 'break-word' }}>
                {note}
              </div>
            )}
            {standbyNote && (
              <div style={{ fontSize: 13, color: FAINT, marginTop: note ? 2 : 8, lineHeight: 1.5, overflowWrap: 'break-word', fontStyle: 'italic' }}>
                {standbyNote}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
