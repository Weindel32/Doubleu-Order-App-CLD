import { useState } from 'react'
import { MUTED, CREAM, ALERT, SUCCESS, SURFACE, STATUS_COLORS, LINE, LINE_SOFT, statusLabel, FAINT, SANS, SERIF, NUMS } from '../tokens.js'
import { badgeStyle } from '../tokens.js'
import { SectionHead, listStyle, rowStyle, nameStyle, metaStyle, Dot, Chevron, secondaryBtn, labelCaps } from './ui.jsx'
import { daysUntilDelivery, paymentSummary, orderTotal, isConfirmed } from '../utils/helpers.js'
import { buildTodo } from '../lib/todo.js'
import DelayBadge from '../components/DelayBadge.jsx'

function fmt(n) {
  return '€' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

const TODO_VISIBLE = 6

// Una voce della lista "Da fare", come la Dashboard desktop: tipo con
// pallino e scadenza in alto, club al centro, dettaglio sotto. Niente
// barre laterali colorate.
function TodoItem({ t, onClick }) {
  return (
    <button type="button" onClick={onClick} style={rowStyle()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, ...labelCaps, color: MUTED }}>
          <Dot color={t.color}/>{t.kind}
        </span>
        <span style={{ fontSize: 14, fontWeight: 500, color: t.color === MUTED ? CREAM : t.color, textAlign: 'right', fontVariantNumeric: NUMS }}>{t.right}</span>
      </div>
      <div style={{ ...nameStyle, marginTop: 6 }}>{t.title}</div>
      {/* Codice · data su una riga, pezzi · stato (o dettaglio) sulla seconda: niente troncamento */}
      <div style={{ ...metaStyle, whiteSpace: 'normal', overflow: 'visible' }}>{t.sub}</div>
      {t.rightSub && <div style={{ ...metaStyle, whiteSpace: 'normal', overflow: 'visible', marginTop: 2 }}>{t.rightSub}</div>}
      {/* Senza passaggio del mouse la nota sul ritardo si legge per intero */}
      {t.delay && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <DelayBadge delay={t.delay}/>
          {t.delay.note && <span style={{ ...metaStyle, whiteSpace: 'normal', overflow: 'visible', marginTop: 0, minWidth: 0 }}>{t.delay.note}</span>}
        </div>
      )}
    </button>
  )
}

// Cella della fascia KPI a due colonne.
function Kpi({ label, value, sub, color, onClick, expanded, borderRight, borderTop }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} aria-expanded={expanded} style={{
      display: 'block', textAlign: 'left', minWidth: 0, padding: '16px 16px 14px', background: 'none', border: 'none',
      borderRight: borderRight ? `1px solid ${LINE_SOFT}` : 'none', borderTop: borderTop ? `1px solid ${LINE_SOFT}` : 'none',
      color: CREAM, fontFamily: SANS, cursor: onClick ? 'pointer' : 'default', WebkitTapHighlightColor: 'transparent',
    }}>
      <div style={{ ...labelCaps, display: 'flex', justifyContent: 'space-between', gap: 6 }}>
        <span>{label}</span>
        {onClick && <span aria-hidden="true" style={{ fontSize: 16, lineHeight: 0.8, transition: 'transform 0.2s', transform: expanded ? 'rotate(90deg)' : 'none' }}>›</span>}
      </div>
      <div style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1, marginTop: 6, color: color || CREAM, fontVariantNumeric: NUMS, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</div>
      {sub && <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>{sub}</div>}
    </Tag>
  )
}

export default function MobileHome({ orders, allOrders = orders, forms = {}, shipments = [], clients = [], prospects = [], onSelectOrder, onSelectQuote, onGoToOrders, onGoToTab }) {
  const [showPaymentDetail, setShowPaymentDetail] = useState(false)
  const [showAll, setShowAll] = useState(false)

  // Cosa fare oggi: crediti scaduti, consegne, taglie, preventivi fermi,
  // campionature. Un tocco apre l'ordine, il preventivo o le campionature.
  const open = {
    order:  (id) => { const o = allOrders.find(x => x.id === id); if (o) onSelectOrder(o) },
    form:   (id) => { const o = allOrders.find(x => x.id === id); if (o) onSelectOrder(o) },
    quote:  (id) => { const q = allOrders.find(x => x.id === id); if (q) onSelectQuote(q) },
    sample: ()   => onGoToTab('samples'),
  }
  const todo = buildTodo({ orders: allOrders, forms, shipments, clients, prospects })
  const visibleTodo = showAll ? todo : todo.slice(0, TODO_VISIBLE)

  const statusCounts = {
    'PREVENTIVO':        orders.filter(o => o.status === 'PREVENTIVO' && !o.lost).length,
    'CONFERMATO':        orders.filter(o => o.status === 'CONFERMATO').length,
    'IN PRODUZIONE':     orders.filter(o => o.status === 'IN PRODUZIONE').length,
    'CONSEGNA PARZIALE': orders.filter(o => o.status === 'CONSEGNA PARZIALE').length,
    'SPEDITO':           orders.filter(o => o.status === 'SPEDITO').length,
    'CONSEGNATO':        orders.filter(o => o.status === 'CONSEGNATO').length,
  }

  const activeOrders = orders.filter(o => isConfirmed(o) && o.status !== 'CONSEGNATO')

  const totalPending = orders
    .filter(isConfirmed)
    .reduce((sum, o) => sum + paymentSummary(o).pending, 0)

  const totalResidual = orders
    .filter(isConfirmed)
    .reduce((sum, o) => sum + paymentSummary(o).residual, 0)

  // Dettaglio pagamenti attesi per cliente
  const pendingByClient = {}
  orders
    .filter(isConfirmed)
    .forEach(o => {
      const pending = (o.payments || [])
        .filter(p => !p.paid && parseFloat(p.amount) > 0)
      if (pending.length === 0) return
      if (!pendingByClient[o.client]) pendingByClient[o.client] = { total: 0, items: [], order: o }
      pending.forEach(p => {
        pendingByClient[o.client].total += parseFloat(p.amount)
        pendingByClient[o.client].items.push({ type: p.type, amount: parseFloat(p.amount), orderId: o.id })
      })
      pendingByClient[o.client].order = o
    })
  const pendingClients = Object.entries(pendingByClient).sort((a, b) => b[1].total - a[1].total)

  const parseDate = d => {
    if (!d) return 0
    const [dd,mm,yyyy] = d.split('/')
    return new Date(`${yyyy}-${mm}-${dd}`).getTime() || 0
  }
  const fullyPaid = orders
    .filter(isConfirmed)
    .filter(o => { const ps = paymentSummary(o); return ps.total > 0 && ps.residual === 0 && ps.pending === 0 })
    .sort((a,b) => parseDate(b.date) - parseDate(a.date))
    .slice(0, 5)

  const openQuotes = allOrders.filter(o => o.status === 'PREVENTIVO' && !o.lost).length
  const section = { marginTop: 32 }

  return (
    <div style={{ padding: '8px 16px 20px' }}>

      {/* Fascia KPI a due colonne */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE, overflow: 'hidden' }}>
        <Kpi label="Da incassare" value={fmt(totalPending)} sub="attesi" borderRight
          onClick={totalPending > 0 ? () => setShowPaymentDetail(v => !v) : undefined} expanded={totalPending > 0 ? showPaymentDetail : undefined}/>
        <Kpi label="Residuo" value={fmt(totalResidual)} sub="non pianificato"/>
        <Kpi label="In corso" value={activeOrders.length} sub={activeOrders.length === 1 ? 'ordine' : 'ordini'} borderRight borderTop/>
        <Kpi label="Preventivi" value={openQuotes} sub="aperti" borderTop onClick={() => onGoToTab('quotes')}/>
      </div>

      {/* Dettaglio "Da incassare" per cliente */}
      {showPaymentDetail && pendingClients.length > 0 && (
        <div style={{ ...listStyle, marginTop: 12 }}>
          {pendingClients.map(([clientName, data]) => (
            <button type="button" key={clientName} onClick={() => onSelectOrder(data.order)} style={{ ...rowStyle(), display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={nameStyle}>{clientName}</div>
                <div style={metaStyle}>{data.items.map(i => i.type).join(' · ')}</div>
              </div>
              <span style={{ fontSize: 15, fontWeight: 500, fontVariantNumeric: NUMS }}>{fmt(data.total)}</span>
              <Chevron/>
            </button>
          ))}
        </div>
      )}

      {/* Da fare */}
      <section style={section}>
        <SectionHead title="Da fare" count={todo.length || ''}/>
        {todo.length === 0 ? (
          <div style={{ ...listStyle, padding: '16px 0', fontSize: 16, color: SUCCESS }}>✓ Niente in sospeso</div>
        ) : (
          <>
            <div style={listStyle}>
              {visibleTodo.map(t => <TodoItem key={t.key} t={t} onClick={() => open[t.target.type](t.target.id)}/>)}
            </div>
            {todo.length > TODO_VISIBLE && (
              <button type="button" onClick={() => setShowAll(v => !v)} style={{ ...secondaryBtn, marginTop: 14 }}>
                {showAll ? 'Mostra meno' : `Mostra tutte (${todo.length})`}
              </button>
            )}
          </>
        )}
      </section>

      {/* Stato ordini: un tocco apre Ordini filtrati */}
      <section style={section}>
        <SectionHead title="Stato ordini"/>
        <div style={listStyle}>
          {Object.entries(statusCounts)
            .filter(([, v]) => v > 0)
            .map(([status, count]) => (
              <button type="button" key={status} onClick={() => onGoToOrders(status)} style={{ ...rowStyle(), display: 'flex', alignItems: 'center', gap: 12, padding: '0', minHeight: 52 }}>
                <Dot color={STATUS_COLORS[status].dot}/>
                <span style={{ flex: 1, fontSize: 16, color: CREAM }}>{statusLabel(status)}</span>
                <span style={{ fontFamily: SERIF, fontSize: 24, color: CREAM, lineHeight: 1, fontVariantNumeric: NUMS }}>{count}</span>
                <Chevron/>
              </button>
            ))}
        </div>
      </section>

      {/* Ordini in corso */}
      {activeOrders.length > 0 && (
        <section style={section}>
          <SectionHead title="Ordini in corso" count={activeOrders.length}/>
          <div style={listStyle}>
            {activeOrders.map(o => {
              const days = daysUntilDelivery(o)
              const { residual, pending } = paymentSummary(o)
              return (
                <button type="button" key={o.id} onClick={() => onSelectOrder(o)} style={rowStyle()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={nameStyle}>{o.client}</div>
                    <span style={{ ...badgeStyle(o.status), flexShrink: 0 }}>{statusLabel(o.status)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span style={metaStyle}>{o.id}</span>
                    {days !== null && (
                      <span style={{ ...metaStyle, flexShrink: 0, color: days <= 3 ? ALERT : FAINT }}>
                        {days < 0 ? `Scaduto ${Math.abs(days)}g` : days === 0 ? 'Consegna oggi' : `Consegna tra ${days}g`}
                      </span>
                    )}
                  </div>
                  {(pending > 0 || residual > 0) && (
                    <div style={{ display: 'flex', gap: 14, marginTop: 4, fontSize: 13, fontVariantNumeric: NUMS }}>
                      {pending > 0 && <span style={{ color: MUTED }}>Atteso {fmt(pending)}</span>}
                      {residual > 0 && <span style={{ color: MUTED }}>Residuo {fmt(residual)}</span>}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Ultimi 5 ordini incassati */}
      {fullyPaid.length > 0 && (
        <section style={section}>
          <SectionHead title="Ultimi incassati"/>
          <div style={listStyle}>
            {fullyPaid.map(o => (
              <button type="button" key={o.id} onClick={() => onSelectOrder(o)} style={{ ...rowStyle(), display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={nameStyle}>{o.client}</div>
                  <div style={metaStyle}>{o.id} · {o.date || '—'}</div>
                </div>
                <span style={{ fontSize: 15, fontWeight: 500, color: SUCCESS, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>✓ {fmt(orderTotal(o))}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div style={{ textAlign: 'center', fontSize: 12, letterSpacing: 1, color: FAINT, padding: '28px 0 4px' }}>
        Order App · v{__APP_VERSION__}
      </div>
    </div>
  )
}
