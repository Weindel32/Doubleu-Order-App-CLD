// Andamento del cliente: fatturato per anno, ritmo dei riordini, modelli più
// ordinati. Calcoli in lib/clientInsights.js, qui solo la presentazione.

import { CREAM, MUTED, FAINT, BRASS, ALERT, RAISED, LINE_SOFT, NUMS } from '../tokens.js'
import { formatEuro } from '../utils/helpers.js'
import { revenueByYear, orderRhythm, topModels } from '../lib/clientInsights.js'

const eur0 = (n) => formatEuro(n, 0)
const giorni = (n) => `${n} ${n === 1 ? 'giorno' : 'giorni'}`

// Durata leggibile: sotto i due mesi in giorni, poi in mesi.
const durata = (d) => d < 60 ? giorni(d) : `${Math.round(d / 30)} mesi`

export function useClientInsights(orders) {
  return { years: revenueByYear(orders), rhythm: orderRhythm(orders), models: topModels(orders) }
}

function rhythmLines(r) {
  if (!r) return null
  const last = r.sinceLast <= 0 ? 'oggi' : `${durata(r.sinceLast)} fa`
  if (r.typical == null) return { last, typical: '—', note: 'Il ritmo si stima da tre ordini in su.', tone: FAINT }
  const typical = `ogni ${durata(r.typical)} circa`
  if (r.late) return { last, typical, note: `Oltre il suo ritmo di ${durata(r.sinceLast - r.typical)}: buon momento per sentirlo.`, tone: ALERT }
  if (r.expectedIn > 0) return { last, typical, note: `Prossimo riordino atteso tra ${durata(r.expectedIn)}.`, tone: MUTED }
  return { last, typical, note: 'Nel periodo in cui di solito riordina.', tone: BRASS }
}

// size: 'desk' (colonna laterale) o 'phone' (testi più grandi).
export default function ClientInsights({ orders, label, size = 'desk' }) {
  const { years, rhythm, models } = useClientInsights(orders)
  if (!years.length) return null
  const phone = size === 'phone'
  const fs = phone ? { row: 15, meta: 13.5, val: 15 } : { row: 13, meta: 12.5, val: 14 }
  const max = Math.max(...years.map(y => y.total), 1)
  const rl = rhythmLines(rhythm)
  const sub = { ...label, marginTop: 20, marginBottom: 8 }
  const row = (i) => ({ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: phone ? '12px 0' : '10px 0', borderTop: i ? `1px solid ${LINE_SOFT}` : 'none' })

  return (
    <div>
      <div style={{ ...label, marginBottom: 8 }}>Fatturato per anno</div>
      {years.slice(0, 5).map((y, i) => (
        <div key={y.year} style={{ padding: phone ? '10px 0' : '8px 0', borderTop: i ? `1px solid ${LINE_SOFT}` : 'none' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <span style={{ fontSize: fs.row, color: MUTED, fontVariantNumeric: NUMS }}>
              {y.year}<span style={{ color: FAINT }}> · {y.orders === 1 ? '1 ordine' : `${y.orders} ordini`}</span>
            </span>
            <span style={{ fontSize: fs.val, fontWeight: 500, color: y.total > 0 ? CREAM : FAINT, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>{y.total > 0 ? eur0(y.total) : '—'}</span>
          </div>
          <div style={{ height: 4, borderRadius: 2, background: RAISED, marginTop: 6, overflow: 'hidden' }} aria-hidden>
            <div style={{ height: '100%', width: `${(y.total / max) * 100}%`, background: BRASS, borderRadius: 2 }}/>
          </div>
        </div>
      ))}

      {rl && (<>
        <div style={sub}>Ritmo dei riordini</div>
        <div style={row(0)}><span style={{ fontSize: fs.row, color: MUTED }}>Ultimo ordine</span><span style={{ fontSize: fs.val, color: CREAM, fontVariantNumeric: NUMS }}>{rl.last}</span></div>
        <div style={row(1)}><span style={{ fontSize: fs.row, color: MUTED }}>Riordina</span><span style={{ fontSize: fs.val, color: CREAM, fontVariantNumeric: NUMS, textAlign: 'right' }}>{rl.typical}</span></div>
        <div style={{ fontSize: fs.meta, color: rl.tone, lineHeight: 1.5, marginTop: 6 }}>{rl.note}</div>
      </>)}

      {models.length > 0 && (<>
        <div style={sub}>Modelli più ordinati</div>
        {models.map((m, i) => (
          <div key={m.key} style={row(i)}>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: fs.row, color: CREAM, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.label || m.sp}</span>
              {(m.sp || m.category) && <span style={{ display: 'block', fontSize: fs.meta - 0.5, color: FAINT, marginTop: 2 }}>{[m.sp, m.category].filter(Boolean).join(' · ')}</span>}
            </span>
            <span style={{ fontSize: fs.val, color: CREAM, fontVariantNumeric: NUMS, whiteSpace: 'nowrap', textAlign: 'right' }}>
              {m.pieces > 0 ? `${m.pieces} pz` : '—'}
              <span style={{ display: 'block', fontSize: fs.meta - 0.5, color: FAINT, marginTop: 2 }}>{m.orders === 1 ? '1 ordine' : `${m.orders} ordini`}</span>
            </span>
          </div>
        ))}
      </>)}
    </div>
  )
}
