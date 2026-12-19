import { useState, useEffect } from 'react'
import ContactActions from './ContactActions.jsx'
import { eur2 } from './format.js'
import { GOLD, MUTED, CREAM, CLAY, SURFACE, GREEN, ADULT_SIZES, KIDS_SIZES, CLAY_TEXT, GREEN_TEXT, STEEL, ALERT_SOFT, SUCCESS_SOFT, LINE, LINE_SOFT, INK, ALERT_LINE, RAISED, LINE_STRONG, SUCCESS_LINE, ALERT, statusLabel, FAINT, SANS, SERIF, NUMS } from '../tokens.js'
import { badgeStyle } from '../tokens.js'
import { secondaryBtn, labelCaps, Section, InfoRow } from './ui.jsx'
import { applyDeliveryUpdate, getAllArticles, artPieceCount, orderSubtotal, orderIVA, orderShipping, orderDiscount, orderTotal, paymentSummary, daysUntilDelivery, artDiscountApplied } from '../utils/helpers.js'
import { paymentDue, paymentDelay, formatItalian, orderInvoices } from '../utils/payments.js'
import OrderFormModal from '../components/OrderFormModal.jsx'
import BollaModal from '../components/BollaModal.jsx'
import { hasInfo, TrackingLink } from '../components/DeliveryInfo.jsx'
import { showAlert } from '../components/ConfirmDialog.jsx'
import { fetchOrderFormFor, formStage } from '../lib/orderForms.js'
import { productionPlan, shortDay } from '../lib/production.js'
import { buildRecapPdf, recapPdfName } from '../utils/pdfRecap.js'
import { buildDeliveryPdf, deliveryPdfName } from '../utils/pdfDelivery.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { KitMarginSection } from '../components/KitMargin.jsx'
import { isShippedOut, normalizeCourier } from '../lib/shipping.js'
import ShipNotice from '../components/ShipNotice.jsx'
import { orderNotice } from '../lib/shipNotice.js'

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
  const color = { muted: MUTED, gold: GOLD, green: GREEN, blue: STEEL, clay: CLAY }[stage.tone]
  const text = form === undefined ? 'Caricamento…' : stage.text
  return (
    <>
      <button onClick={openModal} style={{
        width: '100%', marginTop: 16, minHeight: 56, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
        background: req ? ALERT_SOFT : got ? SUCCESS_SOFT : SURFACE,
        border: `1px solid ${req ? ALERT_LINE : got ? SUCCESS_LINE : LINE}`,
        borderRadius: 14, padding: '14px 16px', cursor: 'pointer', color: CREAM,
        fontFamily: SANS, WebkitTapHighlightColor: 'transparent',
      }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color }}>
            Taglie cliente{form ? ` · ${stage.badge}` : ''}
          </div>
          <div style={{ fontSize: 15, color: CREAM, marginTop: 4 }}>{text}</div>
        </div>
        <span aria-hidden="true" style={{ color: FAINT, fontSize: 22, lineHeight: 1 }}>›</span>
      </button>
      {open && <OrderFormModal order={order} form={form} onClose={() => setOpen(false)}
        onFormChange={f => setForm(f.status === 'revocato' ? null : f)}
        onOrderUpdated={onOrderUpdated}/>}
    </>
  )
}

const fmt = eur2

const sizePill = {
  fontSize: 12, background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 6,
  padding: '3px 7px', color: MUTED, fontVariantNumeric: NUMS,
}

export default function MobileOrderDetail({ order, onBack, onOrderUpdated }) {
  const articles = getAllArticles(order)
  const { total, paid, pending, residual } = paymentSummary(order)
  const days = daysUntilDelivery(order)
  const subtotal = orderSubtotal(order)
  const shipping = orderShipping(order)
  const discount = orderDiscount(order)
  const iva = orderIVA(order)
  const isOverdue = days !== null && days < 0 && !isShippedOut(order.status)
  const isUrgent = days !== null && days >= 0 && days <= (order.alertDays || 7) && !isShippedOut(order.status)
  const who = [order.clientContact, order.clientCity].filter(Boolean).join(' · ')
  const [shipOpen, setShipOpen] = useState(false)
  const canShip = ['CONFERMATO', 'IN PRODUZIONE', 'CONSEGNA PARZIALE', 'SPEDITO', 'CONSEGNATO'].includes(order.status)
  const deliveries = [...(order.deliveries || [])].reverse()

  return (
    <div style={{ minHeight: '100vh', background: INK, color: CREAM }}>
      {/* Barra in alto: indietro */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '4px 16px',
        paddingTop: 'calc(4px + env(safe-area-inset-top))', borderBottom: `1px solid ${LINE}`,
        background: INK, position: 'sticky', top: 0, zIndex: 20,
      }}>
        <button onClick={onBack} aria-label="Indietro" style={{
          background: 'none', border: 'none', color: MUTED, cursor: 'pointer',
          padding: '0 8px 0 0', marginLeft: -4, minWidth: 44, minHeight: 48,
          display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: SANS, fontSize: 15,
          WebkitTapHighlightColor: 'transparent',
        }}><span style={{ fontSize: 28, lineHeight: 1, color: CREAM }}>‹</span>Ordini</button>
        <div style={{ flex: 1, minWidth: 0, textAlign: 'right', fontSize: 13, color: FAINT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: NUMS }}>{order.id}</div>
      </div>

      <div style={{ padding: '0 16px', paddingBottom: 'calc(40px + env(safe-area-inset-bottom))' }}>

        {/* Testata impilata, come l'editor ordine */}
        <header style={{ paddingTop: 18 }}>
          <div style={{ ...labelCaps, fontVariantNumeric: NUMS }}>{order.id}{order.date ? ` · Ordine del ${order.date}` : ''}</div>
          <h1 style={{ margin: '6px 0 10px', fontFamily: SERIF, fontWeight: 500, fontSize: 32, lineHeight: 1.08, color: CREAM, overflowWrap: 'anywhere' }}>{order.client}</h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 14, color: MUTED }}>
            <span style={badgeStyle(order.status)}>{statusLabel(order.status)}</span>
            {who && <span style={{ minWidth: 0 }}>{who}</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 28, marginTop: 16 }}>
            <div>
              <div style={labelCaps}>Pezzi</div>
              <div style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1, fontVariantNumeric: NUMS }}>{order.pieces || 0}</div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={labelCaps}>Totale</div>
              <div style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>{fmt(total)}</div>
            </div>
          </div>
        </header>

        <ContactActions phone={order.clientPhone} email={order.clientEmail} contact={order.clientContact}/>

        {/* Avviso consegna */}
        {(isOverdue || isUrgent) && (
          <div style={{
            background: ALERT_SOFT, border: `1px solid ${ALERT_LINE}`, borderRadius: 10,
            padding: '12px 16px', marginTop: 16, fontSize: 15, color: CLAY_TEXT, lineHeight: 1.4,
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
        }} style={{ ...secondaryBtn, marginTop: 10, minHeight: 48, padding: '12px 16px', textAlign: 'left', lineHeight: 1.35 }}>
          Riepilogo taglie senza prezzi <span style={{ color: FAINT, fontSize: 13, fontWeight: 400 }}>· da far confermare al club</span>
        </button>

        {/* Spedizioni: registrarne una nuova e vedere quelle fatte (corriere, tracking, colli) */}
        {canShip && (
          <button onClick={() => setShipOpen(true)} style={{ ...secondaryBtn, marginTop: 10, minHeight: 48, padding: '12px 16px', textAlign: 'left' }}>
            + Registra spedizione{deliveries.length ? <span style={{ color: FAINT, fontSize: 13, fontWeight: 400 }}> · {deliveries.length} già registrat{deliveries.length === 1 ? 'a' : 'e'}</span> : null}
          </button>
        )}
        {deliveries.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {deliveries.map(d => {
              const arts = articles.filter(a => (d.articles || []).includes(a.id))
              const pz = arts.reduce((s, a) => s + artPieceCount(a), 0)
              return (
                <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: `1px solid ${LINE_SOFT}` }}>
                  <div style={{ flex: 1, minWidth: 0, fontSize: 15, color: CREAM, lineHeight: 1.4 }}>
                    Spedita il {d.date} <span style={{ color: FAINT, fontSize: 13 }}>· {pz} pz</span>
                    <div style={{ fontSize: 13, color: MUTED }}>
                      {hasInfo(d) ? <>{[normalizeCourier(d.courier), d.packages ? `${d.packages} coll${d.packages == 1 ? 'o' : 'i'}` : null].filter(Boolean).join(' · ')}{d.tracking ? <>{d.courier || d.packages ? ' · ' : ''}<TrackingLink courier={d.courier} tracking={d.tracking}/></> : null}</> : 'Corriere e tracking da inserire'}{d.arrived ? <span style={{ color: GREEN_TEXT }}> · consegnata il {d.arrived.slice(0, 5)}</span> : null}
                    </div>
                    {!d.arrived && <ShipNotice size="lg" style={{ marginTop: 8 }} notice={orderNotice(order, d)}/>}
                  </div>
                  {/* Bolla di questa spedizione: su iPhone apre Condividi (WhatsApp, Mail, File) */}
                  <button disabled={!arts.length} onClick={() => buildDeliveryPdf(order, arts, d.date, d).then(b => shareOrDownload(b, deliveryPdfName(order))).catch(e => { console.error('Bolla:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })}
                    style={{ ...secondaryBtn, width: 'auto', minHeight: 44, padding: '0 14px', fontSize: 14, flexShrink: 0, opacity: arts.length ? 1 : 0.4 }}>
                    Invia bolla
                  </button>
                </div>
              )
            })}
          </div>
        )}
        {shipOpen && <BollaModal order={order} onClose={() => setShipOpen(false)} onOrderUpdate={next => onOrderUpdated?.(applyDeliveryUpdate(order, next))} />}

        {/* Nota ordine */}
        {order.orderNote && (
          <div style={{ background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 10, padding: '12px 16px', marginTop: 16 }}>
            <div style={{ ...labelCaps, marginBottom: 4 }}>Nota ordine</div>
            <div style={{ fontSize: 16, color: CREAM }}>{order.orderNote}</div>
          </div>
        )}

        {/* Dettaglio ordine */}
        <Section title="Dettaglio ordine">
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
              ? (order.kitQuantity
                  ? `Kit · ${order.kitQuantity} giocatori`
                  // Piu' kit: la quantita' sta su ogni kit, non sull'ordine.
                  : `Prezzo per kit · ${(order.kits || []).length} kit`)
              : 'Per pezzo'}
          />
        </Section>

        {/* Contatto */}
        {(order.clientPhone || order.clientEmail || order.clientContact || order.clientCity) && (
          <Section title="Contatto">
            <InfoRow label="Referente" value={order.clientContact} />
            <InfoRow label="Telefono" value={order.clientPhone} href={order.clientPhone ? `tel:${order.clientPhone}` : undefined} />
            <InfoRow label="Email" value={order.clientEmail} href={order.clientEmail ? `mailto:${order.clientEmail}` : undefined} />
            {order.clientCity && <InfoRow label="Città" value={`${order.clientCity}${order.clientCountry && order.clientCountry !== 'Italia' ? `, ${order.clientCountry}` : ''}`} />}
          </Section>
        )}

        {/* Articoli */}
        {articles.length > 0 && (
          <Section title={`Articoli · ${articles.length} voci`} flush>
            {articles.map((art, i) => (
              <div key={art.id || i} style={{
                padding: '14px 16px', borderTop: i ? `1px solid ${LINE_SOFT}` : 'none',
                opacity: art.delivered ? 0.55 : 1,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 16, fontWeight: 500, color: CREAM }}>
                      {art.category}{art.line ? ` · ${art.line}` : ''}
                    </div>
                    {(art.color || art.sp) && (
                      <div style={{ fontSize: 13, color: FAINT, marginTop: 3 }}>{[art.color, art.sp].filter(Boolean).join(' · ')}</div>
                    )}
                    {art.notes && <div style={{ fontSize: 14, color: MUTED, marginTop: 4, fontStyle: 'italic' }}>{art.notes}</div>}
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
                          {adultEntries.map(sz => <span key={sz} style={sizePill}>{sz} · {art.sizes.adult[sz]}</span>)}
                          {kidsEntries.map(sz => <span key={`k${sz}`} style={sizePill}>{sz} · {art.sizes.kids[sz]}</span>)}
                          {uni > 0 && (
                            <span style={{ ...sizePill, background: SUCCESS_SOFT, border: `1px solid ${SUCCESS_LINE}`, color: GREEN_TEXT }}>TU · {uni}</span>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontFamily: SERIF, fontSize: 22, color: CREAM, lineHeight: 1, fontVariantNumeric: NUMS }}>{artPieceCount(art)}</div>
                    <div style={{ fontSize: 12, color: FAINT, marginTop: 2 }}>pezzi</div>
                  </div>
                </div>
                {art.delivered && (
                  <div style={{ marginTop: 8, fontSize: 13, color: GREEN_TEXT }}>✓ Consegnato</div>
                )}
              </div>
            ))}
          </Section>
        )}

        {/* Riepilogo economico */}
        <Section title="Riepilogo economico">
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, borderBottom: orderInvoices(order).length > 0 ? `1px solid ${LINE_SOFT}` : 'none' }}>
            <span style={labelCaps}>Totale</span>
            <span style={{ fontFamily: SERIF, fontSize: 26, color: CREAM, fontVariantNumeric: NUMS }}>{fmt(total)}</span>
          </div>
          {orderInvoices(order).length > 0 && (
            <InfoRow label={orderInvoices(order).length > 1 ? 'Fatture' : 'Numero fattura'} value={orderInvoices(order).join(' · ')} />
          )}
        </Section>

        <KitMarginSection orderId={order.id}/>

        {/* Pagamenti */}
        {(order.payments || []).length > 0 && (
          <Section title="Pagamenti">
            {(order.payments || []).map((p, i) => (
              <div key={i} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12,
                padding: '12px 0', borderBottom: `1px solid ${LINE_SOFT}`,
              }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 500, color: p.paid ? GREEN : CREAM }}>
                    {p.paid ? '✓' : '○'} {p.type}
                  </div>
                  {(() => {
                    const due   = paymentDue(order, p)
                    const delay = paymentDelay(order, p)
                    const late  = !p.paid && delay !== null && delay > 0
                    return (<>
                      {due.date && <div style={{ fontSize: 13, color: late ? ALERT : FAINT, marginTop: 3 }}>
                        {formatItalian(due.date)}{late ? ` · scaduto da ${delay}gg` : ''}
                      </div>}
                      {p.paid && p.paidDate && <div style={{ fontSize: 13, color: GREEN_TEXT, marginTop: 2 }}>Incassato il {p.paidDate}</div>}
                    </>)
                  })()}
                  {p.method && <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>{p.method}</div>}
                  {p.invoiceNumber && <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>Fatt. {p.invoiceNumber}</div>}
                </div>
                <div style={{ fontSize: 15, fontWeight: 500, color: p.paid ? GREEN : CREAM, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>
                  {fmt(parseFloat(p.amount) || 0)}
                </div>
              </div>
            ))}
            <div style={{ padding: '12px 0', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 14, fontVariantNumeric: NUMS }}>
              <span style={{ color: GREEN_TEXT }}>Pagato: {fmt(paid)}</span>
              {pending > 0 && <span style={{ color: MUTED }}>Atteso: {fmt(pending)}</span>}
              {residual > 0 && <span style={{ color: CLAY_TEXT }}>Residuo: {fmt(residual)}</span>}
            </div>
          </Section>
        )}

        {/* Note */}
        {order.notes && (
          <Section title="Note">
            <div style={{ padding: '12px 0', fontSize: 15, color: CREAM, lineHeight: 1.65 }}>{order.notes}</div>
          </Section>
        )}

        {order.productionNotes && (
          <Section title="Note produzione">
            <div style={{ padding: '12px 0', fontSize: 15, color: CREAM, lineHeight: 1.65 }}>{order.productionNotes}</div>
          </Section>
        )}
      </div>
    </div>
  )
}
