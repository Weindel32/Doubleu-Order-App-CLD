import { showAlert } from '../components/ConfirmDialog.jsx'
import ContactActions from './ContactActions.jsx'
import { eur2 } from './format.js'
import { GOLD, MUTED, CREAM, CLAY, BORDER, SURFACE, CLAY_TEXT } from '../tokens.js'
import { orderSubtotal, orderIVA, orderDiscount, orderTotal, artDiscountApplied, kitDiscountApplied, grossUnitPrice } from '../utils/helpers.js'
import { useState } from 'react'
import { buildQuotePdf, quotePdfName } from '../utils/pdfQuote.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import NegotiationModal from '../components/NegotiationModal.jsx'
import { stageOf, normalizeNegotiation } from '../utils/negotiation.js'

const fmt = eur2

function SectionTitle({ children }) {
  return (
    <div style={{ fontSize: 12, letterSpacing: 2, color: GOLD, textTransform: 'uppercase', marginBottom: 12, marginTop: 24 }}>
      {children}
    </div>
  )
}

function InfoRow({ label, value, valueColor, href }) {
  if (value === null || value === undefined || value === '') return null
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: 10,
    }}>
      <span style={{ fontSize: 13, color: MUTED, letterSpacing: 1, flexShrink: 0, marginRight: 12 }}>{label}</span>
      {href
        ? <a href={href} style={{ fontSize: 15, color: valueColor || GOLD, textDecoration: 'none', textAlign: 'right' }}>{value}</a>
        : <span style={{ fontSize: 15, color: valueColor || CREAM, textAlign: 'right', maxWidth: '65%' }}>{value}</span>
      }
    </div>
  )
}

export default function MobileQuoteDetail({ quote, onBack, onSaveNegotiation }) {
  const [negOpen, setNegOpen] = useState(false)
  const neg = normalizeNegotiation(quote.negotiation)
  const stage = stageOf(quote.negotiation)
  const subtotal    = orderSubtotal(quote)
  const discount    = orderDiscount(quote)
  const iva         = orderIVA(quote)
  const total       = orderTotal(quote)
  const allArticles = (quote.kits || []).flatMap(k => k.articles || [])

  // PDF vero (niente link del browser): foglio di condivisione su telefono, download sul computer
  const openPDF = () => buildQuotePdf(quote).then(b => shareOrDownload(b, quotePdfName(quote)))
    .catch(e => { console.error('Preventivo PDF:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })

  return (
    <div style={{ minHeight: '100vh', background: '#1a2744', color: CREAM }}>

      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '12px 16px', paddingTop: 'calc(12px + env(safe-area-inset-top))', borderBottom: `1px solid ${BORDER}`,
        background: 'rgba(10,18,40,0.97)',
        position: 'sticky', top: 0, zIndex: 20,
      }}>
        <button onClick={onBack} style={{
          background: 'none', border: 'none', color: GOLD, fontSize: 28,
          cursor: 'pointer', padding: 0, marginLeft: -10, minWidth: 44, minHeight: 44,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
          WebkitTapHighlightColor: 'transparent',
        }}>‹</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, color: CREAM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {quote.client}
          </div>
          <div style={{ fontSize: 12, color: GOLD, letterSpacing: 1.5 }}>{quote.id}</div>
        </div>
        <span style={{
          fontSize: 12, letterSpacing: 1.5, color: CLAY_TEXT,
          border: '1px solid rgba(196,98,58,0.52)',
          background: 'rgba(196,98,58,0.14)',
          padding: '4px 8px', borderRadius: 3, flexShrink: 0,
        }}>PREVENTIVO</span>
      </div>

      {/* Content */}
      <div style={{ padding: '0 16px', paddingBottom: 'calc(80px + env(safe-area-inset-bottom))' }}>
        <ContactActions phone={quote.clientPhone} email={quote.clientEmail} contact={quote.clientContact}/>

        {/* Dati */}
        {quote.orderNote && (
          <div style={{ background: 'rgba(196,98,58,0.14)', border: '1px solid rgba(196,98,58,0.45)', borderRadius: 10, padding: '12px 16px', marginBottom: 8 }}>
            <div style={{ fontSize: 12, letterSpacing: 1.5, color: CLAY_TEXT, marginBottom: 4 }}>NOTA PREVENTIVO</div>
            <div style={{ fontSize: 16, color: CREAM }}>{quote.orderNote}</div>
          </div>
        )}
        <SectionTitle>Dati Preventivo</SectionTitle>
        <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px' }}>
          <InfoRow label="Data" value={quote.date} />
          <InfoRow label="Modalità" value={quote.pricingMode === 'kit' ? 'Prezzo per Kit' : 'Articolo Singolo'} />
          {quote.pricingMode === 'kit' && <InfoRow label="Kit" value={String(quote.kits?.length || 0)} />}
          <InfoRow label="Articoli" value={String(allArticles.length)} />
        </div>

        {/* Trattativa: stato e condizioni concordate */}
        <SectionTitle>Trattativa</SectionTitle>
        <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px' }}>
          <InfoRow label="Stato" value={stage.label} valueColor={stage.color} />
          {neg.gifts.map((g, i) => <InfoRow key={i} label={i ? '' : 'Omaggi'} value={`${g.qty || 0} × ${g.label}${g.note ? ` · ${g.note}` : ''}`} />)}
          {neg.depositPct !== null && neg.depositPct !== undefined && <InfoRow label="Acconto" value={`${neg.depositPct}%`} />}
          {neg.installments.length > 0 && <InfoRow label="Rate" value={neg.installments.map(r => `${r.pct}% a ${r.days} gg`).join(' · ')} />}
          {neg.note && <div style={{ fontSize: 15, color: CREAM, lineHeight: 1.5, marginBottom: 10 }}>{neg.note}</div>}
          {onSaveNegotiation && (
            <button onClick={() => setNegOpen(true)} style={{ width: '100%', padding: '12px', marginTop: 4, fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase', border: `1px solid rgba(184,150,90,0.52)`, background: 'rgba(184,150,90,0.13)', color: GOLD, borderRadius: 6, cursor: 'pointer' }}>Modifica trattativa</button>
          )}
        </div>
        {negOpen && <NegotiationModal quote={quote} onClose={() => setNegOpen(false)} onSave={(n) => onSaveNegotiation(quote.id, n)} />}

        {/* Contatto */}
        {(quote.clientContact || quote.clientPhone || quote.clientEmail || quote.clientCity) && (
          <>
            <SectionTitle>Contatto</SectionTitle>
            <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px' }}>
              <InfoRow label="Referente" value={quote.clientContact} />
              <InfoRow label="Telefono"  value={quote.clientPhone}   href={quote.clientPhone  ? `tel:${quote.clientPhone}`      : undefined} />
              <InfoRow label="Email"     value={quote.clientEmail}   href={quote.clientEmail  ? `mailto:${quote.clientEmail}`   : undefined} />
              {quote.clientCity && (
                <InfoRow label="Città" value={`${quote.clientCity}${quote.clientCountry && quote.clientCountry !== 'Italia' ? `, ${quote.clientCountry}` : ''}`} />
              )}
            </div>
          </>
        )}

        {/* Kit (modalità kit) */}
        {quote.pricingMode === 'kit' && (
          <>
            <SectionTitle>Kit · {quote.kits?.length || 0} tipologie</SectionTitle>
            {(quote.kits || []).map((kit, ki) => {
              const qty     = parseInt(kit.quantity) || 0
              const kitTotal = (parseFloat(kit.price) || 0) * qty
              return (
                <div key={ki} style={{
                  background: SURFACE, border: `1px solid ${BORDER}`,
                  borderRadius: 10, padding: '14px 16px', marginBottom: 8,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                    <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 17, color: CREAM }}>
                      {kit.name || `Kit ${ki + 1}`}
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
                      <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, color: GOLD }}>{fmt(kitTotal)}</div>
                      {qty > 0 && <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>{eur2(kit.price)} × {qty}</div>}
                      {parseFloat(kit.omaggio) > 0 && <div style={{ fontSize: 12, color: CLAY_TEXT, marginTop: 2 }}>+ {parseFloat(kit.omaggio)} kit in omaggio</div>}
                      {quote.ivaEnabled && parseFloat(kit.price) > 0 && <div style={{ fontSize: 12, color: CREAM, marginTop: 2 }}>{eur2(grossUnitPrice(quote, kit.price))} IVA incl. a kit</div>}
                    </div>
                  </div>
                  {(kit.articles || []).map((art, ai) => (
                    <div key={ai} style={{
                      fontSize: 13, color: MUTED,
                      paddingTop: 6, marginTop: 4,
                      borderTop: '1px solid rgba(255,255,255,0.06)',
                    }}>
                      {art.description}{art.color ? ` · ${art.color}` : ''}
                    </div>
                  ))}
                </div>
              )
            })}
          </>
        )}

        {/* Articoli (modalità singolo) */}
        {quote.pricingMode !== 'kit' && allArticles.length > 0 && (
          <>
            <SectionTitle>Articoli · {allArticles.length} voci</SectionTitle>
            {allArticles.map((art, i) => {
              const qty     = parseInt(art.estimatedQty) || 0
              const artTotal = (parseFloat(art.price) || 0) * qty
              return (
                <div key={i} style={{
                  background: SURFACE, border: `1px solid ${BORDER}`,
                  borderRadius: 10, padding: '14px 16px', marginBottom: 8,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, marginRight: 12 }}>
                      <div style={{ fontSize: 16, color: CREAM }}>{art.description}</div>
                      {art.color && <div style={{ fontSize: 13, color: MUTED, marginTop: 3 }}>{art.color}</div>}
                      {art.sp    && <div style={{ fontSize: 12,  color: MUTED, marginTop: 2, letterSpacing: 1 }}>{art.sp}</div>}
                      {art.notes && <div style={{ fontSize: 13, color: MUTED, marginTop: 4, fontStyle: 'italic' }}>{art.notes}</div>}
                      {artDiscountApplied(quote, art) > 0 && (
                        <div style={{ fontSize: 13, color: CLAY_TEXT, marginTop: 4 }}>
                          sconto{art.discountType !== 'importo' ? ` ${parseFloat(art.discountValue) || 0}%` : ''} · − {fmt(artDiscountApplied(quote, art))}
                        </div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      {artTotal > 0
                        ? <>
                            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, color: GOLD }}>{fmt(artTotal)}</div>
                            <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>{eur2(art.price)} × {qty} pz</div>
                          </>
                        : art.price
                          ? <div style={{ fontSize: 16, color: GOLD }}>{eur2(art.price)} / pz</div>
                          : null
                      }
                    </div>
                  </div>
                </div>
              )
            })}
          </>
        )}

        {/* Importi */}
        <SectionTitle>Importi</SectionTitle>
        <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px' }}>
          {quote.pricingMode === 'kit' && (quote.kits || []).map((kit, ki) => {
            const qty      = parseInt(kit.quantity) || 0
            const kitTotal = (parseFloat(kit.price) || 0) * qty
            return (
              <div key={ki} style={{
                display: 'flex', justifyContent: 'space-between',
                paddingBottom: 8, marginBottom: 8,
                borderBottom: '1px solid rgba(255,255,255,0.08)',
              }}>
                <span style={{ fontSize: 13, color: MUTED }}>
                  {kit.name || `Kit ${ki + 1}`}
                  {kitDiscountApplied(quote, kit) > 0 && (
                    <span style={{ color: CLAY_TEXT }}> · sconto − {fmt(kitDiscountApplied(quote, kit))}</span>
                  )}
                </span>
                <span style={{ fontSize: 15, color: CREAM }}>{fmt(kitTotal)}</span>
              </div>
            )
          })}
          <InfoRow label="Subtotale" value={fmt(subtotal)} />
          {discount > 0 && (
            <>
              <InfoRow label={quote.discountMode === 'articolo' ? 'Sconto totale' : `Sconto${quote.discountType === 'percentuale' ? ` ${parseFloat(quote.discountValue) || 0}%` : ''}`} value={`− ${fmt(discount)}`} />
              <InfoRow label="Imponibile" value={fmt(subtotal - discount)} />
            </>
          )}
          {quote.ivaEnabled && <InfoRow label={`IVA ${quote.ivaRate || 22}%`} value={fmt(iva)} />}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid rgba(184,150,90,0.28)', marginTop: 4 }}>
            <span style={{ fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase', color: GOLD }}>Totale Preventivo</span>
            <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 24, color: GOLD }}>{fmt(total)}</span>
          </div>
        </div>

        {/* Note */}
        {quote.notes && (
          <>
            <SectionTitle>Note</SectionTitle>
            <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px', fontSize: 15, color: CREAM, lineHeight: 1.65 }}>
              {quote.notes}
            </div>
          </>
        )}
      </div>

      {/* PDF Button fisso in basso */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        padding: `12px 16px env(safe-area-inset-bottom)`,
        background: 'rgba(10,18,40,0.97)',
        borderTop: `1px solid ${BORDER}`,
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
      }}>
        <button onClick={openPDF} style={{
          width: '100%', padding: '14px',
          background: 'rgba(196,98,58,0.17)',
          border: '1px solid rgba(196,98,58,0.52)',
          borderRadius: 8, color: CLAY_TEXT,
          fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase',
          cursor: 'pointer', fontFamily: "'Josefin Sans', sans-serif",
          WebkitTapHighlightColor: 'transparent',
        }}>
          ↓ Apri PDF Preventivo
        </button>
      </div>
    </div>
  )
}
