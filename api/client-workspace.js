// "Attivo sul cliente": legge, in sola lettura, cosa esiste per un cliente
// nelle altre app DOUBLEU che vivono nel progetto Supabase "doubleu-kit":
//   - Production Sheet: schede (Scheda) del cliente (Cliente.orderAppId)
//     o dei suoi ordini (Scheda.ordineOrderAppId);
//   - Kit Builder: progetti (projects, data.clientRef.id, con l'ordine
//     collegato in data.oaQuote.id) e analisi
//     d'ordine (order_analyses, club_key "c:<id>" / "p:<id>").
// La chiave di servizio di quel progetto resta qui, lato server (la stessa
// di hibernate-prospect.js). Nessuna scrittura.

import { requireUser } from './_auth.js'

const KIT_URL = 'https://bliljqmgzzxshvhyzzos.supabase.co'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ORDER = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/
const MAX = 50

const list = (v, re) => [...new Set(String(v || '').split(',').map(x => x.trim()).filter(x => re.test(x)))].slice(0, MAX)
// Valori tra virgolette nei filtri in() di PostgREST: gli id sono gia'
// validati, le virgolette evitano sorprese con i trattini.
const inList = (vals) => `(${vals.map(v => `"${v}"`).join(',')})`

async function rest(path, headers) {
  const res = await fetch(`${KIT_URL}/rest/v1/${path}`, { headers, signal: AbortSignal.timeout(10000) })
  if (!res.ok) throw new Error(`${path.split('?')[0]}: ${res.status}`)
  return res.json()
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito' })
  const user = await requireUser(req, res)
  if (!user) return

  const key = process.env.PROSPECT_FINDER_SERVICE_KEY
  if (!key) {
    console.error('client-workspace: PROSPECT_FINDER_SERVICE_KEY mancante')
    return res.status(500).json({ error: 'Configurazione mancante lato server' })
  }

  const clientId = String(req.query.client || '').trim()
  if (!UUID.test(clientId)) return res.status(400).json({ error: 'Cliente non valido' })
  const prospectIds = list(req.query.prospects, UUID)
  const orderIds = list(req.query.orders, ORDER)
  const headers = { apikey: key, Authorization: `Bearer ${key}` }

  try {
    const refIds = [clientId, ...prospectIds]
    const clubKeys = [`c:${clientId}`, ...prospectIds.map(id => `p:${id}`)]
    const [psClients, kits, analyses] = await Promise.all([
      rest(`Cliente?select=id&orderAppId=in.${inList(refIds)}`, headers),
      rest(`projects?select=id,name,created_at,status:data->>stato,projectName:data->>projectName,qty:data->>qtyEst,orderCode:data->oaQuote->>id`
        + `&data->clientRef->>id=in.${inList(refIds)}&order=created_at.desc&limit=200`, headers),
      rest(`order_analyses?select=id,name,updated_at&club_key=in.${inList(clubKeys)}&order=updated_at.desc&limit=100`, headers),
    ])

    const psIds = psClients.map(c => c.id).filter(Boolean)
    const filters = []
    if (psIds.length) filters.push(`clienteId.in.${inList(psIds)}`)
    if (orderIds.length) filters.push(`ordineOrderAppId.in.${inList(orderIds)}`)
    const schede = filters.length
      ? await rest(`Scheda?select=id,codice,nomeArticolo,stato,tipo,ordineOrderAppId,updatedAt`
          + `&or=(${filters.join(',')})&order=updatedAt.desc&limit=300`, headers)
      : []

    return res.status(200).json({
      production: schede.map(s => ({
        id: s.id, code: s.codice, article: s.nomeArticolo, status: s.stato,
        type: s.tipo, order: s.ordineOrderAppId || null, updatedAt: s.updatedAt,
      })),
      kits: kits.map(k => ({
        id: k.id, name: k.name, projectName: k.projectName, status: k.status,
        qty: k.qty, order: k.orderCode || null, createdAt: k.created_at,
      })),
      analyses: analyses.map(a => ({ id: a.id, name: a.name, updatedAt: a.updated_at })),
    })
  } catch (e) {
    console.error('client-workspace:', e.message)
    return res.status(502).json({ error: 'Production Sheet / Kit Builder non raggiungibili' })
  }
}
