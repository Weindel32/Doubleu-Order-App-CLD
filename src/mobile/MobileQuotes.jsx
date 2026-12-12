import { GOLD, MUTED, CREAM, CLAY, BORDER, SURFACE, CLAY_TEXT, ALERT_LINE, ALERT_SOFT, CHIP_BORDER, SANS } from '../tokens.js'
import { eur2 } from './format.js'
import { orderTotal } from '../utils/helpers.js'

const fmt = eur2

export default function MobileQuotes({ quotes, onSelectQuote }) {
  return (
    <div style={{ padding: '20px 16px' }}>

      <div style={{ fontSize: 12, color: MUTED, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 14 }}>
        {quotes.length} preventivi
      </div>

      {quotes.map(q => {
        const total = orderTotal(q)
        const kitCount = q.kits?.length || 0
        const artCount = (q.kits || []).flatMap(k => k.articles || []).length
        return (
          <div key={q.id} onClick={() => onSelectQuote(q)} style={{
            background: SURFACE,
            border: `1px solid ${BORDER}`,
            borderRadius: 10,
            padding: '16px',
            marginBottom: 10,
            cursor: 'pointer',
            WebkitTapHighlightColor: 'transparent',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
              <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 15, color: CREAM, flex: 1, marginRight: 10, lineHeight: 1.2 }}>
                {q.client}
              </div>
              <span style={{
                fontSize: 12.5, color: CREAM,
                border: `1px solid ${CHIP_BORDER}`,
                background: 'transparent',
                padding: '3px 10px', borderRadius: 13,
                whiteSpace: 'nowrap', flexShrink: 0,
              }}>Prev.</span>
            </div>

            <div style={{ whiteSpace: 'nowrap', fontSize: 13, color: MUTED, marginBottom: 10 }}>{q.id} · {q.date}</div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: MUTED, letterSpacing: 1 }}>
                {q.pricingMode === 'kit'
                  ? `${kitCount} kit · ${artCount} articoli`
                  : `${artCount} articoli`}
              </span>
              <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 15, color: CREAM }}>
                {fmt(total)}
              </span>
            </div>
          </div>
        )
      })}

      {quotes.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px 0', fontSize: 15, color: MUTED }}>
          Nessun preventivo
        </div>
      )}
    </div>
  )
}
