-- SPESA-REGALI fase 3 (PO 2026-11-29: "Devono poter essere eliminati facilmente, deve esserci il totale economico
-- sotto, deve poterci essere una piccola scheda con info di base cliccandoci sopra si apre così sappiamo tracciare
-- sapere se ordinato il titolo completo la foto, parlo della parte regali").
-- Solo aggiunte: la scheda del regalo.
--  * stato:        idea, ordinato, arrivato, regalato (null = da `preso`: false idea, true ordinato)
--  * titolo:       il titolo completo del prodotto (il nome breve resta in `testo`)
--  * link:         la pagina del prodotto
--  * foto:         miniatura JPEG come data URL (ritagliata dallo screenshot o scattata), al massimo ~220 KB
--  * ordinato_il / arrivato_il: le date dello stato
-- Eliminare un regalo cancella la riga (eccezione decisa da Luca, registrata in poliedron/archivio/CLAUDE.md).

alter table liste_voci add column if not exists stato text check (stato is null or stato in ('idea', 'ordinato', 'arrivato', 'regalato'));
alter table liste_voci add column if not exists titolo text check (titolo is null or length(titolo) <= 600);
alter table liste_voci add column if not exists link text check (link is null or (length(link) <= 2000 and link ~* '^https?://'));
alter table liste_voci add column if not exists foto text check (foto is null or (length(foto) <= 300000 and foto like 'data:image/%'));
alter table liste_voci add column if not exists ordinato_il date;
alter table liste_voci add column if not exists arrivato_il date;
