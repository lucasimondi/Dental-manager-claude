import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { righePostit, spuntaRiga, statoScadenza, etichettaScadenza, ordinaPostit, daGuardare, attivitaDaPostit, cartaPostit, quotaIncassata, euroIntero } from '../src/lib/postit.js';

test('post-it lists: «-» lines become checkboxes and toggle in place', () => {
  const t = 'Ordinare\n- Guanti M\n- [x] Composito A2\nnote';
  assert.deepEqual(righePostit(t).map((r) => r.tipo), ['testo', 'casella', 'casella', 'testo']);
  assert.equal(righePostit(t)[2].fatta, true);
  assert.equal(spuntaRiga(t, 1), 'Ordinare\n- [x] Guanti M\n- [x] Composito A2\nnote');
  assert.equal(spuntaRiga(t, 2), 'Ordinare\n- Guanti M\n- [ ] Composito A2\nnote');
  assert.equal(spuntaRiga(t, 0), t);
});

test('post-it due date: overdue and today come first, then pinned, then recent', () => {
  const oggi = '2026-12-08';
  assert.equal(statoScadenza('2026-12-07', oggi), 'scaduta');
  assert.equal(statoScadenza('2026-12-08', oggi), 'oggi');
  assert.equal(statoScadenza('2026-12-10', oggi), 'presto');
  assert.equal(statoScadenza('2026-12-30', oggi), 'avanti');
  assert.equal(statoScadenza(null, oggi), null);
  assert.equal(etichettaScadenza('2026-12-08', oggi), 'entro oggi');
  const note = [
    { id: 'recente', updated_at: '2026-12-08T10:00' },
    { id: 'fissata', fissata: true, updated_at: '2026-12-01T10:00' },
    { id: 'scaduta', scadenza: '2026-12-01', updated_at: '2026-11-01T10:00' },
  ];
  assert.deepEqual(ordinaPostit(note, oggi).map((n) => n.id), ['scaduta', 'fissata', 'recente']);
  assert.equal(daGuardare(note, oggi), 1);
});

test('«In attività» builds the same todos row as the Attività page, keeping the patient link', () => {
  const row = attivitaDaPostit({ testo: 'Laboratorio\n- [x] impronta\n- protesi', paziente_id: 7, scadenza: '2026-12-11' }, { oggi: '2026-12-08', id: 1 });
  assert.deepEqual(Object.keys(row).sort(), ['categoria', 'data', 'fatto', 'id', 'paziente_id', 'testo']);
  assert.equal(row.data, '2026-12-08');
  assert.equal(row.paziente_id, 7);
  assert.equal(row.categoria, 'GENERICO');
  assert.match(row.testo, /^Laboratorio\n✓ impronta\n• protesi \(entro /);
  assert.throws(() => attivitaDaPostit({ testo: '   ' }), /vuoto/);
  assert.equal(cartaPostit('sconosciuta'), cartaPostit('personale'));
});

test('Il mese: only canonical incassato/prodotto, grouped euros, bounded share', () => {
  assert.equal(euroIntero(18450.4), '€ 18.450');
  assert.equal(euroIntero(7750), '€ 7.750');
  assert.equal(quotaIncassata(14200, 18450), 77);
  assert.equal(quotaIncassata(20000, 18450), 100);
  assert.equal(quotaIncassata(100, 0), null);
  const src = readFileSync('src/components/MeseWidget.jsx', 'utf8');
  assert.match(src, /selectHomeFinancialMetric\(snapshot, 'fin_incassato'\)/);
  assert.match(src, /selectHomeFinancialMetric\(snapshot, 'fin_prodotto'\)/);
});

test('Home renders the two new widgets from the shared sources', () => {
  const d = readFileSync('src/components/Dashboard.jsx', 'utf8');
  assert.match(d, /if \(w\.id === 'mese'\) return <MeseWidget /);
  assert.match(d, /if \(w\.id === 'postit'\) return <PostitWidget key="postit" db=\{supabase\} studioId=\{studioId\}/);
  const w = readFileSync('src/components/PostitWidget.jsx', 'utf8');
  assert.match(w, /from '\.\.\/\.\.\/shared\/note\/note\.js'/);
  assert.match(w, /db\.from\('todos'\)\.insert\(\[attivitaDaPostit\(nota\)\]\)/);
});

test('agenda timeline: hours 8-19 at least, overlapping chairs on separate lanes, next appointment', async () => {
  const { giornataInLinea } = await import('../src/lib/agendaGiornata.js');
  const apps = [{ ora: '09:00', durata: 60 }, { ora: '09:30', durata: 30 }, { ora: '14:30', durata: 30 }, { ora: '19:30', durata: 60 }];
  const g = giornataInLinea(apps, new Date(2026, 11, 8, 13, 20));
  assert.equal(g.ore[0], 8);
  assert.equal(g.ore[g.ore.length - 1], 20);
  assert.equal(g.corsie, 2);
  assert.equal(g.blocchi[1].corsia, 1);
  assert.equal(g.prossimo.a.ora, '14:30');
  assert.ok(g.blocchi[0].passato && !g.blocchi[2].passato);
  assert.ok(g.adesso > 0 && g.adesso < 100);
  assert.equal(giornataInLinea([], new Date(2026, 11, 8, 23)).adesso, null);
});
