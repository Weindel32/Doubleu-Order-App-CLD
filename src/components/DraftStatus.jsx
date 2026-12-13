import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, RAISED, LINE_STRONG, FAINT } from '../tokens.js'
import { btnStyle } from '../tokens.js'

function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
}

// Banner proposto quando all'apertura del modulo esiste una bozza non
// salvata sul database (autosalvata in locale durante una compilazione
// precedente, interrotta senza arrivare al salvataggio).
export function DraftBanner({ pendingDraft, onAccept, onDiscard }) {
  if (!pendingDraft) return null
  const club = pendingDraft.data?.club
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
      padding: '14px 20px', marginBottom: 20, borderRadius: 12,
      background: RAISED, border: `1px solid ${LINE_STRONG}`,
    }}>
      <div style={{ fontSize: 13, color: CREAM }}>
        Trovata una bozza non salvata{club ? ` — ${club}` : ''}, delle {fmtTime(pendingDraft.savedAt)}.
      </div>
      <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
        <button style={{ ...btnStyle(false), minHeight: 34 }} onClick={onDiscard}>Scarta</button>
        <button style={{ ...btnStyle(true), minHeight: 34 }} onClick={onAccept}>Riprendi bozza</button>
      </div>
    </div>
  )
}

// Indicatore "Salvato / Modifiche da salvare" — feedback immediato sullo
// stato del modulo, senza dover controllare se il salvataggio è andato a buon fine.
export function SaveStatusBadge({ isDirty, saving = false, savedAt = null }) {
  const ora = savedAt ? savedAt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : null
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5,
      color: isDirty || saving ? CREAM : FAINT,
    }}>
      <span style={{ color: saving ? GOLD : isDirty ? GOLD : GREEN }}>●</span>
      {saving ? 'Salvataggio…' : isDirty ? 'Modifiche da salvare' : ora ? `Salvato alle ${ora}` : 'Salvato'}
    </div>
  )
}
