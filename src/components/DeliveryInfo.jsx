import { useState } from 'react'
import { CREAM, MUTED, FAINT, LINE_STRONG, BRASS, INK, SANS } from '../tokens.js'
import { setDeliveryInfo } from '../lib/dataService.js'
import { showAlert } from './ConfirmDialog.jsx'

// Corriere, tracking e colli di una spedizione registrata. Si leggono in una riga
// e si compilano / correggono quando le informazioni arrivano.
//
//   <DeliveryInfo orderId={…} delivery={d} onSaved={nuovoRegistro => …} />
//   <DeliveryFields value={{courier,tracking,packages}} onChange={…} />   (solo i campi)

export const COURIERS = ['BRT', 'GLS', 'SDA', 'Poste Italiane', 'DHL', 'UPS', 'FedEx / TNT', 'Nexive', 'Consegna a mano']

const inp = { width: '100%', boxSizing: 'border-box', padding: '7px 9px', fontSize: 12.5, fontFamily: SANS, color: CREAM, background: 'transparent', border: `1px solid ${LINE_STRONG}`, borderRadius: 6 }
const lab = { fontSize: 10.5, letterSpacing: 1, color: FAINT, marginBottom: 3 }

export function DeliveryFields({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.6fr 0.7fr', gap: 8 }}>
      <div>
        <div style={lab}>CORRIERE</div>
        <input style={inp} list="doubleu-couriers" value={value.courier || ''} onChange={set('courier')} placeholder="Es. BRT" />
        <datalist id="doubleu-couriers">{COURIERS.map(c => <option key={c} value={c} />)}</datalist>
      </div>
      <div>
        <div style={lab}>TRACKING</div>
        <input style={inp} value={value.tracking || ''} onChange={set('tracking')} placeholder="Numero spedizione" />
      </div>
      <div>
        <div style={lab}>COLLI</div>
        <input style={inp} type="number" min={1} inputMode="numeric" value={value.packages || ''} onChange={set('packages')} placeholder="—" />
      </div>
    </div>
  )
}

export const hasInfo = (d) => !!(d?.courier || d?.tracking || d?.packages)

// Riga di riepilogo: "BRT · 0123456789 · 3 colli"
export const infoLine = (d) => [d.courier, d.tracking, d.packages ? `${d.packages} coll${d.packages == 1 ? 'o' : 'i'}` : null].filter(Boolean).join(' · ')

export default function DeliveryInfo({ orderId, delivery, onSaved, disabled }) {
  const [edit, setEdit] = useState(false)
  const [val, setVal] = useState({})
  const [busy, setBusy] = useState(false)
  const open = () => { setVal({ courier: delivery.courier || '', tracking: delivery.tracking || '', packages: delivery.packages || '' }); setEdit(true) }

  const save = async () => {
    setBusy(true)
    const list = await setDeliveryInfo(orderId, delivery.id, val)
    setBusy(false)
    if (!list) { showAlert({ title: 'Dati non salvati', body: ['Riprova tra poco.'] }); return }
    onSaved?.(list)
    setEdit(false)
  }

  const link = { padding: 0, background: 'none', border: 0, fontFamily: SANS, fontSize: 12, cursor: 'pointer' }
  if (!edit) {
    const missing = [!delivery.courier && 'corriere', !delivery.tracking && 'tracking', !delivery.packages && 'colli'].filter(Boolean)
    return (
      <div style={{ fontSize: 12, color: MUTED, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
        {hasInfo(delivery) && <span style={{ color: CREAM, userSelect: 'all' }}>{infoLine(delivery)}</span>}
        {!disabled && (
          <button onClick={open} style={{ ...link, color: missing.length ? BRASS : MUTED }}>
            {missing.length ? `+ ${missing.join(', ')}` : 'modifica'}
          </button>
        )}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
      <DeliveryFields value={val} onChange={setVal} />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={() => setEdit(false)} disabled={busy} style={{ ...link, color: MUTED, padding: '5px 10px' }}>Annulla</button>
        <button onClick={save} disabled={busy} style={{ ...link, padding: '5px 12px', borderRadius: 6, background: BRASS, color: INK, fontWeight: 600 }}>{busy ? '…' : 'Salva'}</button>
      </div>
    </div>
  )
}
