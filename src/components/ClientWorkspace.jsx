// "Attivo sul cliente": schede della Production Sheet, progetti del Kit
// Builder e schede della Design Sheet collegati al cliente, con il link per
// aprirli nella loro app.
// In corso in evidenza, storico richiudibile sotto. Sola lettura.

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
  const [open, setOpen] = useState(false)
  const kids = item.children || []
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
      {(item.detail || kids.length > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 5 }}>
          {item.detail && <span style={{ fontSize: 11, color: MUTED }}>{item.detail}</span>}
          {kids.length > 0 && (
            <button onClick={() => setOpen(o => !o)}
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 11, color: GOLD, letterSpacing: 1, fontFamily: 'inherit' }}>
              {open ? 'Nascondi schede ▴' : 'Mostra schede ▾'}
            </button>
          )}
        </div>
      )}
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
          {kids.map(k => (
            <div key={k.key} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, padding: '4px 0', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <span style={{ color: CREAM }}>{k.title}</span>
              {k.detail && <span style={{ color: MUTED, fontSize: 11 }}>{k.detail}</span>}
              <span style={{ fontSize: 10, letterSpacing: 1, color: k.status === 'Esecutiva' ? GREEN_TEXT : MUTED }}>{k.status}</span>
              <span style={{ marginLeft: 'auto' }}><OpenLink href={k.url} small/></span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function ClientWorkspace({ clientId, prospectIds = [], orders = [] }) {
  const [state, setState] = useState({ loading: true, error: null, raw: null })
  const [historyOpen, setHistoryOpen] = useState(false)
  const orderIds = orders.map(o => o.id).filter(Boolean)
  const reqKey = [clientId, prospectIds.join(','), orderIds.join(',')].join('|')

  useEffect(() => {
    if (!clientId) return
    let alive = true
    setState({ loading: true, error: null, raw: null })
    setHistoryOpen(false)
    fetchClientWorkspace({ clientId, prospectIds, orderIds })
      .then(raw => { if (alive) setState({ loading: false, error: null, raw }) })
      .catch(e => { if (alive) setState({ loading: false, error: e.message, raw: null }) })
    return () => { alive = false }
    // reqKey riassume clientId, prospect e ordini: rilegge solo se cambiano.
  }, [reqKey])

  const { active, history } = state.raw ? buildWorkspace(state.raw, orders) : { active: [], history: [] }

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
          {active.length === 0
            ? <div style={{ fontSize: 12, color: MUTED }}>Niente in corso nelle altre app.</div>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{active.map(i => <Item key={i.key} item={i}/>)}</div>}

          {history.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <button onClick={() => setHistoryOpen(o => !o)}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 11, color: GOLD, letterSpacing: 1, fontFamily: 'inherit' }}>
                Storico ({history.length}) {historyOpen ? '▴' : '▾'}
              </button>
              {historyOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10, opacity: 0.8 }}>
                  {history.map(i => <Item key={i.key} item={i}/>)}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
