import { showAlert } from '../components/ConfirmDialog.jsx'
import ContactActions from './ContactActions.jsx'
import { eur2 } from './format.js'
import { MUTED, CREAM, CLAY_TEXT, LINE, LINE_SOFT, INK, LINE_STRONG, RAISED, FAINT, SERIF, NUMS, badgeStyle, statusLabel } from '../tokens.js'
import { TopBar, DetailHeader, Section, InfoRow, sectionText, labelCaps, neutralChip, ghostBtn, secondaryBtn } from './ui.jsx'
import { orderSubtotal, orderIVA, orderDiscount, orderTotal, artDiscountApplied, kitDiscountApplied, grossUnitPrice } from '../utils/helpers.js'
import { useState } from 'react'
import { buildQuotePdf, quotePdfName } from '../utils/pdfQuote.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { KitMarginSection } from '../components/KitMargin.jsx'
import NegotiationModal from '../components/NegotiationModal.jsx'
import { stageOf, normalizeNegotiation } from '../utils/negotiation.js'

const fmt = eur2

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

  const who = [quote.clientContact, quote.clientCity].filter(Boolean).join(' · ')
  const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }

  return (
    <div style={{ minHeight: '100vh', background: INK, color: CREAM }}>
      <TopBar label="Preventivi" onBack={onBack} right={quote.id}/>

      <div style={{ padding: '0 16px', paddingBottom: 'calc(96px + env(safe-area-inset-bottom))' }}>

        {/* Testata impilata, come l'editor */}
        <DetailHeader
          over={`${quote.id}${quote.date ? ` · Preventivo del ${quote.date}` : ''}`}
          title={quote.client}
          chips={<>
            <span style={badgeStyle('PREVENTIVO')}>{statusLabel('PREVENTIVO')}</span>
            <span style={neutralChip}>{stage.label}</span>
          </>}
          meta={who}
          figures={[
            { label: quote.pricingMode === 'kit' ? 'Kit' : 'Articoli', value: quote.pricingMode === 'kit' ? (quote.kits?.length || 0) : allArticles.length },
            { label: 'Totale', value: fmt(total) },
          ]}
        />

        <ContactActions phone={quote.clientPhone} email={quote.clientEmail} contact={quote.clientContact}/>

        {quote.orderNote && (
          <div style={{ background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 10, padding: '12px 16px', marginTop: 16 }}>
            <div style={{ ...labelCaps, marginBottom: 4 }}>Nota preventivo</div>
            <div style={{ fontSize: 16, color: CREAM }}>{quote.orderNote}</div>
          </div>
        )}

        <Section title="Dati preventivo">
          <InfoRow label="Data" value={quote.date} />
          <InfoRow label="Modalità" value={quote.pricingMode === 'kit' ? 'Prezzo per Kit' : 'Articolo Singolo'} />
          {quote.pricingMode === 'kit' && <InfoRow label="Kit" value={String(quote.kits?.length || 0)} />}
          <InfoRow label="Articoli" value={String(allArticles.length)} />
        </Section>

        {/* Trattativa: stato e condizioni concordate */}
        <Section title="Trattativa">
          <InfoRow label="Stato" value={stage.label} />
          {neg.gifts.map((g, i) => <InfoRow key={i} label={i ? '' : 'Omaggi'} value={`${g.qty || 0} × ${g.label}${g.note ? ` · ${g.note}` : ''}`} />)}
          {neg.depositPct !== null && neg.depositPct !== undefined && <InfoRow label="Acconto" value={`${neg.depositPct}%`} />}
          {neg.installments.length > 0 && <InfoRow label="Rate" value={neg.installments.map(r => `${r.pct}% a ${r.days} gg`).join(' · ')} />}
          {neg.note && <div style={sectionText}>{neg.note}</div>}
          {onSaveNegotiation && (
            <div style={{ padding: '12px 0', borderBottom: `1px solid ${LINE_SOFT}` }}>
              <button onClick={() => setNegOpen(true)} style={{ ...ghostBtn, width: '100%', minHeight: 46 }}>Modifica trattativa</button>
            </div>
          )}
        </Section>
        {negOpen && <NegotiationModal quote={quote} onClose={() => setNegOpen(false)} onSave={(n) => onSaveNegotiation(quote.id, n)} />}

        {/* Contatto */}
        {(quote.clientContact || quote.clientPhone || quote.clientEmail || quote.clientCity) && (
          <Section title="Contatto">
            <InfoRow label="Referente" value={quote.clientContact} />
            <InfoRow label="Telefono"  value={quote.clientPhone}   href={quote.clientPhone  ? `tel:${quote.clientPhone}`      : undefined} />
            <InfoRow label="Email"     value={quote.clientEmail}   href={quote.clientEmail  ? `mailto:${quote.clientEmail}`   : undefined} />
            {quote.clientCity && (
              <InfoRow label="Città" value={`${quote.clientCity}${quote.clientCountry && quote.clientCountry !== 'Italia' ? `, ${quote.clientCountry}` : ''}`} />
            )}
          </Section>
        )}

        {/* Kit (modalità kit) */}
        {quote.pricingMode === 'kit' && (
          <Section title={`Kit · ${quote.kits?.length || 0} tipologie`} flush>
            {(quote.kits || []).map((kit, ki) => {
              const qty     = parseInt(kit.quantity) || 0
              const kitTotal = (parseFloat(kit.price) || 0) * qty
              return (
                <div key={ki} style={{ padding: '14px 16px', borderTop: ki ? `1px solid ${LINE_SOFT}` : 'none' }}>
                  <div style={row}>
                    <div style={{ fontSize: 16, fontWeight: 500, color: CREAM, minWidth: 0 }}>{kit.name || `Kit ${ki + 1}`}</div>
                    <div style={{ textAlign: 'right', flexShrink: 0, fontVariantNumeric: NUMS }}>
                      <div style={{ fontFamily: SERIF, fontSize: 22, color: CREAM, lineHeight: 1.1 }}>{fmt(kitTotal)}</div>
                      {qty > 0 && <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>{eur2(kit.price)} × {qty}</div>}
                      {parseFloat(kit.omaggio) > 0 && <div style={{ fontSize: 13, color: CLAY_TEXT, marginTop: 2 }}>+ {parseFloat(kit.omaggio)} kit in omaggio</div>}
                      {quote.ivaEnabled && parseFloat(kit.price) > 0 && <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>{eur2(grossUnitPrice(quote, kit.price))} IVA incl. a kit</div>}
                    </div>
                  </div>
                  {(kit.articles || []).map((art, ai) => (
                    <div key={ai} style={{ fontSize: 14, color: MUTED, padding: '6px 0 0', marginTop: 6, borderTop: `1px solid ${LINE_SOFT}` }}>
                      {art.description}{art.color ? ` · ${art.color}` : ''}
                    </div>
                  ))}
                </div>
              )
            })}
          </Section>
        )}

        {/* Articoli (modalità singolo) */}
        {quote.pricingMode !== 'kit' && allArticles.length > 0 && (
          <Section title={`Articoli · ${allArticles.length} voci`} flush>
            {allArticles.map((art, i) => {
              const qty     = parseInt(art.estimatedQty) || 0
              const artTotal = (parseFloat(art.price) || 0) * qty
              return (
                <div key={i} style={{ ...row, padding: '14px 16px', borderTop: i ? `1px solid ${LINE_SOFT}` : 'none' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 16, fontWeight: 500, color: CREAM }}>{art.description}</div>
                    {(art.color || art.sp) && <div style={{ fontSize: 13, color: FAINT, marginTop: 3 }}>{[art.color, art.sp].filter(Boolean).join(' · ')}</div>}
                    {art.notes && <div style={{ fontSize: 14, color: MUTED, marginTop: 4, fontStyle: 'italic' }}>{art.notes}</div>}
                    {artDiscountApplied(quote, art) > 0 && (
                      <div style={{ fontSize: 13, color: CLAY_TEXT, marginTop: 4 }}>
                        sconto{art.discountType !== 'importo' ? ` ${parseFloat(art.discountValue) || 0}%` : ''} · − {fmt(artDiscountApplied(quote, art))}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, fontVariantNumeric: NUMS }}>
                    {artTotal > 0
                      ? <>
                          <div style={{ fontSize: 15, fontWeight: 500, color: CREAM }}>{fmt(artTotal)}</div>
                          <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>{eur2(art.price)} × {qty} pz</div>
                        </>
                      : art.price
                        ? <div style={{ fontSize: 15, color: MUTED }}>{eur2(art.price)} / pz</div>
                        : null
                    }
                  </div>
                </div>
              )
            })}
          </Section>
        )}

        {/* Importi */}
        <Section title="Importi">
          {quote.pricingMode === 'kit' && (quote.kits || []).map((kit, ki) => {
            const qty      = parseInt(kit.quantity) || 0
            const kitTotal = (parseFloat(kit.price) || 0) * qty
            return (
              <div key={ki} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 48, borderBottom: `1px solid ${LINE_SOFT}` }}>
                <span style={{ fontSize: 14, color: MUTED }}>
                  {kit.name || `Kit ${ki + 1}`}
                  {kitDiscountApplied(quote, kit) > 0 && (
                    <span style={{ color: CLAY_TEXT }}> · sconto − {fmt(kitDiscountApplied(quote, kit))}</span>
                  )}
                </span>
                <span style={{ fontSize: 16, color: CREAM, fontVariantNumeric: NUMS }}>{fmt(kitTotal)}</span>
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 56 }}>
            <span style={labelCaps}>Totale preventivo</span>
            <span style={{ fontFamily: SERIF, fontSize: 26, color: CREAM, fontVariantNumeric: NUMS }}>{fmt(total)}</span>
          </div>
        </Section>

        <KitMarginSection orderId={quote.id}/>

        {/* Note */}
        {quote.notes && (
          <Section title="Note">
            <div style={sectionText}>{quote.notes}</div>
          </Section>
        )}
      </div>

      {/* PDF fisso in basso */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 20,
        padding: '12px 16px calc(12px + env(safe-area-inset-bottom))',
        background: INK, borderTop: `1px solid ${LINE}`,
      }}>
        <button onClick={openPDF} style={{ ...secondaryBtn, minHeight: 48 }}>
          ↓ Apri PDF Preventivo
        </button>
      </div>
    </div>
  )
}
