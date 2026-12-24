import { useState } from 'react'
import { MUTED, CREAM, LINE, LINE_SOFT, ADULT_SIZES, KIDS_SIZES, CATEGORIES, RAISED, SURFACE, SURFACE_2, BRASS, STEEL, SUCCESS, ALERT, FAINT, SANS, SERIF, NUMS } from '../tokens.js'
import { s, btnStyle } from '../tokens.js'
import SpAutocomplete from './SpAutocomplete.jsx'
import DatePicker from './DatePicker.jsx'
import { OutcomeBadge, RevisionBadge } from './SampleTimeline.jsx'
import {
  PURPOSES, PURPOSE_LABELS, alwaysReturned, OUTCOMES, OUTCOME_LABELS,
  todayISO, addDaysISO, itemCostValue, itemPriceValue, euro, FOLLOW_UP_DAYS,
  withReturnedDate, withItemReturned,
} from '../utils/samples.js'
import { buildSamplePdf, samplePdfName } from '../utils/pdfSample.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { showAlert } from './ConfirmDialog.jsx'
import { CourierSelect } from './DeliveryInfo.jsx'

const inp = { ...s.input, fontSize: 14 }
const hint = { fontSize: 12, color: FAINT, marginTop: 5, lineHeight: 1.5 }
const totLabel = { fontSize: 12, color: FAINT, marginBottom: 4 }
const totValue = { fontFamily: SANS, fontWeight: 500, fontSize: 15, color: CREAM, fontVariantNumeric: NUMS }
const segStyle = (active) => ({ height: 32, padding: '0 14px', borderRadius: 7, border: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 13, fontWeight: 500, background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED, whiteSpace: 'nowrap' })
// Pallino dell'esito sulla riga articolo (al posto della barra laterale).
const OUTCOME_DOT = { in_attesa: FAINT, positivo: SUCCESS, negativo: ALERT, preventivo: STEEL, ordine: BRASS }

// Sezione del form: titolo e filo sopra, niente card annidate (DESIGN §7).
function Section({ title, action, first, children }) {
  return (
    <section style={{ paddingTop: first ? 0 : 24, marginTop: first ? 0 : 24, borderTop: first ? 'none' : `1px solid ${LINE}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT, textTransform: 'uppercase' }}>{title}</div>
        {action}
      </div>
      {children}
    </section>
  )
}

// Interruttore on/off: stesso disegno dei toggle delle schede.
function Switch({ on, onClick, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} onClick={onClick} disabled={disabled}
      style={{ width: 40, height: 22, borderRadius: 11, position: 'relative', flexShrink: 0, border: 0, padding: 0,
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1,
        background: on ? BRASS : RAISED, transition: 'background 0.2s' }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: CREAM, transition: 'left 0.2s' }}/>
    </button>
  )
}

// _key identifica la riga lato client (per lo stato "espansa/chiusa"),
// indipendente dalla posizione nell'array e dall'id del db — non viene
// salvato: dataService whitelista solo i campi che conosce.
const newKey = () => `k${Date.now()}${Math.random().toString(36).slice(2)}`

const EMPTY_ITEM = () => ({
  _key: newKey(),
  sp: '', description: '', category: '', color: '', size: '', quantity: 1,
  unit_cost: '', unit_price: '', returned: false,
  outcome: 'in_attesa', outcome_date: '', outcome_note: '', outcome_order_id: '',
  revision_requested: false,
})

export function emptyShipment(prefill = {}) {
  return {
    client_id: null, prospect_id: null, recipient_name: '', contact_name: '',
    shipped_date: todayISO(), delivery_date: '', purpose: 'valutazione',
    return_required: false, return_due_date: '', returned_date: '',
    carrier: '', tracking: '', shipping_cost: '',
    follow_up_date: '', notes: '', omaggio: false,
    items: [EMPTY_ITEM()],
    ...prefill,
  }
}

// Compila un invio partendo da un cliente in anagrafica
export const shipmentFromClient = (client) => emptyShipment({
  client_id: client.id, recipient_name: client.name, contact_name: '',
})

// …o da un prospect in pipeline
export const shipmentFromProspect = (prospect) => emptyShipment({
  prospect_id: prospect.id, recipient_name: prospect.name,
  contact_name: prospect.contact_name || '',
})

export function shipmentToForm(sh) {
  return {
    ...sh,
    shipping_cost:   sh.shipping_cost ? String(sh.shipping_cost) : '',
    delivery_date:   sh.delivery_date || '',
    return_due_date: sh.return_due_date || '',
    returned_date:   sh.returned_date   || '',
    follow_up_date:  sh.follow_up_date  || '',
    omaggio:         !!sh.omaggio,
    contact_name:    sh.contact_name || '',
    carrier:         sh.carrier  || '',
    tracking:        sh.tracking || '',
    notes:           sh.notes    || '',
    items: (sh.items || []).length > 0
      ? sh.items.map(it => ({
          ...it,
          _key: it.id || newKey(),
          unit_cost:  it.unit_cost  ? String(it.unit_cost)  : '',
          unit_price: it.unit_price ? String(it.unit_price) : '',
          quantity:   it.quantity || 1,
          outcome:      it.outcome || 'in_attesa',
          outcome_date: it.outcome_date || '',
          outcome_note: it.outcome_note || '',
          outcome_order_id: it.outcome_order_id || '',
          revision_requested: !!it.revision_requested,
        }))
      : [EMPTY_ITEM()],
  }
}

const SIZE_HINTS = [...ADULT_SIZES, ...KIDS_SIZES, 'UNI']

export default function SampleModal({ form, setForm, clients = [], prospects = [], orders = [], onSave, onCancel, saving, title }) {
  // 'cliente' | 'prospect' | 'altro' — dedotto dai riferimenti già presenti
  const [target, setTarget] = useState(
    form.client_id ? 'cliente' : form.prospect_id ? 'prospect' : 'altro'
  )

  // Righe articolo: chiuse di default (basta descrizione + q.tà + esito
  // per orientarsi), aperte solo quelle ancora vuote da compilare — così
  // un invio con più articoli non costringe a scrollare tutto il modal.
  const [expanded, setExpanded] = useState(() => new Set(
    form.items.filter(it => !((it.sp || '').trim() || (it.description || '').trim())).map(it => it._key)
  ))
  const toggleExpanded = (key) => setExpanded(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const setItem = (i, k, v) => setForm(f => ({
    ...f, items: f.items.map((it, idx) => idx === i ? { ...it, [k]: v } : it),
  }))

  // Cambiare esito imposta la data di oggi se non già presente, come
  // già si fa per la data di rientro sui set misure.
  const setItemOutcome = (i, outcome) => setForm(f => ({
    ...f, items: f.items.map((it, idx) => idx === i
      ? { ...it, outcome, outcome_date: it.outcome_date || (outcome !== 'in_attesa' ? todayISO() : it.outcome_date) }
      : it),
  }))

  const addItem = () => {
    const item = EMPTY_ITEM()
    setForm(f => ({ ...f, items: [...f.items, item] }))
    setExpanded(prev => new Set(prev).add(item._key))
  }
  const removeItem = (i) => setForm(f => ({ ...f, items: f.items.length > 1 ? f.items.filter((_, idx) => idx !== i) : f.items }))

  const chooseTarget = (t) => {
    setTarget(t)
    setForm(f => ({ ...f, client_id: null, prospect_id: null, recipient_name: t === 'altro' ? f.recipient_name : '' }))
  }

  const pickClient = (id) => {
    const c = clients.find(x => String(x.id) === String(id))
    setForm(f => ({ ...f, client_id: c ? c.id : null, prospect_id: null, recipient_name: c ? c.name : '' }))
  }

  const pickProspect = (id) => {
    const p = prospects.find(x => String(x.id) === String(id))
    setForm(f => ({
      ...f, prospect_id: p ? p.id : null, client_id: null,
      recipient_name: p ? p.name : '',
      contact_name: f.contact_name || p?.contact_name || '',
    }))
  }

  // Regalare la merce e pretenderla indietro sono in contraddizione:
  // attivare l'omaggio azzera la richiesta di reso, e la sezione Reso
  // sparisce anche per i set misure, che altrimenti rientrano sempre.
  const toggleGift = () => setForm(f => ({
    ...f,
    omaggio: !f.omaggio,
    return_required: !f.omaggio ? false : f.return_required,
  }))

  // I set misure rientrano sempre: la scelta non è modificabile.
  const forcedReturn = alwaysReturned(form.purpose) && !form.omaggio
  const mustReturn   = !form.omaggio && (forcedReturn || form.return_required)

  const choosePurpose = (purpose) => setForm(f => ({
    ...f,
    purpose,
    return_required: alwaysReturned(purpose) ? true : f.return_required,
    return_due_date: alwaysReturned(purpose) && !f.return_due_date
      ? addDaysISO(f.shipped_date, 30)
      : f.return_due_date,
  }))

  const costValue  = form.items.reduce((v, it) => v + itemCostValue(it), 0)
  const priceValue = form.items.reduce((v, it) => v + itemPriceValue(it), 0)
  const totalCost  = costValue + (parseFloat(form.shipping_cost) || 0)
  const pieces     = form.items.reduce((n, it) => n + (parseInt(it.quantity) || 0), 0)

  const validItems = form.items.some(it => (it.sp || '').trim() || (it.description || '').trim())
  const canSave    = !!form.recipient_name.trim() && !!form.shipped_date && validItems

  return (
    <div style={{ padding: 32, maxHeight: '86vh', overflowY: 'auto' }}>
      <div style={{ fontFamily: SERIF, fontSize: 32, fontWeight: 400, color: CREAM, lineHeight: 1.1, marginBottom: 28 }}>
        {title || 'Registra invio campioni'}
      </div>

      {/* ── Destinatario ── */}
      <Section title="Destinatario" first>

        <div role="radiogroup" aria-label="Tipo destinatario" style={{ display: 'inline-flex', gap: 4, padding: 4, marginBottom: 16, flexWrap: 'wrap', borderRadius: 10, background: SURFACE, border: `1px solid ${LINE}` }}>
          {[
            { k: 'cliente',  label: 'Cliente acquisito' },
            { k: 'prospect', label: 'Prospect' },
            { k: 'altro',    label: 'Altro / non in archivio' },
          ].map(t => (
            <button key={t.k} role="radio" aria-checked={target === t.k} onClick={() => chooseTarget(t.k)}
              style={segStyle(target === t.k)}>
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={s.label}>{target === 'altro' ? 'Nome destinatario *' : target === 'prospect' ? 'Prospect *' : 'Cliente *'}</label>
            {target === 'cliente' && (
              <select style={{ ...inp, cursor: 'pointer' }} value={form.client_id || ''} onChange={e => pickClient(e.target.value)}>
                <option value="">— seleziona —</option>
                {[...clients].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'))
                  .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            {target === 'prospect' && (
              <select style={{ ...inp, cursor: 'pointer' }} value={form.prospect_id || ''} onChange={e => pickProspect(e.target.value)}>
                <option value="">— seleziona —</option>
                {[...prospects].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'))
                  .map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            {target === 'altro' && (
              <input style={inp} value={form.recipient_name} placeholder="es. Studio XY"
                onChange={e => set('recipient_name', e.target.value)}/>
            )}
          </div>
          <div>
            <label style={s.label}>Referente</label>
            <input style={inp} value={form.contact_name} placeholder="A chi è indirizzato"
              onChange={e => set('contact_name', e.target.value)}/>
          </div>
        </div>
      </Section>

      {/* ── Invio ── */}
      <Section title="Invio">

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div>
            <DatePicker label="Data invio *" value={form.shipped_date} onChange={v => set('shipped_date', v)}/>
          </div>
          <div>
            <DatePicker label="Consegna" value={form.delivery_date} onChange={v => set('delivery_date', v)}/>
            <div style={hint}>
              Quando il cliente riceve il pacco
            </div>
          </div>
          <div>
            <label style={s.label}>Motivo</label>
            <select style={{ ...inp, cursor: 'pointer' }} value={form.purpose} onChange={e => choosePurpose(e.target.value)}>
              {PURPOSES.map(p => <option key={p} value={p}>{PURPOSE_LABELS[p]}</option>)}
            </select>
          </div>
          <div>
            <DatePicker label="Follow-up" value={form.follow_up_date} onChange={v => set('follow_up_date', v)}/>
            <div style={hint}>
              {form.delivery_date
                ? `Vuoto = sollecito ${FOLLOW_UP_DAYS}gg dopo la consegna`
                : `Vuoto = sollecito ${FOLLOW_UP_DAYS}gg dopo l'invio`}
            </div>
          </div>
        </div>

        {/* L'omaggio non è un motivo alternativo: un invio in valutazione
            può essere anche regalato, e va contato nello storico. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <Switch on={form.omaggio} onClick={toggleGift} label="Omaggio"/>
          <span style={{ fontSize: 13, color: form.omaggio ? CREAM : MUTED }}>
            {form.omaggio ? 'Regalati al cliente' : 'Non regalati'}
          </span>
          <span style={{ fontSize: 12, color: FAINT }}>
            La merce resta al destinatario e non verrà fatturata
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <div>
            <label style={s.label}>Corriere</label>
            <CourierSelect style={inp} value={form.carrier} onChange={v => set('carrier', v)}/>
          </div>
          <div>
            <label style={s.label}>Tracking</label>
            <input style={inp} value={form.tracking} onChange={e => set('tracking', e.target.value)}/>
          </div>
          <div>
            <label style={s.label}>Costo spedizione (€)</label>
            <input style={inp} type="number" step="0.01" value={form.shipping_cost} placeholder="0"
              onChange={e => set('shipping_cost', e.target.value)}/>
          </div>
        </div>
      </Section>

      {/* ── Reso ── */}
      <Section title="Reso">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: mustReturn ? 16 : 0, flexWrap: 'wrap' }}>
          <Switch on={mustReturn} disabled={forcedReturn} label="Reso"
            onClick={() => { if (!forcedReturn) set('return_required', !form.return_required) }}/>
          <span style={{ fontSize: 13, color: mustReturn ? CREAM : MUTED }}>
            {mustReturn ? 'I campioni devono rientrare' : 'Campioni a fondo perduto'}
          </span>
          {forcedReturn && (
            <span style={{ fontSize: 12, color: FAINT }}>
              I set misure rientrano sempre
            </span>
          )}
        </div>

        {mustReturn && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <DatePicker label="Rientro previsto" value={form.return_due_date} onChange={v => set('return_due_date', v)}/>
            </div>
            <div>
              <DatePicker label="Rientrato il" value={form.returned_date} onChange={v => setForm(f => withReturnedDate(f, v))}/>
            </div>
          </div>
        )}
      </Section>

      {/* ── Articoli ── */}
      <Section title="Campioni inviati"
        action={<button style={{ ...btnStyle(false), minHeight: 32, padding: '0 14px' }} onClick={addItem}>+ Riga</button>}>

        {/* Righe separate da filo: niente riquadri dentro la sezione. */}
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: `1px solid ${LINE}` }}>
          {form.items.map((it, i) => {
            const isOpen = expanded.has(it._key)
            const label = [it.sp, it.description, it.color, it.size, it.quantity > 1 ? `×${it.quantity}` : null]
              .filter(Boolean).join(' ')
            return (
            <div key={it._key} style={{ borderBottom: `1px solid ${LINE_SOFT}`, background: isOpen ? SURFACE_2 : 'transparent', borderRadius: isOpen ? 10 : 0 }}>

              {/* Intestazione riga: sempre visibile, click per espandere */}
              <div onClick={() => toggleExpanded(it._key)}
                style={{ padding: '14px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <span style={{ color: MUTED, fontSize: 14, flexShrink: 0, width: 12 }}>{isOpen ? '▾' : '▸'}</span>
                  <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: OUTCOME_DOT[it.outcome || 'in_attesa'] || FAINT }}/>
                  <span style={{ fontSize: 13, color: CREAM, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {label || 'Nuovo articolo'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  {it.revision_requested && <RevisionBadge/>}
                  <OutcomeBadge outcome={it.outcome || 'in_attesa'}/>
                  <button onClick={e => { e.stopPropagation(); removeItem(i) }} disabled={form.items.length === 1}
                    title="Rimuovi riga" aria-label="Rimuovi riga"
                    style={{ ...btnStyle(false), minHeight: 32, width: 32, padding: 0, marginLeft: 4, fontSize: 16, lineHeight: 1, color: MUTED,
                      cursor: form.items.length === 1 ? 'not-allowed' : 'pointer', opacity: form.items.length === 1 ? 0.35 : 1 }}>×</button>
                </div>
              </div>

              {isOpen && (
                <div style={{ padding: '4px 14px 18px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.4fr 1fr', gap: 10, marginBottom: 10 }}>
                    <SpAutocomplete
                      value={it.sp}
                      category={it.category}
                      inputStyle={inp}
                      onSelect={p => setForm(f => ({
                        ...f,
                        items: f.items.map((row, idx) => idx === i
                          ? { ...row, sp: p.code, description: p.description, category: p.category }
                          : row),
                      }))}
                    />
                    <div>
                      <label style={s.label}>Descrizione</label>
                      <input style={inp} value={it.description} onChange={e => setItem(i, 'description', e.target.value)}/>
                    </div>
                    <div>
                      <label style={s.label}>Categoria</label>
                      <select style={{ ...inp, cursor: 'pointer' }} value={it.category} onChange={e => setItem(i, 'category', e.target.value)}>
                        <option value="">— nessuna —</option>
                        {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.7fr 0.6fr 0.8fr 0.8fr', gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={s.label}>Colore</label>
                      <input style={inp} value={it.color} onChange={e => setItem(i, 'color', e.target.value)}/>
                    </div>
                    <div>
                      <label style={s.label}>Taglia</label>
                      <input style={inp} value={it.size} list="du-sample-sizes" placeholder="es. L"
                        onChange={e => setItem(i, 'size', e.target.value)}/>
                    </div>
                    <div>
                      <label style={s.label}>Q.tà</label>
                      <input style={inp} type="number" min="1" value={it.quantity}
                        onChange={e => setItem(i, 'quantity', e.target.value)}/>
                    </div>
                    <div>
                      <label style={s.label}>Costo un. (€)</label>
                      <input style={inp} type="number" step="0.01" value={it.unit_cost} placeholder="0"
                        onChange={e => setItem(i, 'unit_cost', e.target.value)}/>
                    </div>
                    <div>
                      <label style={s.label}>Prezzo club (€)</label>
                      <input style={inp} type="number" step="0.01" value={it.unit_price} placeholder="0"
                        onChange={e => setItem(i, 'unit_price', e.target.value)}/>
                    </div>
                  </div>

                  {mustReturn && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, cursor: 'pointer', width: 'fit-content' }}>
                      <input type="checkbox" checked={!!it.returned} onChange={e => { const on = e.target.checked; setForm(f => withItemReturned(f, i, on)) }}
                        style={{ cursor: 'pointer', accentColor: BRASS }}/>
                      <span style={{ fontSize: 13, color: it.returned ? CREAM : MUTED }}>Rientrato</span>
                    </label>
                  )}

                  {/* Esito di questa riga: articoli diversi nello stesso invio
                      possono avere feedback diversi */}
                  <div style={{ paddingTop: 12, borderTop: `1px solid ${LINE}` }}>
                    <div style={{ display: 'grid', gridTemplateColumns: it.outcome === 'ordine' ? '1fr 1fr' : '1fr', gap: 10, marginBottom: 8 }}>
                      <div>
                        <label style={s.label}>Esito articolo</label>
                        <select style={{ ...inp, cursor: 'pointer' }} value={it.outcome || 'in_attesa'} onChange={e => setItemOutcome(i, e.target.value)}>
                          {OUTCOMES.map(o => <option key={o} value={o}>{OUTCOME_LABELS[o]}</option>)}
                        </select>
                      </div>
                      {it.outcome === 'ordine' && (
                        <div>
                          <label style={s.label}>Ordine collegato</label>
                          <select style={{ ...inp, cursor: 'pointer' }} value={it.outcome_order_id || ''}
                            onChange={e => setItem(i, 'outcome_order_id', e.target.value)}>
                            <option value="">— nessuno —</option>
                            {orders.filter(o => o.status !== 'PREVENTIVO')
                              .map(o => <option key={o.id} value={o.id}>{o.id} · {o.client}</option>)}
                          </select>
                        </div>
                      )}
                    </div>
                    {(it.outcome || 'in_attesa') !== 'in_attesa' && (
                      <>
                        <input style={inp} value={it.outcome_note || ''} placeholder="Nota sul feedback ricevuto per questo articolo…"
                          onChange={e => setItem(i, 'outcome_note', e.target.value)}/>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, cursor: 'pointer' }}>
                          <input type="checkbox" checked={!!it.revision_requested}
                            onChange={e => setItem(i, 'revision_requested', e.target.checked)}
                            style={{ cursor: 'pointer', accentColor: BRASS }}/>
                          <span style={{ fontSize: 13, color: it.revision_requested ? CREAM : MUTED }}>
                            Richiede modifiche prima di riproporlo — a prescindere dall'esito
                          </span>
                        </label>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )})}
        </div>

        <datalist id="du-sample-sizes">
          {SIZE_HINTS.map(sz => <option key={sz} value={sz}/>)}
        </datalist>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 32, marginTop: 18, flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={totLabel}>Pezzi</div>
            <div style={totValue}>{pieces}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={totLabel}>Valore a costo</div>
            <div style={totValue}>{euro(costValue, 2)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={totLabel}>Valore al club</div>
            <div style={{ ...totValue, color: MUTED }}>{euro(priceValue, 2)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={totLabel}>Costo con spedizione</div>
            <div style={totValue}>{euro(totalCost, 2)}</div>
          </div>
        </div>
      </Section>

      {/* ── Note generali sull'invio ── */}
      <Section title="Note invio">
        <textarea style={{ ...inp, minHeight: 60, resize: 'vertical' }} value={form.notes}
          placeholder="Dettagli sulla spedizione, contesto dell'invio…"
          onChange={e => set('notes', e.target.value)}/>
      </Section>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 28, paddingTop: 20, borderTop: `1px solid ${LINE}` }}>
        <button style={btnStyle(true)} onClick={onSave} disabled={saving || !canSave}>
          {saving ? 'Salvataggio…' : 'Salva invio'}
        </button>
        <button style={btnStyle(false)} onClick={onCancel}>Annulla</button>
        {form.id && (
          <button style={btnStyle(false)}
            onClick={() => buildSamplePdf(form, clients, prospects)
              .then(b => shareOrDownload(b, samplePdfName(form, clients, prospects))).catch(e => { console.error('Bolla campioni:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })}>
            Bolla campioni
          </button>
        )}
        {!canSave && (
          <span style={{ fontSize: 12.5, color: FAINT }}>
            Servono destinatario, data e almeno un articolo
          </span>
        )}
      </div>
    </div>
  )
}
