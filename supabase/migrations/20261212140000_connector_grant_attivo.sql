-- CONNETTORE-GRANT (2026-12-12): Supabase Auth now answers 403
-- "OAuth client access tokens are not allowed to access this endpoint" to
-- GET /auth/v1/user/oauth/grants when called with a connector (OAuth client)
-- access token. The MCP transport and agente-assistente used that endpoint to
-- check live revocation, so every connector call failed closed (Claude login
-- loop). This function gives the same answer from inside the database:
-- true only when the CALLER's own consent for the given client is present and
-- not revoked. The user always comes from the verified JWT (auth.uid()), so a
-- caller can only learn about its own grants, exactly like the old endpoint.
-- It works both with a connector token and with the owner's normal session
-- (first-party review in /connector/review).
-- No table, RLS or grant on existing objects changes.
-- Rollback: DROP FUNCTION public.poliedra_connector_grant_attivo(uuid);
BEGIN;

CREATE OR REPLACE FUNCTION public.poliedra_connector_grant_attivo(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.oauth_consents c
    WHERE c.user_id = auth.uid()
      AND c.client_id = p_client_id
      AND c.revoked_at IS NULL
  );
$$;

REVOKE ALL ON FUNCTION public.poliedra_connector_grant_attivo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poliedra_connector_grant_attivo(uuid) TO authenticated;

COMMIT;
