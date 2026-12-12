-- Synthetic test for poliedra_connector_grant_attivo (CONNETTORE-GRANT). Never on production.
INSERT INTO auth.oauth_consents(user_id,client_id,scopes) VALUES
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','openid'),
('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012','openid');
INSERT INTO auth.oauth_consents(user_id,client_id,scopes,revoked_at) VALUES
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013','openid',now());
SET ROLE authenticated;
SET request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000001","client_id":"00000000-0000-4000-8000-000000000011"}';
DO $$ BEGIN
 IF NOT public.poliedra_connector_grant_attivo('00000000-0000-4000-8000-000000000011') THEN RAISE EXCEPTION 'own live consent not found'; END IF;
 IF public.poliedra_connector_grant_attivo('00000000-0000-4000-8000-000000000012') THEN RAISE EXCEPTION 'another user consent is visible'; END IF;
 IF public.poliedra_connector_grant_attivo('00000000-0000-4000-8000-000000000013') THEN RAISE EXCEPTION 'revoked consent still active'; END IF;
 IF public.poliedra_connector_grant_attivo(NULL) THEN RAISE EXCEPTION 'null client accepted'; END IF;
END $$;
SET request.jwt.claims='{}';
DO $$ BEGIN IF public.poliedra_connector_grant_attivo('00000000-0000-4000-8000-000000000011') THEN RAISE EXCEPTION 'no user but consent active'; END IF; END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN PERFORM public.poliedra_connector_grant_attivo('00000000-0000-4000-8000-000000000011'); RAISE EXCEPTION 'anon can call'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
SELECT 'connector grant check tests passed' AS result;
