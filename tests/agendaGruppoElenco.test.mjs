// AGENDA-GRUPPO-ELENCO (PO 2026-12-15): elenco degli appuntamenti di un blocco raggruppato.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { oraFineAppuntamento, ordinaPerOrario, riepilogoGruppo } from '../shared/agenda/geometry.js';
import { linkTelefono, linkWhatsApp } from '../shared/agenda/contatti.js';

test('ora di fine = inizio + durata, anche con durata mancante', () => {
  assert.equal(oraFineAppuntamento('10:00', 45), '10:45');
  assert.equal(oraFineAppuntamento('10:30:00', 90), '12:00');
  assert.equal(oraFineAppuntamento('09:15', undefined), '09:15');
  assert.equal(oraFineAppuntamento('', 30), '');
});

test('ordine per inizio poi per fine; titolo e sottotitolo del gruppo', () => {
  const apps = [{ id: 2, ora: '10:00', durata: 60 }, { id: 1, ora: '10:00', durata: 45 }, { id: 4, ora: '11:00', durata: 60 }, { id: 3, ora: '10:30', durata: 60 }];
  assert.deepEqual([...apps].sort(ordinaPerOrario).map(a => a.id), [1, 2, 3, 4]);
  assert.deepEqual(riepilogoGruppo('2026-12-16', apps), { titolo: 'Mercoledì 16 dicembre', sottotitolo: '4 appuntamenti · 10:00–12:00' });
  assert.equal(riepilogoGruppo('2026-12-16', apps.slice(0, 1)).sottotitolo, '1 appuntamento · 10:00–11:00');
});

test('Studio: il blocco raggruppato apre l\'elenco con telefono, Chiama, WhatsApp e Aggiungi appuntamento', () => {
  const studio = readFileSync(new URL('../src/components/Agenda.jsx', import.meta.url), 'utf8');
  assert.match(studio, /onOpenGroup=\{\(\) => \{ if \(followUpMode\) \{ onOccupiedSlot\?\.\(\); return; \} setGruppoAperto\(/);
  assert.match(studio, /<AppointmentGroupSheet titolo=\{titolo\}/);
  assert.match(studio, /onOpen: \(\) => \{ chiudi\(\); setMenuApp\(a\); \}/);
  assert.match(studio, /onWhatsApp: p\?\.telefono && apriWA \? \(\) => \{ chiudi\(\); apriWA\(a\); \} : null/);
  assert.match(studio, /telHref: tel \? `tel:\$\{tel\}` : null/);
  const shared = readFileSync(new URL('../shared/agenda/AgendaPresentation.jsx', import.meta.url), 'utf8');
  assert.match(shared, /createPortal\(<div className="agenda-slot-sheet-backdrop"/);
  assert.match(shared, /'Nessun telefono'/);
  assert.match(studio, /apriNuovoAppuntamento\(gruppoAperto\.data, String\(lista\[0\]\.ora \|\| ''\)\.slice\(0, 5\)\)/);
  assert.match(studio, /apriNuovo: toccaSlot, apriNuovoAppuntamento: apriNuovo,/);
});

test('Personal: stesso elenco, telefono letto con il nome, Aggiungi apre il nuovo appuntamento dello studio', () => {
  const personal = readFileSync(new URL('../personal/src/sezioni/agenda/AgendaGriglia.jsx', import.meta.url), 'utf8');
  assert.match(personal, /onOpenGroup=\{\(\) => setGruppoAperto\(/);
  assert.match(personal, /<AppointmentGroupSheet titolo=\{titolo\}/);
  assert.match(personal, /ctx\.apri\(\{ tipo: 'evento', cosa: 'appuntamento', evento: \{ data_inizio: gruppoAperto\.data/);
  const studioLib = readFileSync(new URL('../personal/src/lib/studio.js', import.meta.url), 'utf8');
  assert.match(studioLib, /from\('patients'\)\.select\('id, nome, cognome, telefono'\)\.in\('id', ids\)/);
});

test('link Chiama e WhatsApp', () => {
  assert.equal(linkTelefono('333 111 2222'), 'tel:3331112222');
  assert.equal(linkTelefono('+39 333-444 5555'), 'tel:+393334445555');
  assert.equal(linkTelefono(''), null);
  assert.equal(linkWhatsApp('333 111 2222'), 'https://wa.me/393331112222');
  assert.equal(linkWhatsApp('0039 333 1112222'), 'https://wa.me/393331112222');
  assert.equal(linkWhatsApp('12'), null);
});
