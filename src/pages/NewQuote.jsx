import { showAlert } from '../components/ConfirmDialog.jsx'
import { useState } from 'react'
import { GOLD, MUTED, CREAM, CLAY, BORDER, CATEGORIES, LINES, ADULT_SIZES, KIDS_SIZES, withCurrent, CLAY_TEXT } from '../tokens.js'
import { s, btnStyle, btnGoldStyle } from '../tokens.js'
import { orderSubtotal, orderIVA, orderDiscount, orderTotal as calcOrderTotal,
         artPieceCount, artLineBase, artLineDiscount, kitLineBase, kitLineDiscount, kitProductionQty, grossUnitPrice } from '../utils/helpers.js'
import { buildQuotePdf, quotePdfName } from '../utils/pdfQuote.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { createOrder, updateOrder, generateOrderId } from '../lib/dataService.js'
import SpAutocomplete from '../components/SpAutocomplete.jsx'
import DiscountFields from '../components/DiscountFields.jsx'
import DatePicker, { toItalianDate } from '../components/DatePicker.jsx'
import { DraftBanner, SaveStatusBadge } from '../components/DraftStatus.jsx'
import { useDraftRecovery } from '../hooks/useDraftRecovery.js'
import NegotiationModal from '../components/NegotiationModal.jsx'
import { stageOf, normalizeNegotiation, paymentTermsLines } from '../utils/negotiation.js'

const STEPS = ['Club & Note', 'Articoli & Prezzi', 'Taglie', 'Riepilogo']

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
  const [saveError, setSaveError]     = useState(null)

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
        onSaved(order)
      } else { setSaveError('Errore nel salvataggio. Riprova.') }
    } catch (e) { setSaveError('Errore: ' + e.message) }
    setSaving(false)
  }

  const NavBtns = ({ prev, next, nextLabel = 'Continua →', nextDisabled = false }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
      <button style={btnStyle(false)} onClick={prev}>← Indietro</button>
      <button style={{ ...btnStyle(true), opacity: nextDisabled ? 0.4 : 1 }} onClick={() => !nextDisabled && next()}>{nextLabel}</button>
    </div>
  )

  const TotalBox = () => (
    <div style={{ ...s.card, background: 'rgba(184,150,90,0.11)', border: `1px solid rgba(184,150,90,0.28)` }}>
      <div style={s.cardTitle}>Importo Preventivo</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {pricingMode === 'kit' && kits.map((kit, ki) => {
          const qty = parseInt(kit.quantity) || 0
          const kitOmaggio = parseFloat(kit.omaggio) || 0
          const price = parseFloat(kit.price) || 0
          const kitTotal = price * qty
          const productionQty = kitProductionQty(currentQuote, kit)
          const kitDisc = discountMode === 'articolo' ? kitLineDiscount(currentQuote, kit) : 0
          return (
            <div key={ki}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: MUTED }}>
                <span>{kit.name || `Kit ${ki + 1}`} — € {price.toFixed(2).replace('.', ',')} × {qty || '?'}{ivaEnabled && price > 0 && <span style={{ color: CREAM }}> · € {grossUnitPrice(currentQuote, price).toFixed(2).replace('.', ',')} IVA incl.</span>}</span>
                <span style={{ color: CREAM }}>€ {kitTotal.toFixed(2)}</span>
              </div>
              {kitOmaggio > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: MUTED, paddingLeft: 14 }}>
                  <span>+ {kitOmaggio} kit in omaggio</span>
                  <span>€ 0,00</span>
                </div>
              )}
              {kitDisc > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: MUTED, paddingLeft: 14 }}>
                  <span>sconto{kit.discountType !== 'importo' ? ` ${parseFloat(kit.discountValue) || 0}%` : ''}</span>
                  <span style={{ color: '#ff8585' }}>− € {kitDisc.toFixed(2)}</span>
                </div>
              )}
              {kitOmaggio > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: MUTED, paddingLeft: 14, opacity: 0.7 }}>
                  <span>da produrre</span>
                  <span>{qty} + {kitOmaggio} = {productionQty} kit</span>
                </div>
              )}
            </div>
          )
        })}
        {pricingMode === 'singolo' && (discountMode === 'articolo' || allArticles.some(a => parseFloat(a.omaggio) > 0)) && allArticles.map((art, i) => {
          const price = parseFloat(art.price) || 0
          const pieces = artPieceCount(art) || parseInt(art.estimatedQty) || 0
          const artOmaggio = parseFloat(art.omaggio) || 0
          const gross = price * pieces
          const disc = discountMode === 'articolo' ? artLineDiscount(art) : 0
          if (gross <= 0) return null
          return (
            <div key={i}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: MUTED }}>
                <span>{art.description || `Articolo ${i + 1}`} — € {price.toFixed(2).replace('.', ',')} × {pieces} pz</span>
                <span style={{ color: CREAM }}>€ {gross.toFixed(2)}</span>
              </div>
              {artOmaggio > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: MUTED, paddingLeft: 14 }}>
                  <span>omaggio {artOmaggio} pz</span>
                  <span style={{ color: '#ff8585' }}>− € {(price * artOmaggio).toFixed(2)}</span>
                </div>
              )}
              {disc > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: MUTED, paddingLeft: 14 }}>
                  <span>sconto{art.discountType !== 'importo' ? ` ${parseFloat(art.discountValue) || 0}%` : ''}</span>
                  <span style={{ color: '#ff8585' }}>− € {disc.toFixed(2)}</span>
                </div>
              )}
            </div>
          )
        })}
        {(pricingMode === 'singolo' || discAmount > 0) && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: MUTED }}>
            <span>Subtotale</span>
            <span style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 18, color: GOLD }}>€ {subtotal.toFixed(2)}</span>
          </div>
        )}
        {discAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: MUTED }}>
            <span>{discountMode === 'articolo' ? 'Sconto totale' : `Sconto${discountType === 'percentuale' ? ` ${parseFloat(discountValue) || 0}%` : ''}`}</span>
            <span style={{ color: '#ff8585' }}>− € {discAmount.toFixed(2)}</span>
          </div>
        )}
        {discAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: MUTED }}>
            <span>Imponibile</span>
            <span style={{ color: CREAM }}>€ {(subtotal - discAmount).toFixed(2)}</span>
          </div>
        )}
        {ivaEnabled && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: MUTED }}>
            <span>IVA {ivaRate}%</span>
            <span style={{ color: CREAM }}>€ {ivaAmount.toFixed(2)}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: `1px solid ${BORDER}` }}>
          <span style={{ fontSize: 11, letterSpacing: 2, color: GOLD }}>TOTALE PREVENTIVO</span>
          <span style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 26, color: GOLD }}>€ {total.toFixed(2)}</span>
        </div>
      </div>
    </div>
  )

  return (
    <div style={{ maxWidth: 960 }}>
      <div style={s.topBar}>
        <div>
          <div style={s.pageTitle}>{isEdit ? 'Modifica Preventivo' : 'Nuovo Preventivo'}{prefillClient ? ' · ' + prefillClient.name : ''}</div>
          <div style={s.pageSub}>{editOrder?.id || 'Nuovo'} · {toItalianDate(orderDate)}</div>
          <div style={{ marginTop: 6 }}><SaveStatusBadge isDirty={isDirty}/></div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, letterSpacing: 2, color: MUTED, marginBottom: 4 }}>ARTICOLI</div>
          <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 32, color: GOLD, lineHeight: 1 }}>{allArticles.length}</div>
        </div>
      </div>

      <DraftBanner pendingDraft={pendingDraft} onAccept={acceptDraft} onDiscard={discardDraft}/>

      <div style={{ display: 'flex', marginBottom: 36 }}>
        {STEPS.map((label, i) => (
          <div key={label} style={{ flex: 1, cursor: 'pointer' }} onClick={() => setStep(i + 1)}>
            <div style={{ height: 2, background: i + 1 <= step ? CLAY : 'rgba(255,255,255,0.13)', marginBottom: 6, transition: 'all 0.3s' }}/>
            <div style={{ fontSize: 11, letterSpacing: 2, color: i + 1 <= step ? CLAY : MUTED, textTransform: 'uppercase' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* ── STEP 1 ── */}
      {step === 1 && (
        <div>
          {!isEdit && clients.length > 0 && (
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
          <div style={{ ...s.card, background: 'rgba(196,98,58,0.11)', border: `1px solid rgba(196,98,58,0.33)` }}>
            <div style={s.cardTitle}>Nota Preventivo</div>
            <input style={inp} value={orderNote} onChange={e => setOrderNote(e.target.value)} placeholder="Es. Richiesta da Fabian Arnold per conto di MTC"/>
            <div style={{ fontSize: 11, color: MUTED, marginTop: 8 }}>Nota in evidenza sul singolo preventivo — compare nel dettaglio e nel PDF. Il campo Referente qui sotto resta invece salvato sulla scheda cliente.</div>
          </div>
          <div style={s.card}>
            <div style={s.cardTitle}>Dati Club / Cliente</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
              <div><label style={s.label}>Nome Club *</label><input style={inp} value={club} onChange={e => setClub(e.target.value)} placeholder="Es. Tennis Club Milano"/></div>
              <div><label style={s.label}>Referente</label><input style={inp} value={clientContact} onChange={e => setContact(e.target.value)} placeholder="Es. Mario Rossi"/></div>
              <div><label style={s.label}>Email</label><input style={inp} type="email" value={clientEmail} onChange={e => setEmail(e.target.value)} placeholder="club@email.com"/></div>
              <div><label style={s.label}>Telefono</label><input style={inp} value={clientPhone} onChange={e => setPhone(e.target.value)} placeholder="+39 333 000 0000"/></div>
              <div><label style={s.label}>Indirizzo</label><input style={inp} value={clientAddress} onChange={e => setAddress(e.target.value)} placeholder="Via Roma 1"/></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div><label style={s.label}>Città</label><input style={inp} value={clientCity} onChange={e => setCity(e.target.value)} placeholder="Milano"/></div>
                <div><label style={s.label}>Nazione</label><input style={inp} value={clientCountry} onChange={e => setCountry(e.target.value)} placeholder="Italia"/></div>
              </div>
            </div>
          </div>
          <div style={s.card}>
            <div style={s.cardTitle}>Data Preventivo</div>
            <div style={{ maxWidth: 240 }}>
              <DatePicker label="Data" value={orderDate} onChange={setOrderDate}/>
            </div>
          </div>
          <div style={s.card}>
            <div style={s.cardTitle}>Note per il Cliente</div>
            <textarea rows={3} style={{ ...inp, resize: 'vertical' }} value={clientNotes} onChange={e => setCN(e.target.value)} placeholder="Es. Prezzi validi 30 giorni, personalizzazione colori club inclusa..."/>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 8 }}>
            <button style={btnStyle(false)} onClick={async () => (await confirmDiscardIfDirty()) && setView('quotes')}>Annulla</button>
            <button style={btnStyle(true)} onClick={() => setStep(2)}>Continua →</button>
          </div>
        </div>
      )}

      {/* ── STEP 2 ── */}
      {step === 2 && (
        <div>
          <div style={s.card}>
            <div style={s.cardTitle}>Modalità Pricing</div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 8 }}>
              {['singolo', 'kit'].map(mode => (
                <button key={mode} style={{ padding: '10px 28px', borderRadius: 3, border: `1px solid ${pricingMode === mode ? CLAY : BORDER}`, background: pricingMode === mode ? 'rgba(196,98,58,0.17)' : 'transparent', color: pricingMode === mode ? CLAY : MUTED, cursor: 'pointer', fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', fontWeight: 600 }}
                  onClick={() => setPM(mode)}>{mode === 'singolo' ? 'Articolo singolo' : 'Prezzo per Kit'}</button>
              ))}
            </div>
          </div>
          <div style={s.card}>
            <div style={s.cardTitle}>IVA</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
              <div onClick={() => setIvaEnabled(!ivaEnabled)} style={{ width: 40, height: 22, borderRadius: 11, position: 'relative', cursor: 'pointer', background: ivaEnabled ? GOLD : 'rgba(255,255,255,0.17)', transition: 'background 0.2s' }}>
                <div style={{ position: 'absolute', top: 3, left: ivaEnabled ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: 'white', transition: 'left 0.2s' }}/>
              </div>
              <span style={{ fontSize: 12, color: CREAM }}>Applica IVA 22%</span>
            </label>
          </div>
          <div style={s.card}>
            <div style={s.cardTitle}>Sconto</div>
            <div style={{ display: 'flex', gap: 10, marginBottom: discountMode === 'nessuno' ? 0 : 16, flexWrap: 'wrap' }}>
              {[['nessuno', 'Nessuno'], ['ordine', 'Intero preventivo'], ['articolo', pricingMode === 'kit' ? 'Per kit' : 'Per articolo']].map(([val, label]) => (
                <button key={val} onClick={() => setDiscountMode(val)} style={{ padding: '10px 28px', borderRadius: 3, border: `1px solid ${discountMode === val ? CLAY : BORDER}`, background: discountMode === val ? 'rgba(196,98,58,0.17)' : 'transparent', color: discountMode === val ? CLAY : MUTED, cursor: 'pointer', fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', fontWeight: 600 }}>
                  {label}
                </button>
              ))}
            </div>
            {discountMode === 'ordine' && (
              <DiscountFields type={discountType} value={discountValue} accent={CLAY} accentBg="rgba(196,98,58,0.17)"
                onChange={(f, v) => f === 'discountType' ? setDiscountType(v) : setDiscountValue(v)}/>
            )}
            {discountMode === 'articolo' && (
              <div style={{ fontSize: 11, color: MUTED }}>
                Imposta lo sconto su ogni {pricingMode === 'kit' ? 'kit' : 'articolo'} qui sotto. Le righe lasciate a zero non vengono scontate.
              </div>
            )}
            {discAmount > 0 && (
              <div style={{ marginTop: 12, fontSize: 11, color: MUTED }}>
                Sconto applicato sul subtotale (imponibile): <span style={{ color: '#ff8585' }}>− € {discAmount.toFixed(2)}</span>
              </div>
            )}
          </div>

          {kits.map((kit, ki) => (
            <div key={ki} style={{ ...s.card, border: `1px solid rgba(196,98,58,0.33)` }}>
              {pricingMode === 'kit' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 140px 140px', gap: 16, marginBottom: 20, alignItems: 'end' }}>
                  <div><label style={s.label}>Nome Kit</label><input style={inp} value={kit.name} onChange={e => updateKit(ki, 'name', e.target.value)} placeholder="Es. Kit Scuola Tennis"/></div>
                  <div><label style={s.label}>Prezzo €</label><input type="number" style={inp} value={kit.price} onChange={e => updateKit(ki, 'price', e.target.value)} placeholder="85"/>
                    {ivaEnabled && parseFloat(kit.price) > 0 && <div style={{ fontSize: 11, color: GOLD, marginTop: 4 }}>= € {grossUnitPrice(currentQuote, kit.price).toFixed(2).replace('.', ',')} IVA incl.</div>}</div>
                  <div>
                    <label style={s.label}>Quantità *</label>
                    <input type="number" min="1" style={{ ...inp, borderColor: !kit.quantity ? 'rgba(196,98,58,0.5)' : undefined }} value={kit.quantity} onChange={e => updateKit(ki, 'quantity', e.target.value)} placeholder="Es. 50"/>
                  </div>
                  <div>
                    <label style={s.label}>Kit omaggio (in più)</label>
                    <input type="number" min="0" step="1" style={{ ...inp, borderColor: parseFloat(kit.omaggio) > 0 ? 'rgba(196,98,58,0.6)' : undefined }} value={kit.omaggio} onChange={e => updateKit(ki, 'omaggio', e.target.value)} placeholder="0"/>
                    {parseFloat(kit.omaggio) > 0 && <div style={{ fontSize: 11, color: CLAY_TEXT, marginTop: 4 }}>Da produrre: {kitProductionQty(currentQuote, kit)} kit</div>}
                  </div>
                </div>
              )}
              {pricingMode === 'kit' && discountMode === 'articolo' && (
                <div style={{ marginBottom: 20, paddingBottom: 16, borderBottom: `1px solid ${BORDER}` }}>
                  <DiscountFields type={kit.discountType} value={kit.discountValue} accent={CLAY} accentBg="rgba(196,98,58,0.17)"
                    onChange={(f, v) => updateKit(ki, f, v)} compact/>
                  {kitLineDiscount(currentQuote, kit) > 0 && (
                    <div style={{ marginTop: 8, fontSize: 11, color: MUTED }}>
                      € {kitLineBase(currentQuote, kit).toFixed(2)} <span style={{ color: '#ff8585' }}>− € {kitLineDiscount(currentQuote, kit).toFixed(2)}</span> = € {(kitLineBase(currentQuote, kit) - kitLineDiscount(currentQuote, kit)).toFixed(2)}
                    </div>
                  )}
                </div>
              )}
              <div style={{ fontSize: 11, letterSpacing: 3, color: MUTED, marginBottom: 14 }}>{pricingMode === 'kit' ? 'ARTICOLI NEL KIT' : 'ARTICOLI'}</div>
              {kit.articles.map((art, ai) => (
                <div key={ai} style={{ background: 'rgba(255,255,255,0.05)', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '14px', marginBottom: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px 1fr 1fr 1fr', gap: 10, marginBottom: 10, alignItems: 'end' }}>
                    <div><label style={s.label}>Categoria</label><select style={inp} value={art.category} onChange={e => updateArt(ki, ai, 'category', e.target.value)}>{withCurrent(CATEGORIES, art.category).map(c => <option key={c}>{c}</option>)}</select></div>
                    <SpAutocomplete
                      value={art.sp}
                      category={art.category}
                      inputStyle={inp}
                      onSelect={product => {
                        setKits(kits.map((k, i) => i !== ki ? k : { ...k, articles: k.articles.map((a, j) => j !== ai ? a : { ...a, sp: product.code, description: product.description, category: product.category }) }))
                      }}
                    />
                    <div><label style={s.label}>Descrizione *</label><input style={inp} value={art.description} onChange={e => updateArt(ki, ai, 'description', e.target.value)} placeholder="Felpa zip cappuccio"/></div>
                    <div><label style={s.label}>Colore / Pantone</label><input style={inp} value={art.color} onChange={e => updateArt(ki, ai, 'color', e.target.value)} placeholder="Navy/Cream"/></div>
                    <div><label style={s.label}>Linea</label><select style={inp} value={art.line} onChange={e => updateArt(ki, ai, 'line', e.target.value)}>{withCurrent(LINES, art.line).map(l => <option key={l}>{l}</option>)}</select></div>
                  </div>
                  {pricingMode === 'singolo' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '140px 100px 100px', gap: 10, marginBottom: 10, alignItems: 'end' }}>
                      <div><label style={s.label}>Prezzo unitario €</label><input type="number" style={inp} value={art.price} onChange={e => updateArt(ki, ai, 'price', e.target.value)} placeholder="28"/></div>
                      <div><label style={s.label}>Quantità stimata</label><input type="number" min="1" style={inp} value={art.estimatedQty || ''} onChange={e => updateArt(ki, ai, 'estimatedQty', e.target.value)} placeholder="10"/></div>
                      <div>
                        <label style={s.label}>Pz Omaggio</label>
                        <input type="number" min="0" style={{...inp,borderColor:art.omaggio>0?'rgba(196,98,58,0.6)':undefined}} value={art.omaggio||''} onChange={e => updateArt(ki, ai, 'omaggio', parseInt(e.target.value)||0)} placeholder="0"/>
                      </div>
                    </div>
                  )}
                  <div style={{ display: 'grid', gridTemplateColumns: pricingMode === 'kit' ? '100px 1fr' : '1fr', gap: 10, alignItems: 'end' }}>
                    {pricingMode === 'kit' && (
                      <div>
                        <label style={s.label}>Pz Omaggio</label>
                        <input type="number" min="0" style={{...inp,borderColor:art.omaggio>0?'rgba(196,98,58,0.6)':undefined}} value={art.omaggio||''} onChange={e => updateArt(ki, ai, 'omaggio', parseInt(e.target.value)||0)} placeholder="0"/>
                      </div>
                    )}
                    <div>
                      <label style={s.label}>Note articolo</label>
                      <input style={inp} value={art.notes || ''} onChange={e => updateArt(ki, ai, 'notes', e.target.value)} placeholder="Es. logo ricamato fronte sinistra..."/>
                    </div>
                  </div>
                  {pricingMode === 'singolo' && discountMode === 'articolo' && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${BORDER}` }}>
                      <DiscountFields type={art.discountType} value={art.discountValue} accent={CLAY} accentBg="rgba(196,98,58,0.17)"
                        onChange={(f, v) => updateArt(ki, ai, f, v)} compact/>
                      {artLineDiscount(art) > 0 && (
                        <div style={{ marginTop: 8, fontSize: 11, color: MUTED }}>
                          € {artLineBase(art).toFixed(2)} <span style={{ color: '#ff8585' }}>− € {artLineDiscount(art).toFixed(2)}</span> = € {(artLineBase(art) - artLineDiscount(art)).toFixed(2)}
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button style={{ ...btnGoldStyle, padding: '5px 14px', fontSize: 11, borderColor: CLAY, color: CLAY_TEXT }} onClick={() => duplicateArt(ki, ai)}>⧉ Duplica</button>
                    {kit.articles.length > 1 && <button style={{ ...btnStyle(false), padding: '5px 10px', fontSize: 11, color: CLAY_TEXT }} onClick={() => removeArt(ki, ai)}>Rimuovi</button>}
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                <button style={{ ...btnGoldStyle, padding: '7px 16px', fontSize: 11, borderColor: CLAY, color: CLAY_TEXT }} onClick={() => addArt(ki)}>+ Articolo</button>
                {kits.length > 1 && <button style={{ ...btnStyle(false), padding: '7px 14px', fontSize: 11, color: CLAY_TEXT }} onClick={() => removeKit(ki)}>Rimuovi kit</button>}
              </div>
            </div>
          ))}
          {pricingMode === 'kit' && <button style={{ ...btnGoldStyle, marginBottom: 16, borderColor: CLAY, color: CLAY_TEXT }} onClick={addKit}>+ Aggiungi Kit</button>}
          <TotalBox/>
          <NavBtns prev={() => setStep(1)} next={() => setStep(3)} nextDisabled={!canGo2}/>
        </div>
      )}

      {/* ── STEP 3 ── Taglie (opzionale) */}
      {step === 3 && (
        <div>
          <div style={{ ...s.card, background: 'rgba(196,98,58,0.06)', border: `1px solid rgba(196,98,58,0.21)`, marginBottom: 16 }}>
            <div style={{ fontSize: 11, color: CLAY_TEXT, letterSpacing: 1 }}>Opzionale — inserisci le taglie solo se il cliente le ha già indicate. Puoi procedere senza compilarle.</div>
          </div>
          {kits.map((kit, ki) => kit.articles.map((art, ai) => {
            const adT = ADULT_SIZES.reduce((s, sz) => s + (art.sizes.adult?.[sz] || 0), 0)
            const kiT = KIDS_SIZES.reduce((s, sz) => s + (art.sizes.kids?.[sz] || 0), 0)
            const uni = art.sizes.uni || 0
            return (
              <div key={`${ki}-${ai}`} style={{ ...s.card, marginBottom: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <span style={{ background: 'rgba(26,39,68,0.9)', color: GOLD, padding: '5px 14px', fontSize: 11, letterSpacing: 2, borderRadius: 2, border: `1px solid ${BORDER}` }}>{art.sp || '—'}</span>
                    <div>
                      <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 20, color: CREAM }}>{art.description}</div>
                      <div style={{ fontSize: 11, color: CLAY_TEXT, marginTop: 2 }}>{art.color}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 11, color: MUTED, letterSpacing: 2 }}>TOT.</div>
                    <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 30, color: GOLD, lineHeight: 1 }}>{adT + kiT + uni || '—'}</div>
                  </div>
                </div>
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 11, letterSpacing: 3, color: MUTED, marginBottom: 12 }}>TAGLIA UNICA</div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 11, letterSpacing: 2, color: GOLD, marginBottom: 6 }}>TU</div>
                      <input type="number" min="0" style={{ ...s.input, width: 58, textAlign: 'center', padding: '8px 4px', fontSize: 15 }} value={uni} onChange={e => updateUni(ki, ai, e.target.value)}/>
                    </div>
                    <div style={{ fontSize: 11, color: MUTED, paddingBottom: 10 }}>per articoli senza taglia (es. cappellini, sciarpe, accessori)</div>
                  </div>
                </div>
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 11, letterSpacing: 3, color: MUTED, marginBottom: 12 }}>TAGLIE ADULTO</div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    {ADULT_SIZES.map(sz => (
                      <div key={sz} style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, letterSpacing: 2, color: GOLD, marginBottom: 6 }}>{sz}</div>
                        <input type="number" min="0" style={{ ...s.input, width: 58, textAlign: 'center', padding: '8px 4px', fontSize: 15 }} value={art.sizes.adult?.[sz] || 0} onChange={e => updateSz(ki, ai, 'adult', sz, e.target.value)}/>
                      </div>
                    ))}
                    <div style={{ borderLeft: `1px solid ${BORDER}`, paddingLeft: 14, marginLeft: 4 }}>
                      <div style={{ fontSize: 11, color: MUTED, marginBottom: 6 }}>TOT</div>
                      <div style={{ width: 58, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Cormorant Garamond',serif", fontSize: 24, color: GOLD }}>{adT}</div>
                    </div>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, letterSpacing: 3, color: MUTED, marginBottom: 12 }}>TAGLIE BAMBINO</div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    {KIDS_SIZES.map(sz => (
                      <div key={sz} style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, letterSpacing: 2, color: GOLD, marginBottom: 6 }}>{sz}</div>
                        <input type="number" min="0" style={{ ...s.input, width: 58, textAlign: 'center', padding: '8px 4px', fontSize: 15 }} value={art.sizes.kids?.[sz] || 0} onChange={e => updateSz(ki, ai, 'kids', sz, e.target.value)}/>
                      </div>
                    ))}
                    <div style={{ borderLeft: `1px solid ${BORDER}`, paddingLeft: 14, marginLeft: 4 }}>
                      <div style={{ fontSize: 11, color: MUTED, marginBottom: 6 }}>TOT</div>
                      <div style={{ width: 58, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Cormorant Garamond',serif", fontSize: 24, color: GOLD }}>{kiT}</div>
                    </div>
                  </div>
                </div>
              </div>
            )
          }))}
          <NavBtns prev={() => setStep(2)} next={() => setStep(4)} nextLabel="Riepilogo →"/>
        </div>
      )}

      {/* ── STEP 4 ── */}
      {step === 4 && (
        <div>
          <div style={s.card}>
            <div style={s.cardTitle}>Riepilogo Preventivo</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 16, marginBottom: 20 }}>
              {[
                { l: 'CLUB',      v: club || '—',          serif: true },
                { l: 'ARTICOLI',  v: allArticles.length,   serif: true, color: GOLD },
                pricingMode === 'kit'
                  ? { l: 'QUANTITÀ TOTALE', v: kits.reduce((s, k) => s + (parseInt(k.quantity) || 0), 0) || '—', serif: true, color: GOLD }
                  : { l: 'DATA',           v: toItalianDate(orderDate) || '—' },
              ].map(item => (
                <div key={item.l}>
                  <div style={{ fontSize: 11, color: MUTED, letterSpacing: 2, marginBottom: 6 }}>{item.l}</div>
                  <div style={{ fontFamily: item.serif ? "'Cormorant Garamond',serif" : undefined, fontSize: item.serif ? 20 : 14, color: item.color || CREAM }}>{item.v}</div>
                </div>
              ))}
            </div>
            <TotalBox/>
            {editOrder?.id && (() => {
              const neg = normalizeNegotiation(negotiation)
              const st = stageOf(negotiation)
              const terms = paymentTermsLines(negotiation, total)
              return (
                <div style={{ marginTop: 16, padding: '16px 18px', border: `1px solid ${BORDER}`, borderRadius: 8, background: 'rgba(255,255,255,0.03)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                    <div style={{ fontSize: 11, letterSpacing: 2, color: GOLD }}>TRATTATIVA · <span style={{ color: st.color }}>{st.label.toUpperCase()}</span></div>
                    {onSaveNegotiation && <button style={{ ...btnGoldStyle, padding: '6px 14px', fontSize: 11 }} onClick={() => setNegOpen(true)}>Modifica</button>}
                  </div>
                  <div style={{ fontSize: 12, color: CREAM, lineHeight: 1.8 }}>
                    <div><span style={{ color: MUTED }}>Pagamento: </span>{terms.length ? terms.join(' · ') : <span style={{ color: MUTED }}>non concordato</span>}</div>
                    {neg.gifts.length > 0 && <div><span style={{ color: MUTED }}>Omaggi (interni, non nel PDF): </span>{neg.gifts.map(g => `${g.qty || 0} ${g.label}${g.note ? ` (${g.note})` : ''}`).join(' · ')}</div>}
                    {neg.note && <div><span style={{ color: MUTED }}>Note: </span>{neg.note}</div>}
                  </div>
                  {terms.length > 0 && <div style={{ fontSize: 11, color: MUTED, marginTop: 8 }}>Le condizioni di pagamento compaiono nel PDF per il club, senza importi né omaggi.</div>}
                </div>
              )
            })()}
            {negOpen && <NegotiationModal quote={{ ...editOrder, negotiation }} onClose={() => setNegOpen(false)}
              onSave={async (n) => { const ok = await onSaveNegotiation(editOrder.id, n); if (ok !== false) setNegotiation(n); return ok }}/>}
            {saveError && (
              <div style={{ marginTop: 12, padding: '10px 16px', background: 'rgba(239,68,68,0.14)', border: '1px solid rgba(239,68,68,0.39)', borderRadius: 6, color: '#ff8585', fontSize: 12 }}>{saveError}</div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', marginTop: 8 }}>
            <button style={btnStyle(false)} onClick={() => setStep(3)}>← Indietro</button>
            <div style={{ display: 'flex', gap: 10 }}>
              <button style={{ ...btnGoldStyle, borderColor: CLAY, color: CLAY_TEXT }} onClick={openPDF}>↓ PDF Preventivo</button>
              <button style={{ ...btnStyle(false), opacity: saving ? 0.5 : 1 }} onClick={handleSave} disabled={saving}>{saving ? 'Salvataggio...' : 'Salva'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
