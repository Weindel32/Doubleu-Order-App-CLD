// Nota sul ritardo di consegna: da chi dipende e perché. Non toglie
// l'ordine dagli avvisi: li accompagna, così un ritardo del cliente non si
// legge come un ritardo di produzione.
export const DELAY_CAUSES = [
  { value: 'cliente',    label: 'Cliente' },
  { value: 'produzione', label: 'Produzione' },
  { value: 'fornitore',  label: 'Fornitore' },
]

// { label, note, text } oppure null se sull'ordine non c'è nulla.
// label sta nel badge, text è la versione su una riga.
export function delayInfo(order) {
  const cause = DELAY_CAUSES.find(c => c.value === order?.delayCause)
  const note = String(order?.delayNote || '').trim()
  if (!cause && !note) return null
  return { cause: cause?.value || null, label: cause ? `Causa ${cause.label.toLowerCase()}` : 'Nota', note, text: [cause && `Causa: ${cause.label.toLowerCase()}`, note].filter(Boolean).join(' · ') }
}
