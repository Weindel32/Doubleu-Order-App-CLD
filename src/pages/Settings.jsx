// Impostazioni: la guida dell'app (src/data/guide.js), versione e Aggiorna,
// collegamenti alle altre app DOUBLEU e account. Una sola pagina per
// computer e telefono: su telefono (`phone`) la colonna laterale va sotto e
// la testata la mette MobileApp.

import { useMemo, useState } from 'react'
import { CREAM, MUTED, FAINT, LINE, LINE_SOFT, SURFACE, ALERT, SERIF, SANS, NUMS } from '../tokens.js'
import { s, btnStyle } from '../tokens.js'
import PageHeader from '../components/PageHeader.jsx'
import NavIcon from '../components/NavIcon.jsx'
import { reloadApp, RefreshIcon } from '../components/ReloadApp.jsx'
import { APP_URLS } from '../lib/workspace.js'
import { GUIDE, itemText } from '../data/guide.js'

const OTHER_APPS = [
  { label: 'Kit Builder', url: APP_URLS.kit },
  { label: 'Production Sheet', url: APP_URLS.production },
  { label: 'Design Sheet', url: APP_URLS.design },
]

const cardTitle = { fontSize: 12, letterSpacing: '0.1em', color: FAINT }
const card = { background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: '22px 24px' }

// Paragrafi di una risposta: "- " apre una voce di elenco.
function Answer({ paras, phone }) {
  const blocks = []
  paras.forEach(p => {
    if (p.startsWith('- ')) {
      const last = blocks[blocks.length - 1]
      if (last?.list) last.list.push(p.slice(2)); else blocks.push({ list: [p.slice(2)] })
    } else blocks.push({ text: p })
  })
  const font = { fontSize: phone ? 15 : 14, color: MUTED, lineHeight: 1.6 }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 0 16px' }}>
      {blocks.map((b, i) => b.list
        ? <ul key={i} style={{ ...font, margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {b.list.map((li, j) => <li key={j}>{li}</li>)}
          </ul>
        : <p key={i} style={{ ...font, margin: 0 }}>{b.text}</p>)}
    </div>
  )
}

function Item({ item, open, onToggle, phone, last }) {
  return (
    <div style={{ borderBottom: last ? 0 : `1px solid ${LINE_SOFT}` }}>
      <button type="button" onClick={onToggle} aria-expanded={open}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%', minHeight: phone ? 52 : 46,
          padding: '10px 0', background: 'transparent', border: 0, color: CREAM, fontFamily: SANS, fontSize: phone ? 16 : 14.5, textAlign: 'left', cursor: 'pointer' }}>
        <span>{item.q}</span>
        <span aria-hidden="true" style={{ color: FAINT, fontSize: 18, flexShrink: 0, transform: open ? 'rotate(45deg)' : 'none', transition: 'transform 0.15s' }}>+</span>
      </button>
      {open && <Answer paras={item.a} phone={phone}/>}
    </div>
  )
}

function Guide({ phone }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState({})
  const q = query.trim().toLowerCase()
  // Con la ricerca: solo le voci che contengono tutte le parole, aperte.
  const chapters = useMemo(() => {
    if (!q) return GUIDE
    const words = q.split(/\s+/)
    return GUIDE.map(ch => ({ ...ch, items: ch.items.filter(it => words.every(w => itemText(ch, it).includes(w))) }))
      .filter(ch => ch.items.length)
  }, [q])
  const found = chapters.reduce((n, ch) => n + ch.items.length, 0)
  const toggle = (key) => setOpen(o => ({ ...o, [key]: !o[key] }))
  const goTo = (id) => document.getElementById(`guida-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <section>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ margin: 0, fontFamily: SERIF, fontWeight: 500, fontSize: phone ? 24 : 30, color: CREAM }}>Guida dell'app</h2>
        <span style={{ fontSize: 12.5, color: FAINT }}>{GUIDE.length} capitoli</span>
      </div>
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Cerca nella guida: es. modulo taglie, margine, rate"
        aria-label="Cerca nella guida" style={{ ...s.input, marginTop: 16, fontSize: phone ? 16 : 14 }}/>

      {!q && (
        <nav aria-label="Capitoli" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
          {GUIDE.map(ch => (
            <button key={ch.id} type="button" onClick={() => goTo(ch.id)}
              style={{ ...btnStyle(false), minHeight: phone ? 44 : 34, padding: '0 14px', fontSize: 13 }}>{ch.title}</button>
          ))}
        </nav>
      )}
      {q && <div style={{ fontSize: 13, color: MUTED, marginTop: 12 }}>
        {found ? `${found} ${found === 1 ? 'risposta' : 'risposte'} per «${query.trim()}»` : `Nessuna risposta per «${query.trim()}». Prova con un'altra parola.`}
      </div>}

      {chapters.map(ch => (
        <div key={ch.id} id={`guida-${ch.id}`} style={{ marginTop: 32, scrollMarginTop: 24 }}>
          <h3 style={{ margin: 0, paddingTop: 16, borderTop: `1px solid ${LINE}`, fontFamily: SERIF, fontWeight: 500, fontSize: phone ? 22 : 24, color: CREAM }}>{ch.title}</h3>
          <p style={{ margin: '6px 0 8px', fontSize: 13.5, color: FAINT, lineHeight: 1.5 }}>{ch.intro}</p>
          {ch.items.map((it, i) => {
            const key = `${ch.id}-${i}`
            return <Item key={key} item={it} phone={phone} last={i === ch.items.length - 1} open={!!q || !!open[key]} onToggle={() => toggle(key)}/>
          })}
        </div>
      ))}
    </section>
  )
}

function SideCards({ onChangePassword, onLogout, phone }) {
  const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 13.5, color: MUTED }
  const link = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: phone ? 48 : 40, color: CREAM, textDecoration: 'none', fontSize: 14, borderBottom: `1px solid ${LINE_SOFT}` }
  const action = { ...btnStyle(false), justifyContent: 'flex-start', width: '100%', minHeight: phone ? 48 : 40 }
  return (<>
    <div style={card}>
      <div style={cardTitle}>APP</div>
      <div style={{ ...row, marginTop: 12 }}><span>Versione</span><span style={{ color: CREAM, fontVariantNumeric: NUMS }}>v{__APP_VERSION__}</span></div>
      <button type="button" onClick={reloadApp} style={{ ...action, marginTop: 14 }}><RefreshIcon size={15}/>Aggiorna</button>
    </div>
    <div style={card}>
      <div style={cardTitle}>ALTRE APP DOUBLEU</div>
      <div style={{ marginTop: 6 }}>
        {OTHER_APPS.map(a => (
          <a key={a.label} href={a.url} target="_blank" rel="noreferrer" style={link}>{a.label}<span aria-hidden="true" style={{ color: FAINT }}>↗</span></a>
        ))}
      </div>
    </div>
    <div style={card}>
      <div style={cardTitle}>ACCOUNT</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
        {onChangePassword && <button type="button" onClick={onChangePassword} style={action}><NavIcon name="key" size={16}/>Cambia password</button>}
        {onLogout && <button type="button" onClick={onLogout} style={{ ...action, color: ALERT }}><NavIcon name="logout" size={16}/>Esci</button>}
      </div>
    </div>
  </>)
}

export default function Settings({ onChangePassword, onLogout, phone = false }) {
  if (phone) {
    return (
      <div style={{ padding: '8px 16px calc(40px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Guide phone/>
        <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <SideCards phone onChangePassword={onChangePassword} onLogout={onLogout}/>
        </div>
      </div>
    )
  }
  return (
    <div>
      <PageHeader label="Guida, app e account" title="Impostazioni"/>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
        <div style={{ flex: '999 1 560px', minWidth: 0 }}><Guide/></div>
        <aside style={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20, position: 'sticky', top: 24 }}>
          <SideCards onChangePassword={onChangePassword} onLogout={onLogout}/>
        </aside>
      </div>
    </div>
  )
}
