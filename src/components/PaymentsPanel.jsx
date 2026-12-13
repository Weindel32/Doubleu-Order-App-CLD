import { askConfirm, showAlert } from './ConfirmDialog.jsx'
import { useState } from 'react'
import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, CLAY_TEXT, GREEN_TEXT, ALERT_SOFT, ALERT_LINE, RAISED, LINE_STRONG, SUCCESS_SOFT, SUCCESS_LINE, SURFACE_2, LINE, ALERT, INK, FAINT, SANS, SURFACE, BRASS, LINE_SOFT } from '../tokens.js'
import { s, btnStyle, btnGoldStyle } from '../tokens.js'
import DatePicker from './DatePicker.jsx'
import { formatEuro } from '../utils/helpers.js'
import { hasPaymentTerms, paymentsFromNegotiation } from '../utils/negotiation.js'
import { paymentDue, paymentDelay, formatItalian, splitPayment, splitAmount, isSuspectDueDate, depositDeviation, PLAN_SCHEMES, RESIDUAL_SCHEME, planDraft, planProblem, planToPayments } from '../utils/payments.js'

const PAYMENT_TYPES   = ['acconto', 'intermedio', 'saldo']
const PAYMENT_METHODS = ['Bonifico', 'Contanti', 'Carta di Credito', 'Assegno', 'PayPal', 'Altro']

const TYPE_LABELS = { acconto: 'Acconto', intermedio: 'Intermedio', saldo: 'Saldo' }
const DUE_LABELS  = { fissa: 'Data fissa', consegna: 'Alla consegna' }
const TYPE_COLORS = {
  acconto:    { bg: RAISED, color: MUTED,  border: LINE_STRONG  },
  intermedio: { bg: RAISED, color: MUTED, border: LINE_STRONG },
  saldo:      { bg: SUCCESS_SOFT, color: GREEN_TEXT, border: SUCCESS_LINE },
}

const isoToDisplay = (iso) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

const todayDisplay = () => {
  const t = new Date()
  return `${String(t.getDate()).padStart(2,'0')}/${String(t.getMonth()+1).padStart(2,'0')}/${t.getFullYear()}`
}

const displayToIso = (display) => {
  if (!display) return ''
  const [d, m, y] = display.split('/')
  return `${y}-${m}-${d}`
}

export default function PaymentsPanel({ payments, setPayments, orderTotal, shipping, setShipping, order, clientTerms, onInstallmentsGranted, negotiation, variant, onOpen }) {
  const emptyPayment = { type: 'acconto', amount: '', date: '', method: 'Bonifico', note: '', paid: false, dueMode: 'fissa', dueOffsetDays: 0, paidDate: '', invoiceNumber: '' }
  const [newP, setNewP] = useState(emptyPayment)
  const [editingId, setEditingId] = useState(null)
  const [splitting, setSplitting] = useState(null)   // { id, parts, firstDate, everyDays }
  const [editP, setEditP] = useState(null)
  const [plan, setPlan] = useState(null)             // { scheme, depositMode, depositValue, parts, rows }

  const totalPaid    = payments.filter(p => p.paid).reduce((s, p)  => s + (parseFloat(p.amount) || 0), 0)
  const totalPending = payments.filter(p => !p.paid).reduce((s, p) => s + (parseFloat(p.amount) || 0), 0)
  const residual     = Math.max(0, orderTotal - totalPaid - totalPending)

  const handleTypeChange = (type) => {
    const updates = { type }
    if (type === 'saldo') updates.amount = residual > 0 ? residual.toFixed(2) : newP.amount
    setNewP(prev => ({ ...prev, ...updates }))
  }

  // La scadenza effettiva resta sempre scritta nel campo date, anche quando e'
  // ancorata alla consegna: Doubleu Finance legge la tabella pagamenti
  // direttamente e scarta le rate senza data, quindi una rata ancorata con
  // date vuoto sparirebbe dal suo modale incassi. Il database ha comunque un
  // trigger che la ricalcola se la consegna si sposta.
  const dueDateFor = (form) => {
    if (form.dueMode !== 'consegna' && form.dueMode !== 'ordine') return isoToDisplay(form.date)
    const due = paymentDue(order, { ...form, dueOffsetDays: parseInt(form.dueOffsetDays) || 0 })
    return formatItalian(due.date) || null
  }

  // Rateizzazione di una rata aperta. E' un'eccezione negoziata sul singolo
  // ordine, non una condizione del cliente: per questo vive qui e non in
  // anagrafica, e marca l'ordine come dilazionato.
  const openSplit = (p) => setSplitting({
    id: p.id,
    parts: 3,
    firstDate: displayToIso(paymentDue(order, p).date ? formatItalian(paymentDue(order, p).date) : '') || '',
    everyDays: 30,
  })

  const confirmSplit = () => {
    if (!splitting) return
    const original = payments.find(p => p.id === splitting.id)
    if (!original) { setSplitting(null); return }
    const tranche = splitPayment(original, {
      parts: splitting.parts,
      firstDateISO: splitting.firstDate,
      everyDays: splitting.everyDays,
    })
    setPayments(payments.flatMap(p => p.id === splitting.id ? tranche : [p]))
    onInstallmentsGranted?.(true)
    setSplitting(null)
  }

  // Condizioni concordate in anagrafica: si applicano con un clic invece di
  // reinserire le stesse due rate a ogni ordine. Resta un'azione esplicita —
  // generare rate da sole, senza che nessuno le abbia chieste, e' il tipo di
  // automatismo che poi ci si dimentica di aver subito.
  // Sotto la soglia concordata l'acconto non si propone: su un ordine da venti
  // euro non ha senso chiederlo.
  const depositMin = Number(clientTerms?.payment_deposit_min_amount) || 0
  const sopraSoglia = !depositMin || (parseFloat(orderTotal) || 0) >= depositMin
  const depositPct = sopraSoglia ? Number(clientTerms?.payment_deposit_percent) : 0
  const canApplyTerms = !!clientTerms
    && payments.length === 0
    && orderTotal > 0
    && (depositPct > 0 || clientTerms.payment_balance_due_mode)

  const applyClientTerms = () => {
    const rows = []
    const now = Date.now()
    const balanceMode   = clientTerms.payment_balance_due_mode || 'consegna'
    const balanceOffset = parseInt(clientTerms.payment_balance_offset_days) || 0
    let residuo = orderTotal

    if (depositPct > 0) {
      const amount = Math.round(orderTotal * depositPct) / 100
      residuo -= amount
      rows.push({
        id: `p${now}`, type: 'acconto', amount, method: 'Bonifico',
        note: `Acconto ${depositPct}%`, paid: false,
        dueMode: 'fissa', dueOffsetDays: 0, date: todayDisplay(), paidDate: null,
      })
    }
    if (residuo > 0.005) {
      const saldo = {
        id: `p${now + 1}`, type: 'saldo', amount: Math.round(residuo * 100) / 100,
        method: 'Bonifico', note: '', paid: false,
        dueMode: balanceMode, dueOffsetDays: balanceOffset, paidDate: null,
      }
      saldo.date = dueDateFor({ ...saldo, date: '' })
      rows.push(saldo)
    }
    if (rows.length) setPayments(rows)
  }

  // Condizioni concordate nella trattativa del preventivo (o importate dal
  // Kit Builder): si applicano solo con il pulsante, mai da sole, e se ci
  // sono gia' delle rate si chiede prima di sostituirle.
  const negTerms = hasPaymentTerms(negotiation) && orderTotal > 0
  const applyNegotiation = async () => {
    if (payments.some(p => p.paid)) { showAlert({ title: 'Pagamenti già incassati', body: ['Ci sono già pagamenti incassati: aggiorna le rate a mano.'] }); return }
    if (payments.length && !(await askConfirm({ title: 'Sostituire le rate?', body: ['Le rate attuali vengono sostituite con quelle delle condizioni concordate.'], confirmLabel: 'Sostituisci', tone: 'gold' }))) return
    const { rows, installments, over } = paymentsFromNegotiation(negotiation, orderTotal, todayDisplay())
    if (over) { showAlert({ title: 'Condizioni da correggere', body: ['Nelle condizioni concordate acconto e rate superano il 100%: correggile nella trattativa.'] }); return }
    rows.forEach(r => { if (r.dueMode === 'consegna') r.date = dueDateFor({ ...r, date: '' }) })
    setPayments(rows)
    if (installments) onInstallmentsGranted?.(true)
  }

  // Con scadenza ancorata alla consegna la data fissa non serve: la calcola
  // paymentDue() sulla consegna reale dell'ordine.
  const addPayment = () => {
    if (!newP.amount) return
    if (newP.dueMode === 'fissa' && !newP.date) return
    const p = {
      ...newP, id: `p${Date.now()}`, amount: parseFloat(newP.amount),
      date: dueDateFor(newP),
      dueOffsetDays: parseInt(newP.dueOffsetDays) || 0,
      paidDate: newP.paid ? (isoToDisplay(newP.paidDate) || todayDisplay()) : null,
    }
    setPayments([...payments, p])
    setNewP(emptyPayment)
  }

  // Modalita' di pagamento: saldo all'ordine, intero importo rateizzato,
  // acconto + residuo rateizzato. Si genera una bozza (importi uguali, rate
  // ogni 30 giorni dalla data dell'ordine) che si ritocca riga per riga prima
  // di confermare. Cambiare schema, acconto o numero di rate rigenera la bozza.
  const planStart = order?.date ? new Date(`${displayToIso(order.date)}T00:00:00`) : new Date()
  // Con incassi gia' registrati si rateizza solo quello che manca: le rate
  // incassate restano, quelle ancora aperte vengono sostituite dal piano.
  const hasPaid = payments.some(p => p.paid)
  const schemes = hasPaid ? RESIDUAL_SCHEME : PLAN_SCHEMES
  const residualToPlan = Math.round((orderTotal - totalPaid) * 100) / 100
  const planTotal = (cfg) => cfg?.scheme === 'residuo' ? residualToPlan : orderTotal
  const dateToIso = (d) => d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` : ''
  const regenPlan = (cfg) => ({
    ...cfg,
    rows: planDraft({ ...cfg, scheme: cfg.scheme === 'residuo' ? 'rate' : cfg.scheme, total: planTotal(cfg), startDate: cfg.scheme === 'residuo' ? new Date() : planStart })
      .map(r => ({ ...r, amount: r.amount.toFixed(2), iso: dateToIso(r.date) })),
  })
  const openPlan = (scheme) => setPlan(regenPlan({
    scheme,
    depositMode: plan?.depositMode || 'pct',
    depositValue: plan?.depositValue ?? 30,
    parts: plan?.parts || 3,
  }))
  const updatePlan = (patch) => setPlan(p => regenPlan({ ...p, ...patch }))
  const updatePlanRow = (i, patch) => setPlan(p => ({ ...p, rows: p.rows.map((r, j) => j === i ? { ...r, ...patch } : r) }))
  const planDraftRows = plan ? plan.rows.map(r => ({ ...r, date: r.iso ? new Date(`${r.iso}T00:00:00`) : null })) : []
  const planError = plan
    ? (plan.scheme === 'acconto' && !plan.rows.some(r => r.type === 'acconto')
        ? "L'acconto deve essere maggiore di zero e minore del totale."
        : plan.scheme === 'residuo' && !(residualToPlan > 0)
          ? "Non c'è nessun residuo da rateizzare: l'ordine risulta già incassato."
          : planProblem(planDraftRows, planTotal(plan)))
    : null

  const confirmPlan = async () => {
    if (!plan || planError) return
    if (plan.scheme === 'residuo') {
      const open = payments.filter(p => !p.paid)
      if (open.length && !(await askConfirm({ title: 'Sostituire le rate aperte?', body: ['Le rate incassate restano. Quelle ancora da incassare vengono sostituite dal nuovo piano.'], confirmLabel: 'Sostituisci', tone: 'gold' }))) return
      const rows = planToPayments(planDraftRows)
      setPayments([...payments.filter(p => p.paid), ...rows])
      if (rows.length > 1) onInstallmentsGranted?.(true)
      setPlan(null)
      return
    }
    if (payments.some(p => p.paid)) { showAlert({ title: 'Pagamenti già incassati', body: ['Ci sono già pagamenti incassati: aggiorna le rate a mano.'] }); return }
    if (payments.length && !(await askConfirm({ title: 'Sostituire le rate?', body: ['Le rate attuali vengono sostituite con quelle della modalità scelta.'], confirmLabel: 'Sostituisci', tone: 'gold' }))) return
    const rows = planToPayments(planDraftRows)
    setPayments(rows)
    if (rows.filter(r => r.type !== 'acconto').length > 1) onInstallmentsGranted?.(true)
    setPlan(null)
  }

  // Spuntare "pagato" registra oggi come data di incasso; se serve un'altra
  // data si corregge dalla riga in modifica, come per le date di consegna.
  const togglePaid = (id) =>
    setPayments(payments.map(p => p.id === id
      ? { ...p, paid: !p.paid, paidDate: !p.paid ? (p.paidDate || todayDisplay()) : null }
      : p))

  const removePayment = (id) =>
    setPayments(payments.filter(p => p.id !== id))

  const startEdit = (p) => {
    setEditingId(p.id)
    setEditP({
      ...p,
      date: displayToIso(p.date),
      paidDate: displayToIso(p.paidDate),
      dueMode: p.dueMode || 'fissa',
      dueOffsetDays: p.dueOffsetDays || 0,
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditP(null)
  }

  const saveEdit = () => {
    if (!editP.amount) return
    if (editP.dueMode === 'fissa' && !editP.date) return
    setPayments(payments.map(p =>
      p.id === editingId
        ? {
            ...editP,
            amount: parseFloat(editP.amount),
            date: dueDateFor(editP),
            dueOffsetDays: parseInt(editP.dueOffsetDays) || 0,
            paidDate: editP.paid ? (isoToDisplay(editP.paidDate) || todayDisplay()) : null,
            // Correggere a mano la data di incasso la rende un dato
            // registrato: smette di contare come ereditata dall'archivio.
            paidDateVerified: p.paidDateVerified !== false
              || isoToDisplay(editP.paidDate) !== (p.paidDate || null),
          }
        : p
    ))
    cancelEdit()
  }

  const inp = { ...s.input }

  // Selettore scadenza condiviso fra il form di inserimento e quello di
  // modifica: data fissa oppure ancorata alla consegna reale + N giorni.
  const DueFields = ({ value, onChange }) => {
    const preview = paymentDue(order, { ...value, dueOffsetDays: parseInt(value.dueOffsetDays) || 0 })
    return (
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label style={s.label}>Scadenza</label>
            <select style={inp} value={value.dueMode || 'fissa'} onChange={e => onChange({ ...value, dueMode: e.target.value })}>
              <option value="fissa">Data fissa</option>
              <option value="ordine">Alla conferma ordine</option>
              <option value="consegna">Alla consegna</option>
            </select>
          </div>
          {value.dueMode === 'consegna' || value.dueMode === 'ordine' ? (
            <div>
              <label style={s.label}>{value.dueMode === 'ordine' ? "Giorni dopo l'ordine" : 'Giorni dopo la consegna'}</label>
              <input type="number" min="0" style={inp} value={value.dueOffsetDays ?? 0}
                onChange={e => onChange({ ...value, dueOffsetDays: e.target.value })} placeholder="0" />
            </div>
          ) : (
            <DatePicker label="Data" value={value.date} onChange={v => onChange({ ...value, date: v })} />
          )}
        </div>
        {(value.dueMode === 'consegna' || value.dueMode === 'ordine') && (
          <div style={{ fontSize: 11, color: MUTED, letterSpacing: 1, marginTop: 8 }}>
            {preview.date
              ? `Scade il ${formatItalian(preview.date)}${preview.estimated ? ' — stima sulla consegna prevista, si ricalcola alla consegna reale' : ''}`
              : value.dueMode === 'ordine'
                ? "Manca la data dell'ordine: la scadenza si calcola quando la inserisci."
                : 'Nessuna data di consegna sull\'ordine: la scadenza si calcola quando la inserisci.'}
          </div>
        )}
      </div>
    )
  }

  // Data di incasso: compare solo quando il pagamento risulta saldato.
  const PaidDateField = ({ value, onChange }) => value.paid ? (
    <div style={{ marginBottom: 10 }}>
      <DatePicker label="Incassato il" value={value.paidDate} onChange={v => onChange({ ...value, paidDate: v })} />
    </div>
  ) : null

  // Prima le scadenze note (anche stimate), in ordine di data.
  // Le rate legate a una consegna non ancora datata vanno dopo,
  // nell'ordine dei giorni dalla consegna (+30 prima di +60).
  const byDue = (a, b) => {
    const when = p => paymentDue(order, p).date?.getTime() ?? Infinity
    const ta = when(a), tb = when(b)
    if (ta !== tb) return ta < tb ? -1 : 1
    return (a.dueOffsetDays || 0) - (b.dueOffsetDays || 0)
  }
  const negTermsText = negTerms
    ? (Number(negotiation.depositPct) > 0 ? `Acconto ${negotiation.depositPct}%` : 'Nessun acconto')
      + (negotiation.installments || []).filter(r => Number(r.pct) > 0).map(r => ` · ${r.pct}% a ${r.days} gg dalla consegna`).join('')
    : ''
  const clientTermsText = canApplyTerms
    ? (depositPct > 0
        ? `Acconto ${depositPct}%`
        : depositMin && !sopraSoglia
          ? `Nessun acconto sotto € ${depositMin.toLocaleString('it-IT')}`
          : 'Nessun acconto')
      + ' · saldo '
      + (() => {
        const mode = clientTerms.payment_balance_due_mode || 'consegna'
        if (mode === 'fissa') return 'a data da concordare'
        const gg = parseInt(clientTerms.payment_balance_offset_days) || 0
        const base = mode === 'ordine' ? "alla conferma ordine" : 'alla consegna'
        return gg ? `${base} + ${gg}gg` : base
      })()
    : ''

  // Riquadro della colonna laterale dell'editor: barra, rate con pallino
  // pieno/vuoto (stesso togglePaid dell'elenco completo) e condizioni con
  // gli stessi pulsanti "Applica". Il resto si gestisce nella scheda Pagamenti.
  if (variant === 'summary') {
    const eur0 = (v) => formatEuro(v, 0)
    const eur2 = (v) => formatEuro(Number(v) || 0)
    return (
      <div style={{ border: `1px solid ${LINE}`, borderRadius: 14, padding: '22px 24px', background: SURFACE }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>PAGAMENTI</div>
          {orderTotal > 0 && <div style={{ fontSize: 12.5, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>{eur0(totalPaid)} di {eur0(orderTotal)}</div>}
        </div>
        <div style={{ height: 4, borderRadius: 2, background: RAISED, overflow: 'hidden', margin: '14px 0 6px' }}>
          <div style={{ width: `${orderTotal > 0 ? Math.min(100, (totalPaid / orderTotal) * 100) : 0}%`, height: '100%', background: BRASS }} />
        </div>
        {payments.length === 0 && (
          <div style={{ fontSize: 13, color: MUTED, padding: '12px 0' }}>Nessuna rata inserita.</div>
        )}
        {[...payments].sort(byDue).map(p => {
          const due = paymentDue(order, p)
          const delay = paymentDelay(order, p)
          const late = delay !== null && delay > 0
          const sub = p.paid
            ? [`Incassato ${p.paidDate ? p.paidDate.slice(0, 5) : ''}`.trim(), p.method && p.method.toLowerCase(), late ? `${delay} gg di ritardo` : null]
            : [due.date ? formatItalian(due.date) : 'Scadenza da definire',
               p.dueMode === 'consegna' ? `${p.dueOffsetDays ? `${p.dueOffsetDays} gg dalla` : 'alla'} consegna${due.estimated ? ' (stima)' : ''}` : p.dueMode === 'ordine' ? `${p.dueOffsetDays ? `${p.dueOffsetDays} gg dalla` : 'alla'} conferma` : null,
               late ? `scaduto da ${delay} gg` : null]
          return (
            <div key={p.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '14px 0', borderBottom: `1px solid ${LINE_SOFT}` }}>
              <button onClick={() => togglePaid(p.id)} title={p.paid ? 'Segna come da incassare' : 'Segna come incassato'} aria-label={p.paid ? 'Segna come da incassare' : 'Segna come incassato'}
                style={{ marginTop: 5, width: 9, height: 9, padding: 0, borderRadius: '50%', flex: 'none', cursor: 'pointer', background: p.paid ? BRASS : 'transparent', border: `1.5px solid ${p.paid ? BRASS : FAINT}`, boxSizing: 'content-box' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: CREAM }}>{TYPE_LABELS[p.type] || p.type}{orderTotal > 0 && parseFloat(p.amount) > 0 ? ` ${Math.round((parseFloat(p.amount) / orderTotal) * 100)}%` : ''}</div>
                <div style={{ fontSize: 12.5, color: late && !p.paid ? ALERT : FAINT, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{sub.filter(Boolean).join(' · ')}</div>
              </div>
              <div style={{ fontSize: 14, whiteSpace: 'nowrap', color: CREAM, fontVariantNumeric: 'tabular-nums' }}>{eur2(p.amount)}</div>
            </div>
          )
        })}
        {orderTotal > 0 && payments.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', paddingTop: 12, fontSize: 12.5, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>
            <span>Incassato <span style={{ color: CREAM }}>{eur2(totalPaid)}</span></span>
            <span>In sospeso <span style={{ color: CREAM }}>{eur2(totalPending)}</span></span>
            <span>Residuo <span style={{ color: residual > 0 ? ALERT : CREAM }}>{eur2(residual)}</span></span>
          </div>
        )}
        {(negTerms || canApplyTerms) && (
          <div style={{ paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {negTerms && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ fontSize: 12.5, color: MUTED, lineHeight: 1.5 }}>Condizioni concordate: {negTermsText}</div>
                <button style={{ ...btnStyle(false), minHeight: 32, padding: '0 12px', fontSize: 12.5 }} onClick={applyNegotiation}>Applica condizioni</button>
              </div>
            )}
            {canApplyTerms && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ fontSize: 12.5, color: MUTED, lineHeight: 1.5 }}>Condizioni del cliente: {clientTermsText}</div>
                <button style={{ ...btnStyle(false), minHeight: 32, padding: '0 12px', fontSize: 12.5 }} onClick={applyClientTerms}>Applica</button>
              </div>
            )}
          </div>
        )}
        {onOpen && (
          <button onClick={onOpen} style={{ marginTop: 14, padding: 0, background: 'none', border: 0, color: MUTED, fontSize: 12.5, fontFamily: SANS, cursor: 'pointer' }}>Gestisci pagamenti →</button>
        )}
      </div>
    )
  }

  return (
    <div style={{ ...s.card }}>
      <div style={s.cardTitle}>Pagamenti</div>

      {negTerms && (
        <div style={{ background:SUCCESS_SOFT, border:`1px solid ${SUCCESS_LINE}`, borderRadius:8, padding:'14px 16px', marginBottom:20, display:'flex', alignItems:'center', justifyContent:'space-between', gap:16, flexWrap:'wrap' }}>
          <div>
            <div style={{ fontSize:11, letterSpacing:2, color:GREEN_TEXT, marginBottom:3 }}>CONDIZIONI CONCORDATE NELLA TRATTATIVA</div>
            <div style={{ fontSize:11, color:MUTED }}>
              {negTermsText}
            </div>
          </div>
          <button style={{ ...btnGoldStyle, padding:'8px 18px', fontSize:11 }} onClick={applyNegotiation}>
            Applica condizioni
          </button>
        </div>
      )}

      {canApplyTerms && (
        <div style={{ background:RAISED, border:`1px solid ${LINE_STRONG}`, borderRadius:8, padding:'14px 16px', marginBottom:20, display:'flex', alignItems:'center', justifyContent:'space-between', gap:16, flexWrap:'wrap' }}>
          <div>
            <div style={{ fontSize:11, letterSpacing:2, color:FAINT, marginBottom:3 }}>CONDIZIONI DEL CLIENTE</div>
            <div style={{ fontSize:11, color:MUTED }}>
              {clientTermsText}
            </div>
          </div>
          <button style={{ ...btnGoldStyle, padding:'8px 18px', fontSize:11 }} onClick={applyClientTerms}>
            Applica
          </button>
        </div>
      )}

      {(() => {
        const dev = depositDeviation(clientTerms, payments, orderTotal)
        if (!dev) return null
        return (
          <div style={{ background: ALERT_SOFT, border: `1px solid ${ALERT_LINE}`, borderRadius: 8, padding: '14px 16px', marginBottom: 20 }}>
            <div style={{ fontSize: 11, letterSpacing: 2, color: CLAY_TEXT, marginBottom: 4 }}>DIVERSO DALLE CONDIZIONI CONCORDATE</div>
            <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.6 }}>
              Con questo cliente e' concordato un acconto del {dev.expected}%, qui e' {dev.actual}% ({dev.reason}).
              Nessun problema se e' una scelta: l'avviso serve solo a non derogare per distrazione.
            </div>
          </div>
        )
      })()}

      {/* Modalita' di pagamento */}
      {orderTotal > 0 && (
        <div style={{ background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 8, padding: '14px 16px', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 11, letterSpacing: 2, color: FAINT, marginBottom: 3 }}>MODALITÀ DI PAGAMENTO</div>
              <div style={{ fontSize: 11, color: MUTED }}>{hasPaid
                ? `Incassati ${formatEuro(totalPaid)}: le rate incassate restano, si rateizzano ${formatEuro(Math.max(0, residualToPlan))}.`
                : 'Genera tutte le rate in un colpo solo, poi ritocchi importi e date.'}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {Object.entries(schemes).map(([k, label]) => (
                <button key={k} onClick={() => plan?.scheme === k ? setPlan(null) : openPlan(k)}
                  style={{ ...btnStyle(plan?.scheme === k), padding: '7px 14px', fontSize: 11 }}>{label}</button>
              ))}
            </div>
          </div>

          {plan && (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${LINE}` }}>
              {plan.scheme !== 'ordine' && (
                <div style={{ display: 'grid', gridTemplateColumns: plan.scheme === 'acconto' ? '1fr 1fr 1fr' : '1fr', gap: 10, marginBottom: 12, maxWidth: plan.scheme === 'acconto' ? 'none' : 200 }}>
                  {plan.scheme === 'acconto' && (
                    <>
                      <div>
                        <label style={s.label}>Acconto in</label>
                        <select style={inp} value={plan.depositMode} onChange={e => updatePlan({ depositMode: e.target.value })}>
                          <option value="pct">Percentuale</option>
                          <option value="eur">Euro</option>
                        </select>
                      </div>
                      <div>
                        <label style={s.label}>{plan.depositMode === 'pct' ? 'Acconto %' : 'Acconto €'}</label>
                        <input type="number" min="0" step={plan.depositMode === 'pct' ? 1 : 0.01} style={inp} value={plan.depositValue}
                          onChange={e => updatePlan({ depositValue: e.target.value })} />
                      </div>
                    </>
                  )}
                  <div>
                    <label style={s.label}>{plan.scheme === 'acconto' || plan.scheme === 'residuo' ? 'Rate per il residuo' : 'Numero rate'}</label>
                    <select style={inp} value={plan.parts} onChange={e => updatePlan({ parts: parseInt(e.target.value) })}>
                      {[1,2,3,4,5,6,8,10,12].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1.2fr', gap: 10 }}>
                  <span style={s.label}>Rata</span><span style={s.label}>Importo €</span><span style={s.label}>Scadenza</span>
                </div>
                {plan.rows.map((r, i) => {
                  const nRate = plan.rows.filter(x => x.type !== 'acconto').length
                  const k = plan.rows.slice(0, i + 1).filter(x => x.type !== 'acconto').length
                  const label = r.type === 'acconto' ? 'Acconto' : r.dueMode === 'ordine' ? 'Saldo all’ordine' : nRate > 1 ? `Rata ${k} di ${nRate}` : 'Saldo'
                  return (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1.2fr', gap: 10, alignItems: 'center' }}>
                      <div style={{ fontSize: 12, color: CREAM }}>{label}</div>
                      <div>
                        <input type="number" min="0" step="0.01" style={inp} value={r.amount}
                          onChange={e => updatePlanRow(i, { amount: e.target.value })} />
                      </div>
                      {r.dueMode === 'ordine' ? (
                        <div style={{ fontSize: 11, color: MUTED }}>
                          Alla conferma ordine{r.iso ? ` · ${isoToDisplay(r.iso)}` : ''}
                        </div>
                      ) : (
                        <DatePicker value={r.iso} onChange={v => updatePlanRow(i, { iso: v })} />
                      )}
                    </div>
                  )
                })}
              </div>

              {planError && <div style={{ fontSize: 11, color: CLAY_TEXT, marginBottom: 10 }}>{planError}</div>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={{ ...btnGoldStyle, padding: '7px 18px', fontSize: 11, opacity: planError ? 0.5 : 1 }} onClick={confirmPlan} disabled={!!planError}>
                  {(plan.scheme === 'residuo' ? payments.some(p => !p.paid) : payments.length) ? 'Sostituisci le rate' : 'Genera le rate'}
                </button>
                <button style={{ ...btnStyle(false), padding: '7px 18px', fontSize: 11 }} onClick={() => setPlan(null)}>Annulla</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Shipping cost */}
      {setShipping && (
        <div style={{ background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 8, padding: '14px 16px', marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: 2, color: MUTED, marginBottom: 2 }}>SPESE DI SPEDIZIONE</div>
            <div style={{ fontSize: 11, color: MUTED, opacity: 0.8 }}>Si sommano al totale. Lascia vuoto o 0 per spedizione gratuita.</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16, color: MUTED }}>€</span>
            <input
              type="number" min="0" step="0.01"
              style={{ ...inp, width: 120, textAlign: 'right' }}
              value={shipping}
              onChange={e => setShipping(e.target.value)}
              placeholder="0,00"
            />
          </div>
        </div>
      )}

      {/* Summary bar */}
      {orderTotal > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12, marginBottom: 20, paddingBottom: 16, borderBottom: `1px solid ${LINE}` }}>
          {[
            { label: 'Totale Ordine',  value: orderTotal,    color: CREAM },
            { label: 'Incassato',      value: totalPaid,     color: GREEN_TEXT },
            { label: 'In Sospeso',     value: totalPending,  color: CREAM  },
            { label: 'Residuo',        value: residual,      color: residual > 0 ? CLAY : MUTED },
          ].map(item => (
            <div key={item.label}>
              <div style={{ fontSize: 12.5, color: FAINT, marginBottom: 6 }}>{item.label}</div>
              <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 18, color: item.color, fontVariantNumeric: 'tabular-nums' }}>
                {formatEuro(item.value)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Progress bar */}
      {orderTotal > 0 && (
        <div style={{ height: 6, background: SURFACE_2, borderRadius: 3, marginBottom: 20, overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: `${Math.min(100, (totalPaid / orderTotal) * 100)}%`, background: GREEN, transition: 'width 0.4s' }} />
          <div style={{ width: `${Math.min(100, (totalPending / orderTotal) * 100)}%`, background: GOLD, opacity: 0.6, transition: 'width 0.4s' }} />
        </div>
      )}

      {/* Existing payments */}
      {payments.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          {[...payments].sort(byDue).map(p => {
            const tc    = TYPE_COLORS[p.type] || TYPE_COLORS.acconto
            const due     = paymentDue(order, p)
            const delay   = paymentDelay(order, p)
            // Una scadenza lontana anni dalla data dell'ordine e' un refuso:
            // va segnalata qui, dove si corregge, non solo nelle statistiche.
            const suspect = isSuspectDueDate(order, p)

            if (editingId === p.id && editP) {
              return (
                <div key={p.id} style={{ padding: '12px 0', borderBottom: `1px solid ${LINE}` }}>
                  <div style={{ fontSize: 11, letterSpacing: 2, color: MUTED, marginBottom: 10 }}>MODIFICA PAGAMENTO</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={s.label}>Tipo</label>
                      <select style={inp} value={editP.type} onChange={e => setEditP({ ...editP, type: e.target.value })}>
                        {PAYMENT_TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={s.label}>Importo €</label>
                      <input type="number" style={inp} value={editP.amount} onChange={e => setEditP({ ...editP, amount: e.target.value })} />
                    </div>
                    <div>
                      <label style={s.label}>Metodo</label>
                      <select style={inp} value={editP.method} onChange={e => setEditP({ ...editP, method: e.target.value })}>
                        {PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}
                      </select>
                    </div>
                  </div>
                  <DueFields value={editP} onChange={setEditP} />
                  <PaidDateField value={editP} onChange={setEditP} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={s.label}>Fattura n.</label>
                      <input style={inp} value={editP.invoiceNumber || ''} onChange={e => setEditP({ ...editP, invoiceNumber: e.target.value })} placeholder="Es. FPR 23/26" />
                    </div>
                    <div>
                      <label style={s.label}>Nota</label>
                      <input style={inp} value={editP.note} onChange={e => setEditP({ ...editP, note: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 11, color: MUTED }}>
                      <input type="checkbox" checked={editP.paid}
                        onChange={e => setEditP({ ...editP, paid: e.target.checked, paidDate: e.target.checked ? (editP.paidDate || displayToIso(todayDisplay())) : '' })}
                        style={{ accentColor: GREEN }} />
                      Già pagato
                    </label>
                    <button style={{ ...btnGoldStyle, padding: '7px 18px', fontSize: 11 }} onClick={saveEdit}>Salva</button>
                    <button style={{ ...btnStyle, padding: '7px 18px', fontSize: 11 }} onClick={cancelEdit}>Annulla</button>
                  </div>
                </div>
              )
            }

            if (splitting?.id === p.id) {
              const anteprima = splitAmount(p.amount, splitting.parts)
              const start = splitting.firstDate ? new Date(`${splitting.firstDate}T00:00:00`) : null
              return (
                <div key={p.id} style={{ padding: '16px', marginBottom: 10, background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 8 }}>
                  <div style={{ fontSize: 11, letterSpacing: 2, color: FAINT, marginBottom: 4 }}>RATEIZZA · {TYPE_LABELS[p.type]} € {(parseFloat(p.amount)||0).toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}</div>
                  <div style={{ fontSize: 11, color: MUTED, opacity: 0.8, marginBottom: 14 }}>
                    La rata viene sostituita da piu' tranche a date fisse. L'ordine resta segnato come dilazionato.
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
                    <div>
                      <label style={s.label}>Numero tranche</label>
                      <select style={inp} value={splitting.parts} onChange={e => setSplitting(v => ({ ...v, parts: parseInt(e.target.value) }))}>
                        {[2,3,4,5,6,8,10,12].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                    <DatePicker label="Prima scadenza" value={splitting.firstDate} onChange={v => setSplitting(s2 => ({ ...s2, firstDate: v }))}/>
                    <div>
                      <label style={s.label}>Ogni quanti giorni</label>
                      <input type="number" min="1" style={inp} value={splitting.everyDays}
                        onChange={e => setSplitting(v => ({ ...v, everyDays: e.target.value }))}/>
                    </div>
                  </div>
                  <div style={{ background: 'rgba(0,0,0,0.15)', borderRadius: 6, padding: '10px 12px', marginBottom: 12 }}>
                    {anteprima.map((amount, i) => {
                      const d = start ? new Date(start) : null
                      if (d) d.setDate(d.getDate() + i * (parseInt(splitting.everyDays) || 30))
                      return (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: MUTED, padding: '3px 0' }}>
                          <span>{i === anteprima.length - 1 ? TYPE_LABELS[p.type] || 'Saldo' : `Rata ${i+1}`}</span>
                          <span style={{ color: CREAM }}>
                            € {amount.toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}
                            <span style={{ color: MUTED, marginLeft: 10 }}>{d ? formatItalian(d) : '—'}</span>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button style={{ ...btnGoldStyle, padding: '7px 18px', fontSize: 11 }} onClick={confirmSplit} disabled={!splitting.firstDate}>Conferma</button>
                    <button style={{ ...btnStyle(false), padding: '7px 18px', fontSize: 11 }} onClick={() => setSplitting(null)}>Annulla</button>
                  </div>
                </div>
              )
            }

            return (
              <div key={p.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '10px 0', borderBottom: `1px solid ${LINE}`,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {/* Paid toggle */}
                  <div
                    onClick={() => togglePaid(p.id)}
                    style={{
                      width: 20, height: 20, borderRadius: '50%', cursor: 'pointer',
                      border: `2px solid ${p.paid ? GREEN : BORDER}`,
                      background: p.paid ? GREEN : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0, transition: 'all 0.2s',
                    }}
                  >
                    {p.paid && <span style={{ color: INK, fontSize: 11, lineHeight: 1 }}>✓</span>}
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 2, fontSize: 11, letterSpacing: 2, background: tc.bg, color: tc.color, border: `1px solid ${tc.border}` }}>
                        {TYPE_LABELS[p.type]}
                      </span>
                      <span style={{ fontSize: 11, color: MUTED }}>
                        {due.date ? formatItalian(due.date) : '—'}
                        {(p.dueMode === 'consegna' || p.dueMode === 'ordine') && (
                          <span style={{ opacity: 0.6 }}>
                            {p.dueMode === 'ordine' ? " · alla conferma ordine" : ' · alla consegna'}
                            {p.dueOffsetDays ? ` +${p.dueOffsetDays}gg` : ''}{due.estimated ? ' (stima)' : ''}
                          </span>
                        )}
                      </span>
                      {p.method && <span style={{ fontSize: 11, color: MUTED, opacity: 0.7 }}>{p.method}</span>}
                      {p.invoiceNumber && <span style={{ fontSize: 11, color: MUTED, opacity: 0.85, letterSpacing: 0.5 }}>Fatt. {p.invoiceNumber}</span>}
                      {suspect && (
                        <span style={{ padding: '2px 8px', borderRadius: 2, fontSize: 11, letterSpacing: 1, fontWeight: 700, background: ALERT_SOFT, color: CLAY_TEXT, border: `1px solid ${ALERT_LINE}` }}>
                          SCADENZA DA CONTROLLARE
                        </span>
                      )}
                      {!p.paid && delay !== null && delay > 0 && (
                        <span style={{ padding: '2px 8px', borderRadius: 2, fontSize: 11, letterSpacing: 1, fontWeight: 700, background: ALERT_SOFT, color: ALERT, border: `1px solid ${ALERT_LINE}` }}>
                          SCADUTO DA {delay}GG
                        </span>
                      )}
                    </div>
                    {p.paid && p.paidDate && (
                      <div style={{ fontSize: 11, color: delay !== null && delay > 0 ? CLAY : GREEN, marginTop: 3 }}>
                        Incassato il {p.paidDate}
                        {delay !== null && delay > 0 && ` · ${delay}gg di ritardo`}
                        {delay !== null && delay < 0 && ` · ${Math.abs(delay)}gg di anticipo`}
                      </div>
                    )}
                    {suspect && (
                      <div style={{ fontSize: 11, color: CLAY_TEXT, marginTop: 3, lineHeight: 1.5 }}>
                        La scadenza non e' coerente con la data dell'ordine ({order?.date || '—'}): controlla l'anno.
                        Finche' resta cosi' questa rata non conta nel rating del cliente.
                      </div>
                    )}
                    {p.note && <div style={{ fontSize: 11, color: MUTED, marginTop: 3 }}>{p.note}</div>}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 15, color: p.paid ? GREEN : CREAM }}>
                    {formatEuro(Number(p.amount) || 0)}
                  </span>
                  {!p.paid && (parseFloat(p.amount) || 0) > 0 && (
                    <button onClick={() => openSplit(p)}
                      style={{ background: 'none', border: `1px solid ${BORDER}`, borderRadius: 3, color: MUTED, cursor: 'pointer', fontSize: 11, letterSpacing: 1, padding: '3px 8px' }}
                      title="Dividi questa rata in piu' tranche">
                      RATEIZZA
                    </button>
                  )}
                  <button onClick={() => startEdit(p)}
                    style={{ background: 'none', border: 'none', color: MUTED, cursor: 'pointer', fontSize: 12, opacity: 0.7, padding: '0 4px' }}
                    title="Modifica pagamento">
                    ✎
                  </button>
                  <button onClick={() => removePayment(p.id)}
                    style={{ background: 'none', border: 'none', color: CLAY_TEXT, cursor: 'pointer', fontSize: 14, opacity: 0.6, padding: '0 4px' }}>
                    ×
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add payment form */}
      <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 18 }}>
        <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT, marginBottom: 14 }}>AGGIUNGI PAGAMENTO</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 10 }}>
          <div>
            <label style={s.label}>Tipo</label>
            <select style={inp} value={newP.type} onChange={e => handleTypeChange(e.target.value)}>
              {PAYMENT_TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
            </select>
          </div>
          <div>
            <label style={s.label}>Importo €</label>
            <input type="number" style={inp} value={newP.amount} onChange={e => setNewP({ ...newP, amount: e.target.value })} placeholder="0.00" />
          </div>
          <div>
            <label style={s.label}>Metodo</label>
            <select style={inp} value={newP.method} onChange={e => setNewP({ ...newP, method: e.target.value })}>
              {PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}
            </select>
          </div>
        </div>
        <DueFields value={newP} onChange={setNewP} />
        <PaidDateField value={newP} onChange={setNewP} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10, marginBottom: 10 }}>
          <div>
            <label style={s.label}>Fattura n.</label>
            <input style={inp} value={newP.invoiceNumber} onChange={e => setNewP({ ...newP, invoiceNumber: e.target.value })} placeholder="Es. FPR 23/26" />
          </div>
          <div>
            <label style={s.label}>Nota</label>
            <input style={inp} value={newP.note} onChange={e => setNewP({ ...newP, note: e.target.value })} placeholder="Es. Acconto 50%" />
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 11, color: MUTED }}>
            <input type="checkbox" checked={newP.paid}
              onChange={e => setNewP({ ...newP, paid: e.target.checked, paidDate: e.target.checked ? (newP.paidDate || displayToIso(todayDisplay())) : '' })}
              style={{ accentColor: GREEN }} />
            Già pagato
          </label>
          <button style={{ ...btnGoldStyle, padding: '7px 18px', fontSize: 11 }} onClick={addPayment}>
            + Aggiungi
          </button>
        </div>
      </div>
    </div>
  )
}
