# Connettore Personal per Claude e ChatGPT (CONNETTORE-PERSONAL, 2026-12-13)

PO request (verbatim): "Adesso passiamo a creare il connettore per personal". PO answers:
permissions «Leggere e aggiungere», contents «Tutto», Concordato and Pratiche «Tutto lettura e
scrittura», assistants «Claude e ChatGPT». Applied with the first answer as the rule: the connector
reads everything and only ADDS rows after «Conferma»; it never updates or deletes existing rows
(also for Concordato and Pratiche: read-only in this version, additions to them are a follow-up).

## Shape
- `api/personal-mcp.js` → `server/personalMcp.js` (transport, same as `server/connectorMcp.js`:
  stateless Streamable HTTP JSON-RPC, 64 KiB, origin allow-list chatgpt.com / claude.ai / claude.com,
  401 + `WWW-Authenticate` with `/.well-known/oauth-protected-resource/api/personal-mcp`).
- `server/personalTools.js`: 14 tools, executed in the Vercel function with the USER's token on the
  archive project (`tkcwvjzjkfhcuebrjvsp`). No service-role key, no SQL tool, no model call.
- Auth: Supabase OAuth 2.1 of the archive project (already enabled: ChatGPT client exists). Checks:
  signature (getClaims), issuer, expiry, role, client_id; any https audience must be ours; live
  consent via `connettore_grant_attivo` (Auth answers 403 to /user/oauth/grants for OAuth tokens);
  client listed in `connettore_clienti` for this resource. That table is owner-only (RLS
  `e_proprietario`), so family accounts cannot use the connector. Data access stays under the
  existing RLS (`e_proprietario` on every table).

## Tools
Read: cerca_documenti, leggi_documento, scadenze, da_fare, pratiche, le_mie_cose, miei_dati, banche,
rubrica, spesa_e_regali, concordato, stato_richiesta.
Add (two steps): prepara_aggiunta (da_fare, scadenza, spesa, regalo, contatto, promemoria_contatto)
stores an immutable proposal in `connettore_richieste` (10 minutes, bound to the OAuth client) and
returns summary + ID; conferma_richiesta (conferma|annulla) claims it once (`in_attesa` → `in_corso`,
not expired, same client) and inserts the row. Validation reuses Personal's own `campiVoce`,
`campiContatto`, `campiPromemoria` and the database CHECKs.

## Privacy rules (poliedron/archivio/CLAUDE.md)
- Clinical patient documents (`fascicolo = clinico_pazienti`) never leave: excluded from search,
  refused by leggi_documento, and scadenze / da fare linked to them are dropped.
- Secrets never leave: keys or labels like password, PIN, PUK, CVV, OTP, cassaforte, token are
  removed at any depth (banche.cassaforte, campi of Le mie cose / I miei dati, dati_estratti).
  Inline images become «[immagine]».
- No deletions, no updates of domain rows, nothing sent to third parties.

## Known limits
- Personal agenda events (`impegni_personali`) live in the Studio project: not in this connector.
- Supabase OAuth tokens carry the user's full Data API rights (same limitation documented for the
  Studio connector): approve only trusted clients.
- Claim, insert and status update are separate calls; an «in_corso» request after a lost response is
  uncertain: check in Personal, never replay.
