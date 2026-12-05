// Lettura di "Attivo sul cliente": Production Sheet e Kit Builder da
// api/client-workspace.js (la chiave di quel database resta lato server),
// Design Sheet dalla tabella design_sheets di questo database. Le due
// letture sono indipendenti: se una non risponde, l'altra si vede lo stesso.

import { supabase, authHeader } from './supabase.js'

// Id da cercare nelle altre app: il cliente e i prospect da cui e' nato
// (kit, analisi e design possono essere stati fatti quando era prospect);
// codici dei suoi ordini (schede collegate all'ordine ma non al cliente).
async function fetchOtherApps({ clientId, prospectIds, orderIds }) {
  const qs = new URLSearchParams({ client: clientId })
  if (prospectIds.length) qs.set('prospects', prospectIds.join(','))
  if (orderIds.length) qs.set('orders', orderIds.join(','))
  const res = await fetch(`/api/client-workspace?${qs}`, { headers: await authHeader() })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Production Sheet / Kit Builder non raggiungibili')
  return data
}

async function fetchDesignSheets({ clientId, prospectIds }) {
  const or = [`client_id.eq.${clientId}`]
  if (prospectIds.length) or.push(`prospect_id.in.(${prospectIds.join(',')})`)
  const { data, error } = await supabase.from('design_sheets').select('*').or(or.join(',')).limit(200)
  if (error) throw new Error('Design Sheet non disponibile')
  return data || []
}

export async function fetchClientWorkspace({ clientId, prospectIds = [], orderIds = [] }) {
  const [other, design] = await Promise.allSettled([
    fetchOtherApps({ clientId, prospectIds, orderIds }),
    fetchDesignSheets({ clientId, prospectIds }),
  ])
  const errors = [other, design].filter(r => r.status === 'rejected').map(r => r.reason?.message || 'Errore')
  return {
    production: other.value?.production || [],
    kits: other.value?.kits || [],
    analyses: other.value?.analyses || [],
    design: design.value || [],
    errors,
  }
}
