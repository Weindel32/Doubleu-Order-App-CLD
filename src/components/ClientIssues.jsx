// Criticità cliente: finestra per segnalarle, sezione della scheda cliente e
// avviso nell'editor di ordini e preventivi. Note interne: non escono nei PDF.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CREAM, MUTED, FAINT, BRASS, ALERT, SUCCESS, SURFACE, RAISED, OVERLAY, LINE, LINE_SOFT, LINE_STRONG, CHIP_BORDER, SERIF, SANS, NUMS, s, btnStyle } from '../tokens.js'
import { ISSUE_TAGS, SEVERITY_LABEL, tagLabel, isProductIssue, defaultSeverity, scopeLabel, issueScope, clientModels, normSp } from '../utils/issues.js'
import { fetchClientIssues, saveClientIssue, deleteClientIssue } from '../lib/dataService.js'
import { askConfirm, showAlert } from './ConfirmDialog.jsx'
import DatePicker from './DatePicker.jsx'
import { isPhoneViewport } from '../lib/viewport.js'

export const SEVERITY_DOT = { 1: FAINT, 2: BRASS, 3: ALERT }

const today = () => new Date().toISOString().slice(0, 10)
const fmtDay = (d) => {
  const t = Date.parse(d || '')
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}

// Criticità di un club, rilette quando serve.
export function useClientIssues(clientId) {
  const [issues, setIssues] = useState([])
  const reload = useCallback(() => {
    if (!clientId) { setIssues([]); return Promise.resolve([]) }
    return fetchClientIssues(clientId).then(list => { setIssues(list); return list })
  }, [clientId])
  useEffect(() => { reload() }, [reload])
  return [issues, reload]
}

const Dot = ({ c, size = 7 }) => <span style={{ width: size, height: size, borderRadius: '50%', background: c, flexShrink: 0, display: 'inline-block' }}/>
const chip = { display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 9px', borderRadius: 11, fontSize: 12, color: MUTED, border: `1px solid ${CHIP_BORDER}`, whiteSpace: 'nowrap' }
const lbl = { fontSize: 12, letterSpacing: '0.1em', color: FAINT, textTransform: 'uppercase', margin: '18px 0 8px' }

// ── Finestra: nuova criticità o modifica ──────────────────────────────
// orders: ordini del club, per collegare la criticità a un ordine e per
// scegliere il modello tra quelli già ordinati.
// modelOrders: da dove prendere i modelli (l'editor passa l'ordine che si sta scrivendo).
export function IssueModal({ clientId, clientName, orders = [], modelOrders, initial = {}, onSaved, onClose }) {
  const [f, setF] = useState(() => ({
    tag: 'vestibilita', severity: defaultSeverity(initial.tag || 'vestibilita'), occurred_on: today(),
    note: '', solution: '', resolved: false, order_id: null, sp: '', category: '', model_label: '',
    ...initial,
  }))
  const [saving, setSaving] = useState(false)
  const set = (patch) => setF(x => ({ ...x, ...patch }))
  const product = isProductIssue(f)

  const order = orders.find(o => o.id === f.order_id)
  // Modelli dell'ordine scelto, altrimenti di tutti gli ordini del club.
  const models = useMemo(() => clientModels(modelOrders || (order ? [order] : orders)), [modelOrders, order, orders])
  const categories = useMemo(() => [...new Set(models.map(m => m.category).filter(Boolean))].sort(), [models])

  const refValue = issueScope(f) === 'modello' ? `sp:${normSp(f.sp)}` : issueScope(f) === 'categoria' ? `cat:${f.category}` : 'club'
  const refOptions = [
    ...models.filter(m => normSp(m.sp)).map(m => ({ v: `sp:${normSp(m.sp)}`, l: `${m.sp} · ${m.label || m.category}`, m })),
    ...categories.map(c => ({ v: `cat:${c}`, l: `Tutta la categoria ${c}`, c })),
  ]
  // Una criticità già salvata su un modello che non compare più negli ordini resta selezionabile.
  if (refValue !== 'club' && !refOptions.some(o => o.v === refValue)) {
    refOptions.unshift(refValue.startsWith('sp:')
      ? { v: refValue, l: [f.sp, f.model_label].filter(Boolean).join(' · '), m: { sp: f.sp, label: f.model_label, category: f.category } }
      : { v: refValue, l: `Tutta la categoria ${f.category}`, c: f.category })
  }
  const pickRef = (v) => {
    if (v === 'club') return set({ sp: '', category: '', model_label: '' })
    const o = refOptions.find(x => x.v === v)
    if (o?.m) set({ sp: o.m.sp, category: o.m.category || '', model_label: o.m.label || '' })
    else if (o?.c) set({ sp: '', category: o.c, model_label: '' })
  }

  const pickTag = (tag) => {
    const patch = { tag, severity: f.id ? f.severity : defaultSeverity(tag) }
    if (!isProductIssue({ tag })) Object.assign(patch, { sp: '', category: '', model_label: '' })
    set(patch)
  }

  const save = async () => {
    setSaving(true)
    const saved = await saveClientIssue({
      ...f, client_id: clientId,
      note: (f.note || '').trim(), solution: (f.solution || '').trim(),
      resolved_on: f.resolved ? (f.resolved_on || today()) : null,
    })
    setSaving(false)
    if (!saved) { showAlert({ title: 'Criticità non salvata', body: ['Riprova tra poco.'] }); return }
    onSaved?.(saved)
    onClose()
  }

  const seg = (active) => ({
    height: isPhoneViewport() ? 44 : 36, padding: '0 14px', borderRadius: 8, cursor: 'pointer', fontFamily: SANS, fontSize: 13, fontWeight: 500,
    border: `1px solid ${active ? LINE_STRONG : LINE}`, background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED,
    display: 'inline-flex', alignItems: 'center', gap: 8,
  })
  // Sul telefono campi da 16px (niente zoom di iOS) e alti 48.
  const inp = isPhoneViewport() ? { ...s.input, fontSize: 16, minHeight: 48 } : s.input
  const select = { ...inp, cursor: 'pointer' }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: OVERLAY, zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-label="Criticità" onClick={e => e.stopPropagation()}
        style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: 24, width: 560, maxWidth: '100%', maxHeight: '92vh', overflowY: 'auto', fontFamily: SANS }}>
        <div style={{ fontFamily: SERIF, fontSize: 28, color: CREAM, lineHeight: 1.1 }}>{f.id ? 'Criticità' : 'Segnala criticità'}</div>
        <div style={{ fontSize: 13, color: MUTED, marginTop: 4 }}>{clientName}{order ? ` · ${order.id}` : ''} · nota interna, non compare nei documenti del club</div>

        <div style={lbl}>Area</div>
        <select style={select} value={f.tag} onChange={e => pickTag(e.target.value)} aria-label="Area">
          <optgroup label="Prodotto">
            {ISSUE_TAGS.filter(t => t.group === 'prodotto').map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </optgroup>
          <optgroup label="Relazione">
            {ISSUE_TAGS.filter(t => t.group === 'relazione').map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </optgroup>
        </select>

        <div style={lbl}>Gravità</div>
        <div role="group" aria-label="Gravità" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[1, 2, 3].map(n => (
            <button key={n} type="button" aria-pressed={f.severity === n} onClick={() => set({ severity: n })} style={seg(f.severity === n)}>
              <Dot c={SEVERITY_DOT[n]}/>{SEVERITY_LABEL[n]}
            </button>
          ))}
        </div>
        {f.severity === 3 && <div style={{ fontSize: 12.5, color: FAINT, marginTop: 8 }}>Finché è aperta, confermare un ordine che la riguarda richiede una verifica esplicita.</div>}

        {orders.length > 0 && (<>
          <div style={lbl}>Ordine</div>
          <select style={select} value={f.order_id || ''} onChange={e => set({ order_id: e.target.value || null })} aria-label="Ordine">
            <option value="">Nessun ordine in particolare</option>
            {orders.map(o => <option key={o.id} value={o.id}>{o.id}{o.date ? ` · ${o.date}` : ''}</option>)}
          </select>
        </>)}

        {product && (<>
          <div style={lbl}>Riguarda</div>
          <select style={select} value={refValue} onChange={e => pickRef(e.target.value)} aria-label="Modello">
            <option value="club">Tutto il club</option>
            {refOptions.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
          <div style={{ fontSize: 12.5, color: FAINT, marginTop: 8, lineHeight: 1.5 }}>
            {refValue === 'club'
              ? 'Comparirà in ogni ordine del club finché resta aperta.'
              : 'Comparirà negli ordini e preventivi che contengono questo modello, anche dopo averla risolta, con la soluzione adottata.'}
          </div>
        </>)}

        <div style={lbl}>Cosa è successo</div>
        <textarea rows={3} style={{ ...inp, resize: 'vertical' }} value={f.note || ''} onChange={e => set({ note: e.target.value })}
          placeholder={product ? 'Es. Le t-shirt donna vestono piccole: hanno chiesto il cambio di 6 capi' : 'Es. Saldo pagato con 60 giorni di ritardo'}/>

        <div style={lbl}>Soluzione o precauzione</div>
        <textarea rows={2} style={{ ...inp, resize: 'vertical' }} value={f.solution || ''} onChange={e => set({ solution: e.target.value })}
          placeholder={product ? 'Es. Proporre una taglia in più rispetto a quella indicata' : 'Es. Acconto del 50% alla conferma'}/>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 16, alignItems: 'end' }}>
          <div>
            <div style={lbl}>Data</div>
            <DatePicker value={f.occurred_on} onChange={v => set({ occurred_on: v || today() })}/>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14, color: CREAM, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!f.resolved} onChange={e => set({ resolved: e.target.checked })} style={{ width: 18, height: 18, accentColor: SUCCESS }}/>
            Risolta
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
          <button style={{ ...btnStyle(false), minHeight: 44 }} onClick={onClose}>Annulla</button>
          <button style={{ ...btnStyle(true), minHeight: 44, opacity: saving ? 0.5 : 1 }} disabled={saving} onClick={save}>{saving ? 'Salvataggio…' : 'Salva'}</button>
        </div>
      </div>
    </div>
  )
}

// ── Una riga: area, ambito, nota e soluzione ─────────────────────────
function IssueRow({ issue, matched = [], actions }) {
  const product = isProductIssue(issue)
  const scope = product ? scopeLabel(issue) : null
  const inOrder = matched.length && issueScope(issue) !== 'modello'
    ? [...new Set(matched.map(a => a.description || a.sp).filter(Boolean))].join(', ') : ''
  return (
    <div style={{ padding: '14px 4px', borderBottom: `1px solid ${LINE_SOFT}`, opacity: issue.resolved && !matched.length ? 0.7 : 1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Dot c={issue.resolved ? SUCCESS : SEVERITY_DOT[issue.severity] || BRASS}/>
        <span style={{ fontSize: 15, color: CREAM, fontWeight: 500 }}>{tagLabel(issue.tag)}</span>
        {issue.resolved && <span style={chip}>Risolta</span>}
        {!issue.resolved && issue.severity === 3 && <span style={{ ...chip, color: ALERT }}>Alta</span>}
        <span style={{ marginLeft: 'auto', fontSize: 12.5, color: FAINT, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>
          {[issue.order_id, fmtDay(issue.occurred_on)].filter(Boolean).join(' · ')}
        </span>
      </div>
      {scope && <div style={{ fontSize: 13, color: MUTED, marginTop: 4, paddingLeft: 15 }}>{scope}</div>}
      {inOrder && <div style={{ fontSize: 12.5, color: FAINT, marginTop: 4 }}>Nell'ordine: {inOrder}</div>}
      {issue.note && <div style={{ fontSize: 14, color: MUTED, marginTop: 6, lineHeight: 1.55 }}>{issue.note}</div>}
      {issue.solution && <div style={{ fontSize: 14, color: CREAM, marginTop: 6, lineHeight: 1.55 }}><span style={{ color: FAINT }}>Soluzione · </span>{issue.solution}</div>}
      {actions && <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>{actions}</div>}
    </div>
  )
}

const linkBtn = (color = MUTED) => ({ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 13, color, minHeight: 24 })

// ── Sezione della scheda cliente ─────────────────────────────────────
// Section: il contenitore della scheda (titolo maiuscolo, filo sopra).
export function ClientIssuesSection({ Section, clientId, clientName, orders = [], onChange, actionStyle }) {
  const [issues, reload] = useClientIssues(clientId)
  const [modal, setModal] = useState(null)
  const [showResolved, setShowResolved] = useState(false)
  if (!clientId) return null

  const open = issues.filter(i => !i.resolved)
  const resolved = issues.filter(i => i.resolved)
  const changed = () => reload().then(list => onChange?.(list))

  const toggle = async (issue) => {
    const ok = await saveClientIssue({ ...issue, resolved: !issue.resolved, resolved_on: issue.resolved ? null : today() })
    if (ok) changed()
  }
  const remove = async (issue) => {
    if (!await askConfirm({ title: 'Eliminare la criticità?', body: [`${tagLabel(issue.tag)} · ${fmtDay(issue.occurred_on)}`, 'Se il problema è chiuso, segnala come risolta: la soluzione resta e ricompare al riordino.'], confirmLabel: 'Elimina', tone: 'danger' })) return
    if (await deleteClientIssue(issue.id)) changed()
  }
  const actions = (issue) => (<>
    <button style={linkBtn(BRASS)} onClick={() => setModal(issue)}>Modifica</button>
    <button style={linkBtn()} onClick={() => toggle(issue)}>{issue.resolved ? 'Riapri' : 'Segna risolta'}</button>
    <button style={linkBtn()} onClick={() => remove(issue)}>Elimina</button>
  </>)

  return (
    <Section title="Criticità" count={open.length || null}
      hint={issues.length ? 'Note interne: compaiono negli ordini e preventivi del club, mai nei documenti.' : null}
      action={<button style={actionStyle} onClick={() => setModal({})}>+ Segnala</button>}>
      {issues.length === 0 && <div style={{ fontSize: 13, color: FAINT }}>Nessuna criticità registrata.</div>}
      {open.length > 0 && <div style={{ borderTop: `1px solid ${LINE_SOFT}` }}>{open.map(i => <IssueRow key={i.id} issue={i} actions={actions(i)}/>)}</div>}
      {resolved.length > 0 && (<>
        <button style={{ ...linkBtn(BRASS), marginTop: 12 }} aria-expanded={showResolved} onClick={() => setShowResolved(v => !v)}>
          {showResolved ? 'Nascondi risolte ▴' : `Risolte (${resolved.length}) ▾`}
        </button>
        {showResolved && <div style={{ borderTop: `1px solid ${LINE_SOFT}`, marginTop: 8 }}>{resolved.map(i => <IssueRow key={i.id} issue={i} actions={actions(i)}/>)}</div>}
      </>)}
      {modal && <IssueModal clientId={clientId} clientName={clientName} orders={orders} initial={modal}
        onSaved={changed} onClose={() => setModal(null)}/>}
    </Section>
  )
}

// ── Avviso nell'editor di ordini e preventivi ────────────────────────
// relevant: da relevantIssues(). Niente da mostrare = niente riquadro.
export function IssuesNotice({ relevant = [], onReport }) {
  if (!relevant.length && !onReport) return null
  const open = relevant.filter(r => !r.issue.resolved).length
  const strong = relevant.some(r => !r.issue.resolved && r.issue.severity === 3)
  return (
    <div style={{ background: SURFACE, border: `1px solid ${strong ? ALERT : LINE}`, borderRadius: 14, padding: '22px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between' }}>
        <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>CRITICITÀ DEL CLUB{relevant.length ? <span style={{ marginLeft: 8, fontVariantNumeric: NUMS }}>{relevant.length}</span> : null}</div>
        {open > 0 && <Dot c={strong ? ALERT : BRASS}/>}
      </div>
      {relevant.length === 0
        ? <div style={{ fontSize: 13, color: MUTED, marginTop: 12 }}>Nessuna criticità che riguardi questo ordine.</div>
        : <div style={{ marginTop: 6 }}>{relevant.map(r => <IssueRow key={r.issue.id} issue={r.issue} matched={r.articles}/>)}</div>}
      {onReport && <button onClick={onReport} style={{ ...linkBtn(), marginTop: 14, fontSize: 12.5 }}>Segnala criticità →</button>}
    </div>
  )
}

// ── Scheda cliente su telefono: stessa lista, nei pannelli mobile ──────
export function MobileClientIssues({ Section, clientId, clientName, orders = [], addStyle }) {
  const [issues, reload] = useClientIssues(clientId)
  const [modal, setModal] = useState(null)
  if (!clientId) return null
  // Aperte, più le risolte di prodotto: la loro soluzione serve al riordino.
  const shown = issues.filter(i => !i.resolved || (isProductIssue(i) && issueScope(i) !== 'club'))
    .sort((a, b) => (a.resolved ? 1 : 0) - (b.resolved ? 1 : 0))
  return (
    <Section title="Criticità" action={<button style={addStyle} onClick={() => setModal({})}>+ Segnala</button>}>
      {shown.length === 0
        ? <div style={{ fontSize: 14, color: FAINT, padding: '14px 0' }}>Nessuna criticità aperta.</div>
        : shown.map(i => (
            <button key={i.id} type="button" onClick={() => setModal(i)}
              style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: SANS }}>
              <IssueRow issue={i}/>
            </button>
          ))}
      {modal && <IssueModal clientId={clientId} clientName={clientName} orders={orders} initial={modal}
        onSaved={reload} onClose={() => setModal(null)}/>}
    </Section>
  )
}
