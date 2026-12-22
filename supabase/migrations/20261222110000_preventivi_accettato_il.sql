-- PREVENTIVO-ACCETTATO (PO 2026-12-22: «Si per la scelta ok», «Procedi»): resta scritto quale
-- preventivo ha accettato il paziente e quando. Additive only: one nullable column on the existing
-- document archive; same RLS (preventivi_read / preventivi_archive), no policy change, no backfill.
-- PDF, prices, source and authorship stay immutable: the only mutable columns are archiviato and this one.
-- Rollback: REVOKE UPDATE (accettato_il) ON public.preventivi FROM authenticated;
--           ALTER TABLE public.preventivi DROP COLUMN accettato_il;
ALTER TABLE public.preventivi ADD COLUMN accettato_il timestamptz;
GRANT UPDATE (accettato_il) ON public.preventivi TO authenticated;
COMMENT ON COLUMN public.preventivi.accettato_il IS 'When the studio recorded that the patient accepted this quote; NULL = not accepted.';
