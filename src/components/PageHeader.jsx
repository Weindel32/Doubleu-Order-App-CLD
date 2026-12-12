import { s } from '../tokens.js'

// Testata condivisa delle pagine desktop: etichetta maiuscola piccola
// sopra, titolo Cormorant 48px sotto, azioni a destra. `below` ospita
// ciò che stava già sotto il titolo (es. lo stato di salvataggio).
export default function PageHeader({ label, title, actions, below }) {
  return (
    <header style={s.pageHeader}>
      <div style={{ minWidth: 0 }}>
        {label && <div style={s.pageLabel}>{label}</div>}
        <h1 style={s.h1}>{title}</h1>
        {below}
      </div>
      {actions && <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>{actions}</div>}
    </header>
  )
}
