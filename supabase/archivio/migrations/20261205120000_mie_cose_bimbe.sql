-- BIMBE (PO 2026-12-05: "Ora costruisci app per bimbe"): l'app «Bimbe» usa la stessa tabella `mie_cose` di Auto,
-- Casa e Salute (una scheda per bimba). Solo il valore 'bimbe' in più tra gli ambiti ammessi: nessuna colonna,
-- nessuna policy, nessun dato toccato.
alter table mie_cose drop constraint if exists mie_cose_ambito_check;
alter table mie_cose add constraint mie_cose_ambito_check check (ambito in ('auto', 'casa', 'salute', 'bimbe'));
