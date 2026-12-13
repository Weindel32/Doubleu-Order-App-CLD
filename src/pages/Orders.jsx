import { useState, useEffect } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import { MUTED, CREAM, INK, CLAY_TEXT, RAISED, ALERT, SURFACE, SURFACE_2, STEEL, LINE, LINE_SOFT, ROW_HOVER, LINE_STRONG, BRASS, SUCCESS, SIDEBAR_ACTIVE, SIDEBAR_HOVER, statusLabel, FAINT, SANS, SERIF, NUMS } from '../tokens.js'
import { s, badgeStyle, btnStyle, chipStyle } from '../tokens.js'
import RowMenu from '../components/RowMenu.jsx'
import useAnchor from '../components/useAnchor.js'
import { orderTotal, paymentSummary, daysUntilDelivery, needsAlert, applyDeliveryUpdate, formatEuro } from '../utils/helpers.js'
import { buildProductionPdf, productionPdfName } from '../utils/pdfProduction.js'
import { buildClientPdf, clientPdfName } from '../utils/pdfClient.js'
import { buildDeliveryPdf, deliveryPdfName } from '../utils/pdfDelivery.js'
import { buildRecapPdf, recapPdfName } from '../utils/pdfRecap.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import BollaModal                from '../components/BollaModal.jsx'
import { IssueModal } from '../components/ClientIssues.jsx'
import OrderFormModal            from '../components/OrderFormModal.jsx'
import { fetchOrderForms, pendingFormWarning, formStage } from '../lib/orderForms.js'
import { productionPlan, shortDay } from '../lib/production.js'
import { askConfirm, askText, showAlert } from '../components/ConfirmDialog.jsx'
import DatePicker, { toItalianDate, fromItalianDate } from '../components/DatePicker.jsx'
import { paymentDue, paymentDelay, overdueSummary, formatItalian, orderInvoices } from '../utils/payments.js'
import { exportSizesCSV, exportAllOrdersCSV } from '../utils/exportCSV.js'
import { quickUpdateStatus, quickTogglePayment } from '../lib/dataService.js'
import { STATUS_COLORS, ORDER_STATUSES } from '../tokens.js'

const todayItalian = () => {
  const t = new Date()
  return `${String(t.getDate()).padStart(2,'0')}/${String(t.getMonth()+1).padStart(2,'0')}/${t.getFullYear()}`
}

const todayISO = () => {
  const t = new Date()
  return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`
}

// Stati che richiedono le date reali (spedizione + consegna). Le date NON
// vengono piu' scritte in automatico con "oggi": l'aggiornamento avviene
// spesso a posteriori, quindi si chiedono sempre con oggi come default.
const DATE_STATUSES = ['CONSEGNATO', 'CONSEGNA PARZIALE']

function StatusSelector({ order, onStatusChange }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState(null)   // { status, cancelFields }
  const [shipISO, setShipISO] = useState('')
  const [delivISO, setDelivISO] = useState('')

  const applyStatus = async (newStatus, cancelFields, dateFields) => {
    setSaving(true)
    const extraFields = { ...dateFields, ...cancelFields }
    const ok = await quickUpdateStatus(order.id, newStatus, extraFields)
    if (ok) onStatusChange(order.id, newStatus, dateFields, cancelFields)
    setSaving(false); setOpen(false); setPending(null)
  }

  const handleSelect = async (newStatus) => {
    if (newStatus === order.status && !DATE_STATUSES.includes(newStatus)) { setOpen(false); return }
    const formPending = await pendingFormWarning(order.id, newStatus, order.status)
    if (formPending) { setOpen(false); if (!(await askConfirm(formPending))) return }
    let cancelFields = {}
    if (newStatus === 'ANNULLATO') {
      setOpen(false)
      const reason = await askText({ title: 'Annullare l\'ordine?', body: ['Motivo dell\'annullamento (promemoria interno, facoltativo).'], value: order.cancelReason || '', placeholder: 'Es. budget del circolo rinviato', confirmLabel: 'Annulla ordine', cancelLabel: 'Indietro', tone: 'danger' })
      if (reason === null) return
      cancelFields = { cancel_reason: reason.trim() || null, cancel_date: order.cancelDate || todayItalian() }
    } else if (order.status === 'ANNULLATO') {
      cancelFields = { cancel_reason: null, cancel_date: null }
    }
    if (DATE_STATUSES.includes(newStatus)) {
      setShipISO(fromItalianDate(order.shippedDate) || todayISO())
      setDelivISO(fromItalianDate(order.actualDeliveryDate) || todayISO())
      setPending({ status: newStatus, cancelFields })
      setOpen(false)
      return
    }
    await applyStatus(newStatus, cancelFields, null)
  }

  const confirmDates = () => {
    if (!pending) return
    applyStatus(pending.status, pending.cancelFields, {
      shipped_date: toItalianDate(shipISO) || null,
      actual_delivery_date: toItalianDate(delivISO) || null,
    })
  }

  const shipAfterDelivery = shipISO && delivISO && shipISO > delivISO
  const [anchorRef, pos] = useAnchor(open || !!pending, { height: pending ? 300 : 260 })
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!anchorRef.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  return (
    <div ref={anchorRef} style={{ position:'relative' }}>
      <button onClick={() => !saving && setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        title={order.status==='ANNULLATO'&&order.cancelReason?`Motivo: ${order.cancelReason}`:'Cambia stato'}
        style={{ ...badgeStyle(order.status), backgroundColor:'transparent', cursor: saving?'wait':'pointer' }}>{saving?'...':statusLabel(order.status)} {!saving&&<span style={{ color:FAINT, marginLeft:6, fontSize:10 }}>▾</span>}</button>
      {open && pos && (
        <div role="menu" style={{ ...pos, zIndex:500, background:RAISED, border:`1px solid ${LINE_STRONG}`, borderRadius:12, padding:6, minWidth:190, boxShadow:'0 12px 32px rgba(0,0,0,0.45)' }}>
          {ORDER_STATUSES.map(st => {
            const sc = STATUS_COLORS[st] || STATUS_COLORS['PREVENTIVO']
            const cur = order.status===st
            return <button key={st} role="menuitem" onClick={()=>handleSelect(st)} style={{ display:'flex', alignItems:'center', width:'100%', textAlign:'left', padding:'9px 12px', borderRadius:8, border:0, fontFamily:SANS, fontSize:13, fontWeight:500, color:CREAM, background:cur?SIDEBAR_ACTIVE:'transparent', transition:'background 0.15s' }}
              onMouseEnter={e=>e.currentTarget.style.background=cur?SIDEBAR_ACTIVE:SIDEBAR_HOVER}
              onMouseLeave={e=>e.currentTarget.style.background=cur?SIDEBAR_ACTIVE:'transparent'}>
              <span style={{ display:'inline-block', width:6, height:6, borderRadius:'50%', background:sc.dot, marginRight:10 }}/>{statusLabel(st)}
            </button>
          })}
        </div>
      )}
      {pending && pos && (
        <div style={{ ...pos, zIndex:520, background:RAISED, border:`1px solid ${LINE_STRONG}`, borderRadius:12, padding:16, width:260, boxShadow:'0 12px 32px rgba(0,0,0,0.45)' }}>
          <div style={{ fontSize:11, letterSpacing:'0.12em', color:FAINT, textTransform:'uppercase', marginBottom:12 }}>{statusLabel(pending.status)} · date reali</div>
          <div style={{ marginBottom:12 }}>
            <DatePicker label="Data spedizione" value={shipISO} onChange={setShipISO}/>
          </div>
          <div style={{ marginBottom:12 }}>
            <DatePicker label="Data consegna" value={delivISO} onChange={setDelivISO}/>
          </div>
          {shipAfterDelivery && (
            <div style={{ fontSize:11, color:CLAY_TEXT, lineHeight:1.5, marginBottom:10 }}>
              La spedizione e' successiva alla consegna. Controlla le date.
            </div>
          )}
          <div style={{ display:'flex', gap:8 }}>
            <button onClick={confirmDates} disabled={saving} style={{ ...btnStyle(true), flex:1, opacity:saving?0.5:1 }}>{saving?'...':'Conferma'}</button>
            <button onClick={()=>setPending(null)} disabled={saving} style={{ ...btnStyle(false), flex:1 }}>Annulla</button>
          </div>
        </div>
      )}
    </div>
  )
}

// Colonna Incassato: cella compatta (barra, «€ X di € Y», prossima rata).
// Clic sulla cella, o «Segna incasso…» nel menu ⋯, apre il pannello delle
// rate. La logica di incasso è quella di sempre: segnare un incasso chiede
// data reale e fattura emessa per quel pagamento (è il momento in cui la
// fattura esiste davvero, dopo ce se ne dimentica); togliere la spunta
// resta un clic secco.
function PaymentCell({ order, onPaymentToggle, open, onOpen, onClose }) {
  const { paid, pending, total } = paymentSummary(order)
  const [saving, setSaving] = useState(null)
  const [asking, setAsking] = useState(null)   // { payment, paidISO, invoice }
  const save = async (payment, nowPaid, paidDate, invoice) => {
    setSaving(payment.id)
    const ok = await quickTogglePayment(payment.id, nowPaid, paidDate, invoice)
    if (ok) onPaymentToggle(order.id, payment.id, nowPaid, paidDate, invoice)
    setSaving(null); setAsking(null)
  }
  const toggle = (payment) => {
    if (payment.paid) { save(payment, false, null, ''); return }
    setAsking({ payment, paidISO: todayISO(), invoice: payment.invoiceNumber || '' })
  }
  const [anchorRef, pos] = useAnchor(open, { height: 360, align: 'right' })
  useEffect(() => {
    if (!open) { setAsking(null); return }
    const close = (e) => { if (!anchorRef.current?.contains(e.target)) onClose() }
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  if (total === 0) return <span style={{ color:FAINT, fontSize:13 }}>—</span>
  const next = (order.payments || [])
    .filter(p => !p.paid)
    .map(p => ({ p, due: paymentDue(order, p).date }))
    .sort((a, b) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity))[0]
  const line = { fontSize:12, fontVariantNumeric:NUMS, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', lineHeight:'17px' }
  return (
    <div ref={anchorRef}>
      <button onClick={() => open ? onClose() : onOpen()} aria-haspopup="dialog" aria-expanded={open} title="Rate e incassi"
        style={{ display:'block', width:'100%', padding:0, background:'none', border:0, textAlign:'left', fontFamily:SANS }}>
        <div style={{ height:4, borderRadius:2, background:RAISED, overflow:'hidden', display:'flex' }}>
          <div style={{ width:`${Math.min(100,(paid/total)*100)}%`, background:BRASS }}/>
          <div style={{ width:`${Math.min(100,(pending/total)*100)}%`, background:STEEL }}/>
        </div>
        <div style={{ ...line, color:MUTED, marginTop:7 }}>{formatEuro(paid, 0)} di {formatEuro(total, 0)}</div>
        <div style={{ ...line, color:FAINT, marginTop:3 }}>
          {next ? `Prossima: ${formatEuro(next.p.amount, 0)}${next.due ? ' · ' + formatItalian(next.due).slice(0, 5) : ''}` : ' '}
        </div>
      </button>
      {open && pos && (
        <div role="dialog" aria-label={`Rate ${order.id}`} style={{ ...pos, zIndex:520, background:RAISED, border:`1px solid ${LINE_STRONG}`, borderRadius:12, padding:16, width:280, boxSizing:'border-box', boxShadow:'0 12px 32px rgba(0,0,0,0.45)', textAlign:'left', cursor:'default' }}>
          <div style={{ fontSize:11, letterSpacing:'0.12em', color:FAINT, textTransform:'uppercase', marginBottom:12 }}>Rate · {formatEuro(paid, 0)} di {formatEuro(total, 0)}</div>
          {[...order.payments].sort((a, b) => {
            const when = p => paymentDue(order, p).date?.getTime() ?? 0
            return when(a) - when(b)
          }).map(p => {
            const delay = paymentDelay(order, p)
            const late  = !p.paid && delay !== null && delay > 0
            const due   = paymentDue(order, p).date
            return (
            <div key={p.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'6px 0' }}>
              <button onClick={()=>saving!==p.id&&toggle(p)} aria-label={p.paid?`Togli incasso ${p.type}`:`Segna incassato ${p.type}`} title={p.paid?'Incassato · clic per togliere':'Segna come incassato'}
                style={{ width:16, height:16, padding:0, borderRadius:'50%', flexShrink:0, border:`1.5px solid ${p.paid?SUCCESS:late?ALERT:BRASS}`, background:p.paid?SUCCESS:'transparent', display:'flex', alignItems:'center', justifyContent:'center', transition:'all 0.2s', opacity:saving===p.id?0.5:1 }}>
                {p.paid&&<span style={{ color:INK, fontSize:10, lineHeight:1 }}>✓</span>}
              </button>
              <span style={{ flex:1, fontSize:13, color:p.paid?SUCCESS:late?ALERT:CREAM, fontVariantNumeric:NUMS }}>{formatEuro(p.amount, 0)} {p.type}</span>
              <span style={{ fontSize:12, color:late?ALERT:FAINT, fontVariantNumeric:NUMS, whiteSpace:'nowrap' }}>
                {late ? `+${delay} gg` : p.paid ? (p.paidDate || '') : due ? formatItalian(due) : ''}
              </span>
            </div>
          )})}
          {asking && (
            <div style={{ borderTop:`1px solid ${LINE_SOFT}`, marginTop:10, paddingTop:14 }}>
              <div style={{ fontSize:11, letterSpacing:'0.12em', color:FAINT, textTransform:'uppercase', marginBottom:12 }}>
                Incasso {asking.payment.type} · € {(parseFloat(asking.payment.amount)||0).toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}
              </div>
              <div style={{ marginBottom:12 }}>
                <DatePicker label="Incassato il" value={asking.paidISO} onChange={v=>setAsking(a=>({ ...a, paidISO:v }))}/>
              </div>
              <div style={{ marginBottom:12 }}>
                <label style={s.label}>Fattura n. (facoltativo)</label>
                <input style={s.input} value={asking.invoice} autoFocus placeholder="Es. FPR 23/26"
                  onChange={e=>setAsking(a=>({ ...a, invoice:e.target.value }))}
                  onKeyDown={e=>{ if (e.key==='Enter' && asking.paidISO) save(asking.payment, true, toItalianDate(asking.paidISO), asking.invoice) }}/>
              </div>
              <div style={{ display:'flex', gap:8 }}>
                <button onClick={()=>save(asking.payment, true, toItalianDate(asking.paidISO), asking.invoice)} disabled={!asking.paidISO || saving} style={{ ...btnStyle(true), flex:1, opacity:(!asking.paidISO||saving)?0.5:1 }}>{saving?'...':'Conferma'}</button>
                <button onClick={()=>setAsking(null)} disabled={!!saving} style={{ ...btnStyle(false), flex:1 }}>Annulla</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Taglie dal cliente: lo stato del modulo si legge dal bottone stesso
// (vedi formStage); pieno quando tocca a noi: taglie da applicare o
// richiesta del cliente.
const STAGE_COLOR = { muted: FAINT, gold: BRASS, green: SUCCESS, blue: STEEL, clay: ALERT }
// Nell'elenco compare solo quando dice qualcosa: modulo in corso o da
// gestire. Senza modulo o con taglie gia' applicate si passa dal menu «⋯».
const FORM_BADGE_HIDDEN = ['none', 'applied']
function FormButton({ form, onClick }) {
  const stage = formStage(form)
  if (FORM_BADGE_HIDDEN.includes(stage.key)) return null
  const c = STAGE_COLOR[stage.tone]
  return (
    <button title={stage.text} onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 7, maxWidth: '100%', marginTop: 3, padding: 0, background: 'none', border: 0,
      fontFamily: SANS, fontSize: 12, lineHeight: '17px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      color: stage.strong ? CREAM : FAINT, fontWeight: stage.strong ? 600 : 400, cursor: 'pointer',
    }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: c, flexShrink: 0 }}/>{stage.badge}</button>
  )
}

// «Altri ▾» nel segmento: stati meno frequenti (Consegna parziale, Annullati)
function OtherFilters({ options, active, onPick, style }) {
  const [open, setOpen] = useState(false)
  const [anchorRef, pos] = useAnchor(open, { height: 120 })
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!anchorRef.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={anchorRef}>
      <button role="tab" aria-selected={!!active} aria-haspopup="menu" aria-expanded={open} style={style} onClick={() => setOpen(!open)}>
        {active ? active[1] : 'Altri'} <span style={{ color: FAINT, fontSize: 10 }}>▾</span>
      </button>
      {open && pos && (
        <div role="menu" style={{ ...pos, zIndex: 500, background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 12, padding: 6, minWidth: 190, boxShadow: '0 12px 32px rgba(0,0,0,0.45)' }}>
          {options.map(([v, label]) => (
            <button key={v} role="menuitem" onClick={() => { setOpen(false); onPick(v) }} style={{
              display: 'block', width: '100%', textAlign: 'left', padding: '9px 12px', borderRadius: 8, border: 0, fontFamily: SANS, fontSize: 13,
              color: CREAM, background: active?.[0] === v ? SIDEBAR_ACTIVE : 'transparent',
            }}
              onMouseEnter={e => { if (active?.[0] !== v) e.currentTarget.style.background = SIDEBAR_HOVER }}
              onMouseLeave={e => { e.currentTarget.style.background = active?.[0] === v ? SIDEBAR_ACTIVE : 'transparent' }}>{label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Orders({ orders, setView, setEditOrder, onReorder, onDelete, onOrdersChange, initialFilter = 'Tutti' }) {
  const [filter, setFilter]   = useState(initialFilter)
  const [search, setSearch]   = useState('')
  const [sortBy, setSortBy]   = useState('date')
  const [sortDir, setSortDir] = useState('desc')
  const [bollaOrder, setBollaOrder] = useState(null)
  const [issueOrder, setIssueOrder] = useState(null)
  const [formOrderId, setFormOrderId] = useState(null)
  const [payOpenId, setPayOpenId] = useState(null)   // ordine con il pannello rate aperto
  // Modulo taglie piu' recente per ordine (il cliente lo compila da fuori:
  // si ricarica a ogni apertura per vedere l'ultimo stato).
  const [formsByOrder, setFormsByOrder] = useState({})
  const loadForms = async () => {
    const rows = await fetchOrderForms()
    if (!rows) return
    const map = {}
    for (const f of rows) if (!map[f.order_id]) map[f.order_id] = f
    setFormsByOrder(map)
  }
  useEffect(() => { loadForms() }, [])
  const openForm = async (orderId) => { await loadForms(); setFormOrderId(orderId) }
  const formOrder = formOrderId ? orders.find(o => o.id === formOrderId) : null
  const filters = ['Tutti','Confermato','In Produzione','Consegna Parziale','Consegnato','Annullato','Da Incassare']

  const handleSort = (col) => {
    if (sortBy === col) setSortDir(d => d==='asc'?'desc':'asc')
    else { setSortBy(col); setSortDir('desc') }
  }

  const sortIcon = (col) => sortBy===col ? (sortDir==='asc'?'↑':'↓') : '↕'

  const parseDate = (s) => { if (!s) return 0; const [d,m,y] = s.split('/'); return new Date(+y, +m-1, +d).getTime() }

  const filtered = orders
    .filter(o => {
      if (o.status === 'PREVENTIVO') return false
      let matchFilter
      if (filter === 'Tutti') matchFilter = true
      else if (filter === 'Da Incassare') {
        const ps = paymentSummary(o)
        matchFilter = ps.pending > 0 || ps.residual > 0
      } else matchFilter = o.status === filter.toUpperCase()
      const matchSearch = !search || o.client.toLowerCase().includes(search.toLowerCase()) || o.id.toLowerCase().includes(search.toLowerCase())
      return matchFilter && matchSearch
    })
    .sort((a, b) => {
      // Nel filtro crediti la domanda e' "chi mi deve soldi da piu' tempo":
      // il ritardo batte qualsiasi altro ordinamento.
      if (filter === 'Da Incassare' && sortBy === 'date') {
        const d = overdueSummary(b).days - overdueSummary(a).days
        if (d !== 0) return d
      }
      let av, bv
      if (sortBy==='client')        { av=a.client||''; bv=b.client||'' }
      else if (sortBy==='date')     { av=parseDate(a.date); bv=parseDate(b.date) }
      else if (sortBy==='delivery') { av=parseDate(a.deliveryDate); bv=parseDate(b.deliveryDate) }
      else if (sortBy==='total')    { av=orderTotal(a); bv=orderTotal(b) }
      else                          { av=parseDate(a.date); bv=parseDate(b.date) }
      if (av<bv) return sortDir==='asc'?-1:1
      if (av>bv) return sortDir==='asc'?1:-1
      return 0
    })


  const handlePaymentToggle  = (orderId, paymentId, newPaid, paidDate=null, invoice='') => onOrdersChange(orders.map(o=>o.id!==orderId?o:{...o,payments:o.payments.map(p=>p.id===paymentId?{...p,paid:newPaid,paidDate:newPaid?paidDate:null,invoiceNumber:(newPaid&&invoice.trim())?invoice.trim():p.invoiceNumber}:p)}))
  const handleStatusChange   = (orderId, newStatus, dateFields, cancelFields={}) => onOrdersChange(orders.map(o=>o.id===orderId?{...o,status:newStatus,...(dateFields?{shippedDate:dateFields.shipped_date||null,actualDeliveryDate:dateFields.actual_delivery_date||null}:{}),...('cancel_reason' in cancelFields?{cancelReason:cancelFields.cancel_reason||'',cancelDate:cancelFields.cancel_date||null}:{})}:o))

  const th = { ...s.th, padding:'16px 10px', borderBottom:'none', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }
  const thSort = (col) => ({ cursor:'pointer', userSelect:'none', color: sortBy===col ? CREAM : FAINT })
  const td = { padding:'18px 10px', verticalAlign:'middle', fontVariantNumeric:NUMS, overflow:'hidden' }
  // Ogni cella al massimo due righe: le righe della tabella restano della stessa altezza
  const meta = { fontSize:12, lineHeight:'17px', marginTop:3, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }

  // Filtri a segmento (DESIGN §5). I valori del filtro restano quelli di
  // oggi (li usa anche la Dashboard): cambia solo l'etichetta mostrata.
  const MAIN_FILTERS = [['Tutti','Tutti'],['Confermato','Confermati'],['In Produzione','In produzione'],['Consegnato','Consegnati'],['Da Incassare','Da incassare']]
  const OTHER_FILTERS = [['Consegna Parziale','Consegna parziale'],['Annullato','Annullati']]
  const archived = orders.filter(o => o.status !== 'PREVENTIVO').length
  const otherActive = OTHER_FILTERS.find(([v]) => v === filter)
  const segStyle = (active) => ({ height:32, padding:'0 14px', borderRadius:7, border:0, fontFamily:SANS, fontSize:13, fontWeight:500, background:active?RAISED:'transparent', color:active?CREAM:MUTED, whiteSpace:'nowrap' })

  const deliveryLabel = (days) => days<0 ? `in ritardo di ${Math.abs(days)} gg` : days===0 ? 'oggi' : days===1 ? 'domani' : `tra ${days} giorni`

  return (<>
    <div>
      <PageHeader label={`${archived} ordini in archivio`} title="Ordini"
        actions={<button style={btnStyle(false)} onClick={()=>exportAllOrdersCSV(orders)}>Esporta CSV</button>}/>

      <div style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'center',justifyContent:'space-between',marginBottom:20}}>
        <div role="tablist" aria-label="Stato ordine" style={{display:'flex',flexWrap:'wrap',gap:4,padding:4,borderRadius:10,background:SURFACE,border:`1px solid ${LINE}`}}>
          {MAIN_FILTERS.map(([v,label])=>(
            <button key={v} role="tab" aria-selected={filter===v} style={segStyle(filter===v)} onClick={()=>setFilter(v)}>
              {label}{v==='Tutti'&&<span style={{color:FAINT,fontVariantNumeric:NUMS}}> {archived}</span>}
            </button>
          ))}
          <OtherFilters options={OTHER_FILTERS} active={otherActive} onPick={setFilter} style={segStyle(!!otherActive)}/>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:14,flex:'1 1 260px',minWidth:0,justifyContent:'flex-end'}}>
          <span style={{fontSize:12.5,color:FAINT,whiteSpace:'nowrap',fontVariantNumeric:NUMS}}>{filtered.length} risultati</span>
          <label className="du-field" style={{flex:'0 1 300px',minWidth:160,display:'flex',alignItems:'center',gap:10,height:40,padding:'0 14px',boxSizing:'border-box',borderRadius:10,background:SURFACE_2,border:`1px solid ${LINE}`,color:FAINT}}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{flexShrink:0}}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
            <input className="du-bare" aria-label="Cerca ordini" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cerca per cliente o codice..."
              style={{flex:1,minWidth:0,background:'none',border:0,outline:0,color:CREAM,font:'inherit',fontSize:13,padding:0}}/>
          </label>
        </div>
      </div>

      {filtered.length===0 ? (
        <div style={{textAlign:'center',padding:'60px 0',color:MUTED}}>
          <div style={{fontFamily:SERIF,fontSize:24,marginBottom:8,color:CREAM}}>Nessun ordine trovato</div>
        </div>
      ) : (
        <div style={{overflowX:'auto',border:`1px solid ${LINE}`,borderRadius:14,background:SURFACE}}>
        {/* Colonne fisse tranne Cliente, che non scende sotto i 170px: la tabella
            entra tutta nel contenitore da circa 1230px di finestra in su (1280 e
            1440 compresi); sotto scorre in orizzontale invece di schiacciare i nomi. */}
        <table style={{...s.table,tableLayout:'fixed',minWidth:868}}>
          <colgroup>
            <col/>
            <col style={{width:178}}/>
            <col style={{width:118}}/>
            <col style={{width:128}}/>
            <col style={{width:210}}/>
            <col style={{width:64}}/>
          </colgroup>
          <thead>
            <tr>
              <th style={{...th,padding:'16px 10px 16px 20px'}}>
                <span style={thSort('client')} onClick={()=>handleSort('client')}>Cliente {sortIcon('client')}</span>
                <span style={{color:FAINT}}> · </span>
                <span style={thSort('date')} onClick={()=>handleSort('date')}>Data {sortIcon('date')}</span>
              </th>
              <th style={th}>Stato</th>
              <th style={{...th,whiteSpace:'nowrap'}}><span style={thSort('delivery')} onClick={()=>handleSort('delivery')}>Consegna {sortIcon('delivery')}</span></th>
              <th style={{...th,textAlign:'right',whiteSpace:'nowrap'}}><span style={thSort('total')} onClick={()=>handleSort('total')}>Totale {sortIcon('total')}</span></th>
              <th style={th}>Incassato</th>
              <th style={{...th,padding:'16px 20px 16px 10px'}}><span style={{position:'absolute',left:-9999}}>Azioni</span></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(o=>{
              const {total:tot} = paymentSummary(o)
              const days  = daysUntilDelivery(o)
              const alert = needsAlert(o)
              const late  = alert||(days!==null&&days<=7&&o.status!=='CONSEGNATO')
              const invoices = orderInvoices(o)
              return (
                <tr key={o.id} onClick={()=>{setEditOrder(o);setView('new')}} style={{borderTop:`1px solid ${LINE_SOFT}`,background:'transparent',cursor:'pointer'}}
                  onMouseEnter={e=>e.currentTarget.style.background=ROW_HOVER}
                  onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                  <td style={{...td,padding:'18px 10px 18px 20px'}}>
                    <div style={{fontSize:15,fontWeight:500,color:CREAM,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}} title={o.client}>
                      {alert&&<span style={{color:ALERT,marginRight:6}} aria-label="Da controllare" title="Consegna vicina o superata">⚠</span>}
                      {o.client}
                    </div>
                    <div style={{...meta,fontSize:12.5,color:FAINT}} title={invoices.length?`Fatt. ${invoices.join(' · ')}`:undefined}>
                      {o.id} · {o.date||'—'}{invoices.length>0&&` · Fatt. ${invoices.join(' · ')}`}
                    </div>
                  </td>
                  <td style={td} onClick={e=>e.stopPropagation()}>
                    <StatusSelector order={o} onStatusChange={handleStatusChange}/>
                    {/* Seconda riga: motivo dell'annullamento, altrimenti lo stato del modulo taglie */}
                    {o.status==='ANNULLATO'&&o.cancelReason
                      ? <div style={{...meta,color:FAINT}} title={o.cancelReason}>{o.cancelReason}</div>
                      : <FormButton form={formsByOrder[o.id]} onClick={()=>openForm(o.id)}/>}
                  </td>
                  <td style={{...td,whiteSpace:'nowrap'}}>
                    {o.deliveryDate
                      ? <div style={{fontSize:13.5,lineHeight:'20px',color:late?ALERT:CREAM}}>{o.deliveryDate}</div>
                      : <div style={{fontSize:13.5,lineHeight:'20px',color:MUTED}}>Da fissare</div>}
                    {(() => {
                      // Una sola riga sotto la data: consegna reale, spedizione, oppure
                      // giorni mancanti/ritardo con l'eventuale «Pronto» stimato.
                      if (o.actualDeliveryDate) return <div style={{...meta,color:SUCCESS}}>✓ Consegnato {o.actualDeliveryDate}</div>
                      if (o.shippedDate) return <div style={{...meta,color:FAINT}}>Sped. {o.shippedDate}</div>
                      const parts = []
                      if (Number.isFinite(days)&&o.status!=='CONSEGNATO'&&o.status!=='ANNULLATO') parts.push(deliveryLabel(days))
                      // Pronto stimato dalla ricezione delle taglie (+ giorni lavorativi), finché l'ordine è in lavorazione.
                      // Uguale alla consegna prevista non aggiunge nulla: si mostra solo quando ne differisce.
                      const plan = (o.status!=='CONSEGNATO'&&o.status!=='ANNULLATO') ? productionPlan(o, formsByOrder[o.id]?.submitted_at) : {}
                      const ready = plan.ready && plan.delay !== 0
                      if (!parts.length && !ready) return null
                      return <div style={{...meta,color:FAINT}} title={ready?(plan.receipt?`Taglie ricevute ${shortDay(plan.receipt)}`:'Inizio a mano'):undefined}>
                        {parts.join('')}{parts.length&&ready?' · ':''}{ready&&<span style={{color:plan.delay>0?ALERT:FAINT}}>Pronto {shortDay(plan.ready)}</span>}
                      </div>
                    })()}
                  </td>
                  <td style={{...td,textAlign:'right',fontFamily:SERIF,fontSize:20,color:CREAM,whiteSpace:'nowrap',overflow:'visible'}}>
                    {formatEuro(tot)}
                  </td>
                  <td style={{...td,cursor:'pointer'}} onClick={e=>e.stopPropagation()}>
                    <PaymentCell order={o} onPaymentToggle={handlePaymentToggle} open={payOpenId===o.id} onOpen={()=>setPayOpenId(o.id)} onClose={()=>setPayOpenId(null)}/>
                  </td>
                  <td style={{...td,padding:'18px 20px 18px 10px',textAlign:'right'}} onClick={e=>e.stopPropagation()}>
                    <div style={{display:'flex',justifyContent:'flex-end'}}>
                      <RowMenu label="Azioni ordine" items={[
                        { section: 'Documenti' },
                        { label: 'Scheda produzione', onClick: () => buildProductionPdf(o).then(b => shareOrDownload(b, productionPdfName(o))).catch(e => { console.error('Scheda produzione:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { label: 'PDF cliente', onClick: () => buildClientPdf(o).then(b => shareOrDownload(b, clientPdfName(o))).catch(e => { console.error('PDF cliente:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { label: 'Riepilogo taglie (senza prezzi)', onClick: () => buildRecapPdf(o, formsByOrder[o.id]?.submitted_at).then(b => shareOrDownload(b, recapPdfName(o))).catch(e => { console.error('Riepilogo taglie:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { label: 'Bolla di consegna', onClick: () => o.status === 'CONSEGNA PARZIALE' ? setBollaOrder(o) : buildDeliveryPdf(o).then(b => shareOrDownload(b, deliveryPdfName(o))).catch(e => { console.error('Bolla:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { section: 'Azioni' },
                        { label: 'Segna incasso…', onClick: () => setPayOpenId(o.id) },
                        { label: formsByOrder[o.id] ? 'Modulo taglie' : 'Invia modulo taglie', onClick: () => openForm(o.id) },
                        { label: '↻ Riordina', onClick: () => onReorder(o) },
                        { label: 'Segnala criticità…', onClick: () => setIssueOrder(o), disabled: !o.clientId, title: o.clientId ? undefined : 'Ordine non collegato a un cliente' },
                        { section: ' ' },
                        { label: 'Elimina ordine', danger: true, onClick: () => onDelete(o.id) },
                      ]}/>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      )}
    </div>
    {issueOrder && <IssueModal clientId={issueOrder.clientId} clientName={issueOrder.client}
      orders={[issueOrder]} initial={{ order_id: issueOrder.id }} onClose={() => setIssueOrder(null)}/>}
    {bollaOrder && <BollaModal order={bollaOrder} onClose={() => setBollaOrder(null)} onOrderUpdate={next => onOrdersChange(orders.map(o => applyDeliveryUpdate(o, next)))} />}
    {formOrder && <OrderFormModal order={formOrder} form={formsByOrder[formOrder.id]} onClose={() => setFormOrderId(null)}
      onFormChange={f => setFormsByOrder(m => ({ ...m, [f.order_id]: f.status === 'revocato' ? undefined : f }))}
      onOrderUpdated={next => onOrdersChange(orders.map(o => o.id === next.id ? next : o))}/>}
  </>)
}
