import { useState, useEffect, useRef, useMemo } from 'react'
import { ordersOfClient } from '../lib/clientStats.js'
import { isConfirmed } from '../utils/helpers.js'
import { paymentRating, paymentHabits } from '../utils/payments.js'
import RowMenu from '../components/RowMenu.jsx'
import useAnchor from '../components/useAnchor.js'
import OrderFormModal from '../components/OrderFormModal.jsx'
import { MUTED, CREAM, BORDER, ADULT_SIZES, KIDS_SIZES, CATEGORIES, LINES, ORDER_STATUSES, STATUS_COLORS, withCurrent, RAISED, LINE, LINE_SOFT, ALERT_SOFT, ALERT_LINE, ALERT, LINE_STRONG, FAINT, INK, SUCCESS, SURFACE, BRASS, ROW_HOVER, SIDEBAR_ACTIVE, SIDEBAR_HOVER, statusLabel, SANS, SERIF, NUMS } from '../tokens.js'
import { s, btnStyle, badgeStyle } from '../tokens.js'
import { artPieceCount, orderSubtotal, orderIVA, orderShipping, orderDiscount, orderTotal as calcOrderTotal,
         artLineBase, artLineDiscount, kitLineBase, kitLineDiscount, kitProductionQty, grossUnitPrice, applyDeliveryUpdate, formatEuro, daysUntilDelivery } from '../utils/helpers.js'
import { buildProductionPdf, productionPdfName } from '../utils/pdfProduction.js'
import { buildClientPdf, clientPdfName } from '../utils/pdfClient.js'
import { buildRecapPdf, recapPdfName } from '../utils/pdfRecap.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { buildDeliveryPdf, deliveryPdfName } from '../utils/pdfDelivery.js'
import { exportSizesCSV }        from '../utils/exportCSV.js'
import { createOrder, updateOrder, generateOrderId, saveProductionPlan, saveDelayNote, setDeliveryArrival, syncShippingStatus } from '../lib/dataService.js'
import { workingDaysBetween } from '../lib/shipping.js'
import { pendingFormWarning, syncFormLabels, fetchOrderFormFor } from '../lib/orderForms.js'
import { productionPlan, shortDay, DEFAULT_PRODUCTION_DAYS } from '../lib/production.js'
import { DOC } from '../lib/documents.js'
import { DELAY_CAUSES, delayInfo } from '../lib/delay.js'
import { askConfirm, showAlert } from '../components/ConfirmDialog.jsx'
import PaymentsPanel             from '../components/PaymentsPanel.jsx'
import BollaModal                from '../components/BollaModal.jsx'
import DeliveryInfo              from '../components/DeliveryInfo.jsx'
import SpAutocomplete            from '../components/SpAutocomplete.jsx'
import DiscountFields            from '../components/DiscountFields.jsx'
import DatePicker, { toItalianDate, fromItalianDate } from '../components/DatePicker.jsx'
import { DraftBanner, SaveStatusBadge } from '../components/DraftStatus.jsx'
import { useDraftRecovery }      from '../hooks/useDraftRecovery.js'
import { IssueModal, IssuesNotice, useClientIssues } from '../components/ClientIssues.jsx'
import { KitMarginCard } from '../components/KitMargin.jsx'
import { relevantIssues, blockingIssues, orderArticles, tagLabel, scopeLabel } from '../utils/issues.js'
import ShipNotice from '../components/ShipNotice.jsx'
import { orderNotice } from '../lib/shipNotice.js'

const TABS = ['Cliente e note', 'Articoli e prezzi', 'Taglie', 'Pagamenti', 'Consegne']

const hint = { fontSize: 12, color: FAINT, marginTop: 6, lineHeight: 1.5 }
// Campo di un form: etichetta normale sopra, cella di una griglia.
function Field({ label, children, span, note }) {
  return (
    <div style={{ gridColumn: span ? `span ${span}` : undefined, minWidth: 0 }}>
      {label && <label style={s.label}>{label}</label>}
      {children}
      {note && <div style={hint}>{note}</div>}
    </div>
  )
}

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
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1000, background: RAISED, border: `1px solid ${BORDER}`, borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,0.4)', maxHeight: 240, overflowY: 'auto' }}>
          {filtered.map(c => (
            <div key={c.name} onMouseDown={() => { onSelect(c); setQuery(''); setOpen(false) }}
              style={{ padding: '10px 16px', cursor: 'pointer', borderBottom: `1px solid ${LINE}` }}
              onMouseEnter={e => e.currentTarget.style.background = RAISED}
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

export default function NewOrder({ editOrder, setView, onSaved, prefillClient, reorderFrom, clients = [], orders = [], onResolveClientId, onDeliveryUpdate }) {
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
  const [delayCause,setDelayCause] = useState(editOrder?.delayCause || '')
  const [delayNote,setDelayNote]   = useState(editOrder?.delayNote || '')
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
  const [savedAt,setSavedAt]       = useState(null)
  const [saveError,setSaveError]   = useState(null)
  const [showBollaModal,setShowBollaModal] = useState(false)
  // Solo interfaccia: riga della tabella aperta in modifica, pannello sconto, modulo taglie
  const [openRow,setOpenRow]       = useState(() => (src?.kits || []).some(k => k.articles?.some(a => a.description)) ? null : ((src?.pricingMode || 'singolo') === 'kit' ? 'k0' : 'a0-0'))
  const [discountOpen,setDiscountOpen] = useState(false)
  const [formModal,setFormModal]   = useState(null)
  const [formApplied,setFormApplied] = useState(0)

  // ── Bozza recuperabile ───────────────────────────────────────────
  const draftKey = `duOrderDraft:${editOrder?.id || (reorderFrom ? `reorder-${reorderFrom.sourceId}` : 'new')}`
  const draftSnapshot = {
    club, clientId, clientEmail, clientPhone, clientAddress, clientCity, clientCountry, clientContact,
    orderDate, deliveryDate, shippedDate, actualDeliveryDate, alertDays, productionDays, productionStart, delayCause, delayNote, status, cancelReason, cancelDate,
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
    // Bozze nate prima di questi campi: resta quanto già salvato sull'ordine
    setDelayCause(data.delayCause ?? editOrder?.delayCause ?? '')
    setDelayNote(data.delayNote ?? editOrder?.delayNote ?? '')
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
  // Taglie applicate dal modulo: sono già salvate sull'ordine, quindi non sono modifiche in sospeso.
  useEffect(() => { if (formApplied) markSaved() }, [formApplied]) // eslint-disable-line react-hooks/exhaustive-deps

  const allArticles = kits.flatMap(k=>k.articles)
  const totalPieces = allArticles.reduce((s,a)=>s+artPieceCount(a),0)

  const deliveryArtList  = kits.flatMap((kit,ki)=>kit.articles.map((art,ai)=>({art,ki,ai})))
  const deliveredCount   = deliveryArtList.filter(({art})=>art.delivered).length
  const deliveredPieces  = deliveryArtList.filter(({art})=>art.delivered).reduce((s,{art})=>s+artPieceCount(art),0)
  const pendingPieces    = deliveryArtList.filter(({art})=>!art.delivered).reduce((s,{art})=>s+artPieceCount(art),0)
  const showDelivery     = ['CONSEGNA PARZIALE','SPEDITO','CONSEGNATO'].includes(status)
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
    delayCause, delayNote: delayNote.trim(),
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
  // Rating e abitudini del cliente, visibili dove si decidono le rate:
  // prima di concedere una dilazione conviene sapere come ha pagato finora.
  // L'ordine in modifica resta fuori, per non giudicarlo su se stesso.
  const clientPayer = useMemo(() => {
    if (!clientTerms) return null
    const past = ordersOfClient(clientTerms, orders).filter(o => isConfirmed(o) && o.id !== editOrder?.id)
    return { rating: paymentRating(past), habits: paymentHabits(past) }
  }, [clientTerms, orders, editOrder?.id])
  // Criticità del club che riguardano gli articoli di questo ordine.
  const [clientIssues, reloadIssues] = useClientIssues(clientId)
  const relevant = useMemo(() => relevantIssues(clientIssues, orderArticles(kits)), [clientIssues, kits])
  const [issueModal, setIssueModal] = useState(false)
  const currentOrder = orderObj()
  const subtotal  = orderSubtotal(currentOrder)
  const shipAmount = orderShipping(currentOrder)
  const discAmount = orderDiscount(currentOrder)
  const ivaAmount = orderIVA(currentOrder)
  const total     = calcOrderTotal(currentOrder)
  const totalPaid = payments.filter(p=>p.paid).reduce((s,p)=>s+(parseFloat(p.amount)||0),0)
  const totalPend = payments.filter(p=>!p.paid).reduce((s,p)=>s+(parseFloat(p.amount)||0),0)
  const residual  = Math.max(0,Math.round((total-totalPaid-totalPend)*100)/100)

  // ── Kit / article helpers ─────────────────────────────────────
  const updateKit  =(ki,f,v)=> setKits(kits.map((k,i)=>i===ki?{...k,[f]:v}:k))
  const addKit     =()=>       setKits([...kits,emptyKit()])
  const removeKit  =(ki)=>     setKits(kits.filter((_,i)=>i!==ki))
  const addArt     =(ki)=>     setKits(kits.map((k,i)=>i===ki?{...k,articles:[...k.articles,emptyArticle()]}:k))
  const removeArt  =(ki,ai)=>  setKits(kits.map((k,i)=>i===ki?{...k,articles:k.articles.filter((_,j)=>j!==ai)}:k))
  const updateArt  =(ki,ai,f,v)=> setKits(kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,[f]:v})}))
  const updateSz        =(ki,ai,type,sz,v)=> setKits(kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,sizes:{...a.sizes,[type]:{...a.sizes[type],[sz]:parseInt(v)||0}}})}))
  const updateUni       =(ki,ai,v)=> setKits(kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,sizes:{...a.sizes,uni:parseInt(v)||0}})}))
  // Consegna al cliente di una spedizione registrata: si salva subito, a parte
  // dall'ordine. Con l'ultima consegna l'ordine diventa Consegnato (data reale =
  // l'ultimo arrivo); togliendola torna Spedito.
  const saveArrival = async (d, iso) => {
    const date = iso ? toItalianDate(iso) : ''
    if (iso && iso < (fromItalianDate(d.date)||'')) { showAlert({ title:'Data non valida', body:[`La spedizione è partita il ${d.date}: non può essere arrivata prima.`] }); return }
    const list = await setDeliveryArrival(editOrder.id, d.id, date)
    if (!list) { showAlert({ title:'Data non salvata', body:['Riprova tra poco.'] }); return }
    setDeliveries(list)
    let next = { id: editOrder.id, deliveries: list }
    const patch = await syncShippingStatus({ ...orderObj(), kits, status }, list)
    if (patch) {
      setStatus(patch.status)
      setActualDelivery(fromItalianDate(patch.actualDeliveryDate) || '')
      next = { ...next, ...patch }
    }
    onDeliveryUpdate?.(next)
  }
  const toggleDelivered = async (ki, ai) => {
    const newKits = kits.map((k,i)=>i!==ki?k:{...k,articles:k.articles.map((a,j)=>j!==ai?a:{...a,delivered:!a.delivered})})
    setKits(newKits)
    if (status === 'CONSEGNA PARZIALE' && editOrder?.id) {
      const allDelivered = newKits.flatMap(k => k.articles).every(a => a.delivered)
      if (allDelivered) {
        // Tutto partito: Spedito. Consegnato arriva con la data di consegna.
        setStatus('SPEDITO')
        setSaving(true)
        const order = { ...orderObj(), kits: newKits, status: 'SPEDITO', pieces: totalPieces }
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
    if (newStatus === 'CONSEGNATO' || newStatus === 'CONSEGNA PARZIALE' || newStatus === 'SPEDITO') {
      const today = new Date().toISOString().split('T')[0]
      if (newStatus === 'CONSEGNATO' && !actualDeliveryDate) setActualDelivery(today)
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
      ...inp, width:60, height:48, textAlign:'center', padding:'8px 4px', fontSize:18,
      ...(filled
        ? { background:RAISED, border:`1px solid ${BRASS}`, color:CREAM, fontWeight:600 }
        : { color:FAINT, fontWeight:400 }),
    }
  }
  const sizeLabel = (v) => ({
    fontSize:12, marginBottom:6,
    color:(parseInt(v)||0) > 0 ? CREAM : FAINT,
  })

  const handleSave = async (confirmOrder=false) => {
    if (!club.trim()) { showAlert({ title: 'Manca il club', body: ['Inserisci il nome del club.'] }); return }
    if (pricingMode==='kit' && kits.some(k => !k.quantity)) { showAlert({ title: 'Manca la quantità', body: ['Inserisci la quantità per ogni kit.'] }); return }
    // Criticità gravi e aperte sui modelli di questo ordine: alla conferma
    // serve una verifica esplicita, ogni volta che l'ordine passa a Confermato.
    const goingConfirmed = (confirmOrder ? 'CONFERMATO' : status) === 'CONFERMATO' && editOrder?.status !== 'CONFERMATO'
    const blocking = goingConfirmed ? blockingIssues(relevant) : []
    if (blocking.length && !(await askConfirm({
      title: 'Criticità grave su questo ordine',
      body: ['Prima di confermare, verifica con il club i punti segnalati.'],
      list: blocking.map(r => [tagLabel(r.issue.tag), scopeLabel(r.issue), r.issue.solution ? `soluzione: ${r.issue.solution}` : r.issue.note].filter(Boolean).join(' · ')),
      confirmLabel: 'Ho verificato, conferma', tone: 'danger',
    }))) return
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
      if (ok) ok = await saveDelayNote(id, delayCause, delayNote)
      // Il modulo taglie del cliente segue descrizioni e colori aggiornati.
      if (ok && editOrder) syncFormLabels(order).catch(() => {})
      if (ok) {
        markSaved()
        setClientId(resolvedClientId)
        setStatus(finalStatus)
        setSavedAt(new Date())
        onSaved(order)
      } else { setSaveError('Errore nel salvataggio. Riprova.') }
    } catch (e) { setSaveError('Errore: ' + e.message) }
    setSaving(false)
  }

  // ── Interfaccia (solo presentazione: dati e azioni sono quelli sopra) ──
  const eur = (v) => formatEuro(v)
  const pdfFail = (what) => (e) => { console.error(what + ':', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }
  const downloadClientPdf  = () => buildClientPdf(currentOrder).then(b=>shareOrDownload(b, clientPdfName(currentOrder))).catch(pdfFail(DOC.client))
  const downloadProdPdf    = () => buildProductionPdf(currentOrder).then(b=>shareOrDownload(b, productionPdfName(currentOrder))).catch(pdfFail('Scheda produzione'))
  const downloadRecapPdf   = () => buildRecapPdf(currentOrder, sizesSubmittedAt).then(b=>shareOrDownload(b, recapPdfName(currentOrder))).catch(pdfFail(DOC.recap))
  // Registrare una spedizione: ordine confermato (anche già consegnato, per un rinvio)
  const canShip            = ['CONFERMATO','IN PRODUZIONE','CONSEGNA PARZIALE','SPEDITO','CONSEGNATO'].includes(status)
  const downloadBolla      = () => buildDeliveryPdf(currentOrder).then(b=>shareOrDownload(b, deliveryPdfName(currentOrder))).catch(pdfFail('Bolla'))
  const leave = async () => (await confirmDiscardIfDirty()) && setView('orders')

  // Modulo taglie: lavora sull'ordine salvato, come dalla lista Ordini.
  const openFormModal = async () => {
    if (!editOrder?.id) return
    if (isDirty) { showAlert({ title: 'Salva prima le modifiche', body: ['Il modulo taglie lavora sull\'ordine salvato: salva e poi aprilo.'] }); return }
    const f = await fetchOrderFormFor(editOrder.id)
    setFormModal({ form: f || undefined })
  }

  const card = { background:SURFACE, border:`1px solid ${LINE}`, borderRadius:14, padding:'22px 24px' }
  const sectionTitle = { fontSize:12, letterSpacing:'0.1em', color:FAINT, textTransform:'uppercase', marginBottom:18 }
  const grid = (cols) => ({ display:'grid', gridTemplateColumns:`repeat(${cols}, minmax(0, 1fr))`, gap:'16px 18px' })
  const segment = (options, value, onChange, label) => (
    <div role="group" aria-label={label} style={{ display:'inline-flex', gap:4, padding:4, borderRadius:10, background:SURFACE, border:`1px solid ${LINE}`, flexWrap:'wrap' }}>
      {options.map(([val, text]) => (
        <button key={val} type="button" aria-pressed={value===val} onClick={() => onChange(val)} style={{
          height:32, padding:'0 14px', borderRadius:7, border:0, cursor:'pointer', fontFamily:SANS, fontSize:13, fontWeight:500,
          background: value===val ? RAISED : 'none', color: value===val ? CREAM : MUTED,
        }}>{text}</button>
      ))}
    </div>
  )
  const toggle = (on, onClick, text) => (
    <button type="button" onClick={onClick} aria-pressed={on} style={{ display:'inline-flex', alignItems:'center', gap:12, background:'none', border:0, padding:0, cursor:'pointer', fontFamily:SANS }}>
      <span style={{ width:40, height:22, borderRadius:11, position:'relative', background:on?BRASS:RAISED, transition:'background 0.2s', flex:'none' }}>
        <span style={{ position:'absolute', top:3, left:on?21:3, width:16, height:16, borderRadius:'50%', background:CREAM, transition:'left 0.2s' }}/>
      </span>
      <span style={{ fontSize:13, color:CREAM }}>{text}</span>
      <span style={{ fontSize:12.5, color:FAINT }}>{on?'Sì':'No'}</span>
    </button>
  )
  const smallBtn = { ...btnStyle(false), minHeight:32, padding:'0 12px', fontSize:12.5 }
  const dangerBtn = { ...smallBtn, color:ALERT }
  const dateLabel = (iso) => toItalianDate(iso) || ''

  const discountText = discountMode==='nessuno' ? 'nessuno'
    : discountMode==='articolo' ? (pricingMode==='kit' ? 'per kit' : 'per articolo')
    : (parseFloat(discountValue)||0) > 0 ? (discountType==='importo' ? `€ ${parseFloat(discountValue)}` : `${parseFloat(discountValue)}% sull'ordine`) : 'intero ordine'

  const headerLabel = (editOrder ? `${editOrder.id} · Ordine del ${toItalianDate(orderDate)}`
    : reorderFrom ? `Riordino da ${reorderFrom.sourceId} · ${toItalianDate(orderDate)}`
    : `Nuovo ordine · ${toItalianDate(orderDate)}`).toUpperCase()

  // Campi di un articolo: gli stessi di oggi, in griglia.
  const ArticleFields = ({ ki, ai, art, kit }) => (  // chiamata come funzione: niente rimontaggio dei campi
    <div>
      <div style={grid(3)}>
        <Field label="Categoria"><select style={inp} value={art.category} onChange={e=>updateArt(ki,ai,'category',e.target.value)}>{withCurrent(CATEGORIES, art.category).map(c=><option key={c}>{c}</option>)}</select></Field>
        <SpAutocomplete
          value={art.sp}
          category={art.category}
          inputStyle={inp}
          onSelect={product => {
            setKits(kits.map((k,i) => i!==ki ? k : { ...k, articles: k.articles.map((a,j) => j!==ai ? a : { ...a, sp: product.code, description: product.description, category: product.category }) }))
          }}
        />
        <Field label="Descrizione *"><input style={inp} value={art.description} onChange={e=>updateArt(ki,ai,'description',e.target.value)} placeholder="Felpa zip cappuccio"/></Field>
        <Field label="Colore / Pantone"><input style={inp} value={art.color} onChange={e=>updateArt(ki,ai,'color',e.target.value)} placeholder="Navy/Cream"/></Field>
        <Field label="Linea"><select style={inp} value={art.line} onChange={e=>updateArt(ki,ai,'line',e.target.value)}>{withCurrent(LINES, art.line).map(l=><option key={l}>{l}</option>)}</select></Field>
        {pricingMode==='singolo' && <Field label="Prezzo unitario €" note={ivaEnabled && parseFloat(art.price)>0 ? `= € ${grossUnitPrice(currentOrder, art.price).toFixed(2).replace('.', ',')} IVA incl.` : null}><input type="number" style={inp} value={art.price} onChange={e=>updateArt(ki,ai,'price',e.target.value)} placeholder="28"/></Field>}
        <Field label="Pz omaggio"><input type="number" min="0" style={{...inp,...(art.omaggio>0?{borderColor:ALERT_LINE}:{})}} value={art.omaggio||''} onChange={e=>updateArt(ki,ai,'omaggio',parseInt(e.target.value)||0)} placeholder="0"/></Field>
        <Field label="Note articolo" span={pricingMode==='singolo'?2:3}><input style={inp} value={art.notes||''} onChange={e=>updateArt(ki,ai,'notes',e.target.value)} placeholder="Es. logo ricamato fronte sinistra, manica raglan..."/></Field>
      </div>
      {pricingMode==='singolo' && discountMode==='articolo' && (
        <div style={{marginTop:14}}>
          <label style={s.label}>Sconto articolo</label>
          <DiscountFields type={art.discountType} value={art.discountValue} onChange={(f,v)=>updateArt(ki,ai,f,v)} compact/>
          {artLineDiscount(art) > 0 && (
            <div style={hint}>€ {artLineBase(art).toFixed(2)} <span style={{color:ALERT}}>− € {artLineDiscount(art).toFixed(2)}</span> = € {(artLineBase(art)-artLineDiscount(art)).toFixed(2)}</div>
          )}
        </div>
      )}
      <div style={{display:'flex',gap:8,marginTop:14,flexWrap:'wrap'}}>
        <button style={smallBtn} onClick={()=>duplicateArt(ki,ai)} title="Duplica articolo">⧉ Duplica</button>
        {kit.articles.length>1 && <button style={dangerBtn} onClick={()=>removeArt(ki,ai)}>Rimuovi articolo</button>}
      </div>
    </div>
  )

  // Riga della tabella che si apre in modifica al clic.
  const rowStyle = (open) => ({ borderTop:`1px solid ${LINE_SOFT}`, cursor:'pointer', background: open ? ROW_HOVER : 'transparent' })
  const rowHover = (open) => ({
    onMouseEnter: e => { if (!open) e.currentTarget.style.background = ROW_HOVER },
    onMouseLeave: e => { if (!open) e.currentTarget.style.background = 'transparent' },
  })
  const td = { padding:'16px 12px', verticalAlign:'top' }
  const priceCell = (price) => (
    <td style={{...td, textAlign:'right', whiteSpace:'nowrap', fontVariantNumeric:NUMS}}>
      <div style={{fontSize:14, color:CREAM}}>{parseFloat(price)>0 ? eur(parseFloat(price)) : '—'}</div>
      {ivaEnabled && parseFloat(price)>0 && <div style={{fontSize:12, color:FAINT, marginTop:3}}>{eur(grossUnitPrice(currentOrder, price))} IVA incl.</div>}
    </td>
  )
  const totalCell = (amount, disc) => (
    <td style={{...td, padding:'16px 20px', textAlign:'right', whiteSpace:'nowrap', fontVariantNumeric:NUMS}}>
      <div style={{fontFamily:SERIF, fontSize:20, color:CREAM}}>{eur(amount)}</div>
      {disc > 0 && <div style={{fontSize:12, color:ALERT, marginTop:3}}>sconto − {eur(disc)}</div>}
    </td>
  )
  const editRow = (children) => (
    <tr style={{background:ROW_HOVER}}>
      <td colSpan={4} style={{padding:'4px 20px 22px', borderTop:0}}>{children}</td>
    </tr>
  )
  const artSummary = (a) => [a.sp, a.description].filter(Boolean).join(' ')

  const kitRows = () => kits.map((kit,ki) => {
    const key = `k${ki}`, open = openRow===key
    const qty = parseInt(kit.quantity)||0
    const kitOmaggio = parseFloat(kit.omaggio)||0
    const kitDisc = discountMode==='articolo' ? kitLineDiscount(currentOrder,kit) : 0
    const sub = kit.articles.length===1
      ? [artSummary(kit.articles[0]), kit.articles[0].color].filter(Boolean).join(' · ')
      : kit.articles.map(artSummary).filter(Boolean).join(' · ')
    return [
      <tr key={key} style={rowStyle(open)} onClick={()=>setOpenRow(open?null:key)} {...rowHover(open)} aria-expanded={open}>
        <td style={{...td, padding:'16px 20px'}}>
          <div style={{fontSize:15, fontWeight:500, color:kit.name?CREAM:FAINT}}>{kit.name || `Kit ${ki+1}`}</div>
          <div style={{fontSize:12.5, color:FAINT, marginTop:3}}>{sub || 'Nessun articolo compilato'}</div>
          {kitOmaggio > 0 && <div style={{fontSize:12, color:MUTED, marginTop:3}}>+ {kitOmaggio} kit in omaggio · da produrre {kitProductionQty(currentOrder,kit)}</div>}
        </td>
        {priceCell(kit.price)}
        <td style={{...td, textAlign:'right', fontSize:14, fontVariantNumeric:NUMS, color:qty?CREAM:ALERT}} title={qty?undefined:'Quantità da inserire'}>{qty || '—'}</td>
        {totalCell(kitLineBase(currentOrder,kit), kitDisc)}
      </tr>,
      open && editRow(
        <div>
          <div style={{...grid(4), alignItems:'start'}}>
            <Field label="Nome kit" span={1}><input style={inp} value={kit.name} onChange={e=>updateKit(ki,'name',e.target.value)} placeholder="Es. Kit Scuola Tennis"/></Field>
            <Field label="Prezzo €" note={ivaEnabled && parseFloat(kit.price)>0 ? `= € ${grossUnitPrice(currentOrder, kit.price).toFixed(2).replace('.', ',')} IVA incl.` : null}><input type="number" style={inp} value={kit.price} onChange={e=>updateKit(ki,'price',e.target.value)} placeholder="85"/></Field>
            <Field label="Quantità *"><input type="number" min="1" style={{...inp,...(!kit.quantity?{borderColor:LINE_STRONG}:{})}} value={kit.quantity} onChange={e=>updateKit(ki,'quantity',e.target.value)} placeholder="Es. 50"/></Field>
            <Field label="Kit omaggio (in più)" note={parseFloat(kit.omaggio)>0 ? `Da produrre: ${kitProductionQty(currentOrder,kit)} kit` : null}><input type="number" min="0" step="1" style={{...inp,...(parseFloat(kit.omaggio)>0?{borderColor:ALERT_LINE}:{})}} value={kit.omaggio} onChange={e=>updateKit(ki,'omaggio',e.target.value)} placeholder="0"/></Field>
          </div>
          {discountMode==='articolo' && (
            <div style={{marginTop:14}}>
              <label style={s.label}>Sconto kit</label>
              <DiscountFields type={kit.discountType} value={kit.discountValue} onChange={(f,v)=>updateKit(ki,f,v)} compact/>
              {kitLineDiscount(currentOrder,kit) > 0 && (
                <div style={hint}>€ {kitLineBase(currentOrder,kit).toFixed(2)} <span style={{color:ALERT}}>− € {kitLineDiscount(currentOrder,kit).toFixed(2)}</span> = € {(kitLineBase(currentOrder,kit)-kitLineDiscount(currentOrder,kit)).toFixed(2)}</div>
              )}
            </div>
          )}
          {kit.articles.map((art,ai)=>(
            <div key={ai} style={{marginTop:20, paddingTop:18, borderTop:`1px solid ${LINE_SOFT}`}}>
              <div style={{fontSize:12, letterSpacing:'0.1em', color:FAINT, marginBottom:12}}>ARTICOLO {ai+1}</div>
              {ArticleFields({ ki, ai, art, kit })}
            </div>
          ))}
          <div style={{display:'flex',justifyContent:'space-between',gap:8,marginTop:20,paddingTop:16,borderTop:`1px solid ${LINE_SOFT}`,flexWrap:'wrap'}}>
            <button style={smallBtn} onClick={()=>addArt(ki)}>+ Articolo</button>
            <div style={{display:'flex',gap:8}}>
              {kits.length>1 && <button style={dangerBtn} onClick={()=>{ removeKit(ki); setOpenRow(null) }}>Rimuovi kit</button>}
              <button style={smallBtn} onClick={()=>setOpenRow(null)}>Chiudi</button>
            </div>
          </div>
        </div>
      ),
    ]
  })

  const articleRows = () => kits.map((kit,ki) => [
    kits.length>1 && (
      <tr key={`g${ki}`} style={{borderTop:`1px solid ${LINE}`}}>
        <td colSpan={4} style={{padding:'12px 20px'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>
            <span style={{fontSize:12, letterSpacing:'0.1em', color:FAINT}}>{(kit.name || `Gruppo ${ki+1}`).toUpperCase()}</span>
            <span style={{display:'flex',gap:8}}>
              <button style={smallBtn} onClick={()=>{ addArt(ki); setOpenRow(`a${ki}-${kit.articles.length}`) }}>+ Articolo</button>
              <button style={dangerBtn} onClick={()=>{ removeKit(ki); setOpenRow(null) }}>Rimuovi kit</button>
            </span>
          </div>
        </td>
      </tr>
    ),
    ...kit.articles.flatMap((art,ai) => {
      const key = `a${ki}-${ai}`, open = openRow===key
      const pieces = artPieceCount(art)||parseInt(art.estimatedQty)||0
      const om = parseFloat(art.omaggio)||0
      const disc = discountMode==='articolo' ? artLineDiscount(art) : 0
      return [
        <tr key={key} style={rowStyle(open)} onClick={()=>setOpenRow(open?null:key)} {...rowHover(open)} aria-expanded={open}>
          <td style={{...td, padding:'16px 20px'}}>
            <div style={{fontSize:15, fontWeight:500, color:art.description?CREAM:FAINT}}>{art.description || `Articolo ${ai+1}`}</div>
            <div style={{fontSize:12.5, color:FAINT, marginTop:3}}>{[art.sp, art.color, art.line].filter(Boolean).join(' · ') || 'Da compilare'}</div>
            {om > 0 && <div style={{fontSize:12, color:MUTED, marginTop:3}}>di cui {om} pz in omaggio · − {eur((parseFloat(art.price)||0)*om)}</div>}
          </td>
          {priceCell(art.price)}
          <td style={{...td, textAlign:'right', fontSize:14, fontVariantNumeric:NUMS, color:CREAM}}>{pieces || '—'}</td>
          {totalCell(artLineBase(art), disc)}
        </tr>,
        open && editRow(
          <div>
            {ArticleFields({ ki, ai, art, kit })}
            <div style={{display:'flex',justifyContent:'flex-end',marginTop:-32}}>
              <button style={smallBtn} onClick={()=>setOpenRow(null)}>Chiudi</button>
            </div>
          </div>
        ),
      ]
    }),
  ])

  const footRow = (label, value, color) => (
    <tr><td colSpan={3} style={{padding:'6px 20px', color:MUTED}}>{label}</td><td style={{padding:'6px 20px', textAlign:'right', color:color||CREAM, whiteSpace:'nowrap'}}>{value}</td></tr>
  )

  const plan = productionPlan({ productionDays: parseInt(productionDays) || null, productionStart, deliveryDate: toItalianDate(deliveryDate) }, sizesSubmittedAt)
  const days = deliveryDate ? daysUntilDelivery({ deliveryDate: toItalianDate(deliveryDate) }) : null
  const delivered = status==='CONSEGNATO'

  const nextTab = (n) => (
    <div style={{display:'flex',justifyContent:'flex-end'}}>
      <button style={btnStyle(false)} onClick={()=>setStep(n)}>{TABS[n-1]} →</button>
    </div>
  )

  return (<>
    <div style={{display:'flex',flexDirection:'column',gap:28}}>
      {/* Barra azioni */}
      <div style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'center',justifyContent:'space-between'}}>
        <button onClick={leave} style={{background:'none',border:0,padding:0,cursor:'pointer',fontFamily:SANS,fontSize:13,color:MUTED}}>← Ordini</button>
        <div style={{display:'flex',alignItems:'center',gap:14,flexWrap:'wrap'}}>
          <SaveStatusBadge isDirty={isDirty} saving={saving} savedAt={savedAt}/>
          <RowMenu buttonLabel="Scarica PDF" items={[
            { label:DOC.client, onClick:downloadClientPdf },
            { label:DOC.production, onClick:downloadProdPdf },
            { label:`${DOC.recap} (senza prezzi)`, onClick:downloadRecapPdf },
            { label:`${DOC.delivery} (completa)`, onClick:downloadBolla },
          ]}/>
          <button style={{...btnStyle(false),opacity:editOrder?.id?1:0.4,cursor:editOrder?.id?'pointer':'default'}} onClick={openFormModal}
            title={editOrder?.id ? 'Modulo taglie da mandare al club' : 'Disponibile dopo il primo salvataggio'}>Modulo taglie</button>
          <RowMenu size={40} items={[
            { label:'✓ Segna confermato', onClick:()=>handleSave(true), title:'Salva con stato Confermato', disabled:saving },
            { label:'Esporta taglie (CSV)', onClick:()=>exportSizesCSV(currentOrder) },
            { label:'Segnala criticità…', onClick:()=>setIssueModal(true), disabled:!clientId, title:clientId?undefined:'Scegli prima un cliente in anagrafica' },
            { section:' ' },
            { label:'Esci senza salvare', onClick:leave },
          ]}/>
          <button style={{...btnStyle(true),opacity:saving?0.5:1}} onClick={()=>handleSave(false)} disabled={saving}>{saving?'Salvataggio…':'Salva'}</button>
        </div>
      </div>

      {saveError && <div style={{padding:'12px 16px',background:ALERT_SOFT,border:`1px solid ${ALERT_LINE}`,borderRadius:10,color:ALERT,fontSize:13}}>{saveError}</div>}
      {pendingDraft && <DraftBanner pendingDraft={pendingDraft} onAccept={acceptDraft} onDiscard={discardDraft}/>}

      {/* Testata fissa + schede */}
      <div style={{position:'sticky',top:0,zIndex:20,background:INK,margin:'-12px -8px 0',padding:'12px 8px 0',display:'flex',flexDirection:'column',gap:24}}>
        <header style={{display:'flex',flexWrap:'wrap',alignItems:'flex-end',justifyContent:'space-between',gap:20}}>
          <div style={{minWidth:0}}>
            <div style={{fontSize:12,letterSpacing:'0.12em',color:FAINT,fontVariantNumeric:NUMS}}>{headerLabel}</div>
            <h1 style={{margin:'6px 0 10px',fontFamily:SERIF,fontWeight:500,fontSize:48,lineHeight:1.05,color:club?CREAM:FAINT}}>{club || (reorderFrom ? 'Riordino' : 'Nuovo ordine')}</h1>
            <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:10,fontSize:13,color:MUTED}}>
              <StatusChip status={status} onSelect={handleStatusChange}/>
              {status==='ANNULLATO' && <button onClick={()=>setStep(1)} style={{background:'none',border:0,padding:0,cursor:'pointer',fontFamily:SANS,fontSize:13,color:MUTED,textDecoration:'underline'}}>{cancelReason ? 'Motivo annullamento' : 'Scrivi il motivo'}</button>}
              {(clientContact || clientCity) && <span>{[clientContact, clientCity].filter(Boolean).join(' · ')}</span>}
            </div>
            {orderNote && <div style={{fontSize:13,color:MUTED,marginTop:8}}><span style={{color:FAINT}}>Nota ordine · </span>{orderNote}</div>}
          </div>
          <div style={{display:'flex',gap:36}}>
            <div><div style={{fontSize:12,letterSpacing:'0.1em',color:FAINT}}>PEZZI</div><div style={{fontFamily:SERIF,fontSize:36,color:CREAM,fontVariantNumeric:NUMS}}>{totalPieces}</div></div>
            <div><div style={{fontSize:12,letterSpacing:'0.1em',color:FAINT}}>TOTALE</div><div style={{fontFamily:SERIF,fontSize:36,color:CREAM,fontVariantNumeric:NUMS,whiteSpace:'nowrap'}}>{eur(total)}</div></div>
          </div>
        </header>
        <nav aria-label="Sezioni ordine" style={{display:'flex',gap:28,borderBottom:`1px solid ${LINE}`,fontSize:14,overflowX:'auto'}}>
          {TABS.map((label,i)=>(
            <button key={label} onClick={()=>setStep(i+1)} aria-current={step===i+1?'page':undefined} style={{
              padding:'0 0 14px', background:'none', border:0, borderBottom:`2px solid ${step===i+1?CREAM:'transparent'}`, marginBottom:-1,
              color:step===i+1?CREAM:MUTED, fontFamily:SANS, fontSize:14, cursor:'pointer', whiteSpace:'nowrap',
            }}>{label}</button>
          ))}
        </nav>
      </div>

      <div style={{display:'flex',flexWrap:'wrap',gap:28,alignItems:'flex-start'}}>
        <section style={{flex:'999 1 560px',minWidth:0,display:'flex',flexDirection:'column',gap:20}}>

      {/* ── Cliente e note ── */}
      {step===1 && <>
        <div style={card}>
          <div style={sectionTitle}>Cliente</div>
          {!editOrder && clients.length > 0 && (
            <div style={{marginBottom:18}}>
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
              <div style={hint}>Seleziona un cliente per pre-compilare i campi — puoi modificarli prima di salvare</div>
            </div>
          )}
          <div style={grid(3)}>
            <Field label="Nome club *" span={2}><input style={inp} value={club} onChange={e=>setClub(e.target.value)} placeholder="Es. Tennis Club Milano"/></Field>
            <Field label="Referente"><input style={inp} value={clientContact} onChange={e=>setContact(e.target.value)} placeholder="Es. Mario Rossi"/></Field>
            <Field label="Email"><input style={inp} type="email" value={clientEmail} onChange={e=>setEmail(e.target.value)} placeholder="club@email.com"/></Field>
            <Field label="Telefono"><input style={inp} value={clientPhone} onChange={e=>setPhone(e.target.value)} placeholder="+39 333 000 0000"/></Field>
            <Field label="Indirizzo"><input style={inp} value={clientAddress} onChange={e=>setAddress(e.target.value)} placeholder="Via Roma 1"/></Field>
            <Field label="Città"><input style={inp} value={clientCity} onChange={e=>setCity(e.target.value)} placeholder="Milano"/></Field>
            <Field label="Nazione"><input style={inp} value={clientCountry} onChange={e=>setCountry(e.target.value)} placeholder="Italia"/></Field>
          </div>
        </div>

        <div style={card}>
          <div style={sectionTitle}>Ordine</div>
          <div style={{...grid(3), alignItems:'start'}}>
            <Field label="Data ordine *"><DatePicker value={orderDate} onChange={setOrderDate}/></Field>
            <Field label="Tipo ordine">{segment([['istituzionale','Istituzionale'],['soci','Soci / Shop']], orderType, setOrderType, 'Tipo ordine')}</Field>
            <Field label="Conferma ordine (PDF)"><div style={{minHeight:40,display:'flex',alignItems:'center'}}>{toggle(showTotal, ()=>setShowTotal(!showTotal), 'Mostra il totale')}</div></Field>
          </div>
        </div>

        <div style={card}>
          <div style={sectionTitle}>Note</div>
          <div style={grid(2)}>
            <Field label="Nota ordine" span={2} note="In evidenza sul singolo ordine: compare nel riepilogo, nel dettaglio e nei PDF. Il Referente resta invece salvato sulla scheda cliente.">
              <input style={inp} value={orderNote} onChange={e=>setOrderNote(e.target.value)} placeholder="Es. Ordine effettuato da Fabian Arnold per conto di MTC"/>
            </Field>
            <Field label="Note per il cliente"><textarea rows={4} style={{...inp,resize:'vertical'}} value={clientNotes} onChange={e=>setCN(e.target.value)} placeholder="Es. Consegna stimata 35 gg lavorativi..."/></Field>
            <Field label="Note produzione (uso interno)" note="Solo nella Scheda produzione"><textarea rows={4} style={{...inp,resize:'vertical',borderColor:ALERT_LINE}} value={productionNotes} onChange={e=>setPN(e.target.value)} placeholder="Es. Piping bianco manica raglan..."/></Field>
          </div>
        </div>

        {status==='ANNULLATO' && (
          <div style={card}>
            <div style={sectionTitle}>Annullamento{cancelDate?` · ${cancelDate}`:''}</div>
            <Field label="Motivo annullamento" note="Promemoria interno · escluso da fatturato e pezzi prodotti">
              <textarea rows={2} style={{...inp,resize:'vertical'}} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder="Es. Cliente ha rinunciato — errore nostro sui tempi di consegna..."/>
            </Field>
          </div>
        )}
        {nextTab(2)}
      </>}

      {/* ── Articoli e prezzi ── */}
      {step===2 && <>
        {reorderFrom && (
          <div style={{...card, background:RAISED, borderColor:LINE_STRONG, fontSize:13, color:CREAM, lineHeight:1.5}}>
            Articoli, colori e prezzi ripresi dall'ordine <strong>{reorderFrom.sourceId}</strong> — verifica i prezzi prima di confermare, potrebbero essere cambiati nel frattempo. Quantità e taglie sono vuote: vanno compilate per questo riordino.
          </div>
        )}
        <div style={{display:'flex',flexWrap:'wrap',gap:16,alignItems:'center',justifyContent:'space-between'}}>
          {segment([['singolo','Articolo singolo'],['kit','Prezzo per kit']], pricingMode, (m)=>{ setPM(m); setOpenRow(null) }, 'Modalità prezzo')}
          <div style={{display:'flex',gap:20,fontSize:13,color:MUTED}}>
            <button type="button" onClick={()=>setIvaEnabled(!ivaEnabled)} title="Clic per applicare o togliere l'IVA" style={{background:'none',border:0,padding:0,cursor:'pointer',fontFamily:SANS,fontSize:13,color:MUTED}}>
              IVA 22% <b style={{color:CREAM,fontWeight:500}}>{ivaEnabled?'applicata':'non applicata'}</b>
            </button>
            <button type="button" onClick={()=>setDiscountOpen(!discountOpen)} aria-expanded={discountOpen} style={{background:'none',border:0,padding:0,cursor:'pointer',fontFamily:SANS,fontSize:13,color:MUTED}}>
              Sconto <b style={{color:CREAM,fontWeight:500}}>{discountText}</b> <span style={{color:FAINT,fontSize:10}}>{discountOpen?'▴':'▾'}</span>
            </button>
          </div>
        </div>
        {discountOpen && (
          <div style={card}>
            <div style={sectionTitle}>Sconto</div>
            {segment([['nessuno','Nessuno'],['ordine','Intero ordine'],['articolo',pricingMode==='kit'?'Per kit':'Per articolo']], discountMode, setDiscountMode, 'Tipo di sconto')}
            {discountMode==='ordine' && (
              <div style={{marginTop:16}}>
                <DiscountFields type={discountType} value={discountValue} onChange={(f,v)=>f==='discountType'?setDiscountType(v):setDiscountValue(v)}/>
              </div>
            )}
            {discountMode==='articolo' && (
              <div style={hint}>Imposta lo sconto su ogni {pricingMode==='kit'?'kit':'articolo'}: apri la riga nella tabella. Le righe lasciate a zero non vengono scontate.</div>
            )}
            {discAmount > 0 && (
              <div style={hint}>Sconto applicato sul subtotale (imponibile): <span style={{color:ALERT}}>− € {discAmount.toFixed(2)}</span></div>
            )}
          </div>
        )}

        <div style={{border:`1px solid ${LINE}`,borderRadius:14,background:SURFACE,overflowX:'auto'}}>
          <table style={{width:'100%',minWidth:540,borderCollapse:'collapse',fontFamily:SANS}}>
            <thead><tr style={{fontSize:11.5,letterSpacing:'0.1em',color:FAINT,textAlign:'left'}}>
              <th style={{padding:'16px 20px',fontWeight:500}}>{pricingMode==='kit'?'KIT':'ARTICOLO'}</th>
              <th style={{padding:'16px 12px',fontWeight:500,textAlign:'right'}}>PREZZO</th>
              <th style={{padding:'16px 12px',fontWeight:500,textAlign:'right'}}>{pricingMode==='kit'?'QTÀ':'PEZZI'}</th>
              <th style={{padding:'16px 20px',fontWeight:500,textAlign:'right'}}>TOTALE</th>
            </tr></thead>
            <tbody>{pricingMode==='kit' ? kitRows() : articleRows()}</tbody>
            <tfoot style={{fontSize:13.5,fontVariantNumeric:NUMS}}>
              <tr style={{borderTop:`1px solid ${LINE}`}}><td colSpan={4} style={{padding:'8px 0 0'}}/></tr>
              {(pricingMode==='singolo' || discAmount > 0) && footRow('Subtotale', eur(subtotal))}
              {discAmount > 0 && footRow(discountMode==='articolo' ? 'Sconto totale' : `Sconto${discountType==='percentuale' ? ` ${parseFloat(discountValue)||0}%` : ''}`, `− ${eur(discAmount)}`, ALERT)}
              {discAmount > 0 && footRow('Imponibile', eur(subtotal - discAmount))}
              {ivaEnabled && footRow(`IVA ${ivaRate}%`, eur(ivaAmount))}
              {shipAmount > 0 && footRow('Spese di spedizione', eur(shipAmount))}
              <tr><td colSpan={3} style={{padding:'8px 20px 18px',color:CREAM,fontWeight:500}}>Totale ordine</td><td style={{padding:'8px 20px 18px',textAlign:'right',fontFamily:SERIF,fontSize:26,whiteSpace:'nowrap',color:CREAM}}>{eur(total)}</td></tr>
            </tfoot>
          </table>
        </div>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
          {pricingMode==='kit'
            ? <button style={{...btnStyle(false),border:`1px dashed ${LINE_STRONG}`}} onClick={()=>{ addKit(); setOpenRow(`k${kits.length}`) }}>+ Aggiungi kit</button>
            : <button style={{...btnStyle(false),border:`1px dashed ${LINE_STRONG}`}} onClick={()=>{ const ki=kits.length-1; addArt(ki); setOpenRow(`a${ki}-${kits[ki].articles.length}`) }}>+ Aggiungi articolo</button>}
          {!canGo2 && <span style={{fontSize:12.5,color:FAINT}}>Serve almeno un articolo con codice e descrizione.</span>}
        </div>
        {nextTab(3)}
      </>}

      {/* ── Taglie ── */}
      {step===3 && <>
        {kits.map((kit,ki)=>kit.articles.map((art,ai)=>{
          const adT=ADULT_SIZES.reduce((s,sz)=>s+(art.sizes.adult?.[sz]||0),0)
          const kiT=KIDS_SIZES.reduce((s,sz)=>s+(art.sizes.kids?.[sz]||0),0)
          const uni=art.sizes.uni||0
          const groupTotal = (n) => (
            <div style={{borderLeft:`1px solid ${LINE}`,paddingLeft:16,marginLeft:4,textAlign:'center'}}>
              <div style={{fontSize:12,color:FAINT,marginBottom:6}}>Tot.</div>
              <div style={{height:48,display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,fontWeight:500,color:n?CREAM:FAINT,fontVariantNumeric:NUMS}}>{n}</div>
            </div>
          )
          return (
            <div key={`${ki}-${ai}`} style={card}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:16,marginBottom:22}}>
                <div style={{display:'flex',alignItems:'flex-start',gap:14,minWidth:0}}>
                  <span style={{padding:'4px 10px',fontSize:12,borderRadius:6,border:`1px solid ${LINE_STRONG}`,color:MUTED,whiteSpace:'nowrap'}}>{art.sp||'—'}</span>
                  <div style={{minWidth:0}}>
                    <div style={{fontSize:15,fontWeight:500,color:CREAM}}>{art.description||`Articolo ${ai+1}`}</div>
                    <div style={{fontSize:12.5,color:FAINT,marginTop:3}}>{[pricingMode==='kit'?(kit.name||`Kit ${ki+1}`):null, art.color].filter(Boolean).join(' · ')}</div>
                    {art.notes && <div style={{fontSize:12.5,color:MUTED,marginTop:3,fontStyle:'italic'}}>{art.notes}</div>}
                  </div>
                </div>
                <div style={{textAlign:'right'}}>
                  <div style={{fontSize:12,letterSpacing:'0.1em',color:FAINT}}>TOTALE</div>
                  <div style={{fontFamily:SERIF,fontSize:30,color:CREAM,lineHeight:1.1,fontVariantNumeric:NUMS}}>{adT+kiT+uni}</div>
                </div>
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:22}}>
                <div>
                  <div style={{...s.label,marginBottom:10}}>Taglia unica <span style={{color:FAINT,fontWeight:400}}>· per articoli senza taglia (es. cappellini, sciarpe, accessori)</span></div>
                  <div style={{display:'flex',gap:10,alignItems:'flex-end'}}>
                    <div style={{textAlign:'center'}}>
                      <div style={sizeLabel(uni)}>TU</div>
                      <input type="number" min="0" style={sizeCell(uni)} value={uni} onChange={e=>updateUni(ki,ai,e.target.value)}/>
                    </div>
                  </div>
                </div>
                <div>
                  <div style={{...s.label,marginBottom:10}}>Adulto</div>
                  <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'flex-end'}}>
                    {ADULT_SIZES.map(sz=>(<div key={sz} style={{textAlign:'center'}}>
                      <div style={sizeLabel(art.sizes.adult?.[sz])}>{sz}</div>
                      <input type="number" min="0" style={sizeCell(art.sizes.adult?.[sz])} value={art.sizes.adult?.[sz]||0} onChange={e=>updateSz(ki,ai,'adult',sz,e.target.value)}/>
                    </div>))}
                    {groupTotal(adT)}
                  </div>
                </div>
                <div>
                  <div style={{...s.label,marginBottom:10}}>Bambino</div>
                  <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'flex-end'}}>
                    {KIDS_SIZES.map(sz=>(<div key={sz} style={{textAlign:'center'}}>
                      <div style={sizeLabel(art.sizes.kids?.[sz])}>{sz}</div>
                      <input type="number" min="0" style={sizeCell(art.sizes.kids?.[sz])} value={art.sizes.kids?.[sz]||0} onChange={e=>updateSz(ki,ai,'kids',sz,e.target.value)}/>
                    </div>))}
                    {groupTotal(kiT)}
                  </div>
                </div>
              </div>
            </div>
          )
        }))}
        {nextTab(4)}
      </>}

      {/* ── Pagamenti ── */}
      {step===4 && <>
        <PaymentsPanel payments={payments} setPayments={setPayments} orderTotal={total} shipping={shipping} setShipping={setShipping} order={currentOrder} clientTerms={clientTerms} clientPayer={clientPayer} onInstallmentsGranted={setInstallmentsGranted} negotiation={editOrder?.negotiation}/>
        {nextTab(5)}
      </>}

      {/* ── Consegne ── */}
      {step===5 && <>
        <div style={card}>
          <div style={sectionTitle}>Date di consegna</div>
          <div style={{...grid(3), alignItems:'start'}}>
            <Field label="Consegna prevista"><DatePicker value={deliveryDate} onChange={setDelivery}/></Field>
            <Field label="Spedizione reale"><DatePicker value={shippedDate} onChange={setShippedDate}/></Field>
            <Field label="Consegna reale"><DatePicker value={actualDeliveryDate} onChange={setActualDelivery}/></Field>
            <Field label="Alert preavviso">
              <select style={inp} value={alertDays} onChange={e=>setAlertDays(+e.target.value)}>
                {[3,5,7,10,14,21,30].map(d=><option key={d} value={d}>{d} giorni prima</option>)}
              </select>
            </Field>
            <Field label="Ritardo dovuto a">
              <select style={inp} value={delayCause} onChange={e=>setDelayCause(e.target.value)}>
                <option value="">—</option>
                {DELAY_CAUSES.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="Nota sul ritardo" note="Uso interno. In Dashboard compare accanto all'avviso quando l'ordine è in ritardo."><input style={inp} value={delayNote} maxLength={200} onChange={e=>setDelayNote(e.target.value)} placeholder="Es. taglie da ridefinire con il club"/></Field>
          </div>
          {shippedDate && actualDeliveryDate && shippedDate > actualDeliveryDate && (
            <div style={{fontSize:12.5,color:ALERT,marginTop:12}}>La spedizione risulta successiva alla consegna. Controlla le date.</div>
          )}
          <div style={hint}>Date reali, modificabili anche a posteriori — non vengono forzate a oggi.</div>
        </div>

        <div style={card}>
          <div style={sectionTitle}>Tempi di produzione</div>
          <div style={{...grid(3), alignItems:'start'}}>
            <Field label="Taglie ricevute">
              <div style={{...inp,display:'flex',alignItems:'center',color:plan.receipt?CREAM:MUTED}}>{plan.receipt ? shortDay(plan.receipt) : 'Non ancora dal modulo'}</div>
            </Field>
            <Field label="Giorni lavorativi"><input style={inp} type="number" min={1} max={365} value={productionDays} onChange={e=>setProductionDays(e.target.value)} placeholder={String(DEFAULT_PRODUCTION_DAYS)}/></Field>
            <Field label="Inizio a mano" note="Vuoto = da ricezione"><DatePicker value={productionStart} onChange={setProductionStart}/></Field>
          </div>
          <div style={{marginTop:14,fontSize:13,color:MUTED,display:'flex',flexWrap:'wrap',gap:10,alignItems:'center'}}>
            {plan.ready ? (
              <>
                <span>Inizio <span style={{color:CREAM}}>{shortDay(plan.start)}</span>{plan.manualStart?' (a mano)':''} · {plan.days} gg lavorativi → pronto <span style={{color:CREAM}}>{shortDay(plan.ready)}</span></span>
                {plan.delay !== null && (
                  <span style={{color:plan.delay>0?ALERT:SUCCESS}}>
                    {plan.delay>0 ? `${plan.delay} gg dopo la consegna prevista` : plan.delay===0 ? 'in linea con la consegna prevista' : `${-plan.delay} gg prima della consegna prevista`}
                  </span>
                )}
                {plan.ready !== deliveryDate && (
                  <button type="button" onClick={()=>setDelivery(plan.ready)} style={smallBtn}>Usa come consegna prevista</button>
                )}
              </>
            ) : (
              <span>La produzione parte dalla ricezione delle taglie: da lunedì a mercoledì il giorno lavorativo dopo, da giovedì il lunedì successivo.</span>
            )}
          </div>
        </div>

        <div style={card}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,marginBottom:18}}>
            <div style={{...sectionTitle,marginBottom:0}}>Consegne articoli</div>
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              {canShip && <button style={{...btnStyle(true),minHeight:32,padding:'0 14px',fontSize:12.5}} onClick={()=>setShowBollaModal(true)}>+ Registra spedizione</button>}
              <button style={smallBtn} onClick={downloadBolla} title="Bolla dell'ordine completo">↓ Bolla di consegna</button>
            </div>
          </div>
          {!showDelivery ? (
            <div style={{fontSize:13,color:MUTED,lineHeight:1.5}}>
              {canShip
                ? 'Nessuna spedizione ancora. Quando parte della merce esce, usa «Registra spedizione»: scegli gli articoli, la data, e lo stato passa da solo a Consegna parziale.'
                : 'Le spedizioni si registrano a ordine confermato.'}
            </div>
          ) : (<>
            <div style={{display:'flex',flexDirection:'column'}}>
              {deliveryArtList.map(({art,ki,ai})=>(
                <div key={`${ki}-${ai}`} style={{display:'flex',alignItems:'center',gap:12,padding:'12px 0',borderBottom:`1px solid ${LINE_SOFT}`}}>
                  <button onClick={()=>toggleDelivered(ki,ai)} aria-pressed={!!art.delivered} title={art.delivered?'Segna come da consegnare':'Segna come consegnato'} style={{width:22,height:22,padding:0,borderRadius:'50%',cursor:'pointer',border:`2px solid ${art.delivered?SUCCESS:LINE_STRONG}`,background:art.delivered?SUCCESS:'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,transition:'all 0.2s'}}>
                    {art.delivered&&<span style={{color:INK,fontSize:12,lineHeight:1}}>✓</span>}
                  </button>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:14,color:art.delivered?SUCCESS:CREAM}}>{art.description||'—'}</div>
                    <div style={{fontSize:12.5,color:FAINT}}>{art.sp}{art.color?` · ${art.color}`:''}{art.delivered&&shippedOn[art.id]?` · spedito il ${shippedOn[art.id].slice(0,5)}`:''}</div>
                  </div>
                  <div style={{fontSize:14,color:art.delivered?SUCCESS:CREAM,fontVariantNumeric:NUMS}}>{artPieceCount(art)} pz</div>
                </div>
              ))}
            </div>
            <div style={{display:'flex',gap:28,paddingTop:14,fontSize:13,color:MUTED,fontVariantNumeric:NUMS,flexWrap:'wrap'}}>
              <span>Articoli spediti <span style={{color:SUCCESS}}>{deliveredCount}/{deliveryArtList.length}</span></span>
              <span>Pz spediti <span style={{color:SUCCESS}}>{deliveredPieces}</span></span>
              <span>Pz rimanenti <span style={{color:pendingPieces>0?CREAM:MUTED}}>{pendingPieces}</span></span>
            </div>
          </>)}
          {deliveries.length > 0 && (
            <div style={{marginTop:18,paddingTop:14,borderTop:`1px solid ${LINE}`}}>
              <div style={{fontSize:12,letterSpacing:'0.1em',color:FAINT,marginBottom:6}}>SPEDIZIONI REGISTRATE</div>
              {[...deliveries].sort((a,b)=>(fromItalianDate(b.date)||'').localeCompare(fromItalianDate(a.date)||'')).map(d=>{
                const arts = allArticles.filter(a=>(d.articles||[]).includes(a.id))
                return (
                  <div key={d.id} style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',padding:'10px 0',borderBottom:`1px solid ${LINE_SOFT}`}}>
                    <div style={{flex:1,minWidth:180,fontSize:14,color:CREAM}}>
                      Spedita il {d.date}{d.arrived ? <span style={{color:SUCCESS}}> · consegnata il {d.arrived}{(()=>{ const n = workingDaysBetween(d.date, d.arrived); return n===null?'':` · ${n} gg lav.` })()}</span> : null} <span style={{fontSize:12.5,color:FAINT}}>· {arts.length} articol{arts.length===1?'o':'i'} · {arts.reduce((s,a)=>s+artPieceCount(a),0)} pz</span>
                      <div style={{marginTop:4}}><DeliveryInfo orderId={editOrder.id} delivery={d} onSaved={list=>{ setDeliveries(list); onDeliveryUpdate?.({ id: editOrder.id, deliveries: list }) }}/></div>
                    </div>
                    <div style={{width:200}}>
                      <DatePicker value={fromItalianDate(d.arrived)||''} placeholder="In viaggio · data consegna"
                        onChange={v=>saveArrival(d, v)}
                        triggerStyle={{padding:'5px 10px',fontSize:12,...(d.arrived?{borderColor:SUCCESS,color:SUCCESS}:{})}}/>
                    </div>
                    {/* Avviso al cliente con corriere e tracking */}
                    <ShipNotice notice={orderNotice(currentOrder, d)}/>
                    {/* La bolla di quella spedizione, con la sua data: identica a quella consegnata */}
                    <button disabled={!arts.length} onClick={()=>buildDeliveryPdf(currentOrder, arts, d.date, d).then(b=>shareOrDownload(b, deliveryPdfName(currentOrder))).catch(pdfFail('Bolla'))}
                      style={{...smallBtn,opacity:arts.length?1:0.4,cursor:arts.length?'pointer':'default'}}>↓ Bolla</button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </>}
        </section>

        {/* Colonna laterale fissa */}
        <aside style={{flex:'1 1 300px',minWidth:0,display:'flex',flexDirection:'column',gap:20}}>
          {relevant.length > 0 && <IssuesNotice relevant={relevant} onReport={()=>setIssueModal(true)}/>}
          <KitMarginCard orderId={editOrder?.id}/>
          <PaymentsPanel variant="summary" payments={payments} setPayments={setPayments} orderTotal={total} order={currentOrder} clientTerms={clientTerms} onInstallmentsGranted={setInstallmentsGranted} negotiation={editOrder?.negotiation} onOpen={step===4?undefined:()=>setStep(4)}/>
          <div style={card}>
            <div style={{fontSize:12,letterSpacing:'0.1em',color:FAINT}}>CONSEGNA</div>
            <div style={{fontSize:15,marginTop:10,color:!delivered&&days!==null&&days<0?ALERT:CREAM,fontVariantNumeric:NUMS}}>
              {delivered && actualDeliveryDate ? `Consegnato il ${dateLabel(actualDeliveryDate)}`
                : deliveryDate ? `Prevista ${dateLabel(deliveryDate)}${days===null?'':days<0?` · in ritardo di ${-days} gg`:days===0?' · oggi':` · tra ${days} gg`}`
                : 'Consegna prevista da definire'}
            </div>
            {!delivered && days!==null && days<0 && delayInfo(currentOrder) && (
              <div style={{fontSize:13,color:CREAM,marginTop:6,lineHeight:1.5,overflowWrap:'anywhere'}}>{delayInfo(currentOrder).text}</div>
            )}
            <div style={{fontSize:13,color:MUTED,marginTop:6,lineHeight:1.5}}>
              {[
                status==='CONSEGNA PARZIALE' ? `Spediti ${deliveredCount} articoli su ${deliveryArtList.length}.` : null,
                shippedDate && !delivered ? `Spedito il ${dateLabel(shippedDate)}.` : null,
                plan.ready && !delivered ? `Pronto in produzione ${shortDay(plan.ready)}.` : null,
                `Alert ${alertDays} giorni prima.`,
              ].filter(Boolean).join(' ')}
            </div>
            {canShip && <button onClick={()=>setShowBollaModal(true)} style={{...btnStyle(false),minHeight:34,marginTop:14,width:'100%',fontSize:12.5}}>+ Registra spedizione</button>}
            {step!==5 && <button onClick={()=>setStep(5)} style={{marginTop:14,padding:0,background:'none',border:0,color:MUTED,fontSize:12.5,fontFamily:SANS,cursor:'pointer'}}>Gestisci consegne →</button>}
          </div>
        </aside>
      </div>
    </div>
    {issueModal && clientId && <IssueModal clientId={clientId} clientName={club}
      orders={editOrder?.id ? [{ id: editOrder.id, date: editOrder.date, kits }] : []} modelOrders={[{ kits }]}
      initial={{ order_id: editOrder?.id || null }} onSaved={reloadIssues} onClose={()=>setIssueModal(false)}/>}
    {showBollaModal && <BollaModal order={currentOrder} onClose={() => setShowBollaModal(false)} onOrderUpdate={next => {
      // Solo l'esito della spedizione: le modifiche non salvate del modulo restano
      setKits(prev => applyDeliveryUpdate({ id: next.id, kits: prev }, next).kits)
      setDeliveries(next.deliveries || [])
      setStatus(next.status)
      if (next.actualDeliveryDate !== undefined) setActualDelivery(fromItalianDate(next.actualDeliveryDate) || '')
      if (!shippedDate && next.shippedDate) setShippedDate(fromItalianDate(next.shippedDate))
      onDeliveryUpdate?.(next)
    }} />}
    {formModal && <OrderFormModal order={currentOrder} form={formModal.form} onClose={() => setFormModal(null)}
      onFormChange={f => { if (f?.submitted_at && f.status !== 'revocato') setSizesSubmittedAt(f.submitted_at) }}
      onOrderUpdated={next => { setKits(next.kits); setFormApplied(n => n + 1) }}/>}
  </>)
}

// Chip di stato cliccabile in testata: sostituisce "Modifica stato ordine"
// del vecchio Riepilogo. Stessa azione (handleStatusChange).
function StatusChip({ status, onSelect }) {
  const [open, setOpen] = useState(false)
  const [anchorRef, pos] = useAnchor(open, { height: 300 })
  const menuRef = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!anchorRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open, anchorRef])
  return (
    <div ref={anchorRef} style={{ position:'relative' }}>
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} title="Cambia stato"
        style={{ ...badgeStyle(status), backgroundColor:'transparent', height:28, cursor:'pointer' }}>
        {statusLabel(status)}<span style={{ color:FAINT, marginLeft:6, fontSize:10 }}>▾</span>
      </button>
      {open && pos && (
        <div ref={menuRef} role="menu" style={{ ...pos, zIndex:500, background:RAISED, border:`1px solid ${LINE_STRONG}`, borderRadius:12, padding:6, minWidth:200, boxShadow:'0 12px 32px rgba(0,0,0,0.45)' }}>
          {ORDER_STATUSES.map(st => {
            const cur = status === st
            const dot = (STATUS_COLORS[st] || STATUS_COLORS['PREVENTIVO']).dot
            return (
              <button key={st} role="menuitem" onClick={() => { setOpen(false); onSelect(st) }} style={{ display:'flex', alignItems:'center', width:'100%', textAlign:'left', padding:'9px 12px', borderRadius:8, border:0, fontFamily:SANS, fontSize:13, fontWeight:500, color:CREAM, background:cur?SIDEBAR_ACTIVE:'transparent', cursor:'pointer' }}
                onMouseEnter={e=>e.currentTarget.style.background=cur?SIDEBAR_ACTIVE:SIDEBAR_HOVER}
                onMouseLeave={e=>e.currentTarget.style.background=cur?SIDEBAR_ACTIVE:'transparent'}>
                <span style={{ display:'inline-block', width:6, height:6, borderRadius:'50%', background:dot, marginRight:10 }}/>{statusLabel(st)}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
