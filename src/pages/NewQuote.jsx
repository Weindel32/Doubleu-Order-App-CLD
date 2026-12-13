import { showAlert } from '../components/ConfirmDialog.jsx'
import RowMenu from '../components/RowMenu.jsx'
import { useState, useMemo } from 'react'
import { MUTED, CREAM, BORDER, CATEGORIES, LINES, ADULT_SIZES, KIDS_SIZES, withCurrent, RAISED, LINE, LINE_SOFT, LINE_STRONG, ALERT, ALERT_SOFT, ALERT_LINE, INK, BRASS, FAINT, SANS, SERIF, NUMS, SURFACE, ROW_HOVER, STATUS_COLORS, statusLabel } from '../tokens.js'
import { s, btnStyle, chipStyle } from '../tokens.js'
import { orderSubtotal, orderIVA, orderDiscount, orderTotal as calcOrderTotal,
         artPieceCount, artLineBase, artLineDiscount, kitLineBase, kitLineDiscount, kitProductionQty, grossUnitPrice, formatEuro } from '../utils/helpers.js'
import { buildQuotePdf, quotePdfName } from '../utils/pdfQuote.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { createOrder, updateOrder, generateOrderId } from '../lib/dataService.js'
import SpAutocomplete from '../components/SpAutocomplete.jsx'
import DiscountFields from '../components/DiscountFields.jsx'
import DatePicker, { toItalianDate } from '../components/DatePicker.jsx'
import { DraftBanner, SaveStatusBadge } from '../components/DraftStatus.jsx'
import { useDraftRecovery } from '../hooks/useDraftRecovery.js'
import NegotiationModal from '../components/NegotiationModal.jsx'
import { IssueModal, IssuesNotice, useClientIssues } from '../components/ClientIssues.jsx'
import { relevantIssues, orderArticles } from '../utils/issues.js'
import { useKitMargins } from '../lib/kitMarginApi.js'
import { pct, marginNote } from '../lib/kitMargin.js'
import { stageOf, normalizeNegotiation, paymentTermsLines } from '../utils/negotiation.js'

const TABS = ['Cliente e note', 'Articoli e prezzi', 'Taglie']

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
  sp: '', category: 'T-Shirt PRF', line: 'Premium', description: '', color: '', price: '', estimatedQty: '', notes: '',
  delivered: false, omaggio: 0, discountType: 'percentuale', discountValue: '',
  sizes: { adult: {}, kids: {}, uni: 0 },
})
const emptyKit = () => ({ name: '', price: '', quantity: '', omaggio: '', discountType: 'percentuale', discountValue: '', articles: [emptyArticle()] })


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

export default function NewQuote({ editOrder, setView, onSaved, prefillClient, clients = [], onResolveClientId, onSaveNegotiation }) {
  // Trattativa (stato e condizioni concordate): si salva a parte, non con il preventivo
  const [negotiation, setNegotiation] = useState(editOrder?.negotiation || null)
  const [negOpen, setNegOpen] = useState(false)
  const isEdit = !!editOrder && editOrder.status === 'PREVENTIVO'

  const [step, setStep]               = useState(prefillClient ? 2 : 1)
  const [club, setClub]               = useState(prefillClient?.name    || editOrder?.client        || '')
  const [clientId, setClientId]       = useState(prefillClient?.id      || editOrder?.clientId      || null)
  const [clientEmail, setEmail]       = useState(prefillClient?.email   || editOrder?.clientEmail   || '')
  const [clientPhone, setPhone]       = useState(prefillClient?.phone   || editOrder?.clientPhone   || '')
  const [clientAddress, setAddress]   = useState(prefillClient?.address || editOrder?.clientAddress || '')
  const [clientCity, setCity]         = useState(prefillClient?.city    || editOrder?.clientCity    || '')
  const [clientCountry, setCountry]   = useState(prefillClient?.country || editOrder?.clientCountry || 'Italia')
  const [clientContact, setContact]   = useState(prefillClient?.contact || editOrder?.clientContact || '')
  const [orderDate, setOrderDate]     = useState(editOrder ? (editOrder.date?.split('/').length === 3 ? `${editOrder.date.split('/')[2]}-${editOrder.date.split('/')[1]}-${editOrder.date.split('/')[0]}` : editOrder.date) : new Date().toISOString().split('T')[0])
  const [clientNotes, setCN]          = useState(editOrder?.notes || '')
  const [pricingMode, setPM]          = useState(editOrder?.pricingMode || 'singolo')
  const [ivaEnabled, setIvaEnabled]   = useState(editOrder?.ivaEnabled || false)
  const [ivaRate]                     = useState(22)
  const [discountMode, setDiscountMode]   = useState(editOrder?.discountMode || (editOrder?.discountValue ? 'ordine' : 'nessuno'))
  const [discountType, setDiscountType]   = useState(editOrder?.discountType || 'percentuale')
  const [discountValue, setDiscountValue] = useState(editOrder?.discountValue || '')
  const [orderNote, setOrderNote]         = useState(editOrder?.orderNote || '')
  const [kits, setKits]               = useState(editOrder?.kits || [emptyKit()])
  const [saving, setSaving]           = useState(false)
  const [savedAt, setSavedAt]         = useState(null)
  const [saveError, setSaveError]     = useState(null)
  // Solo interfaccia: riga della tabella aperta in modifica, pannello sconto
  const [openRow, setOpenRow]         = useState(() => (editOrder?.kits || []).some(k => k.articles?.some(a => a.description)) ? null : ((editOrder?.pricingMode || 'singolo') === 'kit' ? 'k0' : 'a0-0'))
  const [discountOpen, setDiscountOpen] = useState(false)

  // ── Bozza recuperabile ───────────────────────────────────────────
  const draftKey = `duQuoteDraft:${editOrder?.id || 'new'}`
  const draftSnapshot = {
    club, clientId, clientEmail, clientPhone, clientAddress, clientCity, clientCountry, clientContact,
    orderDate, clientNotes, pricingMode, ivaEnabled, discountMode, discountType, discountValue,
    orderNote, kits, step,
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
    setCN(data.clientNotes ?? '')
    setPM(data.pricingMode ?? 'singolo')
    setIvaEnabled(data.ivaEnabled ?? false)
    setDiscountMode(data.discountMode ?? 'nessuno')
    setDiscountType(data.discountType ?? 'percentuale')
    setDiscountValue(data.discountValue ?? '')
    setOrderNote(data.orderNote ?? '')
    setKits(data.kits?.length ? data.kits : [emptyKit()])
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

  const allArticles = kits.flatMap(k => k.articles)

  const quoteObj = () => ({
    negotiation,
    id: editOrder?.id || 'DU-NEW',
    client: club || '—', clientId, clientEmail, clientPhone, clientAddress, clientCity, clientCountry, clientContact,
    date: toItalianDate(orderDate) || new Date().toLocaleDateString('it-IT'),
    deliveryDate: '', alertDays: 7, status: 'PREVENTIVO',
    pieces: 0, orderType: 'istituzionale',
    notes: clientNotes, productionNotes: '', pricingMode,
    lost: editOrder?.lost || false, lostReason: editOrder?.lostReason || null, lostDate: editOrder?.lostDate || null,
    convertedFromQuote: editOrder?.convertedFromQuote || false,
    kitQuantity: null,
    ivaEnabled, ivaRate, kits, payments: [],
    discountMode, discountType, discountValue: parseFloat(discountValue) || 0,
    orderNote,
    showTotalInClientPDF: true,
  })

  const currentQuote = quoteObj()
  const subtotal     = orderSubtotal(currentQuote)
  const discAmount   = orderDiscount(currentQuote)
  const ivaAmount    = orderIVA(currentQuote)
  const total        = calcOrderTotal(currentQuote)

  const updateKit = (ki, f, v) => setKits(kits.map((k, i) => i === ki ? { ...k, [f]: v } : k))
  const addKit    = ()         => setKits([...kits, emptyKit()])
  const removeKit = (ki)       => setKits(kits.filter((_, i) => i !== ki))
  const addArt    = (ki)       => setKits(kits.map((k, i) => i === ki ? { ...k, articles: [...k.articles, emptyArticle()] } : k))
  const removeArt = (ki, ai)   => setKits(kits.map((k, i) => i === ki ? { ...k, articles: k.articles.filter((_, j) => j !== ai) } : k))
  const updateArt = (ki, ai, f, v) => setKits(kits.map((k, i) => i !== ki ? k : { ...k, articles: k.articles.map((a, j) => j !== ai ? a : { ...a, [f]: v }) }))
  const updateSz  = (ki, ai, type, sz, v) => setKits(kits.map((k, i) => i !== ki ? k : { ...k, articles: k.articles.map((a, j) => j !== ai ? a : { ...a, sizes: { ...a.sizes, [type]: { ...a.sizes[type], [sz]: parseInt(v) || 0 } } }) }))
  const updateUni = (ki, ai, v) => setKits(kits.map((k, i) => i !== ki ? k : { ...k, articles: k.articles.map((a, j) => j !== ai ? a : { ...a, sizes: { ...a.sizes, uni: parseInt(v) || 0 } }) }))

  const duplicateArt = (ki, ai) => {
    const copy = { ...JSON.parse(JSON.stringify(kits[ki].articles[ai])), color: kits[ki].articles[ai].color + ' (copia)' }
    setKits(kits.map((k, i) => i !== ki ? k : {
      ...k,
      articles: [...k.articles.slice(0, ai + 1), copy, ...k.articles.slice(ai + 1)],
    }))
  }

  const openPDF = async () => {
    let quoteForPDF = currentQuote
    // Auto-save before opening PDF to prevent data loss
    if (!isEdit && club.trim()) {
      try {
        const id = await generateOrderId(orderDate)
        let resolvedClientId = clientId
        if (onResolveClientId) {
          resolvedClientId = await onResolveClientId(club.trim(), {
            email: clientEmail, phone: clientPhone,
            address: clientAddress, city: clientCity,
            country: clientCountry, contact: clientContact,
          })
        }
        const order = { ...quoteObj(), id, clientId: resolvedClientId }
        await createOrder(order)
        markSaved()
        setClientId(resolvedClientId)
        quoteForPDF = { ...order }
      } catch {}
    }
    // PDF vero (niente link del browser): foglio di condivisione su telefono, download sul computer
    try { await shareOrDownload(await buildQuotePdf(quoteForPDF), quotePdfName(quoteForPDF)) }
    catch (e) { console.error('Preventivo PDF:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }
  }

  const canGo2 = allArticles.some(a => a.sp && a.description)
  const inp    = { ...s.input }
  // Taglie: caselle compilate evidenziate
  const sizeCell = (v) => {
    const filled = (parseInt(v) || 0) > 0
    return {
      ...inp, width: 60, height: 48, textAlign: 'center', padding: '8px 4px', fontSize: 18,
      ...(filled ? { background: RAISED, border: `1px solid ${BRASS}`, color: CREAM, fontWeight: 600 } : { color: FAINT, fontWeight: 400 }),
    }
  }
  const sizeLabel = (v) => ({ fontSize: 12, marginBottom: 6, color: (parseInt(v) || 0) > 0 ? CREAM : FAINT })

  // Criticità del club che riguardano gli articoli del preventivo.
  const [clientIssues, reloadIssues] = useClientIssues(clientId)
  const relevant = useMemo(() => relevantIssues(clientIssues, orderArticles(kits)), [clientIssues, kits])
  // Margine calcolato in Kit Builder sui kit collegati a questo preventivo
  const kitMargin = useKitMargins(editOrder?.id ? [editOrder.id] : [])[editOrder?.id] || null
  const [issueModal, setIssueModal] = useState(false)

  const handleSave = async () => {
    if (!club.trim()) { showAlert({ title: 'Manca il club', body: ['Inserisci il nome del club.'] }); return }
    if (pricingMode === 'kit' && kits.some(k => !k.quantity)) { showAlert({ title: 'Manca la quantità', body: ['Inserisci la quantità per ogni kit.'] }); return }
    setSaving(true); setSaveError(null)
    try {
      const id    = editOrder?.id || await generateOrderId(orderDate)
      let resolvedClientId = clientId
      if (onResolveClientId && club.trim()) {
        resolvedClientId = await onResolveClientId(club.trim(), {
          email: clientEmail, phone: clientPhone,
          address: clientAddress, city: clientCity,
          country: clientCountry, contact: clientContact,
        })
      }
      const order = { ...quoteObj(), id, clientId: resolvedClientId }
      const ok    = isEdit ? await updateOrder(order) : await createOrder(order)
      if (ok) {
        markSaved()
        setClientId(resolvedClientId)
        setSavedAt(new Date())
        onSaved(order)
      } else { setSaveError('Errore nel salvataggio. Riprova.') }
    } catch (e) { setSaveError('Errore: ' + e.message) }
    setSaving(false)
  }

  // ── Interfaccia (solo presentazione: dati e azioni sono quelli sopra) ──
  const eur = (v) => formatEuro(v)
  const leave = async () => (await confirmDiscardIfDirty()) && setView('quotes')
  const canNegotiate = !!(editOrder?.id && onSaveNegotiation)
  // Le bozze salvate con il vecchio passo "Riepilogo" (4) riaprono Articoli e prezzi.
  const tab = step > 3 ? 2 : step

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
  const smallBtn = { ...btnStyle(false), minHeight:32, padding:'0 12px', fontSize:12.5 }
  const dangerBtn = { ...smallBtn, color:ALERT }
  const linkBtn = { background:'none', border:0, padding:0, cursor:'pointer', fontFamily:SANS, fontSize:13, color:MUTED }

  const discountText = discountMode==='nessuno' ? 'nessuno'
    : discountMode==='articolo' ? (pricingMode==='kit' ? 'per kit' : 'per articolo')
    : (parseFloat(discountValue)||0) > 0 ? (discountType==='importo' ? `€ ${parseFloat(discountValue)}` : `${parseFloat(discountValue)}% sul preventivo`) : 'intero preventivo'

  const headerLabel = (isEdit ? `${editOrder.id} · Preventivo del ${toItalianDate(orderDate)}` : `Nuovo preventivo · ${toItalianDate(orderDate)}`).toUpperCase()
  const neg   = normalizeNegotiation(negotiation)
  const stage = stageOf(negotiation)
  const terms = paymentTermsLines(negotiation, total)
  const kitQty = kits.reduce((s, k) => s + (parseInt(k.quantity) || 0), 0)

  // Campi di un articolo: gli stessi di oggi, in griglia. Chiamata come funzione: niente rimontaggio dei campi.
  const ArticleFields = ({ ki, ai, art, kit }) => (
    <div>
      <div style={grid(3)}>
        <Field label="Categoria"><select style={inp} value={art.category} onChange={e => updateArt(ki, ai, 'category', e.target.value)}>{withCurrent(CATEGORIES, art.category).map(c => <option key={c}>{c}</option>)}</select></Field>
        <SpAutocomplete
          value={art.sp}
          category={art.category}
          inputStyle={inp}
          onSelect={product => {
            setKits(kits.map((k, i) => i !== ki ? k : { ...k, articles: k.articles.map((a, j) => j !== ai ? a : { ...a, sp: product.code, description: product.description, category: product.category }) }))
          }}
        />
        <Field label="Descrizione *"><input style={inp} value={art.description} onChange={e => updateArt(ki, ai, 'description', e.target.value)} placeholder="Felpa zip cappuccio"/></Field>
        <Field label="Colore / Pantone"><input style={inp} value={art.color} onChange={e => updateArt(ki, ai, 'color', e.target.value)} placeholder="Navy/Cream"/></Field>
        <Field label="Linea"><select style={inp} value={art.line} onChange={e => updateArt(ki, ai, 'line', e.target.value)}>{withCurrent(LINES, art.line).map(l => <option key={l}>{l}</option>)}</select></Field>
        <Field label="Pz omaggio"><input type="number" min="0" style={{ ...inp, ...(art.omaggio > 0 ? { borderColor: ALERT_LINE } : {}) }} value={art.omaggio || ''} onChange={e => updateArt(ki, ai, 'omaggio', parseInt(e.target.value) || 0)} placeholder="0"/></Field>
        {pricingMode === 'singolo' && <Field label="Prezzo unitario €" note={ivaEnabled && parseFloat(art.price) > 0 ? `= € ${grossUnitPrice(currentQuote, art.price).toFixed(2).replace('.', ',')} IVA incl.` : null}><input type="number" style={inp} value={art.price} onChange={e => updateArt(ki, ai, 'price', e.target.value)} placeholder="28"/></Field>}
        {pricingMode === 'singolo' && <Field label="Quantità stimata"><input type="number" min="1" style={inp} value={art.estimatedQty || ''} onChange={e => updateArt(ki, ai, 'estimatedQty', e.target.value)} placeholder="10"/></Field>}
        <Field label="Note articolo" span={pricingMode === 'singolo' ? 1 : 3}><input style={inp} value={art.notes || ''} onChange={e => updateArt(ki, ai, 'notes', e.target.value)} placeholder="Es. logo ricamato fronte sinistra..."/></Field>
      </div>
      {pricingMode === 'singolo' && discountMode === 'articolo' && (
        <div style={{ marginTop: 14 }}>
          <label style={s.label}>Sconto articolo</label>
          <DiscountFields type={art.discountType} value={art.discountValue} onChange={(f, v) => updateArt(ki, ai, f, v)} compact/>
          {artLineDiscount(art) > 0 && (
            <div style={hint}>€ {artLineBase(art).toFixed(2)} <span style={{ color: ALERT }}>− € {artLineDiscount(art).toFixed(2)}</span> = € {(artLineBase(art) - artLineDiscount(art)).toFixed(2)}</div>
          )}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <button style={smallBtn} onClick={() => duplicateArt(ki, ai)} title="Duplica articolo">⧉ Duplica</button>
        {kit.articles.length > 1 && <button style={dangerBtn} onClick={() => removeArt(ki, ai)}>Rimuovi articolo</button>}
      </div>
    </div>
  )

  // Riga della tabella che si apre in modifica al clic.
  const rowStyle = (open) => ({ borderTop: `1px solid ${LINE_SOFT}`, cursor: 'pointer', background: open ? ROW_HOVER : 'transparent' })
  const rowHover = (open) => ({
    onMouseEnter: e => { if (!open) e.currentTarget.style.background = ROW_HOVER },
    onMouseLeave: e => { if (!open) e.currentTarget.style.background = 'transparent' },
  })
  const td = { padding: '16px 12px', verticalAlign: 'top' }
  const priceCell = (price) => (
    <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: NUMS }}>
      <div style={{ fontSize: 14, color: CREAM }}>{parseFloat(price) > 0 ? eur(parseFloat(price)) : '—'}</div>
      {ivaEnabled && parseFloat(price) > 0 && <div style={{ fontSize: 12, color: FAINT, marginTop: 3 }}>{eur(grossUnitPrice(currentQuote, price))} IVA incl.</div>}
    </td>
  )
  const totalCell = (amount, disc) => (
    <td style={{ ...td, padding: '16px 20px', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: NUMS }}>
      <div style={{ fontFamily: SERIF, fontSize: 20, color: CREAM }}>{eur(amount)}</div>
      {disc > 0 && <div style={{ fontSize: 12, color: ALERT, marginTop: 3 }}>sconto − {eur(disc)}</div>}
    </td>
  )
  const editRow = (children) => (
    <tr style={{ background: ROW_HOVER }}>
      <td colSpan={4} style={{ padding: '4px 20px 22px' }}>{children}</td>
    </tr>
  )
  const artSummary = (a) => [a.sp, a.description].filter(Boolean).join(' ')

  const kitRows = () => kits.map((kit, ki) => {
    const key = `k${ki}`, open = openRow === key
    const qty = parseInt(kit.quantity) || 0
    const kitOmaggio = parseFloat(kit.omaggio) || 0
    const kitDisc = discountMode === 'articolo' ? kitLineDiscount(currentQuote, kit) : 0
    const sub = kit.articles.length === 1
      ? [artSummary(kit.articles[0]), kit.articles[0].color].filter(Boolean).join(' · ')
      : kit.articles.map(artSummary).filter(Boolean).join(' · ')
    return [
      <tr key={key} style={rowStyle(open)} onClick={() => setOpenRow(open ? null : key)} {...rowHover(open)} aria-expanded={open}>
        <td style={{ ...td, padding: '16px 20px' }}>
          <div style={{ fontSize: 15, fontWeight: 500, color: kit.name ? CREAM : FAINT }}>{kit.name || `Kit ${ki + 1}`}</div>
          <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3 }}>{sub || 'Nessun articolo compilato'}</div>
          {kitOmaggio > 0 && <div style={{ fontSize: 12, color: MUTED, marginTop: 3 }}>+ {kitOmaggio} kit in omaggio · da produrre {kitProductionQty(currentQuote, kit)}</div>}
        </td>
        {priceCell(kit.price)}
        <td style={{ ...td, textAlign: 'right', fontSize: 14, fontVariantNumeric: NUMS, color: qty ? CREAM : ALERT }} title={qty ? undefined : 'Quantità da inserire'}>{qty || '—'}</td>
        {totalCell(kitLineBase(currentQuote, kit), kitDisc)}
      </tr>,
      open && editRow(
        <div>
          <div style={{ ...grid(4), alignItems: 'start' }}>
            <Field label="Nome kit"><input style={inp} value={kit.name} onChange={e => updateKit(ki, 'name', e.target.value)} placeholder="Es. Kit Scuola Tennis"/></Field>
            <Field label="Prezzo €" note={ivaEnabled && parseFloat(kit.price) > 0 ? `= € ${grossUnitPrice(currentQuote, kit.price).toFixed(2).replace('.', ',')} IVA incl.` : null}><input type="number" style={inp} value={kit.price} onChange={e => updateKit(ki, 'price', e.target.value)} placeholder="85"/></Field>
            <Field label="Quantità *"><input type="number" min="1" style={{ ...inp, ...(!kit.quantity ? { borderColor: ALERT_LINE } : {}) }} value={kit.quantity} onChange={e => updateKit(ki, 'quantity', e.target.value)} placeholder="Es. 50"/></Field>
            <Field label="Kit omaggio (in più)" note={parseFloat(kit.omaggio) > 0 ? `Da produrre: ${kitProductionQty(currentQuote, kit)} kit` : null}><input type="number" min="0" step="1" style={{ ...inp, ...(parseFloat(kit.omaggio) > 0 ? { borderColor: ALERT_LINE } : {}) }} value={kit.omaggio} onChange={e => updateKit(ki, 'omaggio', e.target.value)} placeholder="0"/></Field>
          </div>
          {discountMode === 'articolo' && (
            <div style={{ marginTop: 14 }}>
              <label style={s.label}>Sconto kit</label>
              <DiscountFields type={kit.discountType} value={kit.discountValue} onChange={(f, v) => updateKit(ki, f, v)} compact/>
              {kitLineDiscount(currentQuote, kit) > 0 && (
                <div style={hint}>€ {kitLineBase(currentQuote, kit).toFixed(2)} <span style={{ color: ALERT }}>− € {kitLineDiscount(currentQuote, kit).toFixed(2)}</span> = € {(kitLineBase(currentQuote, kit) - kitLineDiscount(currentQuote, kit)).toFixed(2)}</div>
              )}
            </div>
          )}
          {kit.articles.map((art, ai) => (
            <div key={ai} style={{ marginTop: 20, paddingTop: 18, borderTop: `1px solid ${LINE_SOFT}` }}>
              <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT, marginBottom: 12 }}>ARTICOLO {ai + 1}</div>
              {ArticleFields({ ki, ai, art, kit })}
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 20, paddingTop: 16, borderTop: `1px solid ${LINE_SOFT}`, flexWrap: 'wrap' }}>
            <button style={smallBtn} onClick={() => addArt(ki)}>+ Articolo</button>
            <div style={{ display: 'flex', gap: 8 }}>
              {kits.length > 1 && <button style={dangerBtn} onClick={() => { removeKit(ki); setOpenRow(null) }}>Rimuovi kit</button>}
              <button style={smallBtn} onClick={() => setOpenRow(null)}>Chiudi</button>
            </div>
          </div>
        </div>
      ),
    ]
  })

  const articleRows = () => kits.map((kit, ki) => [
    kits.length > 1 && (
      <tr key={`g${ki}`} style={{ borderTop: `1px solid ${LINE}` }}>
        <td colSpan={4} style={{ padding: '12px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>{(kit.name || `Gruppo ${ki + 1}`).toUpperCase()}</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <button style={smallBtn} onClick={() => { addArt(ki); setOpenRow(`a${ki}-${kit.articles.length}`) }}>+ Articolo</button>
              <button style={dangerBtn} onClick={() => { removeKit(ki); setOpenRow(null) }}>Rimuovi kit</button>
            </span>
          </div>
        </td>
      </tr>
    ),
    ...kit.articles.flatMap((art, ai) => {
      const key = `a${ki}-${ai}`, open = openRow === key
      const pieces = artPieceCount(art) || parseInt(art.estimatedQty) || 0
      const om = parseFloat(art.omaggio) || 0
      const disc = discountMode === 'articolo' ? artLineDiscount(art) : 0
      return [
        <tr key={key} style={rowStyle(open)} onClick={() => setOpenRow(open ? null : key)} {...rowHover(open)} aria-expanded={open}>
          <td style={{ ...td, padding: '16px 20px' }}>
            <div style={{ fontSize: 15, fontWeight: 500, color: art.description ? CREAM : FAINT }}>{art.description || `Articolo ${ai + 1}`}</div>
            <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3 }}>{[art.sp, art.color, art.line].filter(Boolean).join(' · ') || 'Da compilare'}</div>
            {om > 0 && <div style={{ fontSize: 12, color: MUTED, marginTop: 3 }}>di cui {om} pz in omaggio · − {eur((parseFloat(art.price) || 0) * om)}</div>}
          </td>
          {priceCell(art.price)}
          <td style={{ ...td, textAlign: 'right', fontSize: 14, fontVariantNumeric: NUMS, color: CREAM }}>{pieces || '—'}</td>
          {totalCell(artLineBase(art), disc)}
        </tr>,
        open && editRow(
          <div>
            {ArticleFields({ ki, ai, art, kit })}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -32 }}>
              <button style={smallBtn} onClick={() => setOpenRow(null)}>Chiudi</button>
            </div>
          </div>
        ),
      ]
    }),
  ])

  const footRow = (label, value, color) => (
    <tr><td colSpan={3} style={{ padding: '6px 20px', color: MUTED }}>{label}</td><td style={{ padding: '6px 20px', textAlign: 'right', color: color || CREAM, whiteSpace: 'nowrap' }}>{value}</td></tr>
  )
  const nextTab = (n) => (
    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
      <button style={btnStyle(false)} onClick={() => setStep(n)}>{TABS[n - 1]} →</button>
    </div>
  )

  return (<>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Barra azioni */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={leave} style={linkBtn}>← Preventivi</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <SaveStatusBadge isDirty={isDirty} saving={saving} savedAt={savedAt}/>
          <button style={btnStyle(false)} onClick={openPDF} title={!isEdit && club.trim() ? 'Salva il preventivo e scarica il PDF' : undefined}>Scarica PDF</button>
          <RowMenu size={40} items={[
            ...(canNegotiate ? [{ label: 'Trattativa…', onClick: () => setNegOpen(true) }] : []),
            { label: 'Segnala criticità…', onClick: () => setIssueModal(true), disabled: !clientId, title: clientId ? undefined : 'Scegli prima un cliente in anagrafica' },
            { section: ' ' },
            { label: 'Esci senza salvare', onClick: leave },
          ]}/>
          <button style={{ ...btnStyle(true), opacity: saving ? 0.5 : 1 }} onClick={handleSave} disabled={saving}>{saving ? 'Salvataggio…' : 'Salva'}</button>
        </div>
      </div>

      {saveError && <div style={{ padding: '12px 16px', background: ALERT_SOFT, border: `1px solid ${ALERT_LINE}`, borderRadius: 10, color: ALERT, fontSize: 13 }}>{saveError}</div>}
      {pendingDraft && <DraftBanner pendingDraft={pendingDraft} onAccept={acceptDraft} onDiscard={discardDraft}/>}

      {/* Testata fissa + schede */}
      <div style={{ position: 'sticky', top: 0, zIndex: 20, background: INK, margin: '-12px -8px 0', padding: '12px 8px 0', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, letterSpacing: '0.12em', color: FAINT, fontVariantNumeric: NUMS }}>{headerLabel}</div>
            <h1 style={{ margin: '6px 0 10px', fontFamily: SERIF, fontWeight: 500, fontSize: 48, lineHeight: 1.05, color: club ? CREAM : FAINT }}>{club || 'Nuovo preventivo'}</h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 13, color: MUTED }}>
              {canNegotiate
                ? <button onClick={() => setNegOpen(true)} title="Trattativa" style={{ ...chipStyle(stage.color), backgroundColor: 'transparent', height: 28, cursor: 'pointer' }}>{stage.label}<span style={{ color: FAINT, marginLeft: 6, fontSize: 10 }}>▾</span></button>
                : <span style={{ ...chipStyle(STATUS_COLORS.PREVENTIVO.dot), height: 28 }}>{statusLabel('PREVENTIVO')}</span>}
              {(clientContact || clientCity) && <span>{[clientContact, clientCity].filter(Boolean).join(' · ')}</span>}
            </div>
            {orderNote && <div style={{ fontSize: 13, color: MUTED, marginTop: 8 }}><span style={{ color: FAINT }}>Nota preventivo · </span>{orderNote}</div>}
          </div>
          <div style={{ display: 'flex', gap: 36 }}>
            <div><div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>ARTICOLI</div><div style={{ fontFamily: SERIF, fontSize: 36, color: CREAM, fontVariantNumeric: NUMS }}>{allArticles.length}</div></div>
            <div><div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>TOTALE</div><div style={{ fontFamily: SERIF, fontSize: 36, color: CREAM, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>{eur(total)}</div></div>
          </div>
        </header>
        <nav aria-label="Sezioni preventivo" style={{ display: 'flex', gap: 28, borderBottom: `1px solid ${LINE}`, fontSize: 14, overflowX: 'auto' }}>
          {TABS.map((label, i) => (
            <button key={label} onClick={() => setStep(i + 1)} aria-current={tab === i + 1 ? 'page' : undefined} style={{
              padding: '0 0 14px', background: 'none', border: 0, borderBottom: `2px solid ${tab === i + 1 ? CREAM : 'transparent'}`, marginBottom: -1,
              color: tab === i + 1 ? CREAM : MUTED, fontFamily: SANS, fontSize: 14, cursor: 'pointer', whiteSpace: 'nowrap',
            }}>{label}</button>
          ))}
        </nav>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
        <section style={{ flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Cliente e note ── */}
      {tab === 1 && <>
        <div style={card}>
          <div style={sectionTitle}>Cliente</div>
          {!isEdit && clients.length > 0 && (
            <div style={{ marginBottom: 18 }}>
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
            <Field label="Nome club *" span={2}><input style={inp} value={club} onChange={e => setClub(e.target.value)} placeholder="Es. Tennis Club Milano"/></Field>
            <Field label="Referente"><input style={inp} value={clientContact} onChange={e => setContact(e.target.value)} placeholder="Es. Mario Rossi"/></Field>
            <Field label="Email"><input style={inp} type="email" value={clientEmail} onChange={e => setEmail(e.target.value)} placeholder="club@email.com"/></Field>
            <Field label="Telefono"><input style={inp} value={clientPhone} onChange={e => setPhone(e.target.value)} placeholder="+39 333 000 0000"/></Field>
            <Field label="Indirizzo"><input style={inp} value={clientAddress} onChange={e => setAddress(e.target.value)} placeholder="Via Roma 1"/></Field>
            <Field label="Città"><input style={inp} value={clientCity} onChange={e => setCity(e.target.value)} placeholder="Milano"/></Field>
            <Field label="Nazione"><input style={inp} value={clientCountry} onChange={e => setCountry(e.target.value)} placeholder="Italia"/></Field>
          </div>
        </div>

        <div style={card}>
          <div style={sectionTitle}>Preventivo</div>
          <div style={grid(3)}>
            <Field label="Data preventivo"><DatePicker value={orderDate} onChange={setOrderDate}/></Field>
            <Field label="Nota preventivo" span={2} note="In evidenza sul singolo preventivo: compare nel dettaglio e nel PDF. Il Referente resta invece salvato sulla scheda cliente.">
              <input style={inp} value={orderNote} onChange={e => setOrderNote(e.target.value)} placeholder="Es. Richiesta da Fabian Arnold per conto di MTC"/>
            </Field>
            <Field label="Note per il cliente" span={3}><textarea rows={4} style={{ ...inp, resize: 'vertical' }} value={clientNotes} onChange={e => setCN(e.target.value)} placeholder="Es. Prezzi validi 30 giorni, personalizzazione colori club inclusa..."/></Field>
          </div>
        </div>
        {nextTab(2)}
      </>}

      {/* ── Articoli e prezzi ── */}
      {tab === 2 && <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
          {segment([['singolo', 'Articolo singolo'], ['kit', 'Prezzo per kit']], pricingMode, (m) => { setPM(m); setOpenRow(null) }, 'Modalità prezzo')}
          <div style={{ display: 'flex', gap: 20, fontSize: 13, color: MUTED }}>
            <button type="button" onClick={() => setIvaEnabled(!ivaEnabled)} title="Clic per applicare o togliere l'IVA" style={linkBtn}>
              IVA 22% <b style={{ color: CREAM, fontWeight: 500 }}>{ivaEnabled ? 'applicata' : 'non applicata'}</b>
            </button>
            <button type="button" onClick={() => setDiscountOpen(!discountOpen)} aria-expanded={discountOpen} style={linkBtn}>
              Sconto <b style={{ color: CREAM, fontWeight: 500 }}>{discountText}</b> <span style={{ color: FAINT, fontSize: 10 }}>{discountOpen ? '▴' : '▾'}</span>
            </button>
          </div>
        </div>
        {discountOpen && (
          <div style={card}>
            <div style={sectionTitle}>Sconto</div>
            {segment([['nessuno', 'Nessuno'], ['ordine', 'Intero preventivo'], ['articolo', pricingMode === 'kit' ? 'Per kit' : 'Per articolo']], discountMode, setDiscountMode, 'Tipo di sconto')}
            {discountMode === 'ordine' && (
              <div style={{ marginTop: 16 }}>
                <DiscountFields type={discountType} value={discountValue} onChange={(f, v) => f === 'discountType' ? setDiscountType(v) : setDiscountValue(v)}/>
              </div>
            )}
            {discountMode === 'articolo' && (
              <div style={hint}>Imposta lo sconto su ogni {pricingMode === 'kit' ? 'kit' : 'articolo'}: apri la riga nella tabella. Le righe lasciate a zero non vengono scontate.</div>
            )}
            {discAmount > 0 && (
              <div style={hint}>Sconto applicato sul subtotale (imponibile): <span style={{ color: ALERT }}>− € {discAmount.toFixed(2)}</span></div>
            )}
          </div>
        )}

        <div style={{ border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE, overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 540, borderCollapse: 'collapse', fontFamily: SANS }}>
            <thead><tr style={{ fontSize: 11.5, letterSpacing: '0.1em', color: FAINT, textAlign: 'left' }}>
              <th style={{ padding: '16px 20px', fontWeight: 500 }}>{pricingMode === 'kit' ? 'KIT' : 'ARTICOLO'}</th>
              <th style={{ padding: '16px 12px', fontWeight: 500, textAlign: 'right' }}>PREZZO</th>
              <th style={{ padding: '16px 12px', fontWeight: 500, textAlign: 'right' }}>{pricingMode === 'kit' ? 'QTÀ' : 'PEZZI'}</th>
              <th style={{ padding: '16px 20px', fontWeight: 500, textAlign: 'right' }}>TOTALE</th>
            </tr></thead>
            <tbody>{pricingMode === 'kit' ? kitRows() : articleRows()}</tbody>
            <tfoot style={{ fontSize: 13.5, fontVariantNumeric: NUMS }}>
              <tr style={{ borderTop: `1px solid ${LINE}` }}><td colSpan={4} style={{ padding: '8px 0 0' }}/></tr>
              {(pricingMode === 'singolo' || discAmount > 0) && footRow('Subtotale', eur(subtotal))}
              {discAmount > 0 && footRow(discountMode === 'articolo' ? 'Sconto totale' : `Sconto${discountType === 'percentuale' ? ` ${parseFloat(discountValue) || 0}%` : ''}`, `− ${eur(discAmount)}`, ALERT)}
              {discAmount > 0 && footRow('Imponibile', eur(subtotal - discAmount))}
              {ivaEnabled && footRow(`IVA ${ivaRate}%`, eur(ivaAmount))}
              <tr><td colSpan={3} style={{ padding: '8px 20px 18px', color: CREAM, fontWeight: 500 }}>Totale preventivo</td><td style={{ padding: '8px 20px 18px', textAlign: 'right', fontFamily: SERIF, fontSize: 26, whiteSpace: 'nowrap', color: CREAM }}>{eur(total)}</td></tr>
            </tfoot>
          </table>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {pricingMode === 'kit'
            ? <button style={{ ...btnStyle(false), border: `1px dashed ${LINE_STRONG}` }} onClick={() => { addKit(); setOpenRow(`k${kits.length}`) }}>+ Aggiungi kit</button>
            : <button style={{ ...btnStyle(false), border: `1px dashed ${LINE_STRONG}` }} onClick={() => { const ki = kits.length - 1; addArt(ki); setOpenRow(`a${ki}-${kits[ki].articles.length}`) }}>+ Aggiungi articolo</button>}
          {!canGo2 && <span style={{ fontSize: 12.5, color: FAINT }}>Serve almeno un articolo con codice e descrizione.</span>}
        </div>
        {nextTab(3)}
      </>}

      {/* ── Taglie (opzionali) ── */}
      {tab === 3 && <>
        <div style={{ fontSize: 13, color: MUTED }}>Opzionale — inserisci le taglie solo se il cliente le ha già indicate. Puoi procedere senza compilarle.</div>
        {kits.map((kit, ki) => kit.articles.map((art, ai) => {
          const adT = ADULT_SIZES.reduce((s, sz) => s + (art.sizes.adult?.[sz] || 0), 0)
          const kiT = KIDS_SIZES.reduce((s, sz) => s + (art.sizes.kids?.[sz] || 0), 0)
          const uni = art.sizes.uni || 0
          const groupTotal = (n) => (
            <div style={{ borderLeft: `1px solid ${LINE}`, paddingLeft: 16, marginLeft: 4, textAlign: 'center' }}>
              <div style={{ fontSize: 12, color: FAINT, marginBottom: 6 }}>Tot.</div>
              <div style={{ height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 500, color: n ? CREAM : FAINT, fontVariantNumeric: NUMS }}>{n}</div>
            </div>
          )
          return (
            <div key={`${ki}-${ai}`} style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 22 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, minWidth: 0 }}>
                  <span style={{ padding: '4px 10px', fontSize: 12, borderRadius: 6, border: `1px solid ${LINE_STRONG}`, color: MUTED, whiteSpace: 'nowrap' }}>{art.sp || '—'}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 500, color: CREAM }}>{art.description || `Articolo ${ai + 1}`}</div>
                    <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3 }}>{[pricingMode === 'kit' ? (kit.name || `Kit ${ki + 1}`) : null, art.color].filter(Boolean).join(' · ')}</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>TOTALE</div>
                  <div style={{ fontFamily: SERIF, fontSize: 30, color: CREAM, lineHeight: 1.1, fontVariantNumeric: NUMS }}>{adT + kiT + uni || '—'}</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                <div>
                  <div style={{ ...s.label, marginBottom: 10 }}>Taglia unica <span style={{ color: FAINT, fontWeight: 400 }}>· per articoli senza taglia (es. cappellini, sciarpe, accessori)</span></div>
                  <div style={{ textAlign: 'center', display: 'inline-block' }}>
                    <div style={sizeLabel(uni)}>TU</div>
                    <input type="number" min="0" style={sizeCell(uni)} value={uni} onChange={e => updateUni(ki, ai, e.target.value)}/>
                  </div>
                </div>
                <div>
                  <div style={{ ...s.label, marginBottom: 10 }}>Adulto</div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    {ADULT_SIZES.map(sz => (<div key={sz} style={{ textAlign: 'center' }}>
                      <div style={sizeLabel(art.sizes.adult?.[sz])}>{sz}</div>
                      <input type="number" min="0" style={sizeCell(art.sizes.adult?.[sz])} value={art.sizes.adult?.[sz] || 0} onChange={e => updateSz(ki, ai, 'adult', sz, e.target.value)}/>
                    </div>))}
                    {groupTotal(adT)}
                  </div>
                </div>
                <div>
                  <div style={{ ...s.label, marginBottom: 10 }}>Bambino</div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    {KIDS_SIZES.map(sz => (<div key={sz} style={{ textAlign: 'center' }}>
                      <div style={sizeLabel(art.sizes.kids?.[sz])}>{sz}</div>
                      <input type="number" min="0" style={sizeCell(art.sizes.kids?.[sz])} value={art.sizes.kids?.[sz] || 0} onChange={e => updateSz(ki, ai, 'kids', sz, e.target.value)}/>
                    </div>))}
                    {groupTotal(kiT)}
                  </div>
                </div>
              </div>
            </div>
          )
        }))}
      </>}
        </section>

        {/* Colonna laterale fissa */}
        <aside style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {relevant.length > 0 && <IssuesNotice relevant={relevant} onReport={() => setIssueModal(true)}/>}
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>TRATTATIVA</div>
              {editOrder?.id && <span style={chipStyle(stage.color)}>{stage.label}</span>}
            </div>
            {editOrder?.id ? (<>
              <div style={{ fontSize: 13, color: CREAM, lineHeight: 1.7, marginTop: 12 }}>
                <div><span style={{ color: MUTED }}>Pagamento: </span>{terms.length ? terms.join(' · ') : <span style={{ color: MUTED }}>non concordato</span>}</div>
                {neg.gifts.length > 0 && <div><span style={{ color: MUTED }}>Omaggi (interni, non nel PDF): </span>{neg.gifts.map(g => `${g.qty || 0} ${g.label}${g.note ? ` (${g.note})` : ''}`).join(' · ')}</div>}
                {neg.note && <div><span style={{ color: MUTED }}>Note: </span>{neg.note}</div>}
              </div>
              {terms.length > 0 && <div style={hint}>Le condizioni di pagamento compaiono nel PDF per il club, senza importi né omaggi.</div>}
              {onSaveNegotiation && <button style={{ ...smallBtn, marginTop: 14 }} onClick={() => setNegOpen(true)}>Modifica</button>}
            </>) : (
              <div style={{ fontSize: 13, color: MUTED, marginTop: 12, lineHeight: 1.5 }}>Stato, condizioni di pagamento e omaggi si registrano dopo il primo salvataggio.</div>
            )}
          </div>
          <div style={card}>
            <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT }}>RIEPILOGO</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, fontSize: 13, color: MUTED, fontVariantNumeric: NUMS }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Articoli</span><span style={{ color: CREAM }}>{allArticles.length}</span></div>
              {pricingMode === 'kit' && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Quantità totale</span><span style={{ color: CREAM }}>{kitQty || '—'}</span></div>}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Data</span><span style={{ color: CREAM }}>{toItalianDate(orderDate) || '—'}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: `1px solid ${LINE_SOFT}` }}><span>Totale preventivo</span><span style={{ color: CREAM }}>{eur(total)}</span></div>
              {kitMargin && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Margine</span><span style={{ color: CREAM }}>{pct(kitMargin.margin)}</span></div>}
              {kitMargin?.cons != null && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Margine a consuntivo</span><span style={{ color: CREAM }}>{pct(kitMargin.cons)}</span></div>}
            </div>
            {kitMargin && <div style={hint}>{marginNote(kitMargin)}</div>}
          </div>
        </aside>
      </div>
    </div>
    {issueModal && clientId && <IssueModal clientId={clientId} clientName={club}
      orders={editOrder?.id ? [{ id: editOrder.id, date: editOrder.date, kits }] : []} modelOrders={[{ kits }]}
      initial={{ order_id: editOrder?.id || null }} onSaved={reloadIssues} onClose={() => setIssueModal(false)}/>}
    {negOpen && <NegotiationModal quote={{ ...editOrder, negotiation }} onClose={() => setNegOpen(false)}
      onSave={async (n) => { const ok = await onSaveNegotiation(editOrder.id, n); if (ok !== false) setNegotiation(n); return ok }}/>}
  </>)
}
