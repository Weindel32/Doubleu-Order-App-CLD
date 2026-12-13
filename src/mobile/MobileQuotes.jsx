import { MUTED, NUMS, badgeStyle, statusLabel } from '../tokens.js'
import { eur2 } from './format.js'
import { orderTotal } from '../utils/helpers.js'
import { listStyle, rowStyle, nameStyle, metaStyle, ListMeta, emptyText } from './ui.jsx'

const fmt = eur2

export default function MobileQuotes({ quotes, onSelectQuote }) {
  return (
    <div style={{ padding: '0 16px 20px' }}>

      <ListMeta>{quotes.length} preventivi</ListMeta>

      <div style={listStyle}>
        {quotes.map(q => {
          const total = orderTotal(q)
          const kitCount = q.kits?.length || 0
          const artCount = (q.kits || []).flatMap(k => k.articles || []).length
          return (
            <button type="button" key={q.id} onClick={() => onSelectQuote(q)} style={rowStyle()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={nameStyle}>{q.client}</div>
                <span style={{ ...badgeStyle('PREVENTIVO'), flexShrink: 0 }}>{statusLabel('PREVENTIVO')}</span>
              </div>
              <div style={metaStyle}>{q.id} · {q.date}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginTop: 4 }}>
                <span style={{ fontSize: 13, color: MUTED }}>
                  {q.pricingMode === 'kit'
                    ? `${kitCount} kit · ${artCount} articoli`
                    : `${artCount} articoli`}
                </span>
                <span style={{ fontSize: 15, fontWeight: 500, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>{fmt(total)}</span>
              </div>
            </button>
          )
        })}
      </div>

      {quotes.length === 0 && <div style={emptyText}>Nessun preventivo</div>}
    </div>
  )
}
