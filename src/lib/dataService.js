import { supabase } from './supabase.js'
import { setExtraProducts } from '../data/productCatalog.js'
import { todayISO, alignReturned } from '../utils/samples.js'
import { assembleOrders, assembleShipments, fillClientContacts } from './orderModel.js'
import { shippingStatus } from './shipping.js'

// Articoli del catalogo di Kit Builder (tabella products): entrano nella
// ricerca del codice accanto alla lista fissa. Senza tabella o in errore
// resta la lista fissa.
export async function loadExtraProducts() {
  const { data, error } = await supabase.from('products').select('code, description, category, unavailable, client_description')
  if (error) { console.error('loadExtraProducts:', error); return }
  setExtraProducts(data || [])
}

export async function fetchClients() {
  const { data, error } = await supabase.from('clients').select('*').order('name')
  if (error) { console.error('fetchClients:', error); return [] }
  return data || []
}

const CLIENT_FIELDS = ['category', 'city', 'province', 'country', 'vat_number', 'fiscal_code', 'email', 'phone', 'shop_attivo', 'address', 'contact',
  // Condizioni di pagamento concordate: precompilano le rate di un ordine
  // nuovo. Sono un accordo commerciale, non il profilo pagatore, che invece
  // si calcola dallo storico degli incassi.
  'payment_deposit_percent', 'payment_deposit_min_amount', 'payment_balance_due_mode', 'payment_balance_offset_days', 'payment_installments', 'payment_installment_every_days', 'payment_notes']

export async function upsertClient(name, fields) {
  const safe = {}
  CLIENT_FIELDS.forEach(k => { if (fields[k] !== undefined) safe[k] = fields[k] })
  const { error } = await supabase.from('clients').upsert(
    { name, ...safe },
    { onConflict: 'name' }
  )
  if (error) { console.error('upsertClient:', error); return false }
  return true
}

const normalizeName = (name) => (name || '').trim().replace(/\s+/g, ' ').toLowerCase()

// Risolve un nome cliente al suo id stabile: trova il match esistente
// (normalizzato per trim/maiuscole) o crea il cliente se non esiste.
// Usata da ordini/preventivi/prospect per non dipendere più dal match
// esatto sulla stringa nome.
export async function resolveClientId(name, fields = {}) {
  const trimmedName = (name || '').trim()
  if (!trimmedName) return null
  const target = normalizeName(trimmedName)
  const { data: candidates, error: searchError } = await supabase.from('clients').select('id, name')
  if (searchError) { console.error('resolveClientId (search):', searchError); return null }
  const match = (candidates || []).find(c => normalizeName(c.name) === target)
  // Solo i campi compilati: un campo lasciato vuoto nell'ordine non deve
  // cancellare il dato gia' in anagrafica (referente, email, telefono…).
  // Per svuotare un campo si passa dalla scheda cliente.
  const safe = {}
  CLIENT_FIELDS.forEach(k => {
    const v = typeof fields[k] === 'string' ? fields[k].trim() : fields[k]
    if (v !== undefined && v !== null && v !== '') safe[k] = v
  })
  if (match) {
    if (Object.keys(safe).length) {
      const { error } = await supabase.from('clients').update(safe).eq('id', match.id)
      if (error) console.error('resolveClientId (update):', error)
    }
    return match.id
  }
  const { data: created, error: insertError } = await supabase.from('clients')
    .insert({ name: trimmedName, ...safe }).select('id').single()
  if (insertError) { console.error('resolveClientId (insert):', insertError); return null }
  return created?.id || null
}

// La rinomina aggiorna lo stesso record: l'id resta, e con lui i
// collegamenti di ordini, prospect, campionature e delle altre app
// (Production Sheet, Design Sheet). Il nome scritto negli ordini è una
// copia: si allinea, sugli ordini collegati e su quelli non ancora
// collegati che portavano esattamente il vecchio nome.
export async function updateClient(id, fields) {
  const safe = {}
  ;['name', ...CLIENT_FIELDS].forEach(k => { if (fields[k] !== undefined) safe[k] = fields[k] })
  if (typeof safe.name === 'string') safe.name = safe.name.trim()
  let oldName = null
  if (safe.name) {
    const { data, error: readError } = await supabase.from('clients').select('name').eq('id', id).maybeSingle()
    if (readError) { console.error('updateClient (read):', readError); return false }
    oldName = data?.name ?? null
  }
  const { error } = await supabase.from('clients').update(safe).eq('id', id)
  if (error) { console.error('updateClient:', error); return false }
  if (safe.name && oldName !== null && oldName !== safe.name) {
    const [linked, unlinked] = await Promise.all([
      supabase.from('orders').update({ client: safe.name }).eq('client_id', id),
      supabase.from('orders').update({ client: safe.name }).is('client_id', null).eq('client', oldName),
    ])
    const orderError = linked.error || unlinked.error
    if (orderError) { console.error('updateClient (ordini):', orderError); return false }
  }
  return true
}

export async function createClient(fields) {
  const { data, error } = await supabase.from('clients').insert(fields).select().single()
  if (error) { console.error('createClient:', error); return null }
  return data
}

export async function linkOrderToClient(orderId, clientId) {
  const { error } = await supabase.from('orders').update({ client_id: clientId }).eq('id', orderId)
  if (error) { console.error('linkOrderToClient:', error); return false }
  return true
}

// Prima versione: una query per gli ordini, poi per ciascun ordine una
// query per i kit e per ciascun kit una query per gli articoli, più una
// query pagamenti per ordine — con N ordini e M kit erano fino a
// 1 + N + M + N richieste separate ad ogni avvio. Ora le tabelle
// figlie si caricano in blocco (3 query totali, indipendenti dal
// numero di ordini) e si raggruppano lato client.
export async function fetchOrders() {
  const { data: orders, error } = await supabase
    .from('orders').select('*').order('created_at', { ascending: false })
  if (error) { console.error('fetchOrders:', error); return [] }
  if (!orders.length) return []

  const orderIds = orders.map(o => o.id)
  const [{ data: allKits, error: kitsErr }, { data: allPayments, error: paymentsErr }, { data: clientRows, error: clientsErr }] = await Promise.all([
    supabase.from('kits').select('*').in('order_id', orderIds).order('position'),
    supabase.from('payments').select('*').in('order_id', orderIds),
    supabase.from('clients').select('id,email,phone,address,city,contact'),
  ])
  if (clientsErr) console.error('fetchOrders (clients):', clientsErr)
  if (kitsErr) console.error('fetchOrders (kits):', kitsErr)
  if (paymentsErr) console.error('fetchOrders (payments):', paymentsErr)

  const kitIds = (allKits || []).map(k => k.id)
  let allArticles = []
  if (kitIds.length) {
    const { data, error: articlesErr } = await supabase.from('articles').select('*').in('kit_id', kitIds)
    if (articlesErr) console.error('fetchOrders (articles):', articlesErr)
    allArticles = data || []
  }

  return fillClientContacts(assembleOrders(orders, allKits || [], allPayments || [], allArticles), clientRows || [])
}

function buildOrderPayload(order) {
  return {
    id: order.id, client: order.client, client_id: order.clientId || null,
    client_email: order.clientEmail || null, client_phone: order.clientPhone || null,
    client_address: order.clientAddress || null, client_city: order.clientCity || null,
    client_country: order.clientCountry || 'Italia', client_contact: order.clientContact || null,
    date: order.date, delivery_date: order.deliveryDate || null, shipped_date: order.shippedDate || null, actual_delivery_date: order.actualDeliveryDate || null, alert_days: order.alertDays || 7,
    status: order.status, pieces: order.pieces, pricing_mode: order.pricingMode,
    lost: order.lost || false, lost_reason: order.lostReason || null, lost_date: order.lostDate || null,
    standby: order.standby || false, standby_reason: order.standbyReason || null,
    installments_granted: order.installmentsGranted || false,
    cancel_reason: order.cancelReason || null, cancel_date: order.cancelDate || null,
    converted_from_quote: order.convertedFromQuote || false,
    kit_quantity: order.kitQuantity || null,
    iva_enabled: order.ivaEnabled || false, iva_rate: order.ivaRate || 22,
    shipping: order.shipping || 0,
    discount_mode: order.discountMode || 'ordine',
    discount_type: order.discountType || 'percentuale', discount_value: parseFloat(order.discountValue) || 0,
    order_note: order.orderNote || null,
    invoice_number: order.invoiceNumber || null,
    notes: order.notes || '', production_notes: order.productionNotes || '',
    show_total_in_client_pdf: order.showTotalInClientPDF || false,
    order_type: order.orderType || 'istituzionale',
  }
}

// L'id di kit e articoli torna al database: save_order_atomic lo riusa, cosi' resta stabile
// tra un salvataggio e l'altro (la Production Sheet collega le schede all'id dell'articolo).
function buildKitsPayload(order) {
  return (order.kits || []).map(kit => ({
    id: kit.id || null,
    name: kit.name || null, price: kit.price || null, quantity: parseInt(kit.quantity) || null,
    discount_type: kit.discountType || 'percentuale', discount_value: parseFloat(kit.discountValue) || 0,
    omaggio: parseFloat(kit.omaggio) || 0,
    articles: (kit.articles || []).map(art => ({
      id: art.id || null,
      sp: art.sp, category: art.category, line: art.line,
      description: art.description, color: art.color, price: art.price || null,
      notes: art.notes || null, delivered: art.delivered || false,
      omaggio: art.omaggio || 0,
      discount_type: art.discountType || 'percentuale', discount_value: parseFloat(art.discountValue) || 0,
      sizes_adult: { ...(art.sizes?.adult || {}), ...(art.estimatedQty ? { __qty: parseInt(art.estimatedQty) } : {}), ...(art.sizes?.uni ? { __uni: parseInt(art.sizes.uni) } : {}) },
      sizes_kids: art.sizes?.kids || {},
    })),
  }))
}

function buildPaymentsPayload(order) {
  return (order.payments || []).map(p => ({
    id: p.id || `p${Date.now()}${Math.random()}`,
    type: p.type, amount: p.amount, date: p.date, method: p.method, note: p.note, paid: p.paid,
    due_mode: p.dueMode || 'fissa',
    due_offset_days: parseInt(p.dueOffsetDays) || 0,
    paid_date: p.paidDate || null,
    paid_date_verified: p.paidDateVerified !== false,
    // Sempre presente: una chiave mancante dice al database di conservare il
    // numero precedente (client vecchi), una stringa vuota lo cancella.
    invoice_number: (p.invoiceNumber || '').trim() || null,
  }))
}

// Salva ordine + kit + articoli + pagamenti in un'unica transazione lato database (RPC save_order_atomic):
// se una qualsiasi insert fallisce, l'intera operazione va in rollback e non resta nulla di parziale.
export async function createOrder(order) {
  const { error } = await supabase.rpc('save_order_atomic', {
    p_order: buildOrderPayload(order),
    p_kits: buildKitsPayload(order),
    p_payments: buildPaymentsPayload(order),
  })
  if (error) { console.error('createOrder:', error); return false }
  return true
}

export async function updateOrder(order) {
  const { error } = await supabase.rpc('save_order_atomic', {
    p_order: buildOrderPayload(order),
    p_kits: buildKitsPayload(order),
    p_payments: buildPaymentsPayload(order),
  })
  if (error) { console.error('updateOrder:', error); return false }
  return true
}

export async function quickUpdateStatus(orderId, status, extraFields = {}) {
  const { error } = await supabase.from('orders').update({ status, ...extraFields }).eq('id', orderId)
  if (error) { console.error('quickUpdateStatus:', error); return false }
  return true
}

// Segna un preventivo come "perso" (non diventato ordine) — resta in archivio per le statistiche
export async function markQuoteLost(orderId, reason) {
  const today = new Date().toLocaleDateString('it-IT')
  const { error } = await supabase.from('orders')
    .update({ lost: true, lost_reason: reason || null, lost_date: today })
    .eq('id', orderId)
  if (error) { console.error('markQuoteLost:', error); return false }
  return true
}

// Riporta un preventivo perso tra quelli attivi
export async function restoreQuote(orderId) {
  const { error } = await supabase.from('orders')
    .update({ lost: false, lost_reason: null, lost_date: null })
    .eq('id', orderId)
  if (error) { console.error('restoreQuote:', error); return false }
  return true
}

// Mette in pausa un preventivo bloccato da un fattore esterno al cliente
// (es. vincolo contrattuale in corso): resta come riferimento — stessa
// data, stesso id — ma esce dalla lista "da seguire" finché non si
// riattiva a mano.
// Trattativa del preventivo (stato + condizioni concordate). Si scrive a
// parte: save_order_atomic non tocca questa colonna, quindi salvare il
// preventivo o convertirlo in ordine non la cancella.
export async function saveNegotiation(orderId, negotiation) {
  const { error } = await supabase.from('orders').update({ negotiation }).eq('id', orderId)
  if (error) { console.error('saveNegotiation:', error); return false }
  return true
}

// Tempi di produzione (giorni lavorativi, inizio a mano). Come la trattativa si scrivono a parte:
// save_order_atomic non tocca queste colonne, quindi salvare l'ordine non le cancella.
export async function saveProductionPlan(orderId, days, start) {
  const { error } = await supabase.from('orders')
    .update({ production_days: parseInt(days) > 0 ? parseInt(days) : null, production_start: start || null })
    .eq('id', orderId)
  if (error) { console.error('saveProductionPlan:', error); return false }
  return true
}

// Nota sul ritardo di consegna (src/lib/delay.js): a parte, come i tempi di produzione.
export async function saveDelayNote(orderId, cause, note) {
  const { error } = await supabase.from('orders')
    .update({ delay_cause: cause || null, delay_note: (note || '').trim() || null })
    .eq('id', orderId)
  if (error) { console.error('saveDelayNote:', error); return false }
  return true
}

// Spedizioni (bolle parziali): si scrivono a parte con due funzioni del database, che
// tengono allineato articles.delivered. save_order_atomic non tocca orders.deliveries.
// Restituiscono il registro aggiornato, o null se il salvataggio non e' riuscito.
export async function recordDelivery(orderId, date, articleIds) {
  const { data, error } = await supabase.rpc('record_delivery', { p_order_id: orderId, p_date: date, p_article_ids: articleIds })
  if (error) { console.error('recordDelivery:', error); return null }
  return data || []
}

export async function removeDelivery(orderId, deliveryId) {
  const { data, error } = await supabase.rpc('remove_delivery', { p_order_id: orderId, p_delivery_id: deliveryId })
  if (error) { console.error('removeDelivery:', error); return null }
  return data || []
}

// Corriere, tracking e colli di una spedizione (vuoti = non ancora noti)
export async function setDeliveryInfo(orderId, deliveryId, { courier, tracking, packages }) {
  const n = parseInt(packages)
  const { data, error } = await supabase.rpc('set_delivery_info', {
    p_order_id: orderId, p_delivery_id: deliveryId,
    p_courier: courier || '', p_tracking: tracking || '', p_packages: n > 0 ? n : null,
  })
  if (error) { console.error('setDeliveryInfo:', error); return null }
  return data || []
}

// Data di arrivo al cliente di una spedizione ('gg/mm/aaaa', '' = non ancora arrivata)
export async function setDeliveryArrival(orderId, deliveryId, date) {
  const { data, error } = await supabase.rpc('set_delivery_arrival', { p_order_id: orderId, p_delivery_id: deliveryId, p_date: date || '' })
  if (error) { console.error('setDeliveryArrival:', error); return null }
  return data || []
}

// Allinea lo stato dell'ordine alle sue spedizioni (src/lib/shipping.js):
// SPEDITO quando è partito tutto, CONSEGNATO con la data dell'ultimo arrivo
// quando è arrivato tutto. Restituisce { status, actualDeliveryDate } se
// l'ordine è cambiato, null altrimenti (o in caso di errore).
export async function syncShippingStatus(order, deliveries) {
  const patch = shippingStatus(order, deliveries)
  if (!patch) return null
  const ok = await quickUpdateStatus(order.id, patch.status, { actual_delivery_date: patch.actualDeliveryDate })
  return ok ? patch : null
}

// Data di consegna di una riga del registro spedizioni (src/lib/shipping.js,
// shipmentRows), ordine o campioni. iso '' = di nuovo in viaggio.
// Restituisce null se non salvata; per un ordine { deliveries, patch } da
// passare a applyDeliveryUpdate (patch = nuovo stato, se cambia).
export async function saveShipmentArrival(row, iso) {
  if (row.kind === 'ordine') {
    const [y, m, d] = (iso || '').split('-')
    const list = await setDeliveryArrival(row.order.id, row.delivery.id, iso ? `${d}/${m}/${y}` : '')
    if (!list) return null
    const patch = await syncShippingStatus(row.order, list)
    return { deliveries: list, patch }
  }
  return (await setSampleDelivery(row.sample.id, iso)) ? {} : null
}

// Data di consegna di un invio campioni (ISO, '' = non ancora consegnato)
export async function setSampleDelivery(shipmentId, isoDate) {
  const { error } = await supabase.from('sample_shipments').update({ delivery_date: isoDate || null }).eq('id', shipmentId)
  if (error) { console.error('setSampleDelivery:', error); return false }
  return true
}

export async function markQuoteStandby(orderId, reason) {
  const { error } = await supabase.from('orders')
    .update({ standby: true, standby_reason: reason || null })
    .eq('id', orderId)
  if (error) { console.error('markQuoteStandby:', error); return false }
  return true
}

// Riporta un preventivo in standby tra quelli attivi
export async function restoreFromStandby(orderId) {
  const { error } = await supabase.from('orders')
    .update({ standby: false, standby_reason: null })
    .eq('id', orderId)
  if (error) { console.error('restoreFromStandby:', error); return false }
  return true
}

// paidDate: data reale di incasso. Si passa esplicitamente perche' anche qui
// vale la regola delle date di consegna — un pagamento si registra spesso a
// giorni di distanza da quando i soldi sono arrivati davvero.
// invoiceNumber: fattura emessa per questo incasso. Vuoto = non si tocca il
// numero gia' registrato; togliere la spunta non cancella la fattura.
export async function quickTogglePayment(paymentId, paid, paidDate = null, invoiceNumber = '') {
  const fields = paid
    ? { paid: true, paid_date: paidDate, paid_date_verified: true }
    : { paid: false, paid_date: null, paid_date_verified: true }
  const inv = (invoiceNumber || '').trim()
  if (paid && inv) fields.invoice_number = inv
  // Senza righe toccate (rata eliminata o rifatta altrove, sessione scaduta) il
  // database non da' errore: va trattato come un salvataggio non riuscito.
  const { data, error } = await supabase.from('payments').update(fields).eq('id', paymentId).select('id')
  if (error || !data?.length) { console.error('quickTogglePayment:', error || 'rata non trovata'); return false }
  return true
}

export async function deleteOrder(orderId) {
  const { error } = await supabase.from('orders').delete().eq('id', orderId)
  if (error) { console.error('deleteOrder:', error); return false }
  return true
}

// ─── PROSPECTS ───────────────────────────────────────────────────

export async function fetchProspects() {
  const { data, error } = await supabase
    .from('prospects')
    .select('*, prospect_activities(*)')
    .order('updated_at', { ascending: false })
  if (error) { console.error('fetchProspects:', error); return [] }
  return data || []
}

// next_action_date non è qui: la ricava refreshNextActionDate() dalle
// attività da fare, così il form del prospect non può contraddirla.
const PROSPECT_FIELDS = [
  'name','category','city','province','country','channel_origin','stage',
  'deal_value_est','contact_name','contact_email','contact_phone',
  'language','notes','client_id',
  'contact_type','referred_by','vincolo_altro_brand','relazione_pregressa',
]

export async function upsertProspect(prospect) {
  const { id, prospect_activities, ...rest } = prospect

  const row = {}
  PROSPECT_FIELDS.forEach(k => { if (rest[k] !== undefined) row[k] = rest[k] || null })
  row.vincolo_altro_brand = rest.vincolo_altro_brand || false
  row.stage = rest.stage || 'contatto'
  row.contact_type = rest.contact_type || 'cliente'

  // Auto-crea il client solo quando il prospect diventa cliente vero (stage='won'):
  // prima di 'won' resta un prospect, non deve comparire in anagrafica clienti.
  if (row.stage === 'won' && row.contact_type === 'cliente' && !row.client_id) {
    row.client_id = await resolveClientId(row.name, {
      email: row.contact_email || undefined,
      phone: row.contact_phone || undefined,
      country: row.country || 'Italia',
      province: row.province || undefined,
    })
  }

  if (id) {
    const { error } = await supabase.from('prospects').update(row).eq('id', id)
    if (error) { console.error('upsertProspect update:', error); return null }
    return { id, ...row }
  } else {
    const { data, error } = await supabase.from('prospects').insert(row).select().single()
    if (error) { console.error('upsertProspect insert:', error); return null }
    return data
  }
}

// Segna un prospect come ibernato (inviato a Prospect Finder, che da qui
// in poi ne gestisce il ricontatto) o lo riattiva. Aggiornamento mirato:
// non passa da upsertProspect per non toccare stage, client_id o gli
// altri campi — quando riattivi il club deve ritrovarsi com'era.
export async function setProspectHibernated(prospectId, hibernated) {
  const { error } = await supabase
    .from('prospects')
    .update({ hibernated_at: hibernated ? new Date().toISOString() : null })
    .eq('id', prospectId)
  if (error) { console.error('setProspectHibernated:', error); return false }
  return true
}

export async function deleteProspect(prospectId) {
  // Scollega eventuali prospect segnalati da questo (FK referred_by)
  await supabase.from('prospects').update({ referred_by: null }).eq('referred_by', prospectId)
  await supabase.from('prospect_activities').delete().eq('prospect_id', prospectId)
  const { error } = await supabase.from('prospects').delete().eq('id', prospectId)
  if (error) { console.error('deleteProspect:', error); return false }
  return true
}

// Campi del registro attività. Direzione ed esito restano vuoti quando
// non servono (note, attività da fare, attività registrate prima del
// registro CRM); lo stato vale 'fatta' se non indicato.
function activityRow(activity) {
  return {
    type:         activity.type || 'note',
    content:      activity.content  || null,
    reward_type:  activity.reward_type  || null,
    reward_value: activity.reward_value ? parseFloat(activity.reward_value) : null,
    direction:    activity.direction || null,
    outcome:      activity.outcome || null,
    ...(activity.status ? { status: activity.status } : {}),
    ...(activity.completed_at !== undefined ? { completed_at: activity.completed_at } : {}),
    ...(activity.logged_at ? { logged_at: activity.logged_at } : {}),
    ...(activity.created_at ? { created_at: activity.created_at } : {}),
  }
}

export async function addProspectActivity(prospectId, activity) {
  const { data, error } = await supabase.from('prospect_activities').insert({
    prospect_id: prospectId,
    ...activityRow(activity),
  }).select().single()
  if (error) { console.error('addProspectActivity:', error); return null }
  return data
}

export async function updateProspectActivity(activityId, activity) {
  const { error } = await supabase.from('prospect_activities').update(activityRow(activity)).eq('id', activityId)
  if (error) { console.error('updateProspectActivity:', error); return false }
  return true
}

// Aggiornamento mirato di pochi campi (stato, id del task Todoist) senza
// riscrivere il resto dell'attività.
export async function patchProspectActivity(activityId, patch) {
  const { error } = await supabase.from('prospect_activities').update(patch).eq('id', activityId)
  if (error) { console.error('patchProspectActivity:', error); return false }
  return true
}

// La prossima azione del prospect è la scadenza più vicina tra le sue
// attività da fare; vuota se non ce ne sono.
export async function refreshNextActionDate(prospectId) {
  const { data, error } = await supabase.from('prospect_activities')
    .select('created_at').eq('prospect_id', prospectId).eq('status', 'da_fare')
    .order('created_at', { ascending: true }).limit(1)
  if (error) { console.error('refreshNextActionDate:', error); return false }
  const next = data && data[0] ? data[0].created_at.slice(0, 10) : null
  const { error: upErr } = await supabase.from('prospects').update({ next_action_date: next }).eq('id', prospectId)
  if (upErr) { console.error('refreshNextActionDate update:', upErr); return false }
  return true
}

export async function deleteProspectActivity(activityId) {
  const { error } = await supabase.from('prospect_activities').delete().eq('id', activityId)
  if (error) { console.error('deleteProspectActivity:', error); return false }
  return true
}

// ─── RICHIESTE DAL SITO ──────────────────────────────────────────
// Le scrive l'endpoint api/contact.js del sito (doubleu-redesign) nella
// tabella contact_requests. Qui si leggono e si smistano: diventano un
// prospect oppure si archiviano. Non si cancellano mai: l'archivio resta
// la misura di quanto rende il canale web.

export async function fetchContactRequests() {
  const { data, error } = await supabase
    .from('contact_requests')
    .select('id, created_at, name, email, club, request_type, message, lang, status, source, prospect_id, handled_at')
    .order('created_at', { ascending: false })
  if (error) { console.error('fetchContactRequests:', error); return [] }
  return data || []
}

export async function setContactRequestStatus(id, status, prospectId = null) {
  const fields = status === 'nuova'
    ? { status, prospect_id: null, handled_at: null }
    : { status, prospect_id: prospectId, handled_at: new Date().toISOString() }
  const { error } = await supabase.from('contact_requests').update(fields).eq('id', id)
  if (error) { console.error('setContactRequestStatus:', error); return false }
  return true
}

// ─── CAMPIONATURE ────────────────────────────────────────────────

const SHIPMENT_FIELDS = [
  'client_id', 'prospect_id', 'recipient_name', 'contact_name', 'shipped_date', 'delivery_date',
  'purpose', 'return_required', 'return_due_date', 'returned_date',
  'carrier', 'tracking', 'shipping_cost', 'follow_up_date', 'notes', 'omaggio',
]

export async function fetchSampleShipments() {
  const { data, error } = await supabase
    .from('sample_shipments')
    .select('*, sample_items(*)')
    .order('shipped_date', { ascending: false })
  if (error) { console.error('fetchSampleShipments:', error); return [] }
  return assembleShipments(data || [])
}

function shipmentRow(shipment) {
  const row = {}
  SHIPMENT_FIELDS.forEach(k => { if (shipment[k] !== undefined) row[k] = shipment[k] || null })
  row.return_required = !!shipment.return_required
  row.omaggio         = !!shipment.omaggio
  row.shipping_cost   = parseFloat(shipment.shipping_cost) || 0
  row.purpose         = shipment.purpose || 'valutazione'
  return row
}

async function replaceSampleItems(shipmentId, items) {
  await supabase.from('sample_items').delete().eq('shipment_id', shipmentId)
  const rows = (items || [])
    .filter(it => (it.sp || '').trim() || (it.description || '').trim())
    .map((it, i) => ({
      shipment_id:      shipmentId,
      sp:               it.sp || null,
      description:      it.description || null,
      category:         it.category || null,
      color:            it.color || null,
      size:             it.size || null,
      quantity:         parseInt(it.quantity) || 1,
      unit_cost:        parseFloat(it.unit_cost) || 0,
      unit_price:       parseFloat(it.unit_price) || 0,
      returned:         !!it.returned,
      position:         i,
      outcome:          it.outcome || 'in_attesa',
      outcome_date:     it.outcome_date || null,
      outcome_note:     it.outcome_note || null,
      outcome_order_id: it.outcome_order_id || null,
      revision_requested: !!it.revision_requested,
    }))
  if (rows.length === 0) return true
  const { error } = await supabase.from('sample_items').insert(rows)
  if (error) { console.error('replaceSampleItems:', error); return false }
  return true
}

export async function upsertSampleShipment(shipment) {
  const row = shipmentRow(shipment)
  if (shipment.id) {
    const { error } = await supabase.from('sample_shipments').update(row).eq('id', shipment.id)
    if (error) { console.error('upsertSampleShipment update:', error); return null }
    await replaceSampleItems(shipment.id, alignReturned(shipment).items)
    return { id: shipment.id, ...row }
  }
  const { data, error } = await supabase.from('sample_shipments').insert(row).select().single()
  if (error) { console.error('upsertSampleShipment insert:', error); return null }
  await replaceSampleItems(data.id, alignReturned(shipment).items)
  return data
}

export async function deleteSampleShipment(shipmentId) {
  await supabase.from('sample_items').delete().eq('shipment_id', shipmentId)
  const { error } = await supabase.from('sample_shipments').delete().eq('id', shipmentId)
  if (error) { console.error('deleteSampleShipment:', error); return false }
  return true
}

// Aggiorna l'esito della singola riga articolo, senza toccare le
// altre righe dello stesso invio: articoli diversi possono avere
// feedback diversi.
export async function updateSampleItemOutcome(itemId, outcome, extraFields = {}) {
  const { error } = await supabase.from('sample_items')
    .update({ outcome, outcome_date: todayISO(), ...extraFields })
    .eq('id', itemId)
  if (error) { console.error('updateSampleItemOutcome:', error); return false }
  return true
}

// Rientro completo: tutte le righe + data reso sull'invio
export async function markSampleReturned(shipmentId, returnedDate) {
  const { error: e1 } = await supabase.from('sample_items').update({ returned: true }).eq('shipment_id', shipmentId)
  if (e1) { console.error('markSampleReturned items:', e1); return false }
  const { error: e2 } = await supabase.from('sample_shipments')
    .update({ returned_date: returnedDate || todayISO() })
    .eq('id', shipmentId)
  if (e2) { console.error('markSampleReturned shipment:', e2); return false }
  return true
}

// Numero del nuovo ordine/preventivo. save_order_atomic aggiorna un ordine
// con lo stesso numero, quindi un numero sbagliato SOVRASCRIVE un ordine
// esistente: se la lettura fallisce non si inventa niente (prima si
// ripiegava su DU-anno-1601, che esiste già), e il numero scelto si
// verifica libero prima di usarlo.
export async function generateOrderId(orderDate) {
  const year = orderDate ? parseInt(orderDate.split('-')[0]) : new Date().getFullYear()
  const BASE = 1600
  const { data, error } = await supabase.from('orders').select('id')
    .like('id', `DU-${year}-%`).order('id', { ascending: false }).limit(1)
  if (error || !data) throw new Error('numero preventivo non disponibile, controlla la connessione e riprova')
  const lastNum = data.length ? (parseInt(data[0].id.split('-')[2]) || BASE) : BASE
  let n = lastNum < BASE ? BASE + 1 : lastNum + 1
  for (let i = 0; i < 20; i++, n++) {
    const id = `DU-${year}-${n}`
    const { data: ex, error: e2 } = await supabase.from('orders').select('id').eq('id', id).limit(1)
    if (e2) throw new Error('numero preventivo non disponibile, controlla la connessione e riprova')
    if (!ex || !ex.length) return id
  }
  throw new Error('numero preventivo non disponibile, riprova')
}

// ── Criticità cliente ─────────────────────────────────────────────────
// Note interne: non escono mai nei PDF né nel modulo pubblico del club.
const ISSUE_FIELDS = ['client_id', 'order_id', 'tag', 'severity', 'occurred_on', 'note', 'resolved', 'resolved_on', 'sp', 'category', 'model_label', 'solution']

export async function fetchClientIssues(clientId) {
  if (!clientId) return []
  const { data, error } = await supabase.from('client_issues').select('*').eq('client_id', clientId)
    .order('resolved').order('occurred_on', { ascending: false })
  if (error) { console.error('fetchClientIssues:', error); return [] }
  return data || []
}

// Tutte, per il pallino nella lista Clienti (la tabella resta piccola).
export async function fetchAllClientIssues() {
  const { data, error } = await supabase.from('client_issues').select('id, client_id, tag, severity, resolved')
  if (error) { console.error('fetchAllClientIssues:', error); return [] }
  return data || []
}

export async function saveClientIssue(issue) {
  const row = Object.fromEntries(ISSUE_FIELDS.map(k => [k, issue[k] === '' ? null : issue[k]]))
  const q = issue.id
    ? supabase.from('client_issues').update(row).eq('id', issue.id)
    : supabase.from('client_issues').insert(row)
  const { data, error } = await q.select().single()
  if (error) { console.error('saveClientIssue:', error); return null }
  return data
}

export async function deleteClientIssue(id) {
  const { error } = await supabase.from('client_issues').delete().eq('id', id)
  if (error) { console.error('deleteClientIssue:', error); return false }
  return true
}
