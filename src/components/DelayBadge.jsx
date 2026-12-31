import { chipStyle, ALERT, STEEL } from '../tokens.js'

// Causa del ritardo accanto a un avviso di consegna; la nota al passaggio
// del mouse. Terracotta solo se dipende da noi (produzione).
export default function DelayBadge({ delay, style }) {
  if (!delay) return null
  return (
    <span title={delay.text} aria-label={`Ritardo, ${delay.text}`}
      style={{ ...chipStyle(delay.cause === 'produzione' ? ALERT : STEEL), flexShrink: 0, ...style }}>{delay.label}</span>
  )
}
