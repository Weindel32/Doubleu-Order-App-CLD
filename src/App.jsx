import { askConfirm, showAlert } from './components/ConfirmDialog.jsx'
import { useState, useEffect, useRef } from 'react'
import { isPhoneViewport } from './lib/viewport.js'
import MobileApp from './mobile/MobileApp.jsx'
import { saveProspectActivity, removeProspectActivity, retireOpenSteps } from './lib/prospectActivities.js'
import { MUTED, INK, CREAM, ALERT, RAISED, SURFACE, LINE_SOFT, LINE_STRONG, NAV_LABEL, SIDEBAR_HOVER, SERIF, SANS } from './tokens.js'
import { s, btnStyle } from './tokens.js'
import Dashboard from './pages/Dashboard.jsx'
import Orders    from './pages/Orders.jsx'
import Quotes    from './pages/Quotes.jsx'
import Clients    from './pages/Clients.jsx'
import Prospects  from './pages/Prospects.jsx'
import Samples    from './pages/Samples.jsx'
import Shipments  from './pages/Shipments.jsx'
import NavIcon    from './components/NavIcon.jsx'
import { reloadApp, RefreshIcon } from './components/ReloadApp.jsx'
import GlobalSearch from './components/GlobalSearch.jsx'
import NewOrder  from './pages/NewOrder.jsx'
import NewQuote  from './pages/NewQuote.jsx'
import Analytics from './pages/Analytics.jsx'
import Settings  from './pages/Settings.jsx'
import Login     from './pages/Login.jsx'
import { fetchOrders, deleteOrder, fetchClients, upsertClient, resolveClientId, updateClient, createClient, linkOrderToClient, fetchProspects, upsertProspect, addProspectActivity, deleteProspect, setProspectHibernated, markQuoteLost, restoreQuote, markQuoteStandby, restoreFromStandby, saveNegotiation, fetchSampleShipments, loadExtraProducts, upsertSampleShipment, deleteSampleShipment, updateSampleItemOutcome, markSampleReturned } from './lib/dataService.js'
import { needsAlert, isConfirmed, applyDeliveryUpdate } from './utils/helpers.js'
import { buildReorderSeed } from './utils/reorder.js'
import { needsFollowUp, returnOverdue, recipientLabel } from './utils/samples.js'
import { shipmentRows, isLateInTransit } from './lib/shipping.js'
import { syncFollowUpToTodoist } from './lib/todoist.js'
import { supabase, openedFromRecoveryLink } from './lib/supabase.js'
import { openPasswordDialog } from './components/PasswordDialog.jsx'

// Telefono: schermo stretto (portrait) oppure basso e non troppo largo (landscape)

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(isPhoneViewport)
  useEffect(() => {
    const check = () => setIsMobile(isPhoneViewport())
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  return isMobile
}

// Sotto i 900px di larghezza (ma non telefono) la sidebar resta a sole icone
function useNarrow() {
  const get = () => typeof window !== 'undefined' && window.innerWidth < 900
  const [narrow, setNarrow] = useState(get)
  useEffect(() => {
    const check = () => setNarrow(get())
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  return narrow
}

function NavItem({ item, active, narrow, onSelect }) {
  const [hover, setHover] = useState(false)
  return (
    <div style={{ ...s.navItem(active, hover), ...(narrow ? { justifyContent: 'center', padding: '10px 0', position: 'relative' } : null) }}
      onClick={() => onSelect(item.key)} role="button" tabIndex={0}
      aria-current={active ? 'page' : undefined}
      title={narrow ? item.label : undefined}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onKeyDown={e => e.key === 'Enter' && onSelect(item.key)}>
      <span style={{ display: 'inline-flex', color: CREAM }}><NavIcon name={item.icon} size={16}/></span>
      {!narrow && <span>{item.label}</span>}
      {item.badge && (narrow
        ? <span style={{ position: 'absolute', top: 4, right: 8, fontSize: 10, color: CREAM, fontVariantNumeric: 'tabular-nums' }}>{item.badge}</span>
        : <span style={s.navCount}>{item.badge}</span>)}
    </div>
  )
}

// Voci del menu account: stesso aspetto delle voci di navigazione
function MenuButton({ icon, label, onClick, tone }) {
  const [hover, setHover] = useState(false)
  return (
    <button onClick={onClick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} role="menuitem"
      style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '9px 12px', borderRadius: 8, border: 0,
        background: hover ? SIDEBAR_HOVER : 'transparent', color: tone || CREAM, fontSize: 13.5, fontFamily: SANS, textAlign: 'left' }}>
      <span style={{ display: 'inline-flex' }}>{icon}</span>{label}
    </button>
  )
}

function AccountMenu({ narrow, onLogout, onChangePassword, onSettings }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  const pick = (fn) => () => { setOpen(false); fn() }
  return (
    <div ref={ref} style={{ position: 'relative', alignSelf: 'stretch' }}>
      {open && (
        <div role="menu" style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, width: 216, padding: 6, boxSizing: 'border-box',
          background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 12, boxShadow: '0 12px 32px rgba(0,0,0,0.45)', zIndex: 400 }}>
          <MenuButton icon={<NavIcon name="settings" size={16}/>} label="Impostazioni e guida" onClick={pick(onSettings)}/>
          <MenuButton icon={<NavIcon name="key" size={16}/>} label="Cambia password" onClick={pick(onChangePassword)}/>
          <MenuButton icon={<NavIcon name="logout" size={16}/>} label="Esci" onClick={pick(onLogout)} tone={ALERT}/>
        </div>
      )}
      <button onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open} title={narrow ? 'Account e impostazioni' : undefined}
        style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: narrow ? '12px 0' : 12, justifyContent: narrow ? 'center' : 'flex-start',
          background: 'transparent', border: 0, borderTop: `1px solid ${LINE_SOFT}`, borderRadius: 0, color: CREAM, fontFamily: SANS, textAlign: 'left' }}>
        <span style={{ width: 32, height: 32, borderRadius: '50%', background: SURFACE, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontSize: 16, color: CREAM, flexShrink: 0 }}>M</span>
        {!narrow && (
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 13 }}>Marco</span>
            <span style={{ display: 'block', fontSize: 12, color: NAV_LABEL }}>Account e impostazioni</span>
          </span>
        )}
      </button>
    </div>
  )
}

// Versione e «Aggiorna» sempre in fondo alla sidebar: nelle app installate
// (Dock del Mac) non c'è la barra del browser, e chiudere e riaprire l'app
// per prendere l'ultima versione era l'unico modo.
function VersionBar({ narrow }) {
  const [hover, setHover] = useState(false)
  const btn = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 32,
    padding: narrow ? 0 : '0 12px', width: narrow ? 40 : undefined, borderRadius: 8, border: `1px solid ${LINE_SOFT}`,
    background: hover ? SIDEBAR_HOVER : 'transparent', color: CREAM, fontSize: 12.5, fontFamily: SANS, cursor: 'pointer',
  }
  return (
    <div style={{ marginTop: 'auto', alignSelf: 'stretch', display: 'flex', flexDirection: narrow ? 'column' : 'row', alignItems: 'center',
      justifyContent: 'space-between', gap: narrow ? 6 : 10, padding: narrow ? '12px 0 10px' : '12px 0 12px 12px', boxSizing: 'border-box' }}>
      <span style={{ fontSize: narrow ? 11 : 12, color: NAV_LABEL, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        v{__APP_VERSION__}
      </span>
      <button type="button" onClick={reloadApp} style={btn} title="Aggiorna all'ultima versione" aria-label="Aggiorna l'app"
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <RefreshIcon size={14}/>{!narrow && 'Aggiorna'}
      </button>
    </div>
  )
}

function Sidebar({ view, setView, orders, shipments, onLogout, onChangePassword }) {
  const narrow = useNarrow()
  const alertCount   = orders.filter(o => needsAlert(o)).length
  const pendingCount = orders.filter(o =>
    isConfirmed(o) && (o.payments || []).some(p => !p.paid)
  ).length
  const quoteCount   = orders.filter(o => o.status === 'PREVENTIVO' && !o.lost && !o.standby).length
  const sampleCount  = shipments.filter(sh => needsFollowUp(sh) || returnOverdue(sh)).length
  // Spedizioni in viaggio da troppi giorni: da controllare
  const lateCount    = shipmentRows(orders, shipments).filter(r => isLateInTransit(r)).length

  const groups = [
    { label: 'Operativo', items: [
      { key: 'dashboard',  label: 'Dashboard',    icon: 'dashboard', badge: alertCount > 0 ? alertCount : null },
      { key: 'quotes',     label: 'Preventivi',   icon: 'quotes',    badge: quoteCount > 0 ? quoteCount : null },
      { key: 'orders',     label: 'Ordini',       icon: 'orders',    badge: pendingCount > 0 ? pendingCount : null },
      { key: 'samples',    label: 'Campionature', icon: 'samples',   badge: sampleCount > 0 ? sampleCount : null },
      { key: 'shipping',   label: 'Spedizioni',   icon: 'shipping',  badge: lateCount > 0 ? lateCount : null },
    ] },
    { label: 'Relazioni', items: [
      { key: 'clients',    label: 'Clienti',      icon: 'clients' },
      { key: 'prospects',  label: 'Prospect',     icon: 'prospects' },
    ] },
    { label: 'Analisi', items: [
      { key: 'analytics',  label: 'Analytics',    icon: 'analytics' },
    ] },
    { label: 'Sistema', items: [
      { key: 'settings',   label: 'Impostazioni', icon: 'settings' },
    ] },
  ]

  return (
    <aside style={{ ...s.sidebar, ...(narrow ? s.sidebarRail : null) }}>
      <div style={narrow ? { textAlign: 'center' } : s.logo}>
        <div style={{ ...s.logoMark, ...(narrow ? { letterSpacing: 0, fontSize: 22 } : null) }}>{narrow ? 'DU' : 'DOUBLEU'}</div>
        {!narrow && <div style={s.logoSub}>Order App</div>}
      </div>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, alignSelf: 'stretch', overflowY: 'auto' }}>
        {groups.map((g, gi) => (
          <div key={g.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {narrow
              ? (gi > 0 && <div style={{ borderTop: `1px solid ${LINE_SOFT}`, margin: '10px 8px' }}/>)
              : <div style={s.navGroup(gi === 0)}>{g.label}</div>}
            {g.items.map(item => (
              <NavItem key={item.key} item={item} active={view === item.key} narrow={narrow} onSelect={setView}/>
            ))}
          </div>
        ))}
      </nav>
      <VersionBar narrow={narrow}/>
      <AccountMenu narrow={narrow} onLogout={onLogout} onChangePassword={onChangePassword} onSettings={() => setView('settings')}/>
    </aside>
  )
}

// Barra in alto: ricerca globale a sinistra, nuovi documenti a destra
function AppBar({ clients, prospects, orders, onOpenClient, onOpenProspect, onOpenOrder, onNewQuote, onNewOrder }) {
  return (
    <div style={s.appBar}>
      <GlobalSearch clients={clients} prospects={prospects} orders={orders}
        onOpenClient={onOpenClient} onOpenProspect={onOpenProspect} onOpenOrder={onOpenOrder}/>
      <div style={{ display: 'flex', gap: 10 }}>
        <button style={btnStyle(false)} onClick={onNewQuote}>Nuovo preventivo</button>
        <button style={{ ...btnStyle(true), padding: '0 18px' }} onClick={onNewOrder}>Nuovo ordine</button>
      </div>
    </div>
  )
}

// Arrivati dal link di recupero password: una sola finestra anche se
// sia l'indirizzo sia l'evento di Supabase lo segnalano.
let recoveryOpen = false
function askNewPassword() {
  if (recoveryOpen) return
  recoveryOpen = true
  openPasswordDialog({ mode: 'recovery' }).finally(() => { recoveryOpen = false })
}

export default function App() {
  const isMobile = useIsMobile()
  const [view, setView]               = useState('dashboard')
  const [editOrder, setEditOrder]     = useState(null)
  const [prefillClient, setPrefill]   = useState(null)
  const [reorderFrom, setReorderFrom] = useState(null)
  const [quoteProspect, setQuoteProspect] = useState(null)
  const [selectedClientId,   setSelectedClientId]   = useState(null)
  const [selectedProspectId, setSelectedProspectId] = useState(null)
  const [orders, setOrders]           = useState([])
  const [clients, setClients]         = useState([])
  const [prospects, setProspects]     = useState([])
  const [shipments, setShipments]     = useState([])
  const [sampleDraft, setSampleDraft] = useState(null)
  const [loading, setLoading]         = useState(true)
  const [session, setSession]         = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session); setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session); setAuthLoading(false)
      if (event === 'PASSWORD_RECOVERY') askNewPassword()
    })
    if (openedFromRecoveryLink) askNewPassword()
    return () => subscription.unsubscribe()
  }, [])

  // Dipende solo dall'id utente, non dall'oggetto session: Supabase
  // emette un nuovo oggetto session (stesso utente) ad ogni refresh
  // del token, incluso quando la tab torna visibile — dipendere da
  // `session` avrebbe ricaricato tutti i dati e mostrato la schermata
  // di caricamento sopra la UI corrente, perdendo il lavoro in corso.
  useEffect(() => { if (session) loadOrders() }, [session?.user?.id])

  // Un articolo creato in Kit Builder con Order App già aperta: si rilegge il
  // catalogo quando si torna su questa scheda.
  useEffect(() => {
    if (!session) return
    const onVisible = () => { if (document.visibilityState === 'visible') loadExtraProducts() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [session?.user?.id])

  const loadOrders = async () => {
    setLoading(true)
    const [data, clientData, prospectData, sampleData] = await Promise.all([
      fetchOrders(), fetchClients(), fetchProspects(), fetchSampleShipments(), loadExtraProducts(),
    ])
    setOrders(data)
    setClients(clientData)
    setProspects(prospectData)
    setShipments(sampleData)
    setLoading(false)
  }

  const handleUpsertClient = async (name, fields) => {
    const ok = await upsertClient(name, fields)
    if (ok) {
      const clientData = await fetchClients()
      setClients(clientData)
    }
  }

  // L'anagrafica si aggiorna in background: aspettarla rallentava ogni
  // salvataggio di un ordine senza che servisse a salvarlo.
  const handleResolveClientId = async (name, fields) => {
    const id = await resolveClientId(name, fields)
    fetchClients().then(setClients)
    return id
  }

  const handleUpdateClient = async (id, fields) => {
    const ok = await updateClient(id, fields)
    if (ok) {
      // Una rinomina cambia anche il nome negli ordini: si ricaricano insieme.
      const clientData = await fetchClients()
      setClients(clientData)
      if (fields.name !== undefined) await loadOrders()
    }
    return ok
  }

  const handleCreateClient = async (fields) => {
    const row = await createClient(fields)
    if (row) { const clientData = await fetchClients(); setClients(clientData) }
    return row
  }

  const handleLinkOrder = async (orderId, clientId) => {
    const ok = await linkOrderToClient(orderId, clientId)
    if (ok) { await loadOrders() }
    return ok
  }

  const handleUpsertProspect = async (prospect) => {
    const result = await upsertProspect(prospect)
    if (result) {
      const [prospectData, clientData] = await Promise.all([fetchProspects(), fetchClients()])
      setProspects(prospectData)
      setClients(clientData)
    }
    return result
  }

  const handleAddActivity = async (prospectId, activity) => {
    const result = await addProspectActivity(prospectId, activity)
    if (result) { setProspects(await fetchProspects()) }
    return result
  }

  const handleDeleteProspect = async (prospectId) => {
    const ok = await deleteProspect(prospectId)
    if (ok) setProspects(await fetchProspects())
    return ok
  }

  const handleSetHibernated = async (prospectId, hibernated) => {
    const ok = await setProspectHibernated(prospectId, hibernated)
    if (ok && hibernated) {
      // Da qui lo segue Prospect Finder: i passi aperti in Order App si
      // chiudono, con i loro promemoria Todoist.
      const p = prospects.find(x => x.id === prospectId)
      if (p) await retireOpenSteps(p)
    }
    if (ok) setProspects(await fetchProspects())
    return ok
  }

  // Registro attività: salvataggio, prossimo passo, sostituzione e
  // promemoria Todoist passano da prospectActivities.js. Restituisce
  // { ok, warnings } — gli avvisi riguardano solo Todoist o il ricalcolo
  // della prossima azione, mai il salvataggio dell'attività.
  const handleSaveActivity = async (prospectId, payload) => {
    const p = prospects.find(x => x.id === prospectId)
    if (!p) return { ok: false, warnings: [] }
    const result = await saveProspectActivity(p, payload)
    if (result.ok) setProspects(await fetchProspects())
    return result
  }

  const handleDeleteActivity = async (prospectId, act) => {
    const p = prospects.find(x => x.id === prospectId)
    if (!p) return { ok: false, warnings: [] }
    const result = await removeProspectActivity(p, act)
    if (result.ok) setProspects(await fetchProspects())
    return result
  }

  // ── Campionature ────────────────────────────────────────────────
  // Il task Todoist di follow-up è un riflesso dello stato dell'invio:
  // lo si tiene allineato ad ogni salvataggio, mai in modo bloccante —
  // se Todoist non risponde, il salvataggio in Order App resta valido.
  const syncShipmentFollowUp = (list, shipmentId) => {
    const sh = list.find(x => x.id === shipmentId)
    if (!sh) return
    syncFollowUpToTodoist(sh, recipientLabel(sh, clients, prospects))
      .catch(err => console.error('Todoist: sincronizzazione follow-up fallita', err))
  }

  const handleUpsertShipment = async (shipment) => {
    const result = await upsertSampleShipment(shipment)
    if (!result) return null
    const fresh = await fetchSampleShipments()
    setShipments(fresh)
    // Un invio a un prospect ancora al primo contatto lo fa avanzare
    // a 'sample' (solo in avanti, come per i preventivi)
    if (shipment.prospect_id) {
      const p = prospects.find(x => x.id === shipment.prospect_id)
      if (p && p.stage === 'contatto') {
        const { prospect_activities, ...rest } = p
        await handleUpsertProspect({ ...rest, stage: 'sample' })
      }
    }
    syncShipmentFollowUp(fresh, result.id)
    return result
  }

  const handleDeleteShipment = async (shipmentId) => {
    const existing = shipments.find(x => x.id === shipmentId)
    const ok = await deleteSampleShipment(shipmentId)
    if (ok) {
      setShipments(await fetchSampleShipments())
      // L'invio non esiste più: nessun articolo aperto, il task va chiuso.
      if (existing) {
        syncFollowUpToTodoist({ ...existing, items: [] }, recipientLabel(existing, clients, prospects))
          .catch(err => console.error('Todoist: chiusura follow-up fallita', err))
      }
    }
    return ok
  }

  const handleSampleItemOutcome = async (itemId, outcome, extraFields) => {
    const ok = await updateSampleItemOutcome(itemId, outcome, extraFields)
    if (!ok) return ok
    const fresh = await fetchSampleShipments()
    setShipments(fresh)
    const sh = fresh.find(s => (s.items || []).some(it => it.id === itemId))
    if (sh) syncShipmentFollowUp(fresh, sh.id)
    return ok
  }

  const handleMarkSampleReturned = async (shipmentId, date) => {
    const ok = await markSampleReturned(shipmentId, date)
    if (ok) setShipments(await fetchSampleShipments())
    return ok
  }

  // Apre il registro campionature con il form già compilato per un
  // cliente o un prospect, senza costringere a riselezionarlo.
  const handleNewSample = (draft) => {
    setSampleDraft(draft)
    navigate('samples')
  }

  const handleChangePassword = () => openPasswordDialog({ mode: 'change', email: session?.user?.email })

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setOrders([]); setShipments([]); setView('dashboard')
  }

  const [ordersFilter, setOrdersFilter] = useState('Attivi')

  const navigate  = (v) => { if (v === 'orders') setOrdersFilter('Attivi'); if (v !== 'newQuote') setQuoteProspect(null); if (v !== 'samples') setSampleDraft(null); setView(v); window.scrollTo(0, 0) }
  const goToOrder = (order) => { setEditOrder(order); setPrefill(null); setReorderFrom(null); navigate('new') }
  const goToQuote = (quote) => { setEditOrder(quote); setPrefill(null); setReorderFrom(null); navigate('newQuote') }
  const navigateToOrders = (filter) => { setOrdersFilter(filter); setView('orders'); window.scrollTo(0, 0) }
  const openOrderOrQuote = (order) => order.status === 'PREVENTIVO' ? goToQuote(order) : goToOrder(order)

  // Ricerca globale: apre direttamente la scheda del cliente/prospect
  // (con lo storico commerciale unificato) invece di dover cercare a mano
  // in quale tab si trova il nome cercato.
  const openClientFromSearch = (id) => { setSelectedClientId(id); setSelectedProspectId(null); navigate('clients') }
  const openProspectFromSearch = (id) => { setSelectedProspectId(id); setSelectedClientId(null); navigate('prospects') }

  const handleNewOrderFromClient = (clientData) => {
    setEditOrder(null)
    setPrefill(clientData)
    setReorderFrom(null)
    navigate('new')
  }

  const handleNewQuoteFromClient = (clientData) => {
    setEditOrder(null)
    setPrefill(clientData)
    setReorderFrom(null)
    navigate('newQuote')
  }

  const handleNewQuoteFromProspect = (prospect) => {
    setEditOrder(null)
    setPrefill({
      id:      prospect.client_id || null,
      name:    prospect.name,
      contact: prospect.contact_name  || '',
      email:   prospect.contact_email || '',
      phone:   prospect.contact_phone || '',
      address: '',
      city:    prospect.city    || '',
      country: prospect.country || 'Italia',
    })
    setReorderFrom(null)
    setQuoteProspect(prospect)
    navigate('newQuote')
  }

  const handleConvertToOrder = (quote) => {
    setEditOrder({ ...quote, status: 'CONFERMATO', convertedFromQuote: true, lost: false })
    setPrefill(null)
    setReorderFrom(null)
    navigate('new')
  }

  // Riordino: stesso kit/articoli/colori/prezzi di un ordine passato, ma
  // quantità e taglie ripartono da zero (i nuovi allievi di metà stagione
  // non hanno la stessa distribuzione taglie dei primi iscritti).
  const handleReorder = (order) => {
    setEditOrder(null)
    setPrefill(null)
    setReorderFrom(buildReorderSeed(order))
    navigate('new')
  }

  const handleDelete = async (orderId) => {
    if (!(await askConfirm({ title: 'Eliminare questo elemento?', body: ['L\'operazione non è reversibile.'], confirmLabel: 'Elimina', tone: 'danger' }))) return
    const ok = await deleteOrder(orderId)
    if (ok) setOrders(orders.filter(o => o.id !== orderId))
  }

  const handleMarkQuoteLost = async (orderId, reason) => {
    const ok = await markQuoteLost(orderId, reason)
    if (ok) {
      const today = new Date().toLocaleDateString('it-IT')
      setOrders(orders.map(o => o.id === orderId ? { ...o, lost: true, lostReason: reason, lostDate: today } : o))
    }
  }

  const handleRestoreQuote = async (orderId) => {
    const ok = await restoreQuote(orderId)
    if (ok) setOrders(orders.map(o => o.id === orderId ? { ...o, lost: false, lostReason: '', lostDate: null } : o))
  }

  const handleSaveNegotiation = async (orderId, negotiation) => {
    const ok = await saveNegotiation(orderId, negotiation)
    if (ok) setOrders(prev => prev.map(o => o.id === orderId ? { ...o, negotiation } : o))
    else showAlert({ title: 'Trattativa non salvata', body: ['Il salvataggio non è riuscito: riprova.'] })
    return ok
  }

  const handleMarkQuoteStandby = async (orderId, reason) => {
    const ok = await markQuoteStandby(orderId, reason)
    if (ok) setOrders(orders.map(o => o.id === orderId ? { ...o, standby: true, standbyReason: reason || '' } : o))
  }

  const handleRestoreFromStandby = async (orderId) => {
    const ok = await restoreFromStandby(orderId)
    if (ok) setOrders(orders.map(o => o.id === orderId ? { ...o, standby: false, standbyReason: '' } : o))
  }

  // Dopo il salvataggio si resta sull'ordine: prima si tornava all'elenco
  // con una ricarica completa a schermo intero, che faceva sembrare il
  // salvataggio lento o non riuscito. L'ordine salvato diventa subito quello
  // in modifica (un ordine nuovo ha ora il suo numero, e il salvataggio
  // successivo lo aggiorna invece di crearne un altro); elenco e anagrafica
  // si aggiornano in background.
  const handleSavedOrder = (order) => {
    if (order?.id) setEditOrder(order)
    refreshAfterSave(order)
  }
  const refreshAfterSave = (order) =>
    Promise.all([fetchOrders(), fetchClients()]).then(([data, clientData]) => {
      setOrders(data)
      setClients(clientData)
      const fresh = order?.id && data.find(o => o.id === order.id)
      // Solo se si e' ancora su quell'ordine: nel frattempo si puo' essere
      // passati a un ordine nuovo, che non deve diventare questo.
      if (fresh) setEditOrder(cur => cur?.id === fresh.id ? fresh : cur)
    })
  const handleSavedQuote = async (order) => {
    if (quoteProspect) {
      const { prospect_activities, ...rest } = quoteProspect
      // Un preventivo creato da un prospect fa avanzare il club a 'negoziazione'
      // (solo in avanti: non regredisce won/lost né uno stage già più avanti)
      const stage = ['contatto', 'sample'].includes(quoteProspect.stage) ? 'negoziazione' : quoteProspect.stage
      // Collega subito il client_id risolto dal preventivo, così lo storico
      // commerciale sulla card del prospect resta accurato anche prima di 'won'.
      const patch = { ...rest, stage }
      if (!quoteProspect.client_id && order?.clientId) patch.client_id = order.clientId
      if (stage !== quoteProspect.stage || patch.client_id) await handleUpsertProspect(patch)
    }
    setQuoteProspect(null)
    // Come per l'ordine: si resta sul preventivo, il resto si aggiorna dietro.
    if (order?.id) setEditOrder(order)
    refreshAfterSave(order)
  }
  const handleOrdersChange = (newOrders) => setOrders(newOrders)
  const handleDeliveryUpdate = (next) => setOrders(prev => prev.map(o => applyDeliveryUpdate(o, next)))

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', background: INK, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 32, color: CREAM, letterSpacing: 6, marginBottom: 16 }}>DOUBLEU</div>
          <div style={{ fontSize: 11, letterSpacing: 3, color: MUTED }}>CARICAMENTO...</div>
        </div>
      </div>
    )
  }

  if (!session) return <Login />

  if (loading) {
    return (
      <div style={{ ...s.app, alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 32, color: CREAM, letterSpacing: 6, marginBottom: 16 }}>DOUBLEU</div>
          <div style={{ fontSize: 11, letterSpacing: 3, color: MUTED }}>CARICAMENTO ORDINI...</div>
        </div>
      </div>
    )
  }

  if (isMobile) {
    return <MobileApp orders={orders} clients={clients} prospects={prospects}
      onSaveNegotiation={handleSaveNegotiation}
      onOrderUpdated={next => setOrders(prev => prev.map(o => o.id === next.id ? next : o))}
      onLogout={handleLogout} onChangePassword={handleChangePassword} onUpsertClient={handleUpsertClient}
      onUpsertProspect={handleUpsertProspect} onAddActivity={handleAddActivity}
      onSaveActivity={handleSaveActivity} onDeleteActivity={handleDeleteActivity}
      onDeleteProspect={handleDeleteProspect}
      onSetHibernated={handleSetHibernated}
      shipments={shipments} onUpsertShipment={handleUpsertShipment}
      onDeliveryUpdate={handleDeliveryUpdate} onSamplesChanged={async () => setShipments(await fetchSampleShipments())}
      onDeleteShipment={handleDeleteShipment} onSampleItemOutcome={handleSampleItemOutcome}
      onMarkSampleReturned={handleMarkSampleReturned} />
  }

  return (
    <div style={s.app}>
      <Sidebar view={view} setView={navigate} orders={orders} shipments={shipments} onLogout={handleLogout} onChangePassword={handleChangePassword}/>
      <main style={s.main}>
       <div style={s.content(['new', 'newQuote'].includes(view))}>
        {!['new', 'newQuote'].includes(view) && (
          <AppBar clients={clients} prospects={prospects} orders={orders}
            onOpenClient={openClientFromSearch} onOpenProspect={openProspectFromSearch} onOpenOrder={openOrderOrQuote}
            onNewQuote={() => goToQuote(null)}
            onNewOrder={() => goToOrder(null)}/>
        )}
        {view === 'dashboard'  && <Dashboard orders={orders} setView={navigate} setEditOrder={goToOrder} onDelete={handleDelete} onOrdersChange={handleOrdersChange} navigateToOrders={navigateToOrders} onNavigateToQuotes={() => navigate('quotes')} shipments={shipments} clients={clients} prospects={prospects}/>}
        {view === 'quotes'     && <Quotes    orders={orders} setView={navigate} setEditOrder={goToQuote} onDelete={handleDelete} onOrdersChange={handleOrdersChange} onConvertToOrder={handleConvertToOrder} onMarkLost={handleMarkQuoteLost} onRestoreQuote={handleRestoreQuote} onMarkStandby={handleMarkQuoteStandby} onRestoreFromStandby={handleRestoreFromStandby} onSaveNegotiation={handleSaveNegotiation}/>}
        {view === 'orders'     && <Orders    orders={orders} setView={navigate} setEditOrder={goToOrder} onReorder={handleReorder} onDelete={handleDelete} onOrdersChange={handleOrdersChange} initialFilter={ordersFilter}/>}
        {view === 'clients'    && <Clients   orders={orders} clients={clients} prospects={prospects} setView={navigate} setEditOrder={goToOrder} onOpenOrder={openOrderOrQuote} onNewOrderFromClient={handleNewOrderFromClient} onNewQuoteFromClient={handleNewQuoteFromClient} onUpsertClient={handleUpsertClient} onUpdateClient={handleUpdateClient} onCreateClient={handleCreateClient} onLinkOrder={handleLinkOrder} shipments={shipments} onNewSample={handleNewSample} selectedId={selectedClientId} setSelectedId={setSelectedClientId}/>}
        {view === 'prospects'  && <Prospects prospects={prospects} orders={orders} onOpenOrder={openOrderOrQuote} onUpsert={handleUpsertProspect} onAddActivity={handleAddActivity} onSaveActivity={handleSaveActivity} onDeleteActivity={handleDeleteActivity} onDelete={handleDeleteProspect} onSetHibernated={handleSetHibernated} onNewQuote={handleNewQuoteFromProspect} shipments={shipments} onNewSample={handleNewSample} selectedId={selectedProspectId} setSelectedId={setSelectedProspectId}/>}
        {view === 'shipping'   && <Shipments orders={orders} samples={shipments} clients={clients} prospects={prospects} onOpenOrder={goToOrder} onOrderDeliveryUpdate={handleDeliveryUpdate} onSamplesChanged={async () => setShipments(await fetchSampleShipments())} onOpenSamples={() => navigate('samples')}/>}
        {view === 'samples'    && <Samples   shipments={shipments} clients={clients} prospects={prospects} orders={orders} onUpsert={handleUpsertShipment} onDelete={handleDeleteShipment} onMarkReturned={handleMarkSampleReturned} initialDraft={sampleDraft} onDraftConsumed={() => setSampleDraft(null)}/>}
        {view === 'analytics'  && <Analytics orders={orders} shipments={shipments} prospects={prospects}/>}
        {view === 'settings'   && <Settings onChangePassword={handleChangePassword} onLogout={handleLogout}/>}
        {view === 'new'        && <NewOrder  editOrder={editOrder} prefillClient={prefillClient} reorderFrom={reorderFrom} clients={clients} orders={orders} setView={navigate} onSaved={handleSavedOrder} onResolveClientId={handleResolveClientId} onDeliveryUpdate={handleDeliveryUpdate}/>}
        {view === 'newQuote'   && <NewQuote  editOrder={editOrder} prefillClient={prefillClient} clients={clients} setView={navigate} onSaved={handleSavedQuote} onResolveClientId={handleResolveClientId} onSaveNegotiation={handleSaveNegotiation}/>}
       </div>
      </main>
    </div>
  )
}
