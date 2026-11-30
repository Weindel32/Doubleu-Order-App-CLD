import { useState, useEffect } from 'react'
import ContactActions from './ContactActions.jsx'
import { eur2 } from './format.js'
import { GOLD, MUTED, CREAM, CLAY, BORDER, SURFACE, GREEN, ADULT_SIZES, KIDS_SIZES, CLAY_TEXT, GREEN_TEXT } from '../tokens.js'
import { badgeStyle } from '../tokens.js'
import { getAllArticles, artPieceCount, orderSubtotal, orderIVA, orderShipping, orderDiscount, orderTotal, paymentSummary, daysUntilDelivery, artDiscountApplied } from '../utils/helpers.js'
import { paymentDue, paymentDelay, formatItalian, orderInvoices } from '../utils/payments.js'
import OrderFormModal from '../components/OrderFormModal.jsx'
import { showAlert } from '../components/ConfirmDialog.jsx'
import { fetchOrderFormFor, formStage } from '../lib/orderForms.js'
import { productionPlan, shortDay } from '../lib/production.js'
import { buildRecapPdf, recapPdfName } from '../utils/pdfRecap.js'
import { shareOrDownload } from '../lib/sizesPdf.js'

// Ricezione taglie e pronto stimato (giorni lavorativi dall'invio del modulo, o dall'inizio a mano).
function ProductionRows({ order }) {
  const [submittedAt, setSubmittedAt] = useState(null)
  useEffect(() => { fetchOrderFormFor(order.id).then(f => setSubmittedAt(f?.submitted_at || null)) }, [order.id])
  const plan = productionPlan(order, submittedAt)
  return (
    <>
      <InfoRow label="Taglie ricevute" value={plan.receipt ? shortDay(plan.receipt) : null} />
      <InfoRow
        label="Pronto stimato"
        value={plan.ready ? `${shortDay(plan.ready)} · ${plan.days} gg lav.${plan.delay > 0 ? ` · +${plan.delay}g sulla consegna` : ''}` : null}
        valueColor={plan.delay > 0 ? CLAY : undefined}
      />
    </>
  )
}

// Modulo taglie dal telefono: e' qui che parte il link su WhatsApp.
function OrderFormCard({ order, onOrderUpdated }) {
  const [form, setForm] = useState(undefined)   // undefined = in caricamento
  const [open, setOpen] = useState(false)
  useEffect(() => { fetchOrderFormFor(order.id).then(setForm) }, [order.id])
  const openModal = async () => { setForm(await fetchOrderFormFor(order.id)); setOpen(true) }

  const stage = formStage(form)
  const req = stage.key === 'request'
  const got = stage.key === 'received'
  const color = { muted: MUTED, gold: GOLD, green: GREEN, blue: '#7fa3cc', clay: CLAY }[stage.tone]
  const text = form === undefined ? 'Caricamento…' : stage.text
  return (
    <>
      <button onClick={openModal} style={{
        width: '100%', marginTop: 16, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
        background: req ? 'rgba(196,98,58,0.2)' : got ? 'rgba(74,158,110,0.2)' : SURFACE,
        border: `1px solid ${req ? 'rgba(196,98,58,0.5)' : got ? 'rgba(74,158,110,0.5)' : BORDER}`,
        borderRadius: 10, padding: '14px 16px', cursor: 'pointer', color: CREAM,
        fontFamily: "'Josefin Sans', sans-serif", WebkitTapHighlightColor: 'transparent',
      }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, letterSpacing: 1.5, color, textTransform: 'uppercase' }}>
            Taglie cliente{form ? ` · ${stage.badge}` : ''}
          </div>
          <div style={{ fontSize: 15, color: CREAM, marginTop: 4 }}>{text}</div>
        </div>
        <span style={{ color: GOLD, fontSize: 24, lineHeight: 1 }}>›</span>
      </button>
      {open && <OrderFormModal order={order} form={form} onClose={() => setOpen(false)}
        onFormChange={f => setForm(f.status === 'revocato' ? null : f)}
        onOrderUpdated={onOrderUpdated}/>}
    </>
  )
}

const fmt = eur2

function SectionTitle({ children }) {
  return (
    <div style={{ fontSize: 13, letterSpacing: 1.5, color: GOLD, textTransform: 'uppercase', marginBottom: 12, marginTop: 24 }}>
      {children}
    </div>
  )
}

function InfoRow({ label, value, valueColor, href }) {
  if (value === null || value === undefined || value === '') return null
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingBottom: 10,
      borderBottom: '1px solid rgba(255,255,255,0.08)',
      marginBottom: 10,
    }}>
      <span style={{ fontSize: 13, color: '#a8b8d0', letterSpacing: 1, flexShrink: 0, marginRight: 12 }}>{label}</span>
      {href ? (
        <a href={href} style={{ fontSize: 16, color: valueColor || GOLD, textDecoration: 'none', textAlign: 'right', padding: '11px 0', margin: '-11px 0' }}>{value}</a>
      ) : (
        <span style={{ fontSize: 16, color: valueColor || CREAM, textAlign: 'right', maxWidth: '65%' }}>{value}</span>
      )}
    </div>
  )
}

export default function MobileOrderDetail({ order, onBack, onOrderUpdated }) {
  const articles = getAllArticles(order)
  const { total, paid, pending, residual } = paymentSummary(order)
  const days = daysUntilDelivery(order)
  const subtotal = orderSubtotal(order)
  const shipping = orderShipping(order)
  const discount = orderDiscount(order)
  const iva = orderIVA(order)
  const isOverdue = days !== null && days < 0 && order.status !== 'CONSEGNATO'
  const isUrgent = days !== null && days >= 0 && days <= (order.alertDays || 7) && order.status !== 'CONSEGNATO'

  return (
    <div style={{
      minHeight: '100vh',
      background: '#1a2744',
      color: CREAM,
    }}>
      {/* Nav bar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '12px 16px',
        paddingTop: 'calc(12px + env(safe-area-inset-top))',
        borderBottom: `1px solid ${BORDER}`,
        background: 'rgba(10,18,40,0.97)',
        position: 'sticky',
        top: 0,
        zIndex: 20,
      }}>
        <button onClick={onBack} style={{
          background: 'none',
          border: 'none',
          color: GOLD,
          fontSize: 28,
          cursor: 'pointer',
          padding: 0, marginLeft: -10, minWidth: 44, minHeight: 44,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          lineHeight: 1,
          WebkitTapHighlightColor: 'transparent',
        }}>‹</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, color: CREAM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{order.client}</div>
          <div style={{ fontSize: 13, color: GOLD, letterSpacing: 1.5 }}>{order.id}</div>
        </div>
        <span style={{ ...badgeStyle(order.status), fontSize: 12, letterSpacing: 1, padding: "4px 10px" }}>{order.status}</span>
      </div>

      {/* Content */}
      <div style={{ padding: '0 16px', paddingBottom: 'calc(40px + env(safe-area-inset-bottom))' }}>

        <ContactActions phone={order.clientPhone} email={order.clientEmail} contact={order.clientContact}/>

        {/* Alert banner */}
        {(isOverdue || isUrgent) && (
          <div style={{
            background: 'rgba(196,98,58,0.17)',
            border: '1px solid rgba(196,98,58,0.45)',
            borderRadius: 8,
            padding: '12px 16px',
            marginTop: 16,
            fontSize: 13,
            color: CLAY_TEXT,
            lineHeight: 1.4,
          }}>
            {isOverdue
              ? `Consegna scaduta di ${Math.abs(days)} giorni`
              : days === 0 ? 'Consegna prevista oggi'
              : `Consegna tra ${days} giorni`}
          </div>
        )}

        <OrderFormCard order={order} onOrderUpdated={onOrderUpdated}/>

        {/* Riepilogo senza prezzi da mandare al club per la conferma (Condividi → PDF dal telefono) */}
        <button onClick={async () => {
          // PDF vero: niente link e data aggiunti dalla stampa di Safari. Si condivide (WhatsApp, Mail…) o si scarica.
          try {
            const form = await fetchOrderFormFor(order.id)
            await shareOrDownload(await buildRecapPdf(order, form?.submitted_at), recapPdfName(order))
          } catch (e) { console.error('Riepilogo taglie:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }
        }} style={{
          width: '100%', marginTop: 10, background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10,
          padding: '14px 16px', color: CREAM, fontSize: 16, textAlign: 'left', cursor: 'pointer',
        }}>
          Riepilogo taglie senza prezzi <span style={{ color: MUTED, fontSize: 13 }}>· da far confermare al club</span>
        </button>

        {/* Nota ordine */}
        {order.orderNote && (
          <div style={{ background: 'rgba(184,150,90,0.14)', border: '1px solid rgba(184,150,90,0.45)', borderRadius: 10, padding: '12px 16px', marginBottom: 8 }}>
            <div style={{ fontSize: 12, letterSpacing: 1.5, color: GOLD, marginBottom: 4 }}>NOTA ORDINE</div>
            <div style={{ fontSize: 16, color: CREAM }}>{order.orderNote}</div>
          </div>
        )}

        {/* Dettaglio ordine */}
        <SectionTitle>Dettaglio Ordine</SectionTitle>
        <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px' }}>
          <InfoRow label="Data ordine" value={order.date} />
          <InfoRow
            label="Consegna"
            value={order.deliveryDate
              ? `${order.deliveryDate}${days !== null ? ` · ${days < 0 ? `-${Math.abs(days)}g` : `+${days}g`}` : ''}`
              : null}
            valueColor={isOverdue ? CLAY : isUrgent ? CLAY : undefined}
          />
          <ProductionRows order={order} />
          <InfoRow label="Tipo" value={order.orderType === 'istituzionale' ? 'Istituzionale' : 'Soci'} />
          <InfoRow label="Pezzi totali" value={order.pieces ? String(order.pieces) : null} />
          <InfoRow
            label="Prezzo"
            value={order.pricingMode === 'kit'
              ? `Kit · ${order.kitQuantity} giocatori`
              : 'Per pezzo'}
          />
        </div>

        {/* Contatto */}
        {(order.clientPhone || order.clientEmail || order.clientContact || order.clientCity) && (
          <>
            <SectionTitle>Contatto</SectionTitle>
            <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px' }}>
              <InfoRow label="Referente" value={order.clientContact} />
              <InfoRow label="Telefono" value={order.clientPhone} href={order.clientPhone ? `tel:${order.clientPhone}` : undefined} />
              <InfoRow label="Email" value={order.clientEmail} href={order.clientEmail ? `mailto:${order.clientEmail}` : undefined} />
              {order.clientCity && <InfoRow label="Città" value={`${order.clientCity}${order.clientCountry && order.clientCountry !== 'Italia' ? `, ${order.clientCountry}` : ''}`} />}
            </div>
          </>
        )}

        {/* Articoli */}
        {articles.length > 0 && (
          <>
            <SectionTitle>Articoli · {articles.length} voci</SectionTitle>
            {articles.map((art, i) => (
              <div key={art.id || i} style={{
                background: SURFACE,
                border: `1px solid ${BORDER}`,
                borderRadius: 10,
                padding: '14px 16px',
                marginBottom: 8,
                opacity: art.delivered ? 0.55 : 1,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, marginRight: 12 }}>
                    <div style={{ fontSize: 16, color: CREAM }}>
                      {art.category}{art.line ? ` · ${art.line}` : ''}
                    </div>
                    {art.color && <div style={{ fontSize: 15, color: MUTED, marginTop: 3 }}>{art.color}</div>}
                    {art.sp && <div style={{ fontSize: 13, color: MUTED, marginTop: 2, letterSpacing: 1 }}>{art.sp}</div>}
                    {art.notes && <div style={{ fontSize: 15, color: MUTED, marginTop: 4, fontStyle: 'italic' }}>{art.notes}</div>}
                    {artDiscountApplied(order, art) > 0 && (
                      <div style={{ fontSize: 13, color: CLAY_TEXT, marginTop: 4 }}>
                        sconto{art.discountType !== 'importo' ? ` ${parseFloat(art.discountValue) || 0}%` : ''} · − {fmt(artDiscountApplied(order, art))}
                      </div>
                    )}
                    {(() => {
                      const adultEntries = ADULT_SIZES.filter(sz => (art.sizes?.adult?.[sz] || 0) > 0)
                      const kidsEntries  = KIDS_SIZES.filter(sz  => (art.sizes?.kids?.[sz]  || 0) > 0)
                      const uni          = art.sizes?.uni || 0
                      if (!adultEntries.length && !kidsEntries.length && !uni) return null
                      return (
                        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {adultEntries.map(sz => (
                            <span key={sz} style={{
                              fontSize: 12, background: 'rgba(184,150,90,0.17)',
                              border: '1px solid rgba(184,150,90,0.36)',
                              borderRadius: 3, padding: '2px 6px', color: GOLD, letterSpacing: 0.5,
                            }}>{sz} · {art.sizes.adult[sz]}</span>
                          ))}
                          {kidsEntries.map(sz => (
                            <span key={`k${sz}`} style={{
                              fontSize: 12, background: 'rgba(138,154,181,0.14)',
                              border: '1px solid rgba(138,154,181,0.36)',
                              borderRadius: 3, padding: '2px 6px', color: MUTED, letterSpacing: 0.5,
                            }}>{sz} · {art.sizes.kids[sz]}</span>
                          ))}
                          {uni > 0 && (
                            <span style={{
                              fontSize: 12, background: 'rgba(74,158,110,0.17)',
                              border: '1px solid rgba(74,158,110,0.36)',
                              borderRadius: 3, padding: '2px 6px', color: GREEN_TEXT, letterSpacing: 0.5,
                            }}>TU · {uni}</span>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 24, color: GOLD, lineHeight: 1 }}>{artPieceCount(art)}</div>
                    <div style={{ fontSize: 13, color: MUTED, letterSpacing: 1, marginTop: 2 }}>pezzi</div>
                  </div>
                </div>
                {art.delivered && (
                  <div style={{ marginTop: 8, fontSize: 13, color: GREEN_TEXT, letterSpacing: 1.5, textTransform: 'uppercase' }}>✓ Consegnato</div>
                )}
              </div>
            ))}
          </>
        )}

        {/* Riepilogo economico */}
        <SectionTitle>Riepilogo Economico</SectionTitle>
        <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px', marginBottom: 8 }}>
          <InfoRow label="Subtotale" value={fmt(subtotal)} />
          {discount > 0 && (
            <>
              <InfoRow label={order.discountMode === 'articolo' ? 'Sconto totale' : `Sconto${order.discountType === 'percentuale' ? ` ${parseFloat(order.discountValue) || 0}%` : ''}`} value={`− ${fmt(discount)}`} />
              <InfoRow label="Imponibile" value={fmt(subtotal - discount)} />
            </>
          )}
          {order.ivaEnabled && (
            <InfoRow label={`IVA ${order.ivaRate || 22}%`} value={fmt(iva)} />
          )}
          {shipping > 0 && (
            <InfoRow label="Spese di spedizione" value={fmt(shipping)} />
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid rgba(184,150,90,0.28)', marginTop: 4 }}>
            <span style={{ fontSize: 15, letterSpacing: 1.5, textTransform: 'uppercase', color: GOLD }}>Totale</span>
            <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 24, color: GOLD }}>{fmt(total)}</span>
          </div>
          {orderInvoices(order).length > 0 && (
            <div style={{ marginTop: 4 }}>
              <InfoRow label={orderInvoices(order).length > 1 ? 'Fatture' : 'Numero fattura'} value={orderInvoices(order).join(' · ')} />
            </div>
          )}
        </div>

        {/* Pagamenti */}
        {(order.payments || []).length > 0 && (
          <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px', marginBottom: 8 }}>
            {(order.payments || []).map((p, i) => {
              const isLast = i === order.payments.length - 1
              return (
                <div key={i} style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: isLast ? 0 : 12,
                  paddingBottom: isLast ? 0 : 12,
                  borderBottom: isLast ? 'none' : '1px solid rgba(255,255,255,0.08)',
                }}>
                  <div>
                    <div style={{ fontSize: 15, color: p.paid ? GREEN : MUTED, textTransform: 'uppercase', letterSpacing: 1 }}>
                      {p.paid ? '✓' : '○'} {p.type}
                    </div>
                    {(() => {
                      const due   = paymentDue(order, p)
                      const delay = paymentDelay(order, p)
                      const late  = !p.paid && delay !== null && delay > 0
                      return (<>
                        {due.date && <div style={{ fontSize: 13, color: late ? '#ff8585' : MUTED, marginTop: 2 }}>
                          {formatItalian(due.date)}{late ? ` · scaduto da ${delay}gg` : ''}
                        </div>}
                        {p.paid && p.paidDate && <div style={{ fontSize: 13, color: GREEN_TEXT, marginTop: 2 }}>Incassato il {p.paidDate}</div>}
                      </>)
                    })()}
                    {p.method && <div style={{ fontSize: 13, color: MUTED }}>{p.method}</div>}
                    {p.invoiceNumber && <div style={{ fontSize: 13, color: GOLD }}>Fatt. {p.invoiceNumber}</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 16, color: p.paid ? GREEN : CREAM, fontFamily: "'Cormorant Garamond', serif" }}>
                      {fmt(parseFloat(p.amount) || 0)}
                    </div>
                  </div>
                </div>
              )
            })}
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(184,150,90,0.21)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 15, color: GREEN_TEXT }}>Pagato: {fmt(paid)}</span>
              {pending > 0 && <span style={{ fontSize: 15, color: GOLD }}>Atteso: {fmt(pending)}</span>}
              {residual > 0 && <span style={{ fontSize: 15, color: CLAY_TEXT }}>Residuo: {fmt(residual)}</span>}
            </div>
          </div>
        )}

        {/* Note */}
        {order.notes && (
          <>
            <SectionTitle>Note</SectionTitle>
            <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px', fontSize: 15, color: CREAM, lineHeight: 1.65 }}>
              {order.notes}
            </div>
          </>
        )}

        {order.productionNotes && (
          <>
            <SectionTitle>Note Produzione</SectionTitle>
            <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px', fontSize: 15, color: CREAM, lineHeight: 1.65 }}>
              {order.productionNotes}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
