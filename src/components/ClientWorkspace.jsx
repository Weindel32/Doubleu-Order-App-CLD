// "Attivo sul cliente": una riga per app (Production Sheet, Kit Builder,
// Design Sheet) con cosa c'e' in corso per il cliente, l'ordine a cui e'
// collegato e il link per aprirlo. Le app con niente in corso, ma con
// qualcosa di chiuso, restano sotto e attenuate. Sola lettura.

import { useEffect, useState } from 'react'
import { GOLD, MUTED, CREAM, BORDER, GREEN_TEXT, s } from '../tokens.js'
import { APP_URLS, buildWorkspace } from '../lib/workspace.js'
import { fetchClientWorkspace } from '../lib/workspaceApi.js'

const APP_LABEL = { production: 'Production Sheet', kit: 'Kit Builder', design: 'Design Sheet' }
const APP_COLOR = { production: '#8fbcf0', kit: GOLD, design: GREEN_TEXT }

const fmtDay = (d) => {
  const t = Date.parse(d || '')
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}

function OpenLink({ href, children = 'Apri ↗', small }) {
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
      style={{ fontSize: small ? 10 : 11, letterSpacing: 1, color: GOLD, textDecoration: 'none', whiteSpace: 'nowrap' }}>
      {children}
    </a>
  )
}

function Item({ item }) {
  return (
    <div style={{ padding: '10px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: 6, borderLeft: `3px solid ${APP_COLOR[item.app]}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 10, letterSpacing: 1.5, color: APP_COLOR[item.app], textTransform: 'uppercase' }}>{APP_LABEL[item.app]}</span>
        <span style={{ fontSize: 13, color: CREAM, fontWeight: 500 }}>{item.title}</span>
        {item.status && <span style={{ fontSize: 10, letterSpacing: 1, color: MUTED, border: `1px solid ${BORDER}`, borderRadius: 2, padding: '1px 7px' }}>{item.status}</span>}
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 12, alignItems: 'center' }}>
          {item.date && <span style={{ fontSize: 11, color: MUTED }}>{fmtDay(item.date)}</span>}
          <OpenLink href={item.url}/>
        </span>
      </div>
      {item.detail && <div style={{ fontSize: 11, color: MUTED, marginTop: 5 }}>{item.detail}</div>}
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

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ ...s.cardTitle, marginBottom: 0 }}>Attivo sul cliente</div>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 14 }}>
          <OpenLink href={APP_URLS.production} small>Production Sheet ↗</OpenLink>
          <OpenLink href={APP_URLS.kit} small>Kit Builder ↗</OpenLink>
          <OpenLink href={APP_URLS.design} small>Design Sheet ↗</OpenLink>
        </span>
      </div>

      {state.loading && <div style={{ fontSize: 12, color: MUTED }}>Lettura da Production Sheet, Kit Builder e Design Sheet…</div>}
      {state.error && <div style={{ fontSize: 12, color: MUTED }}>Non disponibile: {state.error}</div>}

      {state.raw && (
        <>
          {state.raw.errors?.length > 0 && (
            <div style={{ fontSize: 12, color: MUTED, marginBottom: 8 }}>Non disponibile: {state.raw.errors.join(' · ')}</div>
          )}
          {rows.length === 0
            ? <div style={{ fontSize: 12, color: MUTED }}>Niente nelle altre app per questo cliente.</div>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {rows.map(r => <div key={r.app} style={{ opacity: r.active ? 1 : 0.6 }}><Item item={r}/></div>)}
              </div>}
        </>
      )}
    </div>
  )
}
