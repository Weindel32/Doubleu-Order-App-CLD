import { useState, useEffect } from 'react'
import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, ADULT_SIZES, KIDS_SIZES, CATEGORIES, LINES, ORDER_STATUSES, withCurrent, CLAY_TEXT, GREEN_TEXT } from '../tokens.js'
import { s, btnStyle, btnGoldStyle, badgeStyle } from '../tokens.js'
import { artPieceCount, orderSubtotal, orderIVA, orderShipping, orderDiscount, orderTotal as calcOrderTotal,
         artLineBase, artLineDiscount, kitLineBase, kitLineDiscount, kitProductionQty, grossUnitPrice, applyDeliveryUpdate } from '../utils/helpers.js'
import { buildProductionPdf, productionPdfName } from '../utils/pdfProduction.js'
import { buildClientPdf, clientPdfName } from '../utils/pdfClient.js'
import { buildRecapPdf, recapPdfName } from '../utils/pdfRecap.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { buildDeliveryPdf, deliveryPdfName } from '../utils/pdfDelivery.js'
import { exportSizesCSV }        from '../utils/exportCSV.js'
import { createOrder, updateOrder, generateOrderId, saveProductionPlan, setDeliveryArrival } from '../lib/dataService.js'
import { pendingFormWarning, syncFormLabels, fetchOrderFormFor } from '../lib/orderForms.js'
import { productionPlan, shortDay, DEFAULT_PRODUCTION_DAYS } from '../lib/production.js'
import { askConfirm, showAlert } from '../components/ConfirmDialog.jsx'
import PaymentsPanel             from '../components/PaymentsPanel.jsx'
import BollaModal                from '../components/BollaModal.jsx'
import SpAutocomplete            from '../components/SpAutocomplete.jsx'
import DiscountFields            from '../components/DiscountFields.jsx'
import DatePicker, { toItalianDate, fromItalianDate } from '../components/DatePicker.jsx'
import { DraftBanner, SaveStatusBadge } from '../components/DraftStatus.jsx'
import { useDraftRecovery }      from '../hooks/useDraftRecovery.js'

const STEPS = ['Club & Note', 'Pricing & Articoli', 'Taglie', 'Pagamenti', 'Riepilogo']

const emptyArticle = () => ({
  sp:'', category:'T-Shirt PRF', line:'Premium', description:'', color:'', price:'', notes:'',
  delivered: false, omaggio: 0, discountType:'percentuale', discountValue:'',
  sizes:{ adult:Object.fromEntries(ADULT_SIZES.map(sz=>[sz,0])), kids:Object.fromEntries(KIDS_SIZES.map(sz=>[sz,0])), uni:0 }
})
const emptyKit = () => ({ name:'', price:'', quantity:'', omaggio:'', discountType:'percentuale', discountValue:'', articles:[emptyArticle()] })

function ClientSearch({ clients, onSelect, inputStyle }) {
  const [query, setQuery] = useState('')
  const [open, setOpen]   = useState(false)

  const filtered = query.length >= 1
    ? clients.filter(c => c.name.toLowerCase().includes(query.toLowerCase())).slice(0, 8)
    : []

  return (
    <div style={{ position: 'relative' }}>
      <label style={s.label}>Cerca cliente in anagrafica</label>
      <input
        style={inputStyle}
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Digita per cercare..."
      />
      {open && filtered.length > 0 && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1000, background: '#1e2d50', border: `1px solid ${BORDER}`, borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,0.4)', maxHeight: 240, overflowY: 'auto' }}>
          {filtered.map(c => (
            <div key={c.name} onMouseDown={() => { onSelect(c); setQuery(''); setOpen(false) }}
              style={{ padding: '10px 16px', cursor: 'pointer', borderBottom: `1px solid rgba(255,255,255,0.08)` }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(184,150,90,0.14)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <div style={{ fontSize: 13, color: CREAM }}>{c.name}</div>
              {(c.city || c.email) && <div style={{ fontSize: 11, color: MUTED, marginTop: 2 }}>{[c.city, c.email].filter(Boolean).join(' · ')}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function NewOrder({ editOrder, setView, onSaved, prefillClient, reorderFrom, clients = [], onResolveClientId, onDeliveryUpdate }) {
  // Un riordino non è una modifica: è un ordine nuovo che riparte dai dati
  // di uno passato (articoli, colori, prezzi da riconfermare), ma con
  // quantità/taglie/date/pagamenti azzerati (già così in buildReorderSeed).
  // `src` serve solo per inizializzare lo stato una volta: editOrder ed
  // editOrder?.id restano l'unica fonte usata per decidere update vs
  // create al salvataggio, quindi un riordino crea sempre un ordine nuovo.
  const src = editOrder || reorderFrom
  const [step,setStep]             = useState((prefillClient || reorderFrom) ? 2 : 1)
  const [club,setClub]             = useState(prefillClient?.name || src?.client || '')
  const [clientId,setClientId]     = useState(prefillClient?.id || src?.clientId || null)
  const [clientEmail,setEmail]     = useState(prefillClient?.email || src?.clientEmail || '')
  const [clientPhone,setPhone]     = useState(prefillClient?.phone || src?.clientPhone || '')
  const [clientAddress,setAddress] = useState(prefillClient?.address || src?.clientAddress || '')
  const [clientCity,setCity]       = useState(prefillClient?.city || src?.clientCity || '')
  const [clientCountry,setCountry] = useState(prefillClient?.country || src?.clientCountry || 'Italia')
  const [clientContact,setContact] = useState(prefillClient?.contact || src?.clientContact || '')
  const [orderDate,setOrderDate]   = useState(editOrder ? fromItalianDate(editOrder.date) : new Date().toISOString().split('T')[0])
  const [deliveryDate,setDelivery]       = useState(editOrder ? fromItalianDate(editOrder.deliveryDate)||'' : '')
  const [shippedDate,setShippedDate] = useState(editOrder ? fromItalianDate(editOrder.shippedDate)||'' : '')
  const [actualDeliveryDate,setActualDelivery] = useState(editOrder ? fromItalianDate(editOrder.actualDeliveryDate)||'' : '')
  const [alertDays,setAlertDays]   = useState(src?.alertDays ?? 7)
  const [productionDays,setProductionDays]   = useState(editOrder?.productionDays ? String(editOrder.productionDays) : '')
  const [productionStart,setProductionStart] = useState(editOrder?.productionStart || '')
  // Ricezione delle taglie: l'invio del modulo da parte del club, da cui parte la produzione.
  const [sizesSubmittedAt,setSizesSubmittedAt] = useState(null)
  useEffect(() => {
    if (editOrder?.id) fetchOrderFormFor(editOrder.id).then(f => setSizesSubmittedAt(f?.submitted_at || null))
  }, [editOrder?.id])
  const [status,setStatus]         = useState(editOrder?.status || 'PREVENTIVO')
  const [cancelReason,setCancelReason] = useState(editOrder?.cancelReason || '')
  const [cancelDate,setCancelDate] = useState(editOrder?.cancelDate || null)
  const [clientNotes,setCN]        = useState(src?.notes || '')
  const [productionNotes,setPN]    = useState(src?.productionNotes || '')
  const [showTotal,setShowTotal]   = useState(src?.showTotalInClientPDF ?? true)
  const [pricingMode,setPM]        = useState(src?.pricingMode || 'singolo')
  const [ivaEnabled,setIvaEnabled] = useState(src?.ivaEnabled || false)
  const [ivaRate]                  = useState(22)
  const [shipping,setShipping]     = useState(editOrder?.shipping ?? '')
  const [discountMode,setDiscountMode]   = useState(src?.discountMode || (src?.discountValue ? 'ordine' : 'nessuno'))
  const [discountType,setDiscountType]   = useState(src?.discountType || 'percentuale')
  const [discountValue,setDiscountValue] = useState(src?.discountValue || '')
  const [orderNote,setOrderNote]         = useState(src?.orderNote || '')
  const [invoiceNumber,setInvoiceNumber] = useState(editOrder?.invoiceNumber || '')
  const [kits,setKits]             = useState(src?.kits || [emptyKit()])
  // Spedizioni registrate dalle bolle parziali (si scrivono a parte, non con il salvataggio)
  const [deliveries,setDeliveries] = useState(editOrder?.deliveries || [])
  const [orderType,setOrderType]   = useState(src?.orderType || 'istituzionale')
  const [payments,setPayments]     = useState(editOrder?.payments || [])
  const [installmentsGranted,setInstallmentsGranted] = useState(editOrder?.installmentsGranted || false)
  const [saving,setSaving]         = useState(false)
  const [saveError,setSaveError]   = useState(null)
  const [showBollaModal,setShowBollaModal] = useState(false)

  // ── Bozza recuperabile ───────────────────────────────────────────
  const draftKey = `duOrderDraft:${editOrder?.id || (reorderFrom ? `reorder-${reorderFrom.sourceId}` : 'new')}`
  const draftSnapshot = {
    club, clientId, clientEmail, clientPhone, clientAddress, clientCity, clientCountry, clientContact,
    orderDate, deliveryDate, shippedDate, actualDeliveryDate, alertDays, productionDays, productionStart, status, cancelReason, cancelDate,
    clientNotes, productionNotes, showTotal, pricingMode, ivaEnabled, shipping,
    discountMode, discountType, discountValue, orderNote, invoiceNumber, kits, orderType, payments, step,
  }
  const restoreDraft = (data) => {
    if (!data) return
    setClub(data.club ?? '')
    setClientId(data.clientId ?? null)
    setEmail(data.clientEmail ?? '')
    setPhone(data.clientPhone ?? '')
    setAddress(data.clientAddress ?? '')
    setCity(data.clientCity ?? '')
    setCountry(data.clientCountry ?? 'Italia')
    setContact(data.clientContact ?? '')
    setOrderDate(data.orderDate ?? new Date().toISOString().split('T')[0])
    setDelivery(data.deliveryDate ?? '')
    setShippedDate(data.shippedDate ?? '')
    setActualDelivery(data.actualDeliveryDate ?? '')
    setAlertDays(data.alertDays ?? 7)
    setProductionDays(data.productionDays ?? '')
    setProductionStart(data.productionStart ?? '')
    setStatus(data.status ?? 'PREVENTIVO')
    setCancelReason(data.cancelReason ?? '')
    setCancelDate(data.cancelDate ?? null)
    setCN(data.clientNotes ?? '')
    setPN(data.productionNotes ?? '')
    setShowTotal(data.showTotal ?? true)
    setPM(data.pricingMode ?? 'singolo')
    setIvaEnabled(data.ivaEnabled ?? false)
    setShipping(data.shipping ?? '')
    setDiscountMode(data.discountMode ?? 'nessuno')
    setDiscountType(data.discountType ?? 'percentuale')
    setDiscountValue(data.discountValue ?? '')
    setOrderNote(data.orderNote ?? '')
    setInvoiceNumber(data.invoiceNumber ?? '')
    setKits(data.kits?.length ? data.kits : [emptyKit()])
    setOrderType(data.orderType ?? 'istituzionale')
    setPayments(data.payments ?? [])
    setStep(data.step ?? 1)
  }
  // La bozza vale solo per questo ordine: stesso numero, club e data.
  const normClub = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const draftIdentity = editOrder ? `${editOrder.id}|${normClub(editOrder.client)}|${editOrder.date || ''}` : null
  const { pendingDraft, acceptDraft, discardDraft, isDirty, markSaved, confirmDiscardIfDirty } =
    useDraftRecovery(draftKey, draftSnapshot, restoreDraft, {
      identity: draftIdentity,
      // Bozze salvate prima di questa versione: si riconoscono dal club
      belongsTo: (d) => normClub(d?.data?.club) === normClub(editOrder?.client),
    })

  const allArticles = kits.flatMap(k=>k.articles)
  const totalPieces = allArticles.reduce((s,a)=>s+artPieceCount(a),0)

  const deliveryArtList  = kits.flatMap((kit,ki)=>kit.articles.map((art,ai)=>({art,ki,ai})))
  const deliveredCount   = deliveryArtList.filter(({art})=>art.delivered).length
  const deliveredPieces  = deliveryArtList.filter(({art})=>art.delivered).reduce((s,{art})=>s+artPieceCount(art),0)
  const pendingPieces    = deliveryArtList.filter(({art})=>!art.delivered).reduce((s,{art})=>s+artPieceCount(art),0)
  const showDelivery     = status==='CONSEGNA PARZIALE'||status==='CONSEGNATO'
  // Data della bolla con cui e' partito ciascun articolo (registro spedizioni)
  const shippedOn        = Object.fromEntries(deliveries.flatMap(d => (d.articles||[]).map(id => [id, d.date])))

  const orderObj = () => ({
    id: editOrder?.id||'DU-NEW',
    client: club||'—', clientId, clientEmail, clientPhone, clientAddress, clientCity, clientCountry, clientContact,
    date: toItalianDate(orderDate) || new Date().toLocaleDateString('it-IT'),
    deliveryDate: toItalianDate(deliveryDate),
    installmentsGranted,
    shippedDate: toItalianDate(shippedDate) || null,
    actualDeliveryDate: toItalianDate(actualDeliveryDate) || null,
    alertDays, status, pieces: totalPieces, orderType,
    notes: clientNotes, productionNotes, pricingMode,
    convertedFromQuote: editOrder?.convertedFromQuote || false,
    lost: editOrder?.lost || false, lostReason: editOrder?.lostReason || null, lostDate: editOrder?.lostDate || null,
    cancelReason: status==='ANNULLATO' ? (cancelReason || null) : null,
    cancelDate:   status==='ANNULLATO' ? (cancelDate || null) : null,
    kitQuantity: null,
    ivaEnabled, ivaRate, shipping: parseFloat(shipping) || 0, invoiceNumber, kits, payments,
    discountMode, discountType, discountValue: parseFloat(discountValue) || 0,
    orderNote,
    showTotalInClientPDF: showTotal,
    deliveries,
  })

  // Condizioni di pagamento del cliente selezionato, per proporre le rate
  // invece di farle reinserire a mano a ogni ordine.
  const clientTerms = clientId ? (clients.find(c => c.id === clientId) || null) : null
  const currentOrder = orderObj()
  const subtotal  = orderSubtotal(currentOrder)
  const shipAmount = orderShipping(currentOrder)
  const discAmount = orderDiscount(currentOrder)
  const ivaAmount = orderIVA(currentOrder)
  const total     = calcOrderTotal(currentOrder)
  const totalPaid = payments.filter(p=>p.paid).reduce((s,p)=>s+(parseFloat(p.amount)||0),0)
  const totalPend = payments.filter(p=>!p.paid).reduce((s,p)=>s+(parseFloat(p.amount)||0),0)
  const residual  = Math.max(0,total-totalPaid-totalPend)

  // ── Kit / article helpers ─────────────────────────────────────
  const updateKit  =(ki,f,v)=> setKits(kits.map((k,i)=>i===ki?{...k,[f]:v}:k))
  const addKit     =()=>       setKits([...kits,emptyKit()])
  const removeKit  =(ki)=>     setKits(kits.filter((_,i)=>i!==ki))
  const addArt     =(ki)=>     setKits(kits.map((k,i)=>i===ki?{...k,articles:[...k.articles,emptyArticle()]}:k))
  const removeArt  =(ki,ai)=>  setKits(kits.map((k,i)=>i===ki?{...k,articles:k.articles.filter((_,j)=>j!==ai)}:k))
  const updateArt  =(ki,ai,f,v)=> setKits(kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,[f]:v})}))
  const updateSz        =(ki,ai,type,sz,v)=> setKits(kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,sizes:{...a.sizes,[type]:{...a.sizes[type],[sz]:parseInt(v)||0}}})}))
  const updateUni       =(ki,ai,v)=> setKits(kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,sizes:{...a.sizes,uni:parseInt(v)||0}})}))
  // Arrivo al cliente di una spedizione registrata: si salva subito, a parte dall'ordine
  const saveArrival = async (d, iso) => {
    const date = iso ? toItalianDate(iso) : ''
    if (iso && iso < (fromItalianDate(d.date)||'')) { showAlert({ title:'Data non valida', body:[`La spedizione è partita il ${d.date}: non può essere arrivata prima.`] }); return }
    const list = await setDeliveryArrival(editOrder.id, d.id, date)
    if (!list) { showAlert({ title:'Data non salvata', body:['Riprova tra poco.'] }); return }
    setDeliveries(list)
    onDeliveryUpdate?.({ id: editOrder.id, deliveries: list })
  }
  const toggleDelivered = async (ki, ai) => {
    const newKits = kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,delivered:!a.delivered})})
    setKits(newKits)
    if (status === 'CONSEGNA PARZIALE' && editOrder?.id) {
      const allDelivered = newKits.flatMap(k => k.articles).every(a => a.delivered)
      if (allDelivered) {
        setStatus('CONSEGNATO')
        setSaving(true)
        const order = { ...orderObj(), kits: newKits, status: 'CONSEGNATO', pieces: totalPieces }
        const ok = await updateOrder(order)
        if (!ok) setSaveError('Errore aggiornamento automatico stato. Salva manualmente.')
        setSaving(false)
      }
    }
  }

  // ── DUPLICATE ARTICLE ─────────────────────────────────────────
  const duplicateArt = (ki, ai) => {
    const original = kits[ki].articles[ai]
    const copy = {
      ...JSON.parse(JSON.stringify(original)), // deep copy
      color: original.color + ' (copia)',       // signal it's a copy
    }
    setKits(kits.map((k, i) => i !== ki ? k : {
      ...k,
      articles: [
        ...k.articles.slice(0, ai + 1),
        copy,
        ...k.articles.slice(ai + 1),
      ]
    }))
  }

  const handleStatusChange = async (newStatus) => {
    // Taglie del cliente in sospeso (modulo taglie): conferma prima di
    // mandare in produzione, che blocca il modulo.
    if (editOrder?.id) {
      const pending = await pendingFormWarning(editOrder.id, newStatus, status)
      if (pending && !(await askConfirm(pending))) return
    }
    setStatus(newStatus)
    // Le date reali si precompilano a oggi solo se ancora vuote: l'ordine
    // viene spesso aggiornato a posteriori e la data gia' inserita a mano
    // non deve essere sovrascritta.
    if (newStatus === 'CONSEGNATO' || newStatus === 'CONSEGNA PARZIALE') {
      const today = new Date().toISOString().split('T')[0]
      if (!actualDeliveryDate) setActualDelivery(today)
      if (!shippedDate)        setShippedDate(today)
    } else if (newStatus === 'ANNULLATO' && !cancelDate) {
      setCancelDate(new Date().toLocaleDateString('it-IT'))
    }
  }

  const canGo2  = allArticles.some(a=>a.sp&&a.description)
  const inp     = {...s.input}

  // ── Taglie: evidenzia le celle con quantità > 0 per lettura veloce ──
  const sizeCell = (v) => {
    const filled = (parseInt(v) || 0) > 0
    return {
      ...inp, width:58, textAlign:'center', padding:'8px 4px', fontSize:15,
      ...(filled
        ? { background:'rgba(184,150,90,0.22)', border:`1px solid ${GOLD}`, color:GOLD, fontWeight:700 }
        : { color:MUTED, fontWeight:400 }),
    }
  }
  const sizeLabel = (v) => ({
    fontSize:11, letterSpacing:2, marginBottom:6,
    color:(parseInt(v)||0) > 0 ? GOLD : MUTED,
  })

  const handleSave = async (confirmOrder=false) => {
    if (!club.trim()) { showAlert({ title: 'Manca il club', body: ['Inserisci il nome del club.'] }); return }
    if (pricingMode==='kit' && kits.some(k => !k.quantity)) { showAlert({ title: 'Manca la quantità', body: ['Inserisci la quantità per ogni kit.'] }); return }
    setSaving(true); setSaveError(null)
    try {
      const id = editOrder?.id || await generateOrderId(orderDate)
      const finalStatus = confirmOrder ? 'CONFERMATO' : status
      let resolvedClientId = clientId
      if (onResolveClientId && club.trim()) {
        resolvedClientId = await onResolveClientId(club.trim(), {
          email: clientEmail, phone: clientPhone,
          address: clientAddress, city: clientCity,
          country: clientCountry, contact: clientContact,
        })
      }
      const order = { ...orderObj(), id, status: finalStatus, pieces: totalPieces, clientId: resolvedClientId }
      let ok = editOrder ? await updateOrder(order) : await createOrder(order)
      // Tempi di produzione: a parte, save_order_atomic non li tocca.
      if (ok) ok = await saveProductionPlan(id, productionDays, productionStart)
      // Il modulo taglie del cliente segue descrizioni e colori aggiornati.
      if (ok && editOrder) syncFormLabels(order).catch(() => {})
      if (ok) {
        markSaved()
        setClientId(resolvedClientId)
        onSaved()
      } else { setSaveError('Errore nel salvataggio. Riprova.') }
    } catch (e) { setSaveError('Errore: ' + e.message) }
    setSaving(false)
  }

  const NavBtns = ({prev,next,nextLabel='Continua →',nextDisabled=false,withSave=false}) => (
    <div style={{display:'flex',flexDirection:'column',gap:8,marginTop:8}}>
      {withSave && saveError && <div style={{padding:'10px 16px',background:'rgba(239,68,68,0.14)',border:'1px solid rgba(239,68,68,0.39)',borderRadius:6,color:'#ff8585',fontSize:12}}>{saveError}</div>}
      <div style={{display:'flex',justifyContent:'space-between'}}>
        <button style={btnStyle(false)} onClick={prev}>← Indietro</button>
        <div style={{display:'flex',gap:10}}>
          {withSave && <button style={{...btnStyle(false),opacity:saving?0.5:1}} onClick={()=>handleSave(false)} disabled={saving}>{saving?'Salvataggio...':'Salva'}</button>}
          <button style={{...btnStyle(true),opacity:nextDisabled?0.4:1}} onClick={()=>!nextDisabled&&next()}>{nextLabel}</button>
        </div>
      </div>
    </div>
  )

  const TotalBox = () => (
    <div style={{ ...s.card, background:'rgba(184,150,90,0.11)', border:`1px solid rgba(184,150,90,0.28)` }}>
      <div style={s.cardTitle}>Riepilogo Importi</div>
      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
        {pricingMode==='kit' && kits.map((kit,ki)=>{
          const qty = parseInt(kit.quantity)||0
          const kitOmaggio = parseFloat(kit.omaggio)||0
          const price = parseFloat(kit.price)||0
          const kitTotal = price*qty
          const productionQty = kitProductionQty(currentOrder,kit)
          const kitDisc = discountMode==='articolo' ? kitLineDiscount(currentOrder,kit) : 0
          return (
            <div key={ki}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:MUTED }}>
                <span>{kit.name||`Kit ${ki+1}`} — € {price.toFixed(2).replace('.', ',')} × {qty||'?'}{ivaEnabled && price>0 && <span style={{ color:CREAM }}> · € {grossUnitPrice(currentOrder, price).toFixed(2).replace('.', ',')} IVA incl.</span>}</span>
                <span style={{ color:CREAM }}>€ {kitTotal.toFixed(2)}</span>
              </div>
              {kitOmaggio > 0 && (
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:MUTED, paddingLeft:14 }}>
                  <span>+ {kitOmaggio} kit in omaggio</span>
                  <span>€ 0,00</span>
                </div>
              )}
              {kitDisc > 0 && (
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:MUTED, paddingLeft:14 }}>
                  <span>sconto{kit.discountType!=='importo' ? ` ${parseFloat(kit.discountValue)||0}%` : ''}</span>
                  <span style={{ color:'#ff8585' }}>− € {kitDisc.toFixed(2)}</span>
                </div>
              )}
              {kitOmaggio > 0 && (
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:MUTED, paddingLeft:14, opacity:0.7 }}>
                  <span>da produrre</span>
                  <span>{qty} + {kitOmaggio} = {productionQty} kit</span>
                </div>
              )}
            </div>
          )
        })}
        {pricingMode==='singolo' && (discountMode==='articolo' || allArticles.some(a=>parseFloat(a.omaggio)>0)) && allArticles.map((art,i)=>{
          const price = parseFloat(art.price)||0
          const pieces = artPieceCount(art)||parseInt(art.estimatedQty)||0
          const artOmaggio = parseFloat(art.omaggio)||0
          const gross = price*pieces
          const disc = discountMode==='articolo' ? artLineDiscount(art) : 0
          if (gross <= 0) return null
          return (
            <div key={i}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:MUTED }}>
                <span>{art.description||`Articolo ${i+1}`} — € {price.toFixed(2).replace('.', ',')} × {pieces} pz</span>
                <span style={{ color:CREAM }}>€ {gross.toFixed(2)}</span>
              </div>
              {artOmaggio > 0 && (
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:MUTED, paddingLeft:14 }}>
                  <span>omaggio {artOmaggio} pz</span>
                  <span style={{ color:'#ff8585' }}>− € {(price*artOmaggio).toFixed(2)}</span>
                </div>
              )}
              {disc > 0 && (
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:MUTED, paddingLeft:14 }}>
                  <span>sconto{art.discountType!=='importo' ? ` ${parseFloat(art.discountValue)||0}%` : ''}</span>
                  <span style={{ color:'#ff8585' }}>− € {disc.toFixed(2)}</span>
                </div>
              )}
            </div>
          )
        })}
        {(pricingMode==='singolo' || discAmount > 0) && (
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:MUTED }}>
            <span>Subtotale</span>
            <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:18, color:GOLD }}>€ {subtotal.toFixed(2)}</span>
          </div>
        )}
        {discAmount > 0 && (
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:MUTED }}>
            <span>{discountMode==='articolo' ? 'Sconto totale' : `Sconto${discountType==='percentuale' ? ` ${parseFloat(discountValue)||0}%` : ''}`}</span>
            <span style={{ color:'#ff8585' }}>− € {discAmount.toFixed(2)}</span>
          </div>
        )}
        {discAmount > 0 && (
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:MUTED }}>
            <span>Imponibile</span>
            <span style={{ color:CREAM }}>€ {(subtotal - discAmount).toFixed(2)}</span>
          </div>
        )}
        {ivaEnabled && (
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:MUTED }}>
            <span>IVA {ivaRate}%</span>
            <span style={{ color:CREAM }}>€ {ivaAmount.toFixed(2)}</span>
          </div>
        )}
        {shipAmount > 0 && (
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:MUTED }}>
            <span>Spese di spedizione</span>
            <span style={{ color:CREAM }}>€ {shipAmount.toFixed(2)}</span>
          </div>
        )}
        <div style={{ display:'flex', justifyContent:'space-between', paddingTop:8, borderTop:`1px solid ${BORDER}` }}>
          <span style={{ fontSize:11, letterSpacing:2, color:GOLD }}>TOTALE</span>
          <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:26, color:GOLD }}>€ {total.toFixed(2)}</span>
        </div>
      </div>
    </div>
  )

  return (<>
    <div style={{maxWidth:960}}>
      <div style={s.topBar}>
        <div>
          <div style={s.pageTitle}>{editOrder?'Modifica Ordine':reorderFrom?'Riordino':'Nuovo Ordine'}{prefillClient?' · '+prefillClient.name:''}{reorderFrom?' · '+(club||'—'):''}</div>
          <div style={s.pageSub}>{reorderFrom?`Da ordine ${reorderFrom.sourceId}`:(editOrder?.id||'Nuovo')} · {toItalianDate(orderDate)}</div>
          <div style={{marginTop:6}}><SaveStatusBadge isDirty={isDirty}/></div>
        </div>
        <div style={{textAlign:'right'}}>
          <div style={{fontSize:11,letterSpacing:2,color:MUTED,marginBottom:4}}>PEZZI TOTALI</div>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:32,color:GOLD,lineHeight:1}}>{totalPieces}</div>
        </div>
      </div>

      <DraftBanner pendingDraft={pendingDraft} onAccept={acceptDraft} onDiscard={discardDraft}/>

      <div style={{display:'flex',marginBottom:36}}>
        {STEPS.map((label,i)=>(
          <div key={label} style={{flex:1,cursor:'pointer'}} onClick={()=>setStep(i+1)}>
            <div style={{height:2,background:i+1<=step?GOLD:'rgba(255,255,255,0.13)',marginBottom:6,transition:'all 0.3s'}}/>
            <div style={{fontSize:11,letterSpacing:2,color:i+1<=step?GOLD:MUTED,textTransform:'uppercase'}}>{label}</div>
          </div>
        ))}
      </div>

      {/* ── STEP 1 ── */}
      {step===1 && <div>
        {!editOrder && clients.length > 0 && (
          <div style={s.card}>
            <div style={s.cardTitle}>Cliente esistente</div>
            <ClientSearch clients={clients} inputStyle={inp} onSelect={c => {
              setClub(c.name)
              setClientId(c.id || null)
              setContact(c.contact || '')
              setEmail(c.email || '')
              setPhone(c.phone || '')
              setAddress(c.address || '')
              setCity(c.city || '')
              setCountry(c.country || 'Italia')
            }}/>
            <div style={{fontSize:11,color:MUTED,marginTop:8}}>Seleziona un cliente per pre-compilare i campi — puoi modificarli prima di salvare</div>
          </div>
        )}
        <div style={{...s.card, background:'rgba(184,150,90,0.11)', border:`1px solid rgba(184,150,90,0.33)`}}>
          <div style={s.cardTitle}>Nota Ordine</div>
          <input style={inp} value={orderNote} onChange={e=>setOrderNote(e.target.value)} placeholder="Es. Ordine effettuato da Fabian Arnold per conto di MTC"/>
          <div style={{fontSize:11,color:MUTED,marginTop:8}}>Nota in evidenza sul singolo ordine — compare nel riepilogo, nel dettaglio e nei PDF. Il campo Referente qui sotto resta invece salvato sulla scheda cliente.</div>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>Dati Club / Cliente</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
            <div><label style={s.label}>Nome Club *</label><input style={inp} value={club} onChange={e=>setClub(e.target.value)} placeholder="Es. Tennis Club Milano"/></div>
            <div><label style={s.label}>Referente</label><input style={inp} value={clientContact} onChange={e=>setContact(e.target.value)} placeholder="Es. Mario Rossi"/></div>
            <div><label style={s.label}>Email</label><input style={inp} type="email" value={clientEmail} onChange={e=>setEmail(e.target.value)} placeholder="club@email.com"/></div>
            <div><label style={s.label}>Telefono</label><input style={inp} value={clientPhone} onChange={e=>setPhone(e.target.value)} placeholder="+39 333 000 0000"/></div>
            <div><label style={s.label}>Indirizzo</label><input style={inp} value={clientAddress} onChange={e=>setAddress(e.target.value)} placeholder="Via Roma 1"/></div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
              <div><label style={s.label}>Città</label><input style={inp} value={clientCity} onChange={e=>setCity(e.target.value)} placeholder="Milano"/></div>
              <div><label style={s.label}>Nazione</label><input style={inp} value={clientCountry} onChange={e=>setCountry(e.target.value)} placeholder="Italia"/></div>
            </div>
          </div>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>Date Ordine</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:16}}>
            <DatePicker label="Data Ordine *" value={orderDate} onChange={setOrderDate}/>
            <DatePicker label="Data Consegna Prevista" value={deliveryDate} onChange={setDelivery}/>
            <div><label style={s.label}>Alert preavviso</label>
              <select style={inp} value={alertDays} onChange={e=>setAlertDays(+e.target.value)}>
                {[3,5,7,10,14,21,30].map(d=><option key={d} value={d}>{d} giorni prima</option>)}
              </select>
            </div>
            <DatePicker label="Data Spedizione Reale" value={shippedDate} onChange={setShippedDate}/>
            <DatePicker label="Data Consegna Reale" value={actualDeliveryDate} onChange={setActualDelivery}/>
          </div>
          {(() => {
            const plan = productionPlan({ productionDays: parseInt(productionDays) || null, productionStart, deliveryDate: toItalianDate(deliveryDate) }, sizesSubmittedAt)
            return (
              <div style={{marginTop:18,paddingTop:16,borderTop:`1px solid ${BORDER}`}}>
                <div style={{...s.label,marginBottom:10}}>Tempi di produzione</div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:16,alignItems:'end'}}>
                  <div>
                    <label style={s.label}>Taglie ricevute</label>
                    <div style={{...inp,display:'flex',alignItems:'center',color:plan.receipt?CREAM:MUTED}}>
                      {plan.receipt ? shortDay(plan.receipt) : 'Non ancora dal modulo'}
                    </div>
                  </div>
                  <div><label style={s.label}>Giorni lavorativi</label>
                    <input style={inp} type="number" min={1} max={365} value={productionDays} onChange={e=>setProductionDays(e.target.value)} placeholder={String(DEFAULT_PRODUCTION_DAYS)}/>
                  </div>
                  <DatePicker label="Inizio a mano (vuoto = da ricezione)" value={productionStart} onChange={setProductionStart}/>
                </div>
                <div style={{marginTop:12,fontSize:12,color:MUTED,display:'flex',flexWrap:'wrap',gap:10,alignItems:'center'}}>
                  {plan.ready ? (
                    <>
                      <span>Inizio <span style={{color:CREAM}}>{shortDay(plan.start)}</span>{plan.manualStart?' (a mano)':''} · {plan.days} gg lavorativi → pronto <span style={{color:GOLD}}>{shortDay(plan.ready)}</span></span>
                      {plan.delay !== null && (
                        <span style={{color:plan.delay>0?CLAY:GREEN}}>
                          {plan.delay>0 ? `${plan.delay} gg dopo la consegna prevista` : plan.delay===0 ? 'in linea con la consegna prevista' : `${-plan.delay} gg prima della consegna prevista`}
                        </span>
                      )}
                      {plan.ready !== deliveryDate && (
                        <button type="button" onClick={()=>setDelivery(plan.ready)} style={{...btnStyle(false),padding:'6px 12px',fontSize:11}}>Usa come consegna prevista</button>
                      )}
                    </>
                  ) : (
                    <span>La produzione parte dalla ricezione delle taglie: da lunedì a mercoledì il giorno lavorativo dopo, da giovedì il lunedì successivo.</span>
                  )}
                </div>
              </div>
            )
          })()}
          {shippedDate && actualDeliveryDate && shippedDate > actualDeliveryDate && (
            <div style={{fontSize:11,color:CLAY_TEXT,letterSpacing:1,marginTop:10}}>La spedizione risulta successiva alla consegna. Controlla le date.</div>
          )}
          <div style={{fontSize:11,color:MUTED,letterSpacing:1,marginTop:10}}>Date reali, modificabili anche a posteriori — non vengono forzate a oggi.</div>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>Stato Ordine</div>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            {ORDER_STATUSES.map(st=>(
              <button key={st} onClick={()=>handleStatusChange(st)} style={{ padding:'8px 16px', borderRadius:3, border:'none', cursor:'pointer', fontFamily:"'Josefin Sans',sans-serif", fontSize:11, letterSpacing:2, textTransform:'uppercase', background:status===st?'rgba(184,150,90,0.28)':'rgba(255,255,255,0.08)', color:status===st?GOLD:MUTED, outline:status===st?`1px solid ${GOLD}`:'none' }}>{st}</button>
            ))}
          </div>
          <div style={{marginTop:12}}><span style={badgeStyle(status)}>{status}</span></div>
          {status==='ANNULLATO' && (
            <div style={{marginTop:16,padding:'14px 16px',background:'rgba(138,143,156,0.13)',border:'1px solid rgba(138,143,156,0.39)',borderRadius:6}}>
              <label style={{...s.label,color:'#a3abba'}}>Motivo annullamento{cancelDate?` · ${cancelDate}`:''}</label>
              <textarea rows={2} style={{...inp,resize:'vertical'}} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder="Es. Cliente ha rinunciato — errore nostro sui tempi di consegna..."/>
              <div style={{fontSize:11,color:MUTED,letterSpacing:1,marginTop:8}}>Promemoria interno · escluso da fatturato e pezzi prodotti</div>
            </div>
          )}
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>Note per il Cliente</div>
          <textarea rows={3} style={{...inp,resize:'vertical'}} value={clientNotes} onChange={e=>setCN(e.target.value)} placeholder="Es. Consegna stimata 35 gg lavorativi..."/>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>⚠ Note Produzione (uso interno)</div>
          <textarea rows={3} style={{...inp,resize:'vertical',borderColor:'rgba(196,98,58,0.45)'}} value={productionNotes} onChange={e=>setPN(e.target.value)} placeholder="Es. Piping bianco manica raglan..."/>
          <div style={{fontSize:11,color:CLAY_TEXT,letterSpacing:1,marginTop:8}}>Solo nel PDF Produzione</div>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>Tipo Ordine</div>
          <div style={{display:'flex',gap:10}}>
            {[['istituzionale','Istituzionale'],['soci','Soci / Shop']].map(([val,label])=>(
              <button key={val} onClick={()=>setOrderType(val)} style={{padding:'10px 28px',borderRadius:3,border:`1px solid ${orderType===val?GOLD:BORDER}`,background:orderType===val?'rgba(184,150,90,0.17)':'transparent',color:orderType===val?GOLD:MUTED,cursor:'pointer',fontSize:11,letterSpacing:2,textTransform:'uppercase',fontWeight:600}}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>Opzioni PDF Cliente</div>
          <label style={{display:'flex',alignItems:'center',gap:12,cursor:'pointer'}}>
            <div onClick={()=>setShowTotal(!showTotal)} style={{width:40,height:22,borderRadius:11,position:'relative',cursor:'pointer',background:showTotal?GOLD:'rgba(255,255,255,0.17)',transition:'background 0.2s'}}>
              <div style={{position:'absolute',top:3,left:showTotal?21:3,width:16,height:16,borderRadius:'50%',background:'white',transition:'left 0.2s'}}/>
            </div>
            <span style={{fontSize:12,color:CREAM}}>Mostra totale nel PDF Cliente</span>
            <span style={{fontSize:11,color:MUTED}}>{showTotal?'Sì':'No'}</span>
          </label>
        </div>
        <div style={{display:'flex',justifyContent:'flex-end',gap:12,marginTop:8}}>
          <button style={btnStyle(false)} onClick={async ()=>(await confirmDiscardIfDirty()) && setView('orders')}>Annulla</button>
          <button style={btnStyle(true)} onClick={()=>setStep(2)}>Continua →</button>
        </div>
      </div>}

      {/* ── STEP 2 ── */}
      {step===2 && <div>
        {reorderFrom && (
          <div style={{...s.card, background:'rgba(184,150,90,0.11)', border:`1px solid rgba(184,150,90,0.33)`}}>
            <div style={{fontSize:12,color:CREAM}}>
              Articoli, colori e prezzi ripresi dall'ordine <strong>{reorderFrom.sourceId}</strong> — verifica i prezzi prima di confermare, potrebbero essere cambiati nel frattempo. Quantità e taglie sono vuote: vanno compilate per questo riordino.
            </div>
          </div>
        )}
        <div style={s.card}>
          <div style={s.cardTitle}>Modalità Pricing</div>
          <div style={{display:'flex',gap:10,marginBottom:16}}>
            {['singolo','kit'].map(mode=>(
              <button key={mode} style={{padding:'10px 28px',borderRadius:3,border:`1px solid ${pricingMode===mode?GOLD:BORDER}`,background:pricingMode===mode?'rgba(184,150,90,0.17)':'transparent',color:pricingMode===mode?GOLD:MUTED,cursor:'pointer',fontSize:11,letterSpacing:2,textTransform:'uppercase',fontWeight:600}}
                onClick={()=>setPM(mode)}>{mode==='singolo'?'Articolo singolo':'Prezzo per Kit'}</button>
            ))}
          </div>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>IVA</div>
          <label style={{display:'flex',alignItems:'center',gap:12,cursor:'pointer'}}>
            <div onClick={()=>setIvaEnabled(!ivaEnabled)} style={{width:40,height:22,borderRadius:11,position:'relative',cursor:'pointer',background:ivaEnabled?GOLD:'rgba(255,255,255,0.17)',transition:'background 0.2s'}}>
              <div style={{position:'absolute',top:3,left:ivaEnabled?21:3,width:16,height:16,borderRadius:'50%',background:'white',transition:'left 0.2s'}}/>
            </div>
            <span style={{fontSize:12,color:CREAM}}>Applica IVA 22%</span>
            <span style={{fontSize:11,color:MUTED}}>{ivaEnabled?'Sì':'No'}</span>
          </label>
        </div>
        <div style={s.card}>
          <div style={s.cardTitle}>Sconto</div>
          <div style={{display:'flex',gap:10,marginBottom:discountMode==='nessuno'?0:16,flexWrap:'wrap'}}>
            {[['nessuno','Nessuno'],['ordine','Intero ordine'],['articolo',pricingMode==='kit'?'Per kit':'Per articolo']].map(([val,label])=>(
              <button key={val} onClick={()=>setDiscountMode(val)} style={{padding:'10px 28px',borderRadius:3,border:`1px solid ${discountMode===val?GOLD:BORDER}`,background:discountMode===val?'rgba(184,150,90,0.17)':'transparent',color:discountMode===val?GOLD:MUTED,cursor:'pointer',fontSize:11,letterSpacing:2,textTransform:'uppercase',fontWeight:600}}>
                {label}
              </button>
            ))}
          </div>
          {discountMode==='ordine' && (
            <DiscountFields type={discountType} value={discountValue}
              onChange={(f,v)=>f==='discountType'?setDiscountType(v):setDiscountValue(v)}/>
          )}
          {discountMode==='articolo' && (
            <div style={{fontSize:11,color:MUTED}}>
              Imposta lo sconto su ogni {pricingMode==='kit'?'kit':'articolo'} qui sotto. Le righe lasciate a zero non vengono scontate.
            </div>
          )}
          {discAmount > 0 && (
            <div style={{marginTop:12,fontSize:11,color:MUTED}}>
              Sconto applicato sul subtotale (imponibile): <span style={{color:'#ff8585'}}>− € {discAmount.toFixed(2)}</span>
            </div>
          )}
        </div>

        {kits.map((kit,ki)=>(
          <div key={ki} style={{...s.card,border:`1px solid rgba(184,150,90,0.33)`}}>
            {pricingMode==='kit' && <div style={{display:'grid',gridTemplateColumns:'1fr 140px 140px 140px',gap:16,marginBottom:20,alignItems:'end'}}>
              <div><label style={s.label}>Nome Kit</label><input style={inp} value={kit.name} onChange={e=>updateKit(ki,'name',e.target.value)} placeholder="Es. Kit Scuola Tennis"/></div>
              <div><label style={s.label}>Prezzo €</label><input type="number" style={inp} value={kit.price} onChange={e=>updateKit(ki,'price',e.target.value)} placeholder="85"/>
                {ivaEnabled && parseFloat(kit.price)>0 && <div style={{ fontSize:11, color:GOLD, marginTop:4 }}>= € {grossUnitPrice(currentOrder, kit.price).toFixed(2).replace('.', ',')} IVA incl.</div>}</div>
              <div>
                <label style={s.label}>Quantità *</label>
                <input type="number" min="1" style={{...inp,borderColor:!kit.quantity?'rgba(184,150,90,0.5)':undefined}} value={kit.quantity} onChange={e=>updateKit(ki,'quantity',e.target.value)} placeholder="Es. 50"/>
              </div>
              <div>
                <label style={s.label}>Kit omaggio (in più)</label>
                <input type="number" min="0" step="1" style={{...inp,borderColor:parseFloat(kit.omaggio)>0?'rgba(196,98,58,0.6)':undefined}} value={kit.omaggio} onChange={e=>updateKit(ki,'omaggio',e.target.value)} placeholder="0"/>
                {parseFloat(kit.omaggio)>0 && <div style={{ fontSize:11, color:CLAY_TEXT, marginTop:4 }}>Da produrre: {kitProductionQty(currentOrder,kit)} kit</div>}
              </div>
            </div>}
            {pricingMode==='kit' && discountMode==='articolo' && (
              <div style={{marginBottom:20,paddingBottom:16,borderBottom:`1px solid ${BORDER}`}}>
                <DiscountFields type={kit.discountType} value={kit.discountValue}
                  onChange={(f,v)=>updateKit(ki,f,v)} compact/>
                {kitLineDiscount(currentOrder,kit) > 0 && (
                  <div style={{marginTop:8,fontSize:11,color:MUTED}}>
                    € {kitLineBase(currentOrder,kit).toFixed(2)} <span style={{color:'#ff8585'}}>− € {kitLineDiscount(currentOrder,kit).toFixed(2)}</span> = € {(kitLineBase(currentOrder,kit)-kitLineDiscount(currentOrder,kit)).toFixed(2)}
                  </div>
                )}
              </div>
            )}
            <div style={{fontSize:11,letterSpacing:3,color:MUTED,marginBottom:14}}>{pricingMode==='kit'?'ARTICOLI NEL KIT':'ARTICOLI'}</div>
            {kit.articles.map((art,ai)=>(
              <div key={ai} style={{background:'rgba(255,255,255,0.05)',border:`1px solid ${BORDER}`,borderRadius:8,padding:'14px',marginBottom:10}}>
                <div style={{display:'grid',gridTemplateColumns:'1fr 160px 1fr 1fr 1fr',gap:10,marginBottom:10,alignItems:'end'}}>
                  <div><label style={s.label}>Categoria</label><select style={inp} value={art.category} onChange={e=>updateArt(ki,ai,'category',e.target.value)}>{withCurrent(CATEGORIES, art.category).map(c=><option key={c}>{c}</option>)}</select></div>
                  <SpAutocomplete
                    value={art.sp}
                    category={art.category}
                    inputStyle={inp}
                    onSelect={product => {
                      setKits(kits.map((k,i) => i!==ki ? k : { ...k, articles: k.articles.map((a,j) => j!==ai ? a : { ...a, sp: product.code, description: product.description, category: product.category }) }))
                    }}
                  />
                  <div><label style={s.label}>Descrizione *</label><input style={inp} value={art.description} onChange={e=>updateArt(ki,ai,'description',e.target.value)} placeholder="Felpa zip cappuccio"/></div>
                  <div><label style={s.label}>Colore / Pantone</label><input style={inp} value={art.color} onChange={e=>updateArt(ki,ai,'color',e.target.value)} placeholder="Navy/Cream"/></div>
                  <div><label style={s.label}>Linea</label><select style={inp} value={art.line} onChange={e=>updateArt(ki,ai,'line',e.target.value)}>{withCurrent(LINES, art.line).map(l=><option key={l}>{l}</option>)}</select></div>
                </div>
                <div style={{display:'grid',gridTemplateColumns:pricingMode==='singolo'?'140px 100px 1fr':'100px 1fr',gap:10,alignItems:'end'}}>
                  {pricingMode==='singolo' && <div><label style={s.label}>Prezzo unitario €</label><input type="number" style={inp} value={art.price} onChange={e=>updateArt(ki,ai,'price',e.target.value)} placeholder="28"/></div>}
                  <div>
                    <label style={s.label}>Pz Omaggio</label>
                    <input type="number" min="0" style={{...inp,borderColor:art.omaggio>0?'rgba(196,98,58,0.6)':undefined}} value={art.omaggio||''} onChange={e=>updateArt(ki,ai,'omaggio',parseInt(e.target.value)||0)} placeholder="0"/>
                  </div>
                  <div><label style={s.label}>Note articolo</label><input style={inp} value={art.notes||''} onChange={e=>updateArt(ki,ai,'notes',e.target.value)} placeholder="Es. logo ricamato fronte sinistra, manica raglan..."/></div>
                </div>
                {pricingMode==='singolo' && discountMode==='articolo' && (
                  <div style={{marginTop:10,paddingTop:10,borderTop:`1px solid ${BORDER}`}}>
                    <DiscountFields type={art.discountType} value={art.discountValue}
                      onChange={(f,v)=>updateArt(ki,ai,f,v)} compact/>
                    {artLineDiscount(art) > 0 && (
                      <div style={{marginTop:8,fontSize:11,color:MUTED}}>
                        € {artLineBase(art).toFixed(2)} <span style={{color:'#ff8585'}}>− € {artLineDiscount(art).toFixed(2)}</span> = € {(artLineBase(art)-artLineDiscount(art)).toFixed(2)}
                      </div>
                    )}
                  </div>
                )}
                <div style={{display:'flex',gap:8,marginTop:10}}>
                  {/* ── DUPLICATE BUTTON ── */}
                  <button style={{...btnGoldStyle,padding:'5px 14px',fontSize:11}} onClick={()=>duplicateArt(ki,ai)} title="Duplica articolo">
                    ⧉ Duplica
                  </button>
                  {kit.articles.length>1 && <button style={{...btnStyle(false),padding:'5px 10px',fontSize:11,color:CLAY_TEXT}} onClick={()=>removeArt(ki,ai)}>Rimuovi</button>}
                </div>
              </div>
            ))}
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:6}}>
              <button style={{...btnGoldStyle,padding:'7px 16px',fontSize:11}} onClick={()=>addArt(ki)}>+ Articolo</button>
              {kits.length>1 && <button style={{...btnStyle(false),padding:'7px 14px',fontSize:11,color:CLAY_TEXT}} onClick={()=>removeKit(ki)}>Rimuovi kit</button>}
            </div>
          </div>
        ))}
        {pricingMode==='kit' && <button style={{...btnGoldStyle,marginBottom:16}} onClick={addKit}>+ Aggiungi Kit</button>}
        <TotalBox/>
        <NavBtns prev={()=>setStep(1)} next={()=>setStep(3)} nextDisabled={!canGo2}/>
      </div>}

      {/* ── STEP 3 ── */}
      {step===3 && <div>
        {kits.map((kit,ki)=>kit.articles.map((art,ai)=>{
          const adT=ADULT_SIZES.reduce((s,sz)=>s+(art.sizes.adult?.[sz]||0),0)
          const kiT=KIDS_SIZES.reduce((s,sz)=>s+(art.sizes.kids?.[sz]||0),0)
          const uni=art.sizes.uni||0
          return (
            <div key={`${ki}-${ai}`} style={{...s.card,marginBottom:20}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:22}}>
                <div style={{display:'flex',alignItems:'center',gap:14}}>
                  <span style={{background:'rgba(26,39,68,0.9)',color:GOLD,padding:'5px 14px',fontSize:11,letterSpacing:2,borderRadius:2,border:`1px solid ${BORDER}`}}>{art.sp||'—'}</span>
                  <div>
                    <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,color:CREAM}}>{art.description}</div>
                    <div style={{fontSize:11,color:CLAY_TEXT,marginTop:2}}>{art.color}</div>
                    {art.notes && <div style={{fontSize:11,color:MUTED,marginTop:2,fontStyle:'italic'}}>{art.notes}</div>}
                  </div>
                </div>
                <div style={{textAlign:'right'}}>
                  <div style={{fontSize:11,color:MUTED,letterSpacing:2}}>TOT.</div>
                  <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:30,color:GOLD,lineHeight:1}}>{adT+kiT+uni}</div>
                </div>
              </div>
              <div style={{marginBottom:20}}>
                <div style={{fontSize:11,letterSpacing:3,color:MUTED,marginBottom:12}}>TAGLIA UNICA</div>
                <div style={{display:'flex',gap:10,alignItems:'flex-end'}}>
                  <div style={{textAlign:'center'}}>
                    <div style={sizeLabel(uni)}>TU</div>
                    <input type="number" min="0" style={sizeCell(uni)} value={uni} onChange={e=>updateUni(ki,ai,e.target.value)}/>
                  </div>
                  <div style={{fontSize:11,color:MUTED,paddingBottom:10}}>per articoli senza taglia (es. cappellini, sciarpe, accessori)</div>
                </div>
              </div>
              <div style={{marginBottom:20}}>
                <div style={{fontSize:11,letterSpacing:3,color:MUTED,marginBottom:12}}>TAGLIE ADULTO</div>
                <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'flex-end'}}>
                  {ADULT_SIZES.map(sz=>(<div key={sz} style={{textAlign:'center'}}>
                    <div style={sizeLabel(art.sizes.adult?.[sz])}>{sz}</div>
                    <input type="number" min="0" style={sizeCell(art.sizes.adult?.[sz])} value={art.sizes.adult?.[sz]||0} onChange={e=>updateSz(ki,ai,'adult',sz,e.target.value)}/>
                  </div>))}
                  <div style={{borderLeft:`1px solid ${BORDER}`,paddingLeft:14,marginLeft:4}}>
                    <div style={{fontSize:11,color:MUTED,marginBottom:6}}>TOT</div>
                    <div style={{width:58,height:40,display:'flex',alignItems:'center',justifyContent:'center',fontFamily:"'Cormorant Garamond',serif",fontSize:24,color:GOLD}}>{adT}</div>
                  </div>
                </div>
              </div>
              <div>
                <div style={{fontSize:11,letterSpacing:3,color:MUTED,marginBottom:12}}>TAGLIE BAMBINO</div>
                <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'flex-end'}}>
                  {KIDS_SIZES.map(sz=>(<div key={sz} style={{textAlign:'center'}}>
                    <div style={sizeLabel(art.sizes.kids?.[sz])}>{sz}</div>
                    <input type="number" min="0" style={sizeCell(art.sizes.kids?.[sz])} value={art.sizes.kids?.[sz]||0} onChange={e=>updateSz(ki,ai,'kids',sz,e.target.value)}/>
                  </div>))}
                  <div style={{borderLeft:`1px solid ${BORDER}`,paddingLeft:14,marginLeft:4}}>
                    <div style={{fontSize:11,color:MUTED,marginBottom:6}}>TOT</div>
                    <div style={{width:58,height:40,display:'flex',alignItems:'center',justifyContent:'center',fontFamily:"'Cormorant Garamond',serif",fontSize:24,color:GOLD}}>{kiT}</div>
                  </div>
                </div>
              </div>
            </div>
          )
        }))}
        <NavBtns prev={()=>setStep(2)} next={()=>setStep(4)} nextLabel="Pagamenti →" withSave/>
      </div>}

      {/* ── STEP 4 ── */}
      {step===4 && <div>
        <PaymentsPanel payments={payments} setPayments={setPayments} orderTotal={total} shipping={shipping} setShipping={setShipping} order={currentOrder} clientTerms={clientTerms} onInstallmentsGranted={setInstallmentsGranted} negotiation={editOrder?.negotiation}/>
        <NavBtns prev={()=>setStep(3)} next={()=>setStep(5)} nextLabel="Riepilogo →" withSave/>
      </div>}

      {/* ── STEP 5 ── */}
      {step===5 && <div>
        <div style={s.card}>
          <div style={s.cardTitle}>Riepilogo Ordine</div>
          {orderNote && (
            <div style={{marginBottom:20,padding:'12px 16px',background:'rgba(184,150,90,0.14)',border:`1px solid rgba(184,150,90,0.45)`,borderRadius:6}}>
              <div style={{fontSize:11,letterSpacing:2,color:GOLD,marginBottom:6}}>NOTA ORDINE</div>
              <div style={{fontSize:13,color:CREAM}}>{orderNote}</div>
            </div>
          )}
          <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:20}}>
            {[
              {l:'CLUB',v:club||'—',serif:true},
              {l:'PEZZI',v:totalPieces,serif:true,color:GOLD},
              pricingMode==='kit'?{l:'QUANTITÀ TOTALE',v:kits.reduce((s,k)=>s+(parseInt(k.quantity)||0),0)||'—',serif:true,color:GOLD}:{l:'ARTICOLI',v:allArticles.length,serif:true},
              {l:'STATO',badge:status},
            ].map(item=>(
              <div key={item.l}>
                <div style={{fontSize:11,color:MUTED,letterSpacing:2,marginBottom:6}}>{item.l}</div>
                {item.badge?<span style={badgeStyle(item.badge)}>{item.badge}</span>:<div style={{fontFamily:item.serif?"'Cormorant Garamond',serif":undefined,fontSize:item.serif?20:14,color:item.color||CREAM}}>{item.v}</div>}
              </div>
            ))}
          </div>
          <div style={{marginBottom:20,paddingTop:16,borderTop:'1px solid rgba(255,255,255,0.1)'}}>
            <div style={{fontSize:11,color:MUTED,letterSpacing:2,marginBottom:10}}>MODIFICA STATO ORDINE</div>
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              {ORDER_STATUSES.map(st=>(
                <button key={st} onClick={()=>handleStatusChange(st)} style={{ padding:'8px 16px', borderRadius:3, border:'none', cursor:'pointer', fontFamily:"'Josefin Sans',sans-serif", fontSize:11, letterSpacing:2, textTransform:'uppercase', background:status===st?'rgba(184,150,90,0.28)':'rgba(255,255,255,0.08)', color:status===st?GOLD:MUTED, outline:status===st?`1px solid ${GOLD}`:'none' }}>{st}</button>
              ))}
            </div>
            {status==='ANNULLATO' && (
              <div style={{marginTop:16,padding:'14px 16px',background:'rgba(138,143,156,0.13)',border:'1px solid rgba(138,143,156,0.39)',borderRadius:6}}>
                <label style={{...s.label,color:'#a3abba'}}>Motivo annullamento{cancelDate?` · ${cancelDate}`:''}</label>
                <textarea rows={2} style={{...inp,resize:'vertical'}} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder="Es. Cliente ha rinunciato — errore nostro sui tempi di consegna..."/>
                <div style={{fontSize:11,color:MUTED,letterSpacing:1,marginTop:8}}>Promemoria interno · escluso da fatturato e pezzi prodotti</div>
              </div>
            )}
          </div>
          <TotalBox/>
          {payments.length>0 && (
            <div style={{marginTop:12,padding:'12px 16px',background:'rgba(74,158,110,0.11)',border:`1px solid rgba(74,158,110,0.25)`,borderRadius:6}}>
              <div style={{fontSize:11,letterSpacing:2,color:GREEN_TEXT,marginBottom:8}}>SITUAZIONE PAGAMENTI</div>
              <div style={{display:'flex',gap:24}}>
                <div><div style={{fontSize:11,color:MUTED}}>Incassato</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:GREEN_TEXT}}>€ {totalPaid.toFixed(2)}</div></div>
                <div><div style={{fontSize:11,color:MUTED}}>In sospeso</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:GOLD}}>€ {totalPend.toFixed(2)}</div></div>
                <div><div style={{fontSize:11,color:MUTED}}>Residuo</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:residual>0?CLAY:MUTED}}>€ {residual.toFixed(2)}</div></div>
              </div>
            </div>
          )}
          {showDelivery && (
            <div style={{marginTop:12,padding:'14px 16px',background:'rgba(90,130,184,0.11)',border:'1px solid rgba(90,130,184,0.33)',borderRadius:6}}>
              <div style={{fontSize:11,letterSpacing:2,color:'#8fbcf0',marginBottom:12}}>CONSEGNE ARTICOLI</div>
              <div style={{display:'flex',flexDirection:'column',gap:2,marginBottom:12}}>
                {deliveryArtList.map(({art,ki,ai})=>(
                  <div key={`${ki}-${ai}`} style={{display:'flex',alignItems:'center',gap:12,padding:'8px 0',borderBottom:'1px solid rgba(255,255,255,0.08)'}}>
                    <div onClick={()=>toggleDelivered(ki,ai)} style={{width:22,height:22,borderRadius:'50%',cursor:'pointer',border:`2px solid ${art.delivered?GREEN:BORDER}`,background:art.delivered?GREEN:'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,transition:'all 0.2s'}}>
                      {art.delivered&&<span style={{color:'white',fontSize:12,lineHeight:1}}>✓</span>}
                    </div>
                    <div style={{flex:1}}>
                      <div style={{fontSize:13,color:art.delivered?GREEN:CREAM}}>{art.description||'—'}</div>
                      <div style={{fontSize:11,color:MUTED}}>{art.sp}{art.color?` · ${art.color}`:''}{art.delivered&&shippedOn[art.id]?` · spedito il ${shippedOn[art.id].slice(0,5)}`:''}</div>
                    </div>
                    <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:art.delivered?GREEN:GOLD}}>{artPieceCount(art)} pz</div>
                  </div>
                ))}
              </div>
              <div style={{display:'flex',gap:24,paddingTop:10,borderTop:'1px solid rgba(255,255,255,0.1)'}}>
                <div><div style={{fontSize:11,color:MUTED}}>Articoli consegnati</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:GREEN_TEXT}}>{deliveredCount}/{deliveryArtList.length}</div></div>
                <div><div style={{fontSize:11,color:MUTED}}>Pz consegnate</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:GREEN_TEXT}}>{deliveredPieces}</div></div>
                <div><div style={{fontSize:11,color:MUTED}}>Pz rimanenti</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:pendingPieces>0?GOLD:MUTED}}>{pendingPieces}</div></div>
              </div>
              {deliveries.length > 0 && (
                <div style={{marginTop:14,paddingTop:12,borderTop:'1px solid rgba(255,255,255,0.1)'}}>
                  <div style={{fontSize:11,letterSpacing:2,color:'#8fbcf0',marginBottom:6}}>SPEDIZIONI REGISTRATE</div>
                  {[...deliveries].sort((a,b)=>(fromItalianDate(b.date)||'').localeCompare(fromItalianDate(a.date)||'')).map(d=>{
                    const arts = allArticles.filter(a=>(d.articles||[]).includes(a.id))
                    return (
                      <div key={d.id} style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',padding:'8px 0',borderBottom:'1px solid rgba(255,255,255,0.08)'}}>
                        <div style={{flex:1,minWidth:180,fontSize:13,color:CREAM}}>
                          Spedita il {d.date} <span style={{fontSize:11,color:MUTED}}>· {arts.length} articol{arts.length===1?'o':'i'} · {arts.reduce((s,a)=>s+artPieceCount(a),0)} pz</span>
                        </div>
                        <div style={{width:190}}>
                          <DatePicker value={fromItalianDate(d.arrived)||''} placeholder="In viaggio · segna arrivo"
                            onChange={v=>saveArrival(d, v)}
                            triggerStyle={{padding:'5px 10px',fontSize:12,borderColor:d.arrived?GREEN:undefined,color:d.arrived?GREEN:undefined}}/>
                        </div>
                        {/* La bolla di quella spedizione, con la sua data: identica a quella consegnata */}
                        <button disabled={!arts.length} onClick={()=>buildDeliveryPdf(currentOrder, arts, d.date).then(b=>shareOrDownload(b, deliveryPdfName(currentOrder))).catch(e => { console.error('Bolla:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })}
                          style={{padding:'4px 10px',fontSize:11,background:'transparent',border:'1px solid rgba(122,174,232,0.52)',color:'#8fbcf0',borderRadius:4,cursor:arts.length?'pointer':'default'}}>↓ Bolla</button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
          {saveError && <div style={{marginTop:12,padding:'10px 16px',background:'rgba(239,68,68,0.14)',border:'1px solid rgba(239,68,68,0.39)',borderRadius:6,color:'#ff8585',fontSize:12}}>{saveError}</div>}
        </div>
        <div style={{display:'flex',gap:10,justifyContent:'space-between',marginTop:8,flexWrap:'wrap'}}>
          <button style={btnStyle(false)} onClick={()=>setStep(4)}>← Indietro</button>
          <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
            <button style={{...btnStyle(false),color:'#8fbcf0',border:'1px solid rgba(122,174,232,0.39)',background:'rgba(122,174,232,0.1)'}} onClick={()=>exportSizesCSV(currentOrder)}>↓ CSV</button>
            <button style={{...btnGoldStyle,borderColor:CLAY,color:CLAY_TEXT}} onClick={()=>buildProductionPdf(currentOrder).then(b=>shareOrDownload(b, productionPdfName(currentOrder))).catch(e => { console.error('Scheda produzione:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })}>↓ PDF Prod.</button>
            <button style={btnGoldStyle} onClick={()=>buildClientPdf(currentOrder).then(b=>shareOrDownload(b, clientPdfName(currentOrder))).catch(e=>{ console.error('PDF cliente:', e); showAlert({ title:'PDF non creato', body:['Riprova tra poco.'] }) })}>↓ PDF Cliente</button>
            <button style={btnGoldStyle} onClick={()=>buildRecapPdf(currentOrder, sizesSubmittedAt).then(b=>shareOrDownload(b, recapPdfName(currentOrder))).catch(e=>{ console.error('Riepilogo taglie:', e); showAlert({ title:'PDF non creato', body:['Riprova tra poco.'] }) })}>↓ Riepilogo taglie</button>
            <button style={{...btnGoldStyle,borderColor:'#8fbcf0',color:'#8fbcf0'}} onClick={()=>status==='CONSEGNA PARZIALE'?setShowBollaModal(true):buildDeliveryPdf(currentOrder).then(b=>shareOrDownload(b, deliveryPdfName(currentOrder))).catch(e => { console.error('Bolla:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })}>↓ Bolla</button>
            <button style={{...btnStyle(false),opacity:saving?0.5:1}} onClick={()=>handleSave(false)} disabled={saving}>{saving?'Salvataggio...':'Salva'}</button>
            <button style={{...btnStyle(true),opacity:saving?0.5:1}} onClick={()=>handleSave(true)} disabled={saving}>{saving?'Salvataggio...':'✓ Conferma Ordine'}</button>
          </div>
        </div>
      </div>}
    </div>
    {showBollaModal && <BollaModal order={currentOrder} onClose={() => setShowBollaModal(false)} onOrderUpdate={next => {
      // Solo l'esito della spedizione: le modifiche non salvate del modulo restano
      setKits(prev => applyDeliveryUpdate({ id: next.id, kits: prev }, next).kits)
      setDeliveries(next.deliveries || [])
      setStatus(next.status)
      if (!shippedDate && next.shippedDate) setShippedDate(fromItalianDate(next.shippedDate))
      onDeliveryUpdate?.(next)
    }} />}
  </>)
}
