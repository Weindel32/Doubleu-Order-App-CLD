// Margine degli ordini da Kit Builder: legge, in sola lettura, i kit
// (projects) collegati agli ordini richiesti (data.oaQuote.id) con il
// risultato che Kit Builder salva insieme al kit (data.risultato), e li
// somma per ordine (src/lib/kitMargin.js). Stessa chiave di servizio e stessa
// autorizzazione di client-workspace.js. Nessuna scrittura.

import { requireUser } from './_auth.js'
import { aggregateKitMargins } from '../src/lib/kitMargin.js'

const KIT_URL = 'https://bliljqmgzzxshvhyzzos.supabase.co'
const ORDER = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/
const MAX = 100

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito' })
  const user = await requireUser(req, res)
  if (!user) return

  const key = process.env.PROSPECT_FINDER_SERVICE_KEY
  if (!key) {
    console.error('kit-margins: PROSPECT_FINDER_SERVICE_KEY mancante')
    return res.status(500).json({ error: 'Configurazione mancante lato server' })
  }

  const orders = [...new Set(String(req.query.orders || '').split(',').map(x => x.trim()).filter(x => ORDER.test(x)))].slice(0, MAX)
  if (!orders.length) return res.status(200).json({ orders: {} })

  try {
    const url = `${KIT_URL}/rest/v1/projects?select=id,oa:data->oaQuote->>id,risultato:data->risultato`
      + `&data->oaQuote->>id=in.(${orders.map(o => `"${o}"`).join(',')})&limit=500`
    const r = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error(`projects: ${r.status}`)
    const rows = await r.json()
    return res.status(200).json({ orders: aggregateKitMargins(rows.map(r => ({ order: r.oa, risultato: r.risultato }))) })
  } catch (e) {
    console.error('kit-margins:', e.message)
    return res.status(502).json({ error: 'Kit Builder non raggiungibile' })
  }
}
