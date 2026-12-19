import { useState } from 'react'
import { MUTED, CREAM, SUCCESS, ALERT, FAINT, NUMS, statusLabel } from '../tokens.js'
import { badgeStyle } from '../tokens.js'
import { BackButton, DetailHeader, Section, InfoRow, neutralChip, fieldStyle, fieldLabel, primaryBtn, ghostBtn, Segment, SearchField, ListMeta, emptyText, listStyle, rowStyle, nameStyle, metaStyle, Dot, SectionHead, Field } from './ui.jsx'
import { orderTotal, parseDate, isConfirmed } from '../utils/helpers.js'
import { ordersOfClient, normalizeName } from '../lib/clientStats.js'
import ClientWorkspace from '../components/ClientWorkspace.jsx'
import { useKitMargins } from '../lib/kitMarginApi.js'
import { marginLine } from '../lib/kitMargin.js'
import { MobileClientIssues } from '../components/ClientIssues.jsx'
import ClientInsights from '../components/ClientInsights.jsx'
import { isShippedOut } from '../lib/shipping.js'

function fmt(n) {
  return '€' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

// Badge tipo cliente: chip neutri come sul desktop. Il valore salvato
// (ANCHOR, ALLIED, SCOUT) non cambia, cambia solo l'etichetta.
const TIER_LABEL = { ANCHOR: 'Anchor', ALLIED: 'Allied', SCOUT: 'Scout' }

function getCategory(clientObj, orders) {
  if (clientObj.category_override) return clientObj.category_override
  const revenue = ordersOfClient(clientObj, orders)
    .filter(o => isShippedOut(o.status))
    .reduce((s, o) => s + orderTotal(o), 0)
  if (revenue >= 4000) return 'ANCHOR'
  if (revenue >= 1000) return 'ALLIED'
  return 'SCOUT'
}

function CategoryBadge({ category }) {
  return <span style={neutralChip}>{TIER_LABEL[category] || category}</span>
}

const inputStyle = fieldStyle

function NewClientForm({ onSave, onCancel }) {
  const [fields, setFields] = useState({ name: '', contact: '', phone: '', email: '', city: '', fiscal_code: '' })
  const [focused, setFocused] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setFields(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    if (!fields.name.trim()) { setError('Il nome è obbligatorio'); return }
    setSaving(true)
    const { name, ...rest } = fields
    const ok = await onSave(name.trim(), {
      contact: rest.contact.trim() || null,
      phone: rest.phone.trim() || null,
      email: rest.email.trim() || null,
      city: rest.city.trim() || null,
      fiscal_code: rest.fiscal_code.trim().toUpperCase() || null,
    })
    setSaving(false)
    if (ok !== false) onCancel()
  }

  const labelStyle = fieldLabel

  return (
    <div style={{ marginTop: 8, marginBottom: 20 }}>
      <SectionHead title="Nuovo cliente" style={{ marginBottom: 16 }}/>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Nome Club *</label>
        <input
          value={fields.name}
          onChange={e => { set('name', e.target.value); setError('') }}
          onFocus={() => setFocused('name')}
          onBlur={() => setFocused(null)}
          placeholder="es. TC Calisio"
          style={inputStyle(focused === 'name')}
          autoCapitalize="words"
        />
        {error ? <div style={{ fontSize: 13, color: ALERT, marginTop: 5 }}>{error}</div> : null}
      </div>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Referente</label>
        <input
          value={fields.contact}
          onChange={e => set('contact', e.target.value)}
          onFocus={() => setFocused('contact')}
          onBlur={() => setFocused(null)}
          placeholder="Nome cognome"
          style={inputStyle(focused === 'contact')}
          autoCapitalize="words"
        />
      </div>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Telefono</label>
        <input
          value={fields.phone}
          onChange={e => set('phone', e.target.value)}
          onFocus={() => setFocused('phone')}
          onBlur={() => setFocused(null)}
          placeholder="+39 000 000 0000"
          style={inputStyle(focused === 'phone')}
          type="tel"
          inputMode="tel"
        />
      </div>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Email</label>
        <input
          value={fields.email}
          onChange={e => set('email', e.target.value)}
          onFocus={() => setFocused('email')}
          onBlur={() => setFocused(null)}
          placeholder="email@club.it"
          style={inputStyle(focused === 'email')}
          type="email"
          inputMode="email"
          autoCapitalize="none"
        />
      </div>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Città</label>
        <input
          value={fields.city}
          onChange={e => set('city', e.target.value)}
          onFocus={() => setFocused('city')}
          onBlur={() => setFocused(null)}
          placeholder="Milano"
          style={inputStyle(focused === 'city')}
          autoCapitalize="words"
        />
      </div>

      <div style={{ marginBottom: 20 }}>
        <label style={labelStyle}>Codice Fiscale</label>
        <input
          value={fields.fiscal_code}
          onChange={e => set('fiscal_code', e.target.value.toUpperCase())}
          onFocus={() => setFocused('fiscal_code')}
          onBlur={() => setFocused(null)}
          placeholder="per ASD senza P.IVA"
          style={inputStyle(focused === 'fiscal_code')}
          autoCapitalize="characters"
        />
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button onClick={onCancel} style={{ ...ghostBtn, flex: 1 }}>Annulla</button>
        <button onClick={handleSave} disabled={saving} style={{ ...primaryBtn(saving), flex: 2 }}>{saving ? 'Salvataggio...' : 'Salva Cliente'}</button>
      </div>
    </div>
  )
}

function ClientDetail({ client, orders, prospects = [], onBack, onSelectOrder }) {
  const clientOrders = ordersOfClient(client, orders)
  const kitMargins = useKitMargins(clientOrders.map(o => o.id))
  const activeOrders = clientOrders.filter(o => o.status !== 'CONSEGNATO')
  const revenue = clientOrders
    .filter(o => isShippedOut(o.status))
    .reduce((s, o) => s + orderTotal(o), 0)
  const category = getCategory(client, orders)

  return (
    <div style={{ padding: '0 16px', paddingBottom: 'calc(40px + env(safe-area-inset-bottom))' }}>
      <BackButton label="Clienti" onClick={onBack}/>

      <DetailHeader
        title={client.name}
        chips={<CategoryBadge category={category} />}
        meta={[client.city, client.country && client.country !== 'Italia' ? client.country : null].filter(Boolean).join(', ')}
        figures={[
          { label: 'Ordini attivi', value: activeOrders.length },
          { label: 'Revenue', value: fmt(revenue) },
        ]}
      />

      {(client.phone || client.email || client.contact || client.city || client.vat_number || client.fiscal_code) && (
        <Section title="Contatti">
          <InfoRow label="Referente" value={client.contact} />
          <InfoRow label="Telefono" value={client.phone} href={client.phone ? `tel:${client.phone}` : undefined} />
          <InfoRow label="Email" value={client.email} href={client.email ? `mailto:${client.email}` : undefined} />
          {client.city && <InfoRow label="Città" value={`${client.city}${client.country && client.country !== 'Italia' ? `, ${client.country}` : ''}`} />}
          <InfoRow label="P.IVA" value={client.vat_number} />
          <InfoRow label="Cod. Fiscale" value={client.fiscal_code} />
        </Section>
      )}

      {client.id && (
        <MobileClientIssues Section={Section} clientId={client.id} clientName={client.name} orders={clientOrders}
          addStyle={{ ...ghostBtn, minHeight: 44 }}/>
      )}

      {clientOrders.some(isConfirmed) && (
        <Section title="Andamento">
          <div style={{ padding: '14px 0' }}>
            <ClientInsights orders={clientOrders} size="phone" label={{ fontSize: 13, color: FAINT }}/>
          </div>
        </Section>
      )}

      {client.id && (
        <div style={{ marginTop: 28 }}>
          <ClientWorkspace clientId={client.id}
            prospectIds={prospects.filter(p => p.client_id === client.id).map(p => p.id)}
            orders={clientOrders}/>
        </div>
      )}

      {clientOrders.length > 0 && (
        <section style={{ marginTop: 28 }}>
          <SectionHead title="Storico ordini" count={clientOrders.length}/>
          <div style={listStyle}>
            {clientOrders.map(o => (
              <button type="button" key={o.id} onClick={() => onSelectOrder(o)} style={rowStyle()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <span style={{ ...nameStyle, fontSize: 15, fontVariantNumeric: NUMS }}>{o.id}</span>
                  <span style={{ ...badgeStyle(o.status), flexShrink: 0 }}>{statusLabel(o.status)}</span>
                </div>
                <div style={metaStyle}>{o.date}{o.deliveryDate ? ` · Consegna: ${o.deliveryDate}` : ''}</div>
                {marginLine(kitMargins[o.id]) && <div style={metaStyle}>{marginLine(kitMargins[o.id])}</div>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

const SORT_LABELS = { total: 'Fatturato', name: 'Nome', last: 'Ultimo ordine', orders: 'N° ordini' }

export default function MobileClients({ clients, prospects = [], orders, onSelectOrder, onUpsertClient }) {
  const [selected, setSelected]   = useState(null)
  const [showForm, setShowForm]   = useState(false)
  const [search,   setSearch]     = useState('')
  const [tierFilter, setTierFilter] = useState('ALL')
  const [shopOnly, setShopOnly]   = useState(false)
  const [sortKey,  setSortKey]    = useState('total')
  const [sortDir,  setSortDir]    = useState('desc')

  // Anagrafica + i nomi degli ordini non collegati che non corrispondono a
  // nessun cliente. Gli ordini collegati (client_id) restano del loro
  // cliente anche se il nome scritto nell'ordine è diverso.
  const clientsMap = new Map(clients.map(c => [normalizeName(c.name), c]))
  orders.forEach(o => {
    const key = normalizeName(o.client)
    if (o.client && !o.clientId && !clientsMap.has(key)) {
      clientsMap.set(key, { name: o.client })
    }
  })
  const allClients = [...clientsMap.values()]

  const enriched = allClients.map(c => {
    const cOrders   = ordersOfClient(c, orders)
    const confirmed = cOrders.filter(isConfirmed)
    const revenue   = cOrders.filter(o => isShippedOut(o.status)).reduce((s, o) => s + orderTotal(o), 0)
    const active    = cOrders.filter(o => isConfirmed(o) && o.status !== 'CONSEGNATO').length
    const tier      = getCategory(c, orders)
    const lastTs    = confirmed.reduce((m, o) => { const d = parseDate(o.date); return d && d.getTime() > m ? d.getTime() : m }, 0)
    const lastOrder = confirmed.reduce((b, o) => { const d = parseDate(o.date); return d && d.getTime() === lastTs ? o.date : b }, null)
    return { ...c, revenue, active, tier, lastTs, lastOrder, ordersCount: confirmed.length }
  })

  const q = search.trim().toLowerCase()
  const filtered = enriched.filter(c => {
    if (tierFilter !== 'ALL' && c.tier !== tierFilter) return false
    if (shopOnly && !c.shop_attivo) return false
    if (q) {
      const hay = [c.name, c.city, c.country, c.email, c.vat_number, c.fiscal_code].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const sorted = [...filtered].sort((a, b) => {
    let cmp
    if      (sortKey === 'name')   cmp = (a.name || '').localeCompare(b.name || '', 'it')
    else if (sortKey === 'orders') cmp = a.ordersCount - b.ordersCount
    else if (sortKey === 'last')   cmp = a.lastTs - b.lastTs
    else                           cmp = a.revenue - b.revenue
    return sortDir === 'asc' ? cmp : -cmp
  })

  if (selected) {
    return (
      <ClientDetail
        client={selected}
        orders={orders}
        prospects={prospects}
        onBack={() => setSelected(null)}
        onSelectOrder={onSelectOrder}
      />
    )
  }

  return (
    <div style={{ padding: '0 16px 20px' }}>

      {/* Conteggio e nuovo cliente */}
      <ListMeta action={!showForm && <button onClick={() => setShowForm(true)} style={{ ...ghostBtn, minHeight: 44 }}>+ Nuovo</button>}>
        {sorted.length} {sorted.length === 1 ? 'cliente' : 'clienti'}{sorted.length !== enriched.length ? ` di ${enriched.length}` : ''}
      </ListMeta>

      {/* Form nuovo cliente */}
      {showForm && (
        <NewClientForm
          onSave={onUpsertClient}
          onCancel={() => setShowForm(false)}
        />
      )}

      {!showForm && (
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Cerca per nome, città, email…" label="Cerca clienti"/>

          {/* Tipo cliente + Shop */}
          <div style={{ marginTop: 12 }}>
            <Segment label="Filtra clienti"
              items={[
                ...['ALL', 'ANCHOR', 'ALLIED', 'SCOUT'].map(t => ({ key: t, label: t === 'ALL' ? 'Tutti' : TIER_LABEL[t], active: tierFilter === t })),
                { key: 'shop', label: 'Shop', dot: SUCCESS, active: shopOnly },
              ]}
              onChange={k => k === 'shop' ? setShopOnly(v => !v) : setTierFilter(k)}/>
          </div>

          {/* Ordinamento */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
            <label htmlFor="m-client-sort" style={{ fontSize: 13, color: MUTED, flexShrink: 0 }}>Ordina</label>
            <Field as="select" id="m-client-sort" value={sortKey} onChange={e => setSortKey(e.target.value)} style={{ flex: 1 }}>
              {Object.entries(SORT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Field>
            <button onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')} aria-label={sortDir === 'asc' ? 'Crescente' : 'Decrescente'}
              style={{ ...ghostBtn, width: 48, padding: 0, color: MUTED, flexShrink: 0 }}>
              {sortDir === 'asc' ? '▲' : '▼'}
            </button>
          </div>
        </>
      )}

      {/* Lista clienti */}
      {sorted.length === 0 ? (
        <div style={emptyText}>Nessun cliente trovato</div>
      ) : (
        <div style={{ ...listStyle, marginTop: 16 }}>
          {sorted.map(c => {
            const sub = [c.city, c.ordersCount > 0 ? `${c.ordersCount} ordin${c.ordersCount > 1 ? 'i' : 'e'}` : null].filter(Boolean).join(' · ')
            return (
              <button type="button" key={c.name} onClick={() => setSelected(c)} style={{ ...rowStyle(), display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  {/* Nome a tutta larghezza (fino a due righe); tipo, shop e citta' sotto */}
                  <div style={{ ...nameStyle, whiteSpace: 'normal', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflowWrap: 'anywhere' }}>{c.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5, minWidth: 0 }}>
                    <CategoryBadge category={c.tier}/>
                    {c.shop_attivo && <span title="Shop attivo" aria-label="Shop attivo" style={{ display: 'inline-flex', flexShrink: 0 }}><Dot color={SUCCESS}/></span>}
                    {sub && <span style={{ ...metaStyle, marginTop: 0 }}>{sub}</span>}
                  </div>
                  {c.active > 0 && (
                    <div style={{ ...metaStyle, color: MUTED, marginTop: 2 }}>
                      {c.active} attiv{c.active > 1 ? 'i' : 'o'}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 500, color: c.revenue > 0 ? CREAM : FAINT, fontVariantNumeric: NUMS }}>
                    {c.revenue > 0 ? fmt(c.revenue) : '—'}
                  </div>
                  <div style={{ fontSize: 13, color: FAINT, marginTop: 3, fontVariantNumeric: NUMS }}>
                    {c.lastOrder ? `Ult. ${c.lastOrder}` : 'Nessun ordine'}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
