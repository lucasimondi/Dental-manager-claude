-- SPESA-REGALI etichette (PO 2026-11-29: "Mettimi anche possibilità di dare etichette tipo natale compleanno altro e mi
-- deve calcolare i totali in base a cosa scelgo per etichetta").
-- Solo aggiunte: le etichette del regalo (Natale, Compleanno, Altro o scritte da Luca), al massimo 6, 30 caratteri l'una.
-- Il filtro e i totali per etichetta li calcola l'app.
alter table liste_voci add column if not exists etichette text[] not null default '{}' check (cardinality(etichette) <= 6);
