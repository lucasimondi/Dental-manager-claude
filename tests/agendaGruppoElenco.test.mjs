// AGENDA-GRUPPO-ELENCO (PO 2026-12-15): elenco degli appuntamenti di un blocco raggruppato.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { oraFineAppuntamento, ordinaPerOrario, riepilogoGruppo } from '../shared/agenda/geometry.js';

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

test('Studio: il blocco raggruppato apre l\'elenco con telefono, Chiama e WhatsApp; Personal invariato', () => {
  const studio = readFileSync(new URL('../src/components/Agenda.jsx', import.meta.url), 'utf8');
  assert.match(studio, /onOpenGroup=\{\(\) => \{ if \(followUpMode\) \{ onOccupiedSlot\?\.\(\); return; \} setGruppoAperto\(/);
  assert.match(studio, /<AppointmentGroupSheet titolo=\{titolo\}/);
  assert.match(studio, /onOpen: \(\) => \{ chiudi\(\); setMenuApp\(a\); \}/);
  assert.match(studio, /onWhatsApp: p\?\.telefono && apriWA \? \(\) => \{ chiudi\(\); apriWA\(a\); \} : null/);
  assert.match(studio, /telHref: tel \? `tel:\$\{tel\}` : null/);
  const shared = readFileSync(new URL('../shared/agenda/AgendaPresentation.jsx', import.meta.url), 'utf8');
  assert.match(shared, /createPortal\(<div className="agenda-slot-sheet-backdrop"/);
  assert.match(shared, /'Nessun telefono'/);
  const personal = readFileSync(new URL('../personal/src/sezioni/agenda/AgendaGriglia.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(personal, /onOpenGroup/);
});
