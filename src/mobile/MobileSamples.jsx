import { askConfirm, showAlert } from '../components/ConfirmDialog.jsx'
import { useState } from 'react'
import { MUTED, CREAM, CATEGORIES, SURFACE, RAISED, BRASS, ALERT, SUCCESS, STEEL, FAINT, LINE, LINE_SOFT, LINE_STRONG, SANS, SERIF, NUMS } from '../tokens.js'
import { fieldStyle, fieldLabel, primaryBtn, ghostBtn, dangerBtn, Segment, SearchField, ListMeta, emptyText, listStyle, nameStyle, metaStyle, labelCaps, Dot } from './ui.jsx'
import {
  PURPOSES, PURPOSE_LABELS, alwaysReturned, OUTCOMES, OUTCOME_LABELS,
  fmtDate, euro, todayISO, addDaysISO, samplePieces, sampleCostValue,
  sampleStats, recipientLabel, needsFollowUp, returnOverdue, returnPending,
  itemCostValue, itemOutcome, isGift, foreignCountryLabel, withItemReturned,
} from '../utils/samples.js'
import { PurposeBadge, OutcomeBadge, FollowUpBadge, GiftBadge } from '../components/SampleTimeline.jsx'
import { buildSamplePdf, samplePdfName, documentLanguage } from '../utils/pdfSample.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import DatePicker from '../components/DatePicker.jsx'

const inputStyle = fieldStyle(false)
const labelStyle = fieldLabel
const cardStyle  = { background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: 16 }

// Pallino dell'esito, come i badge di SampleTimeline.
const OUTCOME_DOT = { in_attesa: FAINT, positivo: SUCCESS, negativo: ALERT, preventivo: STEEL, ordine: BRASS }

// Interruttore come nel modale desktop; tutta la riga e' toccabile (48px).
function SwitchRow({ on, onClick, disabled, label, children, style }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} onClick={onClick} disabled={disabled}
      style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 48, padding: 0, textAlign: 'left',
        background: 'none', border: 'none', color: CREAM, fontFamily: SANS, cursor: disabled ? 'not-allowed' : 'pointer',
        WebkitTapHighlightColor: 'transparent', ...style }}>
      <span style={{ width: 40, height: 22, borderRadius: 11, position: 'relative', flexShrink: 0,
        opacity: disabled ? 0.6 : 1, background: on ? BRASS : RAISED, transition: 'background 0.2s' }}>
        <span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: CREAM, transition: 'left 0.2s' }}/>
      </span>
      <span style={{ minWidth: 0 }}>{children}</span>
    </button>
  )
}

// Riepilogo dei capi di un invio: "11 capi · 10 in attesa · 1 reso scaduto".
// Ogni capo conta una volta: se il reso e' scaduto e il capo non e' rientrato
// va sotto "reso scaduto", altrimenti sotto il suo esito.
const SUMMARY_LABEL = {
  in_attesa: ['in attesa', 'in attesa'], positivo: ['positivo', 'positivi'], negativo: ['negativo', 'negativi'],
  preventivo: ['a preventivo', 'a preventivo'], ordine: ['in ordine', 'in ordine'],
}
function itemsSummary(sh) {
  const total = samplePieces(sh)
  const overdue = returnOverdue(sh)
  const counts = {}
  let late = 0
  for (const it of sh.items || []) {
    const q = parseInt(it.quantity) || 0
    if (overdue && !it.returned) late += q
    else counts[itemOutcome(it)] = (counts[itemOutcome(it)] || 0) + q
  }
  const parts = [`${total} ${total === 1 ? 'capo' : 'capi'}`]
  for (const o of OUTCOMES) if (counts[o]) parts.push(`${counts[o]} ${(SUMMARY_LABEL[o] || [OUTCOME_LABELS[o], OUTCOME_LABELS[o]])[counts[o] === 1 ? 0 : 1]}`)
  if (late) parts.push(`${late} ${late === 1 ? 'reso scaduto' : 'resi scaduti'}`)
  return { text: parts.join(' · '), late: late > 0 }
}

const checkLabel = { display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15 }
const iconBtn = { background: 'none', border: 'none', width: 44, height: 44, fontSize: 24, cursor: 'pointer', lineHeight: 1, WebkitTapHighlightColor: 'transparent' }

const EMPTY_ITEM = () => ({
  sp: '', description: '', category: '', color: '', size: '', quantity: 1,
  unit_cost: '', unit_price: '', returned: false,
  outcome: 'in_attesa', outcome_date: '', outcome_note: '', outcome_order_id: '',
  revision_requested: false,
})

const emptyForm = () => ({
  client_id: null, prospect_id: null, recipient_name: '', contact_name: '',
  shipped_date: todayISO(), delivery_date: '', purpose: 'valutazione',
  return_required: false, return_due_date: '', returned_date: '',
  carrier: '', tracking: '', shipping_cost: '',
  follow_up_date: '', notes: '', omaggio: false, items: [EMPTY_ITEM()],
})

const toEditForm = (sh) => ({
  ...sh,
  shipping_cost: sh.shipping_cost ? String(sh.shipping_cost) : '',
  delivery_date: sh.delivery_date || '',
  return_due_date: sh.return_due_date || '', returned_date: sh.returned_date || '',
  follow_up_date: sh.follow_up_date || '', omaggio: !!sh.omaggio,
  contact_name: sh.contact_name || '', carrier: sh.carrier || '', tracking: sh.tracking || '', notes: sh.notes || '',
  items: (sh.items || []).length > 0
    ? sh.items.map(it => ({
        ...it,
        unit_cost:  it.unit_cost  ? String(it.unit_cost)  : '',
        unit_price: it.unit_price ? String(it.unit_price) : '',
        outcome: it.outcome || 'in_attesa', outcome_date: it.outcome_date || '',
        outcome_note: it.outcome_note || '', outcome_order_id: it.outcome_order_id || '',
        revision_requested: !!it.revision_requested,
      }))
    : [EMPTY_ITEM()],
})

const FILTERS = [
  { k: 'all',      label: 'Tutti' },
  { k: 'open',     label: 'In attesa' },
  { k: 'followup', label: 'Da sollecitare' },
  { k: 'toreturn', label: 'Da rientrare' },
]

export default function MobileSamples({ shipments, clients, prospects, onUpsert, onDelete, onItemOutcome, onMarkReturned }) {
  const [form,     setForm]     = useState(null)
  const [saving,   setSaving]   = useState(false)
  const [openId,   setOpenId]   = useState(null)
  const [search,   setSearch]   = useState('')
  const [filter,   setFilter]   = useState('all')

  const list  = shipments || []
  const stats = sampleStats(list)

  const q = search.trim().toLowerCase()
  const filtered = list.filter(sh => {
    if (filter === 'open'     && !(sh.items || []).some(it => itemOutcome(it) === 'in_attesa')) return false
    if (filter === 'followup' && !needsFollowUp(sh)) return false
    if (filter === 'toreturn' && !returnPending(sh)) return false
    if (q) {
      const hay = [
        recipientLabel(sh, clients, prospects), sh.contact_name, sh.carrier, sh.notes,
        ...(sh.items || []).flatMap(it => [it.sp, it.description, it.color, it.size]),
      ].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  }).sort((a, b) => (b.shipped_date || '').localeCompare(a.shipped_date || ''))

  const set     = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const setItem = (i, k, v) => setForm(f => ({ ...f, items: f.items.map((it, idx) => idx === i ? { ...it, [k]: v } : it) }))
  const setItemOutcome = (i, outcome) => setForm(f => ({
    ...f, items: f.items.map((it, idx) => idx === i
      ? { ...it, outcome, outcome_date: it.outcome_date || (outcome !== 'in_attesa' ? todayISO() : it.outcome_date) }
      : it),
  }))

  const choosePurpose = (purpose) => setForm(f => ({
    ...f,
    purpose,
    return_required: alwaysReturned(purpose) ? true : f.return_required,
    return_due_date: alwaysReturned(purpose) && !f.return_due_date ? addDaysISO(f.shipped_date, 30) : f.return_due_date,
  }))

  const pickRecipient = (value) => {
    if (!value) return setForm(f => ({ ...f, client_id: null, prospect_id: null, recipient_name: '' }))
    const [kind, id] = value.split(':')
    if (kind === 'c') {
      const c = clients.find(x => String(x.id) === id)
      setForm(f => ({ ...f, client_id: c ? c.id : null, prospect_id: null, recipient_name: c ? c.name : '' }))
    } else {
      const p = prospects.find(x => String(x.id) === id)
      setForm(f => ({
        ...f, prospect_id: p ? p.id : null, client_id: null,
        recipient_name: p ? p.name : '', contact_name: f.contact_name || p?.contact_name || '',
      }))
    }
  }

  const recipientValue = form?.client_id ? `c:${form.client_id}` : form?.prospect_id ? `p:${form.prospect_id}` : ''

  const handleSave = async () => {
    if (!form) return
    setSaving(true)
    await onUpsert(form)
    setSaving(false)
    setForm(null)
  }

  const handleDelete = async (sh) => {
    if (!(await askConfirm({ title: 'Eliminare la campionatura?', body: [`Invio del ${fmtDate(sh.shipped_date)}. L'operazione non è reversibile.`], confirmLabel: 'Elimina', tone: 'danger' }))) return
    await onDelete(sh.id)
    setOpenId(null)
  }

  // Regalare la merce e pretenderla indietro sono in contraddizione:
  // l'omaggio azzera la richiesta di reso, set misure compresi.
  const toggleGift = () => setForm(f => ({
    ...f,
    omaggio: !f.omaggio,
    return_required: !f.omaggio ? false : f.return_required,
  }))

  const isOmaggio   = form ? !!form.omaggio : false
  const mustReturn  = form ? (!isOmaggio && (alwaysReturned(form.purpose) || form.return_required)) : false
  const forcedRet   = form ? (alwaysReturned(form.purpose) && !isOmaggio) : false
  const canSave     = form && form.recipient_name.trim() && form.shipped_date &&
    form.items.some(it => (it.sp || '').trim() || (it.description || '').trim())

  // ── Form a schermo intero ──────────────────────────────────────
  if (form) {
    return (
      <div style={{ padding: '8px 16px 40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontFamily: SERIF, fontWeight: 500, fontSize: 26, color: CREAM }}>
            {form.id ? 'Modifica invio' : 'Nuovo invio'}
          </h2>
          <button onClick={() => setForm(null)} aria-label="Chiudi" style={{ ...iconBtn, color: MUTED, marginRight: -10 }}>×</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>Destinatario *</label>
            <select style={inputStyle} value={recipientValue} onChange={e => pickRecipient(e.target.value)}>
              <option value="">— seleziona —</option>
              <optgroup label="Clienti">
                {[...clients].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'))
                  .map(c => <option key={`c${c.id}`} value={`c:${c.id}`}>{c.name}</option>)}
              </optgroup>
              <optgroup label="Prospect">
                {[...prospects].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'))
                  .map(p => <option key={`p${p.id}`} value={`p:${p.id}`}>{p.name}</option>)}
              </optgroup>
            </select>
            {!recipientValue && (
              <input style={{ ...inputStyle, marginTop: 8 }} placeholder="…oppure scrivi un nome"
                value={form.recipient_name} onChange={e => set('recipient_name', e.target.value)}/>
            )}
          </div>

          <div>
            <label style={labelStyle}>Data invio *</label>
            <DatePicker triggerStyle={inputStyle} value={form.shipped_date} onChange={v => set('shipped_date', v)}/>
          </div>

          <div>
            <label style={labelStyle}>Consegna</label>
            <DatePicker triggerStyle={inputStyle} value={form.delivery_date} onChange={v => set('delivery_date', v)}/>
            <div style={{ fontSize: 13, color: MUTED, marginTop: 4 }}>
              Quando il cliente riceve il pacco
            </div>
          </div>

          <div>
            <label style={labelStyle}>Motivo</label>
            <select style={inputStyle} value={form.purpose} onChange={e => choosePurpose(e.target.value)}>
              {PURPOSES.map(p => <option key={p} value={p}>{PURPOSE_LABELS[p]}</option>)}
            </select>
          </div>

          <div style={{ ...cardStyle, padding: '4px 16px 8px' }}>
            <SwitchRow on={isOmaggio} onClick={toggleGift} label="Regalati al cliente"
              style={{ paddingBottom: 4, borderBottom: `1px solid ${LINE_SOFT}`, minHeight: 60 }}>
              <div style={{ fontSize: 16, color: isOmaggio ? CREAM : MUTED }}>
                {isOmaggio ? 'Regalati al cliente' : 'Non regalati'}
              </div>
              <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>
                La merce resta al destinatario
              </div>
            </SwitchRow>

            <SwitchRow on={mustReturn} disabled={forcedRet || isOmaggio} label="Da restituire"
              onClick={() => { if (!forcedRet && !isOmaggio) set('return_required', !form.return_required) }}
              style={{ opacity: isOmaggio ? 0.4 : 1, minHeight: 56 }}>
              <span style={{ fontSize: 16, color: mustReturn ? CREAM : MUTED }}>
                {mustReturn ? 'Da restituire' : 'A fondo perduto'}
              </span>
            </SwitchRow>
            {mustReturn && (
              <div style={{ marginTop: 12 }}>
                <label style={labelStyle}>Rientro previsto</label>
                <DatePicker triggerStyle={inputStyle} value={form.return_due_date} onChange={v => set('return_due_date', v)}/>
              </div>
            )}
          </div>

          {/* Articoli, ciascuno con il proprio esito */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ ...labelStyle, marginBottom: 0 }}>Campioni inviati</span>
              <button onClick={() => setForm(f => ({ ...f, items: [...f.items, EMPTY_ITEM()] }))}
                style={{ ...ghostBtn, minHeight: 44, fontSize: 14 }}>
                + Riga
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {form.items.map((it, i) => {
                return (
                <div key={i} style={cardStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, minHeight: 44 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <span style={labelCaps}>Articolo {i + 1}</span>
                      <OutcomeBadge outcome={it.outcome || 'in_attesa'}/>
                    </span>
                    {form.items.length > 1 && (
                      <button onClick={() => setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }))}
                        aria-label={`Rimuovi articolo ${i + 1}`} style={{ ...iconBtn, color: ALERT, marginRight: -10 }}>×</button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <input style={inputStyle} placeholder="Codice DUSP" value={it.sp} onChange={e => setItem(i, 'sp', e.target.value)}/>
                    <input style={inputStyle} placeholder="Descrizione" value={it.description} onChange={e => setItem(i, 'description', e.target.value)}/>
                    <select style={inputStyle} value={it.category} onChange={e => setItem(i, 'category', e.target.value)}>
                      <option value="">— categoria —</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <input style={inputStyle} placeholder="Colore" value={it.color} onChange={e => setItem(i, 'color', e.target.value)}/>
                      <input style={inputStyle} placeholder="Taglia" value={it.size} onChange={e => setItem(i, 'size', e.target.value)}/>
                      <input style={inputStyle} type="number" min="1" placeholder="Q.tà" value={it.quantity} onChange={e => setItem(i, 'quantity', e.target.value)}/>
                      <input style={inputStyle} type="number" step="0.01" placeholder="Costo un. €" value={it.unit_cost} onChange={e => setItem(i, 'unit_cost', e.target.value)}/>
                    </div>
                    <input style={inputStyle} type="number" step="0.01" placeholder="Prezzo al club €" value={it.unit_price} onChange={e => setItem(i, 'unit_price', e.target.value)}/>
                    {mustReturn && (
                      <label style={{ ...checkLabel, color: it.returned ? SUCCESS : MUTED }}>
                        <input type="checkbox" checked={!!it.returned} onChange={e => { const on = e.target.checked; setForm(f => withItemReturned(f, i, on)) }} style={{ accentColor: SUCCESS, width: 20, height: 20 }}/>
                        Rientrato
                      </label>
                    )}

                    <div style={{ paddingTop: 12, borderTop: `1px solid ${LINE_SOFT}` }}>
                      <label style={labelStyle}>Esito articolo</label>
                      <select style={inputStyle} value={it.outcome || 'in_attesa'} onChange={e => setItemOutcome(i, e.target.value)}>
                        {OUTCOMES.map(o => <option key={o} value={o}>{OUTCOME_LABELS[o]}</option>)}
                      </select>
                      {(it.outcome || 'in_attesa') !== 'in_attesa' && (
                        <>
                          <input style={{ ...inputStyle, marginTop: 8 }} placeholder="Nota sul feedback…"
                            value={it.outcome_note || ''} onChange={e => setItem(i, 'outcome_note', e.target.value)}/>
                          <label style={{ ...checkLabel, marginTop: 6, color: it.revision_requested ? CREAM : MUTED }}>
                            <input type="checkbox" checked={!!it.revision_requested}
                              onChange={e => setItem(i, 'revision_requested', e.target.checked)}
                              style={{ accentColor: BRASS, width: 20, height: 20 }}/>
                            Richiede modifiche prima di riproporlo
                          </label>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )})}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 15, color: MUTED }}>
              <span>Costo: <span style={{ color: CREAM, fontVariantNumeric: NUMS }}>{euro(form.items.reduce((v, it) => v + itemCostValue(it), 0), 2)}</span></span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={labelStyle}>Corriere</label>
              <input style={inputStyle} value={form.carrier} onChange={e => set('carrier', e.target.value)}/>
            </div>
            <div>
              <label style={labelStyle}>Spedizione €</label>
              <input style={inputStyle} type="number" step="0.01" value={form.shipping_cost} onChange={e => set('shipping_cost', e.target.value)}/>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Tracking</label>
            <input style={inputStyle} value={form.tracking} onChange={e => set('tracking', e.target.value)}/>
          </div>

          <div>
            <label style={labelStyle}>Note invio</label>
            <textarea style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }} value={form.notes} onChange={e => set('notes', e.target.value)}/>
          </div>

          <button onClick={handleSave} disabled={saving || !canSave}
            style={{ ...primaryBtn(!canSave), width: '100%', marginTop: 4, cursor: canSave ? 'pointer' : 'not-allowed' }}>
            {saving ? 'Salvataggio…' : 'Salva invio'}
          </button>
        </div>
      </div>
    )
  }

  // ── Elenco ─────────────────────────────────────────────────────
  const outcomeBtn = (o, active) => ({
    minHeight: 44, padding: '0 12px', borderRadius: 10, cursor: 'pointer', fontSize: 14, fontWeight: 500,
    fontFamily: SANS, display: 'inline-flex', alignItems: 'center', gap: 7,
    border: `1px solid ${active ? LINE_STRONG : LINE}`, background: active ? RAISED : 'transparent',
    color: active ? CREAM : MUTED, WebkitTapHighlightColor: 'transparent',
  })

  return (
    <div style={{ padding: '0 16px 30px' }}>
      {/* Il titolo "Campionature" e' nella testata dell'app. */}
      <ListMeta action={<button onClick={() => setForm(emptyForm())} style={{ ...ghostBtn, minHeight: 44 }}>+ Invio</button>}>
        {stats.count} invii · {euro(stats.invested)}
      </ListMeta>

      <SearchField value={search} onChange={setSearch} placeholder="Cerca cliente o articolo…" label="Cerca campionature"/>

      <div style={{ marginTop: 12 }}>
        <Segment label="Filtra campionature" value={filter} onChange={setFilter}
          items={FILTERS.map(f => ({ key: f.k, label: f.label }))}/>
      </div>

      {filtered.length === 0 ? (
        <div style={emptyText}>{list.length === 0 ? 'Nessuna campionatura' : 'Nessun risultato'}</div>
      ) : (
        <div style={{ ...listStyle, marginTop: 16 }}>
          {filtered.map(sh => {
            const open     = openId === sh.id
            const overdue  = returnOverdue(sh)
            const followUp = needsFollowUp(sh)
            return (
              <div key={sh.id} style={{ borderBottom: `1px solid ${LINE_SOFT}` }}>
                <div role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpenId(open ? null : sh.id)}
                  onKeyDown={e => { if (e.key === 'Enter') setOpenId(open ? null : sh.id) }}
                  style={{ padding: '14px 0', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={nameStyle}>{recipientLabel(sh, clients, prospects)}</div>
                      <div style={{ ...metaStyle, whiteSpace: 'normal' }}>
                        {fmtDate(sh.shipped_date)}{sh.delivery_date ? ` → ${fmtDate(sh.delivery_date)}` : ''} · {samplePieces(sh)} pz
                        {foreignCountryLabel(sh, clients, prospects) && <> · {foreignCountryLabel(sh, clients, prospects)}</>}
                      </div>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 500, color: CREAM, flexShrink: 0, fontVariantNumeric: NUMS }}>
                      {euro(sampleCostValue(sh), 2)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    <PurposeBadge purpose={sh.purpose}/>
                    {isGift(sh) && <GiftBadge/>}
                    {overdue && <FollowUpBadge overdue/>}
                    {!overdue && followUp && <FollowUpBadge/>}
                  </div>

                  {/* Riepilogo dei capi: un tocco apre l'elenco (come prima) */}
                  {(() => { const sum = itemsSummary(sh); return (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 10, minHeight: 24 }}>
                      <span style={{ fontSize: 14, color: sum.late ? ALERT : MUTED, fontVariantNumeric: NUMS }}>{sum.text}</span>
                      <span aria-hidden="true" style={{ fontSize: 20, color: FAINT, lineHeight: 1, transition: 'transform 0.2s', transform: open ? 'rotate(90deg)' : 'none' }}>›</span>
                    </div>
                  ) })()}
                </div>

                {open && (
                  <div style={{ padding: '14px 0 16px', borderTop: `1px solid ${LINE_SOFT}` }}>
                    {/* Elenco dei capi con esito */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                      {(sh.items || []).map(it => {
                        const label = [it.sp, it.description, it.color, it.size, it.quantity > 1 ? `×${it.quantity}` : null]
                          .filter(Boolean).join(' ')
                        return (
                          <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 14, color: MUTED, minWidth: 0 }}>{label || '—'}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                              {it.revision_requested && <span style={{ fontSize: 15, color: ALERT }} title="Richiede modifiche">✎</span>}
                              <OutcomeBadge outcome={itemOutcome(it)}/>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {(sh.carrier || sh.tracking) && (
                      <div style={{ fontSize: 15, color: MUTED, marginBottom: 10 }}>
                        Spedito con {sh.carrier || '—'}{sh.tracking ? ` · ${sh.tracking}` : ''}
                      </div>
                    )}
                    {sh.notes && <div style={{ fontSize: 15, color: CREAM, marginBottom: 12, lineHeight: 1.6 }}>{sh.notes}</div>}

                    <div style={{ ...labelCaps, marginBottom: 8 }}>Esito per articolo</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
                      {(sh.items || []).map(it => {
                        const label = [it.sp, it.description, it.color, it.size].filter(Boolean).join(' ')
                        return (
                          <div key={it.id}>
                            <div style={{ fontSize: 15, color: CREAM, marginBottom: 6 }}>{label || '—'}</div>
                            <div role="group" aria-label={`Esito ${label}`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {OUTCOMES.map(o => {
                                const active = itemOutcome(it) === o
                                return (
                                  <button key={o} aria-pressed={active} onClick={() => onItemOutcome(it.id, o)} style={outcomeBtn(o, active)}>
                                    <Dot color={OUTCOME_DOT[o] || FAINT} size={6}/>{OUTCOME_LABELS[o]}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {(() => {
                        const lang = documentLanguage(sh, clients, prospects)
                        const openPDF = (l) => buildSamplePdf(sh, clients, prospects, l)
                          .then(b => shareOrDownload(b, samplePdfName(sh, clients, prospects, l))).catch(e => { console.error('Bolla campioni:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })
                        return (
                          <div style={{ display: 'flex', gap: 8, flex: '1 1 100%' }}>
                            <button style={{ ...ghostBtn, flex: 1 }} onClick={() => openPDF(lang)}>Bolla Campioni</button>
                            <button style={{ ...ghostBtn, flexShrink: 0 }} onClick={() => openPDF(lang === 'it' ? 'en' : 'it')}>
                              {lang === 'it' ? 'EN' : 'IT'}
                            </button>
                          </div>
                        )
                      })()}
                      {returnPending(sh) && (
                        <button onClick={() => onMarkReturned(sh.id, todayISO())} style={{ ...ghostBtn, flex: 1, color: SUCCESS }}>
                          Segna rientrato
                        </button>
                      )}
                      <button onClick={() => setForm(toEditForm(sh))} style={{ ...ghostBtn, flex: 1 }}>
                        Modifica
                      </button>
                      <button onClick={() => handleDelete(sh)} style={dangerBtn}>
                        Elimina
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
