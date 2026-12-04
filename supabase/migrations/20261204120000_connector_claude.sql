-- CONNETTORE-CLAUDE (PO 2026-12-04): Claude (claude.ai, app, Claude Code) as a
-- third pre-registered OAuth client of the same MCP connector. Only widens the
-- provider list; no client is inserted or enabled here, no RLS/grant changes.
-- Rollback: disable/delete the 'claude' rows, then restore the two-value CHECK.
BEGIN;
ALTER TABLE public.poliedra_connector_clients
  DROP CONSTRAINT IF EXISTS poliedra_connector_clients_provider_check;
ALTER TABLE public.poliedra_connector_clients
  ADD CONSTRAINT poliedra_connector_clients_provider_check
  CHECK (provider IN ('chatgpt','gemini','claude'));
COMMIT;
