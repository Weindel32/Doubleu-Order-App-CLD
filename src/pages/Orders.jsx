import { useState, useEffect, useRef } from 'react'
import { GOLD, MUTED, CREAM, CLAY, NAVY, GREEN, CLAY_TEXT, GREEN_TEXT, RAISED, ALERT, SURFACE_2, STEEL, LINE, ROW_HOVER, LINE_STRONG, ALERT_SOFT, INK, statusLabel, FAINT, SANS } from '../tokens.js'
import { s, badgeStyle, btnStyle, btnGoldStyle } from '../tokens.js'
import { orderTotal, paymentSummary, daysUntilDelivery, needsAlert, applyDeliveryUpdate } from '../utils/helpers.js'
import { buildProductionPdf, productionPdfName } from '../utils/pdfProduction.js'
import { buildClientPdf, clientPdfName } from '../utils/pdfClient.js'
import { buildDeliveryPdf, deliveryPdfName } from '../utils/pdfDelivery.js'
import { buildRecapPdf, recapPdfName } from '../utils/pdfRecap.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import BollaModal                from '../components/BollaModal.jsx'
import OrderFormModal            from '../components/OrderFormModal.jsx'
import { fetchOrderForms, pendingFormWarning, formStage } from '../lib/orderForms.js'
import { productionPlan, shortDay } from '../lib/production.js'
import { askConfirm, askText, showAlert } from '../components/ConfirmDialog.jsx'
import DatePicker, { toItalianDate, fromItalianDate } from '../components/DatePicker.jsx'
import { paymentDue, paymentDelay, overdueSummary, formatItalian, orderInvoices } from '../utils/payments.js'
import { exportSizesCSV, exportAllOrdersCSV } from '../utils/exportCSV.js'
import { quickUpdateStatus, quickTogglePayment } from '../lib/dataService.js'
import { BORDER } from '../tokens.js'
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

  return (
    <div style={{ position:'relative' }}>
      <div onClick={() => !saving && setOpen(!open)} style={{ cursor: saving?'wait':'pointer' }}>
        <span title={order.status==='ANNULLATO'&&order.cancelReason?`Motivo: ${order.cancelReason}`:undefined} style={{ ...badgeStyle(order.status), cursor:'pointer' }}>{saving?'...':statusLabel(order.status)} {!saving&&'▾'}</span>
      </div>
      {order.status==='ANNULLATO'&&order.cancelReason&&<div style={{fontSize:11,color:MUTED,marginTop:4,maxWidth:160,lineHeight:1.4}}>{order.cancelReason}</div>}
      {open && (
        <div style={{ position:'absolute', top:'100%', left:0, zIndex:100, marginTop:4, background:RAISED, border:`1px solid ${BORDER}`, borderRadius:8, padding:6, minWidth:180, boxShadow:'0 8px 24px rgba(0,0,0,0.4)' }}>
          {ORDER_STATUSES.map(st => {
            const sc = STATUS_COLORS[st] || STATUS_COLORS['PREVENTIVO']
            return <div key={st} onClick={()=>handleSelect(st)} style={{ padding:'8px 12px', borderRadius:4, cursor:'pointer', fontSize:13, fontWeight:500, color:sc.color, background:order.status===st?sc.bg:'transparent', transition:'background 0.15s' }}
              onMouseEnter={e=>e.currentTarget.style.background=sc.bg}
              onMouseLeave={e=>e.currentTarget.style.background=order.status===st?sc.bg:'transparent'}>
              <span style={{ display:'inline-block', width:6, height:6, borderRadius:'50%', background:sc.dot, marginRight:8, verticalAlign:'middle' }}/>{statusLabel(st)}
            </div>
          })}
        </div>
      )}
      {pending && (
        <div style={{ position:'absolute', top:'100%', left:0, zIndex:120, marginTop:4, background:RAISED, border:`1px solid ${BORDER}`, borderRadius:8, padding:16, width:260, boxShadow:'0 8px 24px rgba(0,0,0,0.45)' }}>
          <div style={{ fontSize:11, letterSpacing:2, color:FAINT, textTransform:'uppercase', marginBottom:12 }}>{pending.status} · date reali</div>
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
            <button onClick={confirmDates} disabled={saving} style={{ ...btnGoldStyle, flex:1, padding:'9px 12px', fontSize:11, opacity:saving?0.5:1 }}>{saving?'...':'Conferma'}</button>
            <button onClick={()=>setPending(null)} disabled={saving} style={{ ...btnStyle(false), flex:1, padding:'9px 12px', fontSize:11 }}>Annulla</button>
          </div>
        </div>
      )}
    </div>
  )
}

// Segnare un incasso chiede data reale e fattura emessa per quel pagamento:
// e' il momento in cui la fattura esiste davvero, dopo ce se ne dimentica.
// Togliere la spunta resta un clic secco.
function PaymentQuick({ order, onPaymentToggle }) {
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
  if (total === 0) return <span style={{ color:MUTED, fontSize:11 }}>—</span>
  return (
    <div style={{ position:'relative' }}>
      {[...order.payments].sort((a, b) => {
        const when = p => paymentDue(order, p).date?.getTime() ?? 0
        return when(a) - when(b)
      }).map(p => {
        const delay = paymentDelay(order, p)
        const late  = !p.paid && delay !== null && delay > 0
        return (
        <div key={p.id} style={{ display:'flex', alignItems:'center', gap:6, marginBottom:3 }}>
          <div onClick={()=>saving!==p.id&&toggle(p)} style={{ width:14, height:14, borderRadius:'50%', cursor:'pointer', flexShrink:0, border:`1.5px solid ${p.paid?GREEN:late?ALERT:GOLD}`, background:p.paid?GREEN:'transparent', display:'flex', alignItems:'center', justifyContent:'center', transition:'all 0.2s', opacity:saving===p.id?0.5:1 }}>
            {p.paid&&<span style={{ color:INK, fontSize:10, lineHeight:1 }}>✓</span>}
          </div>
          <span style={{ fontSize:11, color:p.paid?GREEN:late?ALERT:MUTED }}>€ {(p.amount||0).toLocaleString('it-IT',{maximumFractionDigits:0})} {p.type}</span>
          {late && <span style={{ fontSize:10, letterSpacing:1, fontWeight:700, color:ALERT }}>+{delay}gg</span>}
        </div>
      )})}
      {asking && (
        <div style={{ position:'absolute', zIndex:120, marginTop:4, background:RAISED, border:`1px solid ${BORDER}`, borderRadius:8, padding:16, width:260, boxShadow:'0 8px 24px rgba(0,0,0,0.45)' }}>
          <div style={{ fontSize:11, letterSpacing:2, color:FAINT, textTransform:'uppercase', marginBottom:12 }}>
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
            <button onClick={()=>save(asking.payment, true, toItalianDate(asking.paidISO), asking.invoice)} disabled={!asking.paidISO || saving} style={{ ...btnGoldStyle, flex:1, padding:'9px 12px', fontSize:11, opacity:(!asking.paidISO||saving)?0.5:1 }}>{saving?'...':'Conferma'}</button>
            <button onClick={()=>setAsking(null)} disabled={!!saving} style={{ ...btnStyle(false), flex:1, padding:'9px 12px', fontSize:11 }}>Annulla</button>
          </div>
        </div>
      )}
      <div style={{ height:3, background:SURFACE_2, borderRadius:2, marginTop:4, overflow:'hidden', display:'flex', width:80 }}>
        <div style={{ width:`${total>0?Math.min(100,(paid/total)*100):0}%`, background:GREEN }}/>
        <div style={{ width:`${total>0?Math.min(100,(pending/total)*100):0}%`, background:GOLD, opacity:0.6 }}/>
      </div>
    </div>
  )
}

// Taglie dal cliente: lo stato del modulo si legge dal bottone stesso
// (vedi formStage); pieno quando tocca a noi: taglie da applicare o
// richiesta del cliente.
const STAGE_COLOR = { muted: MUTED, gold: GOLD, green: GREEN, blue: STEEL, clay: CLAY }
// Nell'elenco compare solo quando dice qualcosa: modulo in corso o da
// gestire. Senza modulo o con taglie gia' applicate si passa dal menu «⋯».
const FORM_BADGE_HIDDEN = ['none', 'applied']
function FormButton({ form, onClick }) {
  const stage = formStage(form)
  if (FORM_BADGE_HIDDEN.includes(stage.key)) return null
  const c = STAGE_COLOR[stage.tone]
  return (
    <button title={stage.text} onClick={onClick} style={{
      padding: '4px 8px', fontSize: 11, letterSpacing: 0.5, whiteSpace: 'nowrap', borderRadius: 3, cursor: 'pointer',
      border: `1px solid ${stage.strong ? c : c + '66'}`, background: stage.strong ? c : 'transparent',
      color: stage.strong ? INK : c, fontWeight: stage.strong ? 700 : 500,
    }}>{stage.badge}</button>
  )
}

// Menu «⋯» della riga: documenti e azioni meno frequenti, elimina in fondo
// e separato (prima era una ✕ sempre a vista accanto agli altri bottoni).
function RowMenu({ items }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button title="Altre azioni" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} style={{
        padding: '2px 10px', fontSize: 16, lineHeight: 1.2, borderRadius: 3, cursor: 'pointer', letterSpacing: 1,
        border: `1px solid ${LINE_STRONG}`, background: open ? RAISED : 'transparent', color: open ? CREAM : MUTED,
      }}>⋯</button>
      {open && (
        <div role="menu" style={{
          position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 50, minWidth: 200, padding: '6px 0',
          background: RAISED, border: `1px solid ${BORDER}`, borderRadius: 6, boxShadow: '0 12px 30px rgba(0,0,0,0.45)',
        }}>
          {items.map((it, i) => it.section ? (
            <div key={i} style={{ fontSize: 10, letterSpacing: 2, color: MUTED, textTransform: 'uppercase', padding: i ? '10px 14px 4px' : '4px 14px', borderTop: i ? `1px solid ${LINE}` : 'none', marginTop: i ? 4 : 0 }}>{it.section}</div>
          ) : (
            <button key={i} role="menuitem" onClick={() => { setOpen(false); it.onClick() }} style={{
              display: 'block', width: '100%', textAlign: 'left', padding: '8px 14px', fontSize: 12, cursor: 'pointer',
              background: 'transparent', border: 'none', color: it.danger ? ALERT : CREAM, fontFamily: 'inherit',
            }}
              onMouseEnter={e => e.currentTarget.style.background = ROW_HOVER}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>{it.label}</button>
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
  const [formOrderId, setFormOrderId] = useState(null)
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


  const handleStatusChange   = (orderId, newStatus, dateFields, cancelFields={}) => onOrdersChange(orders.map(o=>o.id===orderId?{...o,status:newStatus,...(dateFields?{shippedDate:dateFields.shipped_date||null,actualDeliveryDate:dateFields.actual_delivery_date||null}:{}),...('cancel_reason' in cancelFields?{cancelReason:cancelFields.cancel_reason||'',cancelDate:cancelFields.cancel_date||null}:{})}:o))
  const handlePaymentToggle  = (orderId, paymentId, newPaid, paidDate=null, invoice='') => onOrdersChange(orders.map(o=>o.id!==orderId?o:{...o,payments:o.payments.map(p=>p.id===paymentId?{...p,paid:newPaid,paidDate:newPaid?paidDate:null,invoiceNumber:(newPaid&&invoice.trim())?invoice.trim():p.invoiceNumber}:p)}))

  const thStyle = (col) => ({
    ...s.th, cursor:'pointer', userSelect:'none',
    color: sortBy===col ? CREAM : FAINT,
  })

  return (<>
    <div>
      <div style={s.topBar}>
        <div>
          <div style={s.pageTitle}>Archivio Ordini</div>
          <div style={s.pageSub}>{orders.filter(o => o.status !== 'PREVENTIVO').length} ordini in archivio</div>
        </div>
        <div style={{display:'flex',gap:10}}>
          <button style={{...btnStyle(false),color:MUTED,border:`1px solid ${LINE_STRONG}`,background:RAISED,padding:'9px 18px'}}
            onClick={()=>exportAllOrdersCSV(orders)}>↓ Export CSV</button>
          <button style={btnStyle(true)} onClick={()=>{setEditOrder(null);setView('new')}}>+ Nuovo Ordine</button>
        </div>
      </div>

      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20,gap:16,flexWrap:'wrap'}}>
        <input style={{...s.input,width:260,padding:'9px 14px'}} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cerca per cliente o codice..."/>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          {filters.map(f=>(
            <button key={f} style={{padding:'7px 14px',borderRadius:2,border:'none',cursor:'pointer',fontFamily:"'Inter', sans-serif",fontSize:11,background:filter===f?RAISED:SURFACE_2,color:filter===f?CREAM:MUTED,fontWeight:filter===f?600:400}}
              onClick={()=>setFilter(f)}>{f}</button>
          ))}
        </div>
        <div style={{fontSize:11,color:MUTED,letterSpacing:2}}>{filtered.length} risultati</div>
      </div>

      {filtered.length===0 ? (
        <div style={{textAlign:'center',padding:'60px 0',color:MUTED}}>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:24,marginBottom:8}}>Nessun ordine trovato</div>
        </div>
      ) : (
        <table style={s.table}>
          <thead>
            <tr>
              <th style={thStyle('client')} onClick={()=>handleSort('client')}>Cliente {sortIcon('client')}</th>
              <th style={thStyle('date')} onClick={()=>handleSort('date')}>Data {sortIcon('date')}</th>
              <th style={s.th}>Codice</th>
              <th style={thStyle('delivery')} onClick={()=>handleSort('delivery')}>Consegna {sortIcon('delivery')}</th>
              <th style={s.th}>Stato</th>
              <th style={thStyle('total')} onClick={()=>handleSort('total')}>Totale € {sortIcon('total')}</th>
              <th style={s.th}>Pagamenti</th>
              <th style={s.th}>Azioni</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(o=>{
              const {total:tot} = paymentSummary(o)
              const days  = daysUntilDelivery(o)
              const alert = needsAlert(o)
              return (
                <tr key={o.id} onClick={()=>{setEditOrder(o);setView('new')}} style={{background:'transparent',cursor:'pointer'}}
                  onMouseEnter={e=>e.currentTarget.style.background=ROW_HOVER}
                  onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                  <td style={{...s.td,fontFamily: SANS, fontWeight: 500,fontSize: 15}}>
                    {alert&&<span style={{color:ALERT,marginRight:6}} aria-label="Da controllare">⚠</span>}
                    <span>{o.client}</span>
                  </td>
                  <td style={{whiteSpace: 'nowrap', ...s.td,color:MUTED,fontSize:11}}>{o.date||'—'}</td>
                  <td style={{whiteSpace: 'nowrap', ...s.td,color:MUTED,fontSize:11}}>
                    {o.id}
                    {orderInvoices(o).length>0&&<div style={{fontSize:11,marginTop:2,color:MUTED,opacity:0.75,letterSpacing:0.5}}>Fatt. {orderInvoices(o).join(' · ')}</div>}
                  </td>
                  <td style={{...s.td,fontSize:12.5,whiteSpace:'nowrap',color:alert||(days!==null&&days<=7&&o.status!=='CONSEGNATO')?ALERT:MUTED}}>
                    {o.deliveryDate||'—'}
                    {days!==null&&o.status!=='CONSEGNATO'&&<div style={{fontSize:11,marginTop:2}}>{days<0?`scad.${Math.abs(days)}gg`:days===0?'oggi':`${days}gg`}</div>}
                    {(() => {
                      // Pronto stimato dalla ricezione delle taglie (+ giorni lavorativi), finché l'ordine è in lavorazione.
                      if (o.status==='CONSEGNATO'||o.status==='ANNULLATO'||o.shippedDate) return null
                      const plan = productionPlan(o, formsByOrder[o.id]?.submitted_at)
                      // Uguale alla consegna prevista non aggiunge nulla: si mostra solo quando ne differisce.
                      return plan.ready && plan.delay !== 0 && <div style={{fontSize:11,marginTop:3,color:plan.delay>0?CLAY:MUTED}} title={plan.receipt?`Taglie ricevute ${shortDay(plan.receipt)}`:'Inizio a mano'}>Pronto {shortDay(plan.ready)}</div>
                    })()}
                    {o.shippedDate&&<div style={{fontSize:11,marginTop:3,color:MUTED}}>Sped. {o.shippedDate}</div>}
                    {o.actualDeliveryDate&&<div style={{fontSize:11,marginTop:3,color:GREEN_TEXT}}>✓ {o.actualDeliveryDate}</div>}
                  </td>
                  <td style={s.td} onClick={e=>e.stopPropagation()}><StatusSelector order={o} onStatusChange={handleStatusChange}/></td>
                  <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:17,color:CREAM}}>
                    {tot.toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})} €
                  </td>
                  <td style={s.td} onClick={e=>e.stopPropagation()}><PaymentQuick order={o} onPaymentToggle={handlePaymentToggle}/></td>
                  <td style={s.td} onClick={e=>e.stopPropagation()}>
                    <div style={{display:'flex',gap:6,alignItems:'center',justifyContent:'flex-end'}}>
                      <FormButton form={formsByOrder[o.id]} onClick={()=>openForm(o.id)}/>
                      <RowMenu items={[
                        { section: 'Documenti' },
                        { label: 'Scheda produzione', onClick: () => buildProductionPdf(o).then(b => shareOrDownload(b, productionPdfName(o))).catch(e => { console.error('Scheda produzione:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { label: 'PDF cliente', onClick: () => buildClientPdf(o).then(b => shareOrDownload(b, clientPdfName(o))).catch(e => { console.error('PDF cliente:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { label: 'Riepilogo taglie (senza prezzi)', onClick: () => buildRecapPdf(o, formsByOrder[o.id]?.submitted_at).then(b => shareOrDownload(b, recapPdfName(o))).catch(e => { console.error('Riepilogo taglie:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { label: 'Bolla di consegna', onClick: () => o.status === 'CONSEGNA PARZIALE' ? setBollaOrder(o) : buildDeliveryPdf(o).then(b => shareOrDownload(b, deliveryPdfName(o))).catch(e => { console.error('Bolla:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }) },
                        { section: 'Azioni' },
                        { label: formsByOrder[o.id] ? 'Modulo taglie' : 'Invia modulo taglie', onClick: () => openForm(o.id) },
                        { label: '↻ Riordina', onClick: () => onReorder(o) },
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
      )}
    </div>
    {bollaOrder && <BollaModal order={bollaOrder} onClose={() => setBollaOrder(null)} onOrderUpdate={next => onOrdersChange(orders.map(o => applyDeliveryUpdate(o, next)))} />}
    {formOrder && <OrderFormModal order={formOrder} form={formsByOrder[formOrder.id]} onClose={() => setFormOrderId(null)}
      onFormChange={f => setFormsByOrder(m => ({ ...m, [f.order_id]: f.status === 'revocato' ? undefined : f }))}
      onOrderUpdated={next => onOrdersChange(orders.map(o => o.id === next.id ? next : o))}/>}
  </>)
}
