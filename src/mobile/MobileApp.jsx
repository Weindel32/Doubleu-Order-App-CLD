import { useState, useEffect } from 'react'
import { fetchOrderForms } from '../lib/orderForms.js'
import { CREAM, ALERT, LINE, LINE_SOFT, LINE_STRONG, INK, SURFACE, OVERLAY, FAINT, SERIF, SANS } from '../tokens.js'
import MobileHome        from './MobileHome.jsx'
import MobileOrders      from './MobileOrders.jsx'
import MobileClients     from './MobileClients.jsx'
import MobileOrderDetail from './MobileOrderDetail.jsx'
import MobileAnalytics   from './MobileAnalytics.jsx'
import MobileQuotes      from './MobileQuotes.jsx'
import MobileQuoteDetail from './MobileQuoteDetail.jsx'
import MobileProspects   from './MobileProspects.jsx'
import MobileSamples     from './MobileSamples.jsx'
import MobileShipments   from './MobileShipments.jsx'
import { shipmentRows, isLateInTransit } from '../lib/shipping.js'
import NavIcon           from '../components/NavIcon.jsx'
import { reloadApp }     from '../components/ReloadApp.jsx'
import Settings          from '../pages/Settings.jsx'

// Cinque schede in basso, come vuole iOS. Spedizioni, Statistiche, Prospect,
// Campioni e account stanno in "Altro".
const PRIMARY_TABS = [
  { key: 'home',      label: 'Home',       icon: 'home' },
  { key: 'orders',    label: 'Ordini',     icon: 'orders' },
  { key: 'quotes',    label: 'Preventivi', icon: 'quotes' },
  { key: 'clients',   label: 'Clienti',    icon: 'clients' },
]

const MORE_TABS = [
  { key: 'shipping',  label: 'Spedizioni',  icon: 'shipping' },
  { key: 'analytics', label: 'Statistiche', icon: 'analytics' },
  { key: 'prospects', label: 'Prospect',    icon: 'prospects' },
  { key: 'samples',   label: 'Campioni',    icon: 'samples' },
  { key: 'settings',  label: 'Impostazioni e guida', icon: 'settings' },
]

// Titolo della pagina nella testata (in Home il marchio).
const TITLES = { orders: 'Ordini', quotes: 'Preventivi', clients: 'Clienti', analytics: 'Statistiche', prospects: 'Prospect', samples: 'Campionature', shipping: 'Spedizioni', settings: 'Impostazioni' }

export default function MobileApp({ orders, onSaveNegotiation, onOrderUpdated, clients, prospects, onLogout, onChangePassword, onUpsertClient, onUpsertProspect, onAddActivity, onSaveActivity, onDeleteActivity, onDeleteProspect, onSetHibernated, shipments = [], onUpsertShipment, onDeleteShipment, onSampleItemOutcome, onMarkSampleReturned, onDeliveryUpdate, onSamplesChanged }) {
  const [tab, setTab]                   = useState('home')
  const [ordersFilter, setOrdersFilter] = useState('Attivi')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [selectedQuote, setSelectedQuote] = useState(null)
  const [moreOpen, setMoreOpen]         = useState(false)
  // Moduli taglie per ordine (il piu' recente), per la lista "Da fare" in Home.
  const [forms, setForms]               = useState({})
  useEffect(() => {
    fetchOrderForms().then(rows => {
      if (!rows) return
      const map = {}
      for (const f of rows) if (!map[f.order_id]) map[f.order_id] = f
      setForms(map)
    })
  }, [])

  // Testata grande in cima alla pagina, compatta quando si scorre.
  const [scrolled, setScrolled]         = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const isMoreTab = MORE_TABS.some(t => t.key === tab)
  // Spedizioni in viaggio da troppi giorni: numero accanto alla voce
  const lateShipments = shipmentRows(orders, shipments).filter(r => isLateInTransit(r)).length
  const selectTab = (key) => { setTab(key); setMoreOpen(false); window.scrollTo(0, 0) }

  const quotes = orders.filter(o => o.status === 'PREVENTIVO' && !o.lost)
  const activeOrders = orders.filter(o => o.status !== 'PREVENTIVO')

  const goToOrders = (filter) => { setOrdersFilter(filter); setTab('orders') }

  if (selectedOrder) return <MobileOrderDetail order={orders.find(o => o.id === selectedOrder.id) || selectedOrder} onBack={() => setSelectedOrder(null)} onOrderUpdated={onOrderUpdated} />
  if (selectedQuote) return <MobileQuoteDetail quote={orders.find(o => o.id === selectedQuote.id) || selectedQuote} onBack={() => setSelectedQuote(null)} onSaveNegotiation={onSaveNegotiation} />

  return (
    <div style={{
      minHeight: '100vh', background: INK, color: CREAM,
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Header: titolo della pagina, si riduce quando si scorre */}
      <div style={{
        // Lo spazio sotto ora e Dynamic Island sta nella testata fissa: scorrendo
        // il contenuto non ci finisce sotto.
        padding: scrolled ? '10px 20px' : '16px 20px 14px',
        paddingTop: `calc(${scrolled ? 10 : 16}px + env(safe-area-inset-top))`, borderBottom: `1px solid ${scrolled ? LINE : 'transparent'}`,
        background: INK, backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
        position: 'sticky', top: 0, zIndex: 20, transition: 'padding 0.2s, border-color 0.2s',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
        {tab === 'home' ? (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <div style={{ fontFamily: SERIF, fontSize: scrolled ? 22 : 28, fontWeight: 500, color: CREAM, letterSpacing: '0.32em', lineHeight: 1.1, transition: 'font-size 0.2s' }}>DOUBLEU</div>
            {!scrolled && <div style={{ fontSize: 12, letterSpacing: '0.14em', color: FAINT, textTransform: 'uppercase' }}>Order View</div>}
          </div>
        ) : (
          <h1 style={{ margin: 0, fontFamily: SERIF, fontWeight: 500, fontSize: scrolled ? 22 : 34, color: CREAM, lineHeight: 1.1, transition: 'font-size 0.2s' }}>{TITLES[tab]}</h1>
        )}
        </div>
        {/* Aggiorna sempre a portata: nell'app installata non c'è la barra del browser */}
        <button type="button" onClick={reloadApp} aria-label="Aggiorna l'app" title={`Aggiorna · v${__APP_VERSION__}`}
          style={{ width: 44, height: 44, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            background: 'transparent', border: 0, borderRadius: 22, color: FAINT, marginRight: -10 }}>
          <NavIcon name="refresh" size={20}/>
        </button>
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 'calc(64px + env(safe-area-inset-bottom))' }}>
        {tab === 'home'      && <MobileHome      orders={activeOrders} allOrders={orders} forms={forms} shipments={shipments}
                                  clients={clients} prospects={prospects} onSelectOrder={setSelectedOrder}
                                  onSelectQuote={setSelectedQuote} onGoToOrders={goToOrders} onGoToTab={selectTab} />}
        {tab === 'orders'    && <MobileOrders    orders={activeOrders} onSelectOrder={setSelectedOrder} filter={ordersFilter} onFilterChange={setOrdersFilter} />}
        {tab === 'quotes'    && <MobileQuotes    quotes={quotes} onSelectQuote={setSelectedQuote} />}
        {tab === 'clients'   && <MobileClients   clients={clients} prospects={prospects} orders={orders} onSelectOrder={setSelectedOrder} onUpsertClient={onUpsertClient} />}
        {tab === 'prospects' && <MobileProspects prospects={prospects} onUpsert={onUpsertProspect} onAddActivity={onAddActivity} onSaveActivity={onSaveActivity} onDeleteActivity={onDeleteActivity} onDelete={onDeleteProspect} onSetHibernated={onSetHibernated} />}
        {tab === 'samples'   && <MobileSamples   shipments={shipments} clients={clients} prospects={prospects}
                                  onUpsert={onUpsertShipment} onDelete={onDeleteShipment}
                                  onItemOutcome={onSampleItemOutcome} onMarkReturned={onMarkSampleReturned} />}
        {tab === 'shipping'  && <MobileShipments orders={orders} samples={shipments} clients={clients} prospects={prospects}
                                  onSelectOrder={setSelectedOrder} onOrderDeliveryUpdate={onDeliveryUpdate} onSamplesChanged={onSamplesChanged} />}
        {tab === 'analytics' && <MobileAnalytics orders={orders} />}
        {tab === 'settings'  && <Settings phone onChangePassword={onChangePassword} onLogout={onLogout} />}
      </div>

      {/* "Altro" bottom sheet */}
      {moreOpen && (
        <>
          <div onClick={() => setMoreOpen(false)} style={{
            position: 'fixed', inset: 0, background: OVERLAY, zIndex: 35,
          }} />
          <div role="dialog" aria-label="Altro" style={{
            position: 'fixed', left: 0, right: 0,
            bottom: 'calc(60px + env(safe-area-inset-bottom))',
            background: SURFACE, borderTop: `1px solid ${LINE_STRONG}`,
            borderTopLeftRadius: 16, borderTopRightRadius: 16,
            padding: '10px 16px 10px', zIndex: 36,
          }}>
            <div style={{ width: 36, height: 4, borderRadius: 2, background: LINE_STRONG, margin: '2px auto 8px' }} />
            {MORE_TABS.map(t => (
              <button key={t.key} onClick={() => selectTab(t.key)} style={{ ...sheetItem, color: CREAM }}>
                <span style={{ display: 'inline-flex', color: tab === t.key ? CREAM : FAINT }}><NavIcon name={t.icon} size={20}/></span>
                <span style={{ flex: 1 }}>{t.label}</span>
                {t.key === 'shipping' && lateShipments > 0 && <span style={{ fontSize: 13, color: ALERT, fontVariantNumeric: 'tabular-nums' }}>{lateShipments} da controllare</span>}
                {tab === t.key && <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 3, background: CREAM }}/>}
              </button>
            ))}
            <div style={{ height: 1, background: LINE, margin: '6px 0' }}/>
            {[
              { label: 'Aggiorna app', icon: 'refresh', color: CREAM, onClick: () => { setMoreOpen(false); reloadApp() } },
              { label: 'Cambia password', icon: 'key', color: CREAM, onClick: () => { setMoreOpen(false); onChangePassword() } },
              { label: 'Esci', icon: 'logout', color: ALERT, onClick: () => { setMoreOpen(false); onLogout() } },
            ].map(a => (
              <button key={a.label} onClick={a.onClick} style={{ ...sheetItem, color: a.color }}>
                <span style={{ display: 'inline-flex', color: a.color === CREAM ? FAINT : a.color }}><NavIcon name={a.icon} size={20}/></span>
                <span style={{ flex: 1 }}>{a.label}</span>
              </button>
            ))}
            <div style={{ textAlign: 'center', fontSize: 12, letterSpacing: 1, color: FAINT, padding: '10px 0 2px' }}>
              Order App · v{__APP_VERSION__}
            </div>
          </div>
        </>
      )}

      {/* Barra schede: icone e testo FAINT, scheda attiva CREAM con una linea sottile sopra */}
      <nav aria-label="Schede" style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        height: 'calc(60px + env(safe-area-inset-bottom))',
        paddingBottom: 'env(safe-area-inset-bottom)', boxSizing: 'border-box',
        background: INK, borderTop: `1px solid ${LINE}`,
        display: 'flex', zIndex: 30,
      }}>
        {PRIMARY_TABS.map(t => (
          <TabButton key={t.key} icon={t.icon} label={t.label} active={tab === t.key} onClick={() => selectTab(t.key)}/>
        ))}
        <TabButton icon="more" label="Altro" active={moreOpen || isMoreTab} onClick={() => setMoreOpen(o => !o)} expanded={moreOpen}/>
      </nav>
    </div>
  )
}

const sheetItem = {
  width: '100%', minHeight: 50, background: 'none', border: 'none', borderBottom: `1px solid ${LINE_SOFT}`,
  display: 'flex', alignItems: 'center', gap: 14, padding: '0 4px', cursor: 'pointer',
  fontFamily: SANS, fontSize: 16, textAlign: 'left', WebkitTapHighlightColor: 'transparent',
}

function TabButton({ icon, label, active, onClick, expanded }) {
  return (
    <button onClick={onClick} aria-current={active ? 'page' : undefined} aria-expanded={expanded} style={{
      flex: 1, minWidth: 0, minHeight: 60, background: 'none', border: 'none',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 4, cursor: 'pointer', color: active ? CREAM : FAINT,
      transition: 'color 0.2s', padding: '6px 0 4px', position: 'relative',
      fontFamily: SANS, WebkitTapHighlightColor: 'transparent',
    }}>
      {active && <span aria-hidden="true" style={{ position: 'absolute', top: -1, width: 20, height: 2, background: CREAM, borderRadius: 1 }} />}
      <span style={{ lineHeight: 1, display: 'inline-flex' }}><NavIcon name={icon} size={20}/></span>
      <span style={{ fontSize: 12, fontWeight: active ? 500 : 400 }}>{label}</span>
    </button>
  )
}
