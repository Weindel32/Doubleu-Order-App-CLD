import { MUTED, CREAM, FAINT, LINE, LINE_SOFT, BRASS, STEEL, ALERT, SUCCESS, NUMS } from '../tokens.js'
import { btnStyle, chipStyle } from '../tokens.js'
import {
  PURPOSE_LABELS, isGift, OUTCOME_LABELS, fmtDate, euro,
  samplePieces, sampleCostValue, sampleInvested, sampleOutstanding,
  needsFollowUp, returnOverdue, returnPending, daysSince, itemOutcome, followUpBaseDate, todayISO,
} from '../utils/samples.js'
import { pfs } from '../lib/viewport.js'

// Badge degli invii (DESIGN §5): chip neutri con pallino, testo normale,
// niente maiuscolo. Il colore sta solo nel pallino.
const chip = (dot) => ({ ...chipStyle(dot), height: 24, fontSize: pfs(12) })
const OUTCOME_DOT = { in_attesa: FAINT, positivo: SUCCESS, negativo: ALERT, preventivo: STEEL, ordine: BRASS }

export function OutcomeBadge({ outcome, count }) {
  const label = OUTCOME_LABELS[outcome] || outcome || 'In attesa'
  return <span style={chip(OUTCOME_DOT[outcome] || FAINT)}>{label}{count > 1 ? ` ×${count}` : ''}</span>
}

// Motivo dell'invio (valutazione, set misure, ecc.).
export function PurposeBadge({ purpose }) {
  return <span style={chip(STEEL)}>{PURPOSE_LABELS[purpose] || purpose || '—'}</span>
}

// Merce regalata: affianca il motivo, non lo sostituisce.
export function GiftBadge() {
  return <span style={chip(BRASS)}>Omaggio</span>
}

// Stato del reso, sempre visibile: da rientrare (con la data prevista),
// scaduto, parziale o rientrato. Niente per i campioni a fondo perduto:
// non devono tornare.
export function ReturnBadge({ sh }) {
  if (!sh.return_required) return null
  const items = sh.items || []
  const back = items.filter(it => it.returned).length
  const done = !!sh.returned_date || (items.length > 0 && back === items.length)
  const look = done
    ? { dot: SUCCESS, t: `Rientrato${sh.returned_date ? ` il ${fmtDate(sh.returned_date)}` : ''}` }
    : sh.return_due_date && sh.return_due_date < todayISO()
      ? { dot: ALERT, t: `Reso scaduto il ${fmtDate(sh.return_due_date)}` }
      : { dot: STEEL, t: `Da rientrare${sh.return_due_date ? ` entro il ${fmtDate(sh.return_due_date)}` : ''}` }
  const partial = !done && back > 0 ? ` · ${back}/${items.length} rientrati` : ''
  return <span style={chip(look.dot)}>{look.t}{partial}</span>
}

// Follow-up da sollecitare o reso scaduto: stesso allarme, due testi.
export function FollowUpBadge({ overdue }) {
  return <span style={chip(ALERT)}>{overdue ? 'Reso scaduto' : 'Da sollecitare'}</span>
}

// Capo con richiesta di modifiche, indipendente dall'esito.
export function RevisionBadge() {
  return <span style={chip(FAINT)} title="Richiede modifiche prima di riproporlo">Da rivedere</span>
}

// Riepilogo esiti di un invio: articoli diversi possono avere feedback
// diversi, quindi non collassiamo tutto a un badge unico.
function ItemOutcomeRow({ it }) {
  const outcome = itemOutcome(it)
  const label = [it.sp, it.description, it.color, it.size, it.quantity > 1 ? `×${it.quantity}` : null]
    .filter(Boolean).join(' ')
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '5px 0' }}>
      <span style={{ fontSize: pfs(13), color: MUTED, minWidth: 0 }}>{label || '—'}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        {it.revision_requested && <RevisionBadge/>}
        <OutcomeBadge outcome={outcome}/>
      </div>
    </div>
  )
}

// Riga compatta di un invio: cosa, quando, com'è finito.
// Usata nella scheda cliente e nella scheda prospect.
export default function SampleTimeline({ shipments, onOpen, onNew, emptyText = 'Nessuna campionatura registrata', compact = false }) {
  const list = [...(shipments || [])].sort((a, b) => (b.shipped_date || '').localeCompare(a.shipped_date || ''))

  const invested    = list.reduce((v, sh) => v + sampleInvested(sh), 0)
  const outstanding = list.reduce((v, sh) => v + sampleOutstanding(sh), 0)
  const meta = { fontSize: pfs(12.5), color: FAINT }

  // Sezione della scheda cliente / prospect: titolo e filo sopra, righe
  // separate da linee, niente riquadri annidati (DESIGN §7).
  return (
    <section style={{ paddingTop: 28, borderTop: `1px solid ${LINE}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT, textTransform: 'uppercase' }}>
          Campionature<span style={{ marginLeft: 8, fontVariantNumeric: NUMS }}>{list.length}</span>
        </div>
        {onNew && (
          <button style={{ ...btnStyle(false), minHeight: 32, padding: '0 14px' }} onClick={onNew}>+ Registra invio</button>
        )}
      </div>

      {list.length === 0 ? (
        <div style={{ fontSize: pfs(13), color: FAINT, padding: '4px 0' }}>{emptyText}</div>
      ) : (
        <>
          {!compact && (
            <div style={{ display: 'flex', gap: 32, marginBottom: 16, flexWrap: 'wrap' }}>
              <div>
                <div style={meta}>Investito in campioni</div>
                <div style={{ fontSize: pfs(15), fontWeight: 500, color: CREAM, fontVariantNumeric: NUMS, marginTop: 3 }}>{euro(invested, 2)}</div>
              </div>
              {outstanding > 0 && (
                <div>
                  <div style={meta}>Da rientrare</div>
                  <div style={{ fontSize: pfs(15), fontWeight: 500, color: ALERT, fontVariantNumeric: NUMS, marginTop: 3 }}>{euro(outstanding, 2)}</div>
                </div>
              )}
            </div>
          )}

          <div style={{ borderTop: `1px solid ${LINE}` }}>
            {list.map((sh, idx) => {
              const overdue  = returnOverdue(sh)
              const followUp = needsFollowUp(sh)
              const days     = daysSince(followUpBaseDate(sh))
              return (
                <div key={sh.id} onClick={onOpen ? () => onOpen(sh) : undefined}
                  style={{ padding: '16px 4px', borderBottom: idx < list.length - 1 ? `1px solid ${LINE_SOFT}` : 'none', cursor: onOpen ? 'pointer' : 'default' }}>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: pfs(14), fontWeight: 500, color: CREAM, fontVariantNumeric: NUMS, marginRight: 4 }}>
                        {fmtDate(sh.shipped_date)}{sh.delivery_date ? ` → ${fmtDate(sh.delivery_date)}` : ''}
                      </span>
                      <PurposeBadge purpose={sh.purpose}/>
                      {isGift(sh) && <GiftBadge/>}
                      {overdue && <FollowUpBadge overdue/>}
                      {!overdue && followUp && <FollowUpBadge/>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, fontVariantNumeric: NUMS }}>
                      <span style={{ fontSize: pfs(13), color: FAINT }}>{samplePieces(sh)} pz</span>
                      <span style={{ fontSize: pfs(14), fontWeight: 500, color: CREAM }}>{euro(sampleCostValue(sh), 2)}</span>
                    </div>
                  </div>

                  <div>
                    {(sh.items || []).map((it, i) => <ItemOutcomeRow key={it.id || i} it={it}/>)}
                  </div>

                  {(sh.carrier || sh.tracking) && (
                    <div style={{ ...meta, marginTop: 6 }}>
                      Spedito con {sh.carrier || '—'}{sh.tracking ? ` · ${sh.tracking}` : ''}
                    </div>
                  )}

                  {sh.notes && (
                    <div style={{ fontSize: pfs(13), color: CREAM, marginTop: 6, lineHeight: 1.6 }}>{sh.notes}</div>
                  )}

                  <div style={{ display: 'flex', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
                    {returnPending(sh) && !overdue && (
                      <span style={meta}>Da rientrare{sh.return_due_date ? ` entro il ${fmtDate(sh.return_due_date)}` : ''}</span>
                    )}
                    {overdue && (
                      <span style={{ ...meta, color: ALERT }}>Scaduto il {fmtDate(sh.return_due_date)}</span>
                    )}
                    {sh.returned_date && (
                      <span style={{ ...meta, color: SUCCESS }}>Rientrato il {fmtDate(sh.returned_date)}</span>
                    )}
                    {followUp && (
                      <span style={meta}>Nessun esito da {days} giorni</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}
