// "Attivo sul cliente": una riga per app (Production Sheet, Kit Builder,
// Design Sheet) con cosa c'e' in corso per il cliente, l'ordine a cui e'
// collegato e il link per aprirlo. Le app con niente in corso, ma con
// qualcosa di chiuso, restano sotto e attenuate. Sola lettura.

import { useEffect, useState } from 'react'
import { BRASS, MUTED, CREAM, FAINT, LINE, LINE_SOFT, CHIP_BORDER, STEEL, SUCCESS, SANS, NUMS } from '../tokens.js'
import { APP_URLS, buildWorkspace } from '../lib/workspace.js'
import { fetchClientWorkspace } from '../lib/workspaceApi.js'
import { isPhoneViewport } from '../lib/viewport.js'

const APP_LABEL = { production: 'Production Sheet', kit: 'Kit Builder', design: 'Design Sheet' }
const APP_COLOR = { production: STEEL, kit: BRASS, design: SUCCESS }

const fmtDay = (d) => {
  const t = Date.parse(d || '')
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}

function OpenLink({ href, children = 'Apri ↗', small }) {
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
      style={{ fontSize: small ? 12.5 : 13, color: small ? MUTED : BRASS, textDecoration: 'none', whiteSpace: 'nowrap', fontFamily: SANS,
        // Sul telefono il tocco arriva a 44px senza cambiare l'impaginazione.
        ...(isPhoneViewport() ? { display: 'inline-block', padding: '13px 0', margin: '-13px 0' } : {}) }}>
      {children}
    </a>
  )
}

// Riga a griglia come la lista "Da fare": app con pallino · titolo e
// dettaglio · data e link.
function Item({ item }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center', padding: '14px 4px', borderBottom: `1px solid ${LINE_SOFT}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, letterSpacing: '0.06em', color: MUTED, textTransform: 'uppercase', minWidth: 0, flex: '0 0 150px' }}>
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: APP_COLOR[item.app], flexShrink: 0 }}/>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{APP_LABEL[item.app]}</span>
      </div>
      <div style={{ minWidth: 0, flex: '1 1 200px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 15, color: CREAM, fontWeight: 500 }}>{item.title}</span>
          {item.status && <span style={{ display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 9px', borderRadius: 11, fontSize: 12, color: MUTED, border: `1px solid ${CHIP_BORDER}`, whiteSpace: 'nowrap' }}>{item.status}</span>}
        </div>
        {item.detail && <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3 }}>{item.detail}</div>}
      </div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'flex-end', marginLeft: 'auto' }}>
        {item.date && <span style={{ fontSize: 12.5, color: FAINT, fontVariantNumeric: NUMS }}>{fmtDay(item.date)}</span>}
        <OpenLink href={item.url}/>
      </div>
    </div>
  )
}

export default function ClientWorkspace({ clientId, prospectIds = [], orders = [] }) {
  const [state, setState] = useState({ loading: true, error: null, raw: null })
  const orderIds = orders.map(o => o.id).filter(Boolean)
  const reqKey = [clientId, prospectIds.join(','), orderIds.join(',')].join('|')

  useEffect(() => {
    if (!clientId) return
    let alive = true
    setState({ loading: true, error: null, raw: null })
    fetchClientWorkspace({ clientId, prospectIds, orderIds })
      .then(raw => { if (alive) setState({ loading: false, error: null, raw }) })
      .catch(e => { if (alive) setState({ loading: false, error: e.message, raw: null }) })
    return () => { alive = false }
    // reqKey riassume clientId, prospect e ordini: rilegge solo se cambiano.
  }, [reqKey])

  const rows = state.raw ? buildWorkspace(state.raw, orders) : []

  const msg = { fontSize: 13, color: FAINT }
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT, textTransform: 'uppercase' }}>Attivo sul cliente</div>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <OpenLink href={APP_URLS.production} small>Production Sheet ↗</OpenLink>
          <OpenLink href={APP_URLS.kit} small>Kit Builder ↗</OpenLink>
          <OpenLink href={APP_URLS.design} small>Design Sheet ↗</OpenLink>
        </span>
      </div>

      {state.loading && <div style={msg}>Lettura da Production Sheet, Kit Builder e Design Sheet…</div>}
      {state.error && <div style={msg}>Non disponibile: {state.error}</div>}

      {state.raw && (
        <>
          {state.raw.errors?.length > 0 && (
            <div style={{ ...msg, marginBottom: 8 }}>Non disponibile: {state.raw.errors.join(' · ')}</div>
          )}
          {rows.length === 0
            ? <div style={msg}>Niente nelle altre app per questo cliente.</div>
            : <div style={{ borderTop: `1px solid ${LINE}` }}>
                {rows.map(r => <div key={r.app} style={{ opacity: r.active ? 1 : 0.6 }}><Item item={r}/></div>)}
              </div>}
        </>
      )}
    </div>
  )
}
