import { MUTED, NUMS } from '../tokens.js'
import { stageOf } from '../utils/negotiation.js'
import { eur2 } from './format.js'
import { orderTotal } from '../utils/helpers.js'
import { listStyle, rowStyle, nameStyle, metaStyle, ListMeta, emptyText, dotChip } from './ui.jsx'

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
          const stage = stageOf(q.negotiation)
          return (
            <button type="button" key={q.id} onClick={() => onSelectQuote(q)} style={rowStyle()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={nameStyle}>{q.client}</div>
                {/* Stato della trattativa, come nella lista Preventivi desktop */}
                <span title="Stato della trattativa" style={{ ...dotChip(stage.color), flexShrink: 0 }}>{stage.label}</span>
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
