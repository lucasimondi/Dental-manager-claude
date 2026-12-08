-- HOME-STILE-A (PO 2026-12-08): i post-it della Home possono avere una data «entro il…».
-- Solo una colonna facoltativa sulle note private già esistenti: stesse policy (autore e studio dal
-- JWT), nessun dato nuovo condiviso. Rollback: ALTER TABLE public.note_personali DROP COLUMN scadenza.
BEGIN;
ALTER TABLE public.note_personali ADD COLUMN scadenza date;
GRANT UPDATE (scadenza) ON public.note_personali TO authenticated;
COMMENT ON COLUMN public.note_personali.scadenza IS 'Data facoltativa «entro il…» del post-it; solo promemoria per l''autore.';
COMMIT;
