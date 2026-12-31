// Margine degli ordini dal consuntivo del Production Sheet, per il report
// annuale. Sola lettura: i numeri li calcola il Production Sheet
// (/api/margini), qui si passano soltanto, con la sessione dell'utente che
// sta usando l'Order App. Nessuna chiave in piu'.

import { requireUser } from './_auth.js'

const PS_URL = 'https://doubleu-production-sheet.vercel.app'
const ORDER = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/
const MAX = 300

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito' })
  const user = await requireUser(req, res)
  if (!user) return

  const orders = [...new Set(String(req.query.orders || '').split(',').map(x => x.trim()).filter(x => ORDER.test(x)))].slice(0, MAX)
  if (!orders.length) return res.status(200).json({ orders: [] })

  try {
    const r = await fetch(`${PS_URL}/api/margini?ordini=${encodeURIComponent(orders.join(','))}`, {
      headers: { Authorization: req.headers.authorization }, signal: AbortSignal.timeout(25000),
    })
    if (!r.ok) throw new Error(`margini: ${r.status}`)
    const { ordini } = await r.json()
    if (!Array.isArray(ordini)) throw new Error('margini: risposta inattesa')
    return res.status(200).json({
      orders: ordini.map(o => ({
        id: o.id, revenue: o.ricavo, cost: o.costo, development: o.sviluppo || 0, closed: !!o.chiuso,
        emptyPhases: (o.fasiSenzaSpese || []).map(f => ({ name: f.fase, planned: f.previsto })),
      })),
    })
  } catch (e) {
    console.error('order-margins:', e.message)
    return res.status(502).json({ error: 'Production Sheet non raggiungibile' })
  }
}
