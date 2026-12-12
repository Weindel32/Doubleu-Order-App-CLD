# Redesign Order App — come si usa questa cartella

Questa cartella va nella root del repo `Doubleu-Order-App-CLD` e resta lì fino a fine redesign. Poi si cancella.

Contenuto:
- `DESIGN.md` — la specifica: token, regole, componenti, schermate, cosa non toccare
- `tavole/` — le tavole del canvas in HTML, con i valori esatti (si aprono nel browser)
- `prompt/` — un prompt per fase, da incollare in Claude Code

Canvas di riferimento (privato, su claude.ai): Order App — Redesign premium.

## Il ciclo, uguale per ogni fase

1. `git checkout main && git pull`
2. Apri Claude Code nel repo e incolla il prompt della fase. Lui crea il branch, lavora, fa build e test, alza la versione e fa push del branch.
3. Vercel crea l'anteprima del branch (progetto `doubleu-order-app-cld` → Deployments).
4. Controllo: confronto dell'anteprima con il canvas (lo fa Claude in chat) e prova reale dall'iPhone.
5. Le differenze vanno incollate in Claude Code sullo stesso branch, finché non combacia.
6. Merge su `main`, poi deploy in produzione e controllo su `ordini.doubleutennis.com`.
7. Solo dopo, la fase successiva.

## Ordine delle fasi

| Fase | Prompt | Cosa cambia |
|---|---|---|
| 1 | `prompt/fase-1-token.md` | colori, font, cifre, bottoni, chip, in tutta l'app |
| 2 | `prompt/fase-2-cornice.md` | sidebar sospesa, barra in alto, testata di pagina |
| 3a–3e | `prompt/fase-3-schermate.md` | Preventivi, Ordini, Editor ordine, Dashboard, altre pagine (un branch ciascuna) |
| 4 | `prompt/fase-4-modulo-club.md` | modulo taglie pubblico `/taglie/<token>` |
| 5 | `prompt/fase-5-mobile.md` | app per il telefono `src/mobile/` |

## Regole

- Un branch aperto alla volta. Nessuna funzione nuova dentro un branch di redesign.
- Claude Code e Codex mai sulla stessa fase: si cambia strumento solo dopo merge e deploy.
- I PDF restano fuori dal redesign.
