import { useState, useEffect } from 'react'
import { GOLD, MUTED, CREAM, CLAY, GREEN, BRASS, STEEL, LINE, LINE_SOFT, ROW_HOVER, RAISED, FAINT, SURFACE, SUCCESS, ALERT, SANS, SERIF, NUMS } from '../tokens.js'
import { orderTotal, paymentSummary, isConfirmed, formatEuro } from '../utils/helpers.js'
import { fetchOrderForms, formStage, formActivity, lastSendText } from '../lib/orderForms.js'
import DelayBadge from '../components/DelayBadge.jsx'
import StatCard from '../components/StatCard.jsx'
import OrderFormModal from '../components/OrderFormModal.jsx'
import { revenueByYear } from '../lib/revenue.js'
import { buildTodo, QUOTE_STALE_DAYS } from '../lib/todo.js'
import { sampleStats } from '../utils/samples.js'

// La Dashboard risponde a una domanda: cosa devo fare oggi. Una fascia di
// quattro numeri, la lista unica delle cose da fare (dalla piu' urgente) e,
// a lato, incassi e pipeline. Elenchi e grafici stanno nelle loro pagine
// (Ordini, Preventivi, Analytics).

const TODO_VISIBLE = 8

const YELLOW = BRASS
const eur  = (n) => formatEuro(n, 0)
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// Riga della lista: tipo con pallino · cliente e dettagli · scadenza a destra.
const rowGrid = { display: 'grid', gridTemplateColumns: '150px minmax(0,1fr) 170px', gap: 16, alignItems: 'center', padding: '16px 12px', borderBottom: `1px solid ${LINE_SOFT}`, cursor: 'pointer', transition: 'background 0.15s' }
const hover = {
  onMouseEnter: e => { e.currentTarget.style.background = ROW_HOVER },
  onMouseLeave: e => { e.currentTarget.style.background = 'transparent' },
}
const sideCard = { border: `1px solid ${LINE}`, borderRadius: 14, padding: '22px 24px', background: SURFACE }
const sideLabel = { fontSize: 12, letterSpacing: '0.1em', color: FAINT }
const h2 = { margin: 0, fontFamily: SERIF, fontWeight: 500, fontSize: 26, color: CREAM }
const linkBtn = { background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 13, color: BRASS }

export default function Dashboard({ orders, setView, setEditOrder, onOrdersChange, navigateToOrders, onNavigateToQuotes, shipments = [], clients = [], prospects = [] }) {
  const [forms, setForms] = useState({})
  const [formOrderId, setFormOrderId] = useState(null)
  const [showAll, setShowAll] = useState(false)
  useEffect(() => {
    fetchOrderForms().then(rows => {
      if (!rows) return
      const map = {}
      for (const f of rows) if (!map[f.order_id]) map[f.order_id] = f
      setForms(map)
    })
  }, [])

  const confirmed = orders.filter(isConfirmed)
  const quotes    = orders.filter(o => o.status === 'PREVENTIVO')
  const inProd    = orders.filter(o => o.status === 'IN PRODUZIONE')
  const totalRev  = confirmed.reduce((a, o) => a + orderTotal(o), 0)
  // "Da incassare" copre sia le rate gia' pianificate (pending) sia il saldo
  // non ancora programmato (residual).
  const totalPending  = confirmed.reduce((t, o) => t + paymentSummary(o).pending, 0)
  const totalResidual = confirmed.reduce((t, o) => t + paymentSummary(o).residual, 0)

  const { entries, growth, prevYear } = revenueByYear(orders)
  const thisYear = String(new Date().getFullYear())
  const yearRow = entries.find(([y]) => y === thisYear)?.[1]
  const showGrowth = growth !== null && entries.length > 0 && entries[entries.length - 1][0] === thisYear

  const openOrder = (o) => { setEditOrder(o); setView('new') }

  // ── Da fare: una lista unica, ordinata per urgenza (lib/todo.js) ──
  const targetClick = {
    order:  (id) => { const o = orders.find(x => x.id === id); if (o) openOrder(o) },
    form:   (id) => setFormOrderId(id),
    quote:  (id) => { const q = orders.find(x => x.id === id); if (q) { setEditOrder(q); setView('newQuote') } },
    sample: ()   => setView('samples'),
  }
  const todo = buildTodo({ orders, forms, shipments, clients, prospects })
    .map(t => ({ ...t, onClick: () => targetClick[t.target.type](t.target.id) }))
  // Priorita' 1 di lib/todo.js: soldi o consegne gia' in ritardo.
  const lateCount  = todo.filter(t => t.prio === 1).length
  // Preventivi fermi: le stesse voci "Preventivo fermo" della lista.
  const staleQuotes = todo.filter(t => t.target.type === 'quote').length
  const samples = sampleStats(shipments)

  // Moduli mandati e non ancora inviati dal cliente: non sono cose da
  // fare, ma si vede a che punto e' ciascun club (e quando sollecitare).
  const ACT_ORDER = { stale: 0, unopened: 1, opened: 2, unknown: 3, filling: 4 }
  const ACT_COLOR = { stale: CLAY, unopened: YELLOW, opened: GOLD, unknown: MUTED, filling: GREEN }
  const inProgress = orders
    .map(o => ({ o, f: forms[o.id] }))
    .filter(({ f }) => f && f.status === 'aperto' && formStage(f).key !== 'created' && !f.change_request)
    .map(x => ({ ...x, act: formActivity(x.f) }))
    .sort((a, b) => ACT_ORDER[a.act.kind] - ACT_ORDER[b.act.kind])
  const visible = showAll ? todo : todo.slice(0, TODO_VISIBLE)
  const formOrder = formOrderId ? orders.find(o => o.id === formOrderId) : null

  const now = new Date()
  const greeting = now.getHours() < 14 ? 'Buongiorno' : 'Buonasera'
  const dateLabel = now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()

  // Incassi: incassato nell'anno (revenueByYear) contro le rate attese.
  const collected = yearRow?.collected || 0
  const barBase = collected + totalPending
  const pipeline = [
    { label: 'Preventivi aperti',  value: quotes.length,    onClick: onNavigateToQuotes },
    { label: 'Confermati',         value: confirmed.length, onClick: navigateToOrders ? () => navigateToOrders('Confermato') : null },
    { label: 'In produzione',      value: inProd.length,    onClick: navigateToOrders ? () => navigateToOrders('In Produzione') : null },
    { label: 'Campionature fuori', value: samples.toReturn, onClick: () => setView('samples') },
  ]

  return (<>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <div style={{ fontSize: 12, letterSpacing: '0.12em', color: FAINT }}>{dateLabel}</div>
          <h1 style={{ margin: '6px 0 0', fontFamily: SERIF, fontWeight: 500, fontSize: 48, lineHeight: 1.05, color: CREAM }}>{greeting}, Marco</h1>
        </div>
        <div style={{ fontSize: 14, color: MUTED }}>
          {todo.length === 0 ? 'Niente in sospeso'
            : <>{plural(todo.length, 'attività richiede', 'attività richiedono')} attenzione{lateCount > 0 && <> · <span style={{ color: ALERT }}>{lateCount} in ritardo</span></>}</>}
        </div>
      </header>

      {/* ── Fascia KPI ── */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE, overflow: 'hidden' }}>
        <StatCard bare divider label={`Fatturato ${thisYear}`} value={eur(yearRow?.value || 0)}
          title="Dettaglio per anno in Analytics" onClick={() => setView('analytics')}
          sub={<>
            {showGrowth && <span style={{ color: growth >= 0 ? SUCCESS : ALERT }}>{growth >= 0 ? '▲' : '▼'} {Math.abs(growth)}%</span>}
            {showGrowth && ` vs ${prevYear} · `}netto IVA {eur(yearRow?.net || 0)}
          </>}/>
        <StatCard bare divider label="Da incassare" value={eur(totalPending + totalResidual)}
          title="Ordini da incassare" onClick={navigateToOrders ? () => navigateToOrders('Da Incassare') : undefined}
          sub={`${eur(totalPending)} attesi · ${eur(totalResidual)} da pianificare`}/>
        <StatCard bare divider label="Ordini confermati" value={confirmed.length}
          title="Ordini confermati" onClick={navigateToOrders ? () => navigateToOrders('Confermato') : undefined}
          sub={`${eur(totalRev)} · ${inProd.length} in produzione`}/>
        <StatCard bare label="Preventivi aperti" value={quotes.length}
          title="Preventivi" onClick={onNavigateToQuotes || undefined}
          sub={staleQuotes ? `${plural(staleQuotes, 'fermo', 'fermi')} da almeno ${QUOTE_STALE_DAYS} giorni` : 'Nessuno fermo'}/>
      </section>

      <section style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
        <div style={{ flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 36 }}>
          {/* ── Da fare ── */}
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <h2 style={h2}>Da fare <span style={{ fontFamily: SANS, fontSize: 13, color: FAINT }}>{todo.length || ''}</span></h2>
              {todo.length > TODO_VISIBLE && (
                <button onClick={() => setShowAll(!showAll)} style={linkBtn}>{showAll ? 'Mostra meno' : `Vedi tutto (${todo.length})`}</button>
              )}
            </div>
            {todo.length === 0 ? (
              <div style={{ fontSize: 14, color: SUCCESS, padding: '16px 12px', borderTop: `1px solid ${LINE}` }}>✓ Niente in sospeso.</div>
            ) : (
              <div style={{ borderTop: `1px solid ${LINE}` }}>
                {visible.map(t => (
                  <div key={t.key} role="button" tabIndex={0} onClick={t.onClick} onKeyDown={e => { if (e.key === 'Enter') t.onClick() }} style={t.delay ? { ...rowGrid, gridTemplateColumns: '150px minmax(0,1fr) auto' } : rowGrid} {...hover}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, letterSpacing: '0.06em', color: MUTED, textTransform: 'uppercase', minWidth: 0 }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: t.color, flex: 'none' }}/>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.kind}</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 500, color: CREAM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
                      <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontVariantNumeric: NUMS }}>{t.sub}</div>
                    </div>
                    <div style={{ textAlign: 'right', fontVariantNumeric: NUMS }}>
                      {/* La causa sta accanto al ritardo, non al club: è del ritardo che parla */}
                      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 500, color: t.prio === 1 ? ALERT : CREAM }}>
                        <DelayBadge delay={t.delay}/>{t.right}
                      </div>
                      <div style={{ fontSize: 12, color: FAINT, marginTop: 3 }}>{t.rightSub}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── Moduli taglie in corso ── */}
          {inProgress.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 14 }}>
                <h2 style={h2}>Moduli taglie in corso <span style={{ fontFamily: SANS, fontSize: 13, color: FAINT }}>{inProgress.length}</span></h2>
              </div>
              <div style={{ borderTop: `1px solid ${LINE}` }}>
                {inProgress.map(({ o, f, act }) => {
                  const c = ACT_COLOR[act.kind]
                  const pct = act.expected ? Math.min(100, Math.round(act.pieces / act.expected * 100)) : null
                  return (
                    <div key={o.id} role="button" tabIndex={0} onClick={() => setFormOrderId(o.id)} onKeyDown={e => { if (e.key === 'Enter') setFormOrderId(o.id) }} style={rowGrid} {...hover}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, letterSpacing: '0.06em', color: MUTED }}>
                        <span style={{ width: 7, height: 7, borderRadius: '50%', background: c, flex: 'none' }}/>
                        {pct !== null && act.pieces > 0 ? (
                          <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ flex: 1, height: 4, background: RAISED, borderRadius: 2, overflow: 'hidden' }}>
                              <span style={{ display: 'block', width: `${pct}%`, height: '100%', background: c }}/>
                            </span>
                            <span style={{ fontVariantNumeric: NUMS }}>{pct}%</span>
                          </span>
                        ) : 'MODULO'}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 500, color: CREAM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.client}</div>
                        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12.5, color: FAINT, marginTop: 3 }}>{o.id}{lastSendText(f) ? ` · inviato via ${lastSendText(f)}` : ''}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: act.kind === 'stale' ? ALERT : CREAM }}>{act.text}</div>
                        <div style={{ fontSize: 12, color: FAINT, marginTop: 3 }}>{act.when}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── Colonna laterale ── */}
        <aside style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={sideCard}>
            <div style={sideLabel}>INCASSI {thisYear}</div>
            <div style={{ fontFamily: SERIF, fontSize: 32, marginTop: 8, color: CREAM, fontVariantNumeric: NUMS }}>
              {eur(collected)} <span style={{ fontFamily: SANS, fontSize: 13, color: FAINT }}>incassato</span>
            </div>
            <div style={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', margin: '16px 0 12px', background: RAISED }}>
              <div style={{ width: `${barBase ? (collected / barBase) * 100 : 0}%`, background: BRASS }}/>
              <div style={{ width: `${barBase ? (totalPending / barBase) * 100 : 0}%`, background: STEEL }}/>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 12.5, color: MUTED, fontVariantNumeric: NUMS }}>
              <span><span style={{ color: BRASS }}>●</span> Incassato</span>
              <span><span style={{ color: STEEL }}>●</span> Atteso {eur(totalPending)}</span>
            </div>
            <button onClick={() => setView('analytics')} style={{ ...linkBtn, marginTop: 14, color: MUTED, fontSize: 12.5 }}>Analytics →</button>
          </div>
          <div style={{ ...sideCard, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ ...sideLabel, marginBottom: 8 }}>PIPELINE</div>
            {pipeline.map(p => (
              <button key={p.label} onClick={p.onClick || undefined} disabled={!p.onClick} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', background: 'none', border: 0,
                cursor: p.onClick ? 'pointer' : 'default', fontFamily: SANS, fontSize: 14, color: CREAM, fontVariantNumeric: NUMS, textAlign: 'left',
              }}>
                <span style={{ color: MUTED }}>{p.label}</span><span>{p.value}</span>
              </button>
            ))}
          </div>
        </aside>
      </section>
    </div>
    {formOrder && <OrderFormModal order={formOrder} form={forms[formOrder.id]} onClose={() => setFormOrderId(null)}
      onFormChange={f => setForms(m => ({ ...m, [f.order_id]: f.status === 'revocato' ? undefined : f }))}
      onOrderUpdated={next => onOrdersChange(orders.map(o => o.id === next.id ? next : o))}/>}
  </>)
}
