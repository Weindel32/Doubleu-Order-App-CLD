import { askConfirm, showAlert } from './components/ConfirmDialog.jsx'
import { useState, useEffect } from 'react'
import { isPhoneViewport } from './lib/viewport.js'
import MobileApp from './mobile/MobileApp.jsx'
import { saveProspectActivity, removeProspectActivity, retireOpenSteps } from './lib/prospectActivities.js'
import { GOLD, MUTED, BORDER, CLAY, CLAY_TEXT } from './tokens.js'
import { s } from './tokens.js'
import Dashboard from './pages/Dashboard.jsx'
import Orders    from './pages/Orders.jsx'
import Quotes    from './pages/Quotes.jsx'
import Clients    from './pages/Clients.jsx'
import Prospects  from './pages/Prospects.jsx'
import Samples    from './pages/Samples.jsx'
import NavIcon    from './components/NavIcon.jsx'
import { ReloadButton } from './components/ReloadApp.jsx'
import GlobalSearch from './components/GlobalSearch.jsx'
import NewOrder  from './pages/NewOrder.jsx'
import NewQuote  from './pages/NewQuote.jsx'
import Analytics from './pages/Analytics.jsx'
import Login     from './pages/Login.jsx'
import { fetchOrders, deleteOrder, fetchClients, upsertClient, resolveClientId, renameClient, updateClient, createClient, linkOrderToClient, fetchProspects, upsertProspect, addProspectActivity, deleteProspect, setProspectHibernated, markQuoteLost, restoreQuote, markQuoteStandby, restoreFromStandby, saveNegotiation, fetchSampleShipments, upsertSampleShipment, deleteSampleShipment, updateSampleItemOutcome, markSampleReturned } from './lib/dataService.js'
import { needsAlert, isConfirmed, applyDeliveryUpdate } from './utils/helpers.js'
import { buildReorderSeed } from './utils/reorder.js'
import { needsFollowUp, returnOverdue, recipientLabel } from './utils/samples.js'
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

function Sidebar({ view, setView, orders, shipments, onLogout, onChangePassword }) {
  const alertCount   = orders.filter(o => needsAlert(o)).length
  const pendingCount = orders.filter(o =>
    isConfirmed(o) && (o.payments || []).some(p => !p.paid)
  ).length
  const quoteCount   = orders.filter(o => o.status === 'PREVENTIVO' && !o.lost && !o.standby).length
  const sampleCount  = shipments.filter(sh => needsFollowUp(sh) || returnOverdue(sh)).length

  const items = [
    { key: 'dashboard',  label: 'Dashboard',          icon: 'dashboard', badge: alertCount > 0 ? alertCount : null },
    { key: 'quotes',     label: 'Preventivi',         icon: 'quotes',    badge: quoteCount > 0 ? quoteCount : null, badgeColor: CLAY },
    { key: 'orders',     label: 'Archivio Ordini',    icon: 'orders',    badge: pendingCount > 0 ? pendingCount : null },
    { key: 'clients',    label: 'Clienti',            icon: 'clients' },
    { key: 'prospects',  label: 'Prospects',          icon: 'prospects' },
    { key: 'samples',    label: 'Campionature',       icon: 'samples',   badge: sampleCount > 0 ? sampleCount : null },
    { key: 'analytics',  label: 'Analytics',          icon: 'analytics' },
    { key: 'newQuote',   label: '+ Nuovo Preventivo', icon: 'plus', accent: CLAY },
    { key: 'new',        label: '+ Nuovo Ordine',     icon: 'plus' },
  ]

  return (
    <div style={s.sidebar}>
      <div style={s.logo}>
        <div style={s.logoMark}>DOUBLEU</div>
        <div style={s.logoSub}>Order App · v{__APP_VERSION__}</div>
      </div>
      <nav style={{ marginTop: 16 }}>
        {items.map(item => (
          <div key={item.key} style={s.navItem(view === item.key)}
            onClick={() => setView(item.key)} role="button" tabIndex={0}
            onKeyDown={e => e.key === 'Enter' && setView(item.key)}>
            <span style={{ opacity: 0.9, color: item.accent || undefined, display: 'inline-flex' }}><NavIcon name={item.icon}/></span>
            <span style={{ flex: 1, color: item.accent && view !== item.key ? item.accent : undefined }}>{item.label}</span>
            {item.badge && (
              <span style={{ background: item.badgeColor || CLAY, color: 'white', borderRadius: '50%', width: 18, height: 18, fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {item.badge}
              </span>
            )}
          </div>
        ))}
      </nav>
      <div style={{ marginTop: 'auto', padding: '0 24px', borderTop: `1px solid ${BORDER}`, paddingTop: 20 }}>
        <div style={{ fontSize: 11, letterSpacing: 2, color: MUTED }}>BUILD</div>
        <div style={{ fontSize: 11, color: GOLD, marginTop: 4 }}>v{__APP_VERSION__} · Supabase</div>
        <ReloadButton/>
        <button onClick={onChangePassword} style={{ marginTop: 8, width: '100%', padding: '8px', background: 'transparent', border: `1px solid ${BORDER}`, borderRadius: 4, color: MUTED, fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Josefin Sans', sans-serif" }}>
          Cambia password
        </button>
        <button onClick={onLogout} style={{ marginTop: 8, width: '100%', padding: '8px', background: 'rgba(196,98,58,0.14)', border: `1px solid rgba(196,98,58,0.39)`, borderRadius: 4, color: CLAY_TEXT, fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Josefin Sans', sans-serif" }}>
          Esci
        </button>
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

  const loadOrders = async () => {
    setLoading(true)
    const [data, clientData, prospectData, sampleData] = await Promise.all([
      fetchOrders(), fetchClients(), fetchProspects(), fetchSampleShipments(),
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

  const handleResolveClientId = async (name, fields) => {
    const id = await resolveClientId(name, fields)
    const clientData = await fetchClients()
    setClients(clientData)
    return id
  }

  const handleRenameClient = async (oldName, newName, fields) => {
    const ok = await renameClient(oldName, newName, fields)
    if (ok) {
      const [ordersData, clientData] = await Promise.all([fetchOrders(), fetchClients()])
      setOrders(ordersData)
      setClients(clientData)
    }
    return ok
  }

  const handleUpdateClient = async (id, fields) => {
    const ok = await updateClient(id, fields)
    if (ok) { const clientData = await fetchClients(); setClients(clientData) }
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

  const [ordersFilter, setOrdersFilter] = useState('Tutti')

  const navigate  = (v) => { if (v === 'orders') setOrdersFilter('Tutti'); if (v !== 'newQuote') setQuoteProspect(null); if (v !== 'samples') setSampleDraft(null); setView(v); window.scrollTo(0, 0) }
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

  const handleSavedOrder = () => { loadOrders(); navigate('orders') }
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
    loadOrders()
    navigate('quotes')
  }
  const handleOrdersChange = (newOrders) => setOrders(newOrders)
  const handleDeliveryUpdate = (next) => setOrders(prev => prev.map(o => applyDeliveryUpdate(o, next)))

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', background: '#1a2744', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 32, color: GOLD, letterSpacing: 6, marginBottom: 16 }}>DOUBLEU</div>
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
          <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 32, color: GOLD, letterSpacing: 6, marginBottom: 16 }}>DOUBLEU</div>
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
      onDeleteShipment={handleDeleteShipment} onSampleItemOutcome={handleSampleItemOutcome}
      onMarkSampleReturned={handleMarkSampleReturned} />
  }

  return (
    <div style={s.app}>
      <Sidebar view={view} setView={navigate} orders={orders} shipments={shipments} onLogout={handleLogout} onChangePassword={handleChangePassword}/>
      <main style={s.main}>
        {!['new', 'newQuote'].includes(view) && (
          <GlobalSearch clients={clients} prospects={prospects} orders={orders}
            onOpenClient={openClientFromSearch} onOpenProspect={openProspectFromSearch} onOpenOrder={openOrderOrQuote}/>
        )}
        {view === 'dashboard'  && <Dashboard orders={orders} setView={navigate} setEditOrder={goToOrder} onDelete={handleDelete} onOrdersChange={handleOrdersChange} navigateToOrders={navigateToOrders} onNavigateToQuotes={() => navigate('quotes')} shipments={shipments} clients={clients} prospects={prospects}/>}
        {view === 'quotes'     && <Quotes    orders={orders} setView={navigate} setEditOrder={goToQuote} onDelete={handleDelete} onOrdersChange={handleOrdersChange} onConvertToOrder={handleConvertToOrder} onMarkLost={handleMarkQuoteLost} onRestoreQuote={handleRestoreQuote} onMarkStandby={handleMarkQuoteStandby} onRestoreFromStandby={handleRestoreFromStandby} onSaveNegotiation={handleSaveNegotiation}/>}
        {view === 'orders'     && <Orders    orders={orders} setView={navigate} setEditOrder={goToOrder} onReorder={handleReorder} onDelete={handleDelete} onOrdersChange={handleOrdersChange} initialFilter={ordersFilter}/>}
        {view === 'clients'    && <Clients   orders={orders} clients={clients} prospects={prospects} setView={navigate} setEditOrder={goToOrder} onOpenOrder={openOrderOrQuote} onNewOrderFromClient={handleNewOrderFromClient} onNewQuoteFromClient={handleNewQuoteFromClient} onUpsertClient={handleUpsertClient} onRenameClient={handleRenameClient} onUpdateClient={handleUpdateClient} onCreateClient={handleCreateClient} onLinkOrder={handleLinkOrder} shipments={shipments} onNewSample={handleNewSample} selectedId={selectedClientId} setSelectedId={setSelectedClientId}/>}
        {view === 'prospects'  && <Prospects prospects={prospects} orders={orders} onOpenOrder={openOrderOrQuote} onUpsert={handleUpsertProspect} onAddActivity={handleAddActivity} onSaveActivity={handleSaveActivity} onDeleteActivity={handleDeleteActivity} onDelete={handleDeleteProspect} onSetHibernated={handleSetHibernated} onNewQuote={handleNewQuoteFromProspect} shipments={shipments} onNewSample={handleNewSample} selectedId={selectedProspectId} setSelectedId={setSelectedProspectId}/>}
        {view === 'samples'    && <Samples   shipments={shipments} clients={clients} prospects={prospects} orders={orders} onUpsert={handleUpsertShipment} onDelete={handleDeleteShipment} onMarkReturned={handleMarkSampleReturned} initialDraft={sampleDraft} onDraftConsumed={() => setSampleDraft(null)}/>}
        {view === 'analytics'  && <Analytics orders={orders} shipments={shipments} prospects={prospects}/>}
        {view === 'new'        && <NewOrder  editOrder={editOrder} prefillClient={prefillClient} reorderFrom={reorderFrom} clients={clients} setView={navigate} onSaved={handleSavedOrder} onResolveClientId={handleResolveClientId} onDeliveryUpdate={handleDeliveryUpdate}/>}
        {view === 'newQuote'   && <NewQuote  editOrder={editOrder} prefillClient={prefillClient} clients={clients} setView={navigate} onSaved={handleSavedQuote} onResolveClientId={handleResolveClientId} onSaveNegotiation={handleSaveNegotiation}/>}
      </main>
    </div>
  )
}
