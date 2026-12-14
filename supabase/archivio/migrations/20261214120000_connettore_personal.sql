-- CONNETTORE-PERSONAL (PO 2026-12-14: "Io voglio che Claude si connetta a poliedra personal per poter
-- fare tutto, leggere scrivere interpretare, tutto, esattamente come con poliedra studio").
-- The MCP server /api/personal-mcp checks, at every call, that the CALLER's own OAuth consent for
-- the calling client is still present and not revoked (Supabase Auth answers 403 to
-- /auth/v1/user/oauth/grants for OAuth client tokens). Same function as in the studio project
-- (supabase/migrations/20261212140000_connector_grant_attivo.sql). The user always comes from the
-- verified JWT (auth.uid()), so a caller only learns about its own consents.
-- Additive only: no table, policy or existing grant changes.
-- ROLLBACK: drop function if exists public.poliedra_connector_grant_attivo(uuid);
create or replace function public.poliedra_connector_grant_attivo(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.oauth_consents c
    where c.user_id = auth.uid()
      and c.client_id = p_client_id
      and c.revoked_at is null
  );
$$;

revoke all on function public.poliedra_connector_grant_attivo(uuid) from public, anon;
grant execute on function public.poliedra_connector_grant_attivo(uuid) to authenticated;
