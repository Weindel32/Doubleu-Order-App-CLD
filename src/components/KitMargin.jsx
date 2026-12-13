// Margine calcolato in Kit Builder per un ordine o preventivo: card per la
// colonna laterale (desktop) e sezione per il dettaglio su telefono. I dati
// arrivano da api/kit-margins.js; qui solo presentazione. Senza kit
// collegati non compare niente.

import { CREAM, MUTED, FAINT, LINE, LINE_SOFT, SURFACE, NUMS } from '../tokens.js'
import { formatEuro } from '../utils/helpers.js'
import { pct, marginNote } from '../lib/kitMargin.js'
import { useKitMargins } from '../lib/kitMarginApi.js'
import { Section, InfoRow } from '../mobile/ui.jsx'

export function useKitMargin(orderId) {
  const all = useKitMargins(orderId ? [orderId] : [])
  return (orderId && all[orderId]) || null
}

const row = { display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13, color: MUTED, fontVariantNumeric: NUMS }

export function KitMarginCard({ orderId }) {
  const m = useKitMargin(orderId)
  if (!m) return null
  return (
    <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: '22px 24px' }}>
      <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>MARGINE</div>
      {m.margin !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
          <div style={row}><span>Previsto</span><span style={{ color: CREAM }}>{pct(m.margin)}</span></div>
          {m.cons !== null && <div style={row}><span>A consuntivo</span><span style={{ color: CREAM }}>{pct(m.cons)}</span></div>}
          <div style={{ ...row, paddingTop: 8, borderTop: `1px solid ${LINE_SOFT}` }}><span>Utile previsto</span><span style={{ color: CREAM }}>{formatEuro(m.profit, 0)}</span></div>
        </div>
      )}
      <div style={{ fontSize: 12, color: FAINT, marginTop: m.margin !== null ? 10 : 12, lineHeight: 1.5 }}>{marginNote(m)}</div>
    </div>
  )
}

export function KitMarginSection({ orderId }) {
  const m = useKitMargin(orderId)
  if (!m) return null
  return (
    <Section title="Margine">
      {m.margin !== null && <>
        <InfoRow label="Previsto" value={pct(m.margin)}/>
        {m.cons !== null && <InfoRow label="A consuntivo" value={pct(m.cons)}/>}
        <InfoRow label="Utile previsto" value={formatEuro(m.profit, 0)}/>
      </>}
      <div style={{ fontSize: 13, color: FAINT, padding: '10px 0', lineHeight: 1.5 }}>{marginNote(m)}</div>
    </Section>
  )
}
