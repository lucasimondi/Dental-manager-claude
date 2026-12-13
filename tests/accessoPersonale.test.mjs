// ACCESSO-PERSONALE + IMPEGNI-ALTRUI (PO 2026-12-13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { personaleVisibile } from '../src/lib/accessoPersonale.js';
import { vistaImpegno, impegniVisti, COLORE_OCCUPATO } from '../shared/agenda/impegniAltrui.js';
import { normalizzaEtichette, etichetteDaImpostazioni } from '../shared/agenda/etichette.js';

const LUCA = 'u-luca';
const ISA = 'u-isa';
const leggi = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Personale: solo il titolare lo vede; senza titolare (altri studi) nulla cambia', () => {
  const si = { dock_settings: { iconStyle: 'vivid', personaleTitolare: LUCA } };
  assert.equal(personaleVisibile(si, LUCA), true);
  assert.equal(personaleVisibile(si, ISA), false);
  assert.equal(personaleVisibile(si, undefined), false);
  assert.equal(personaleVisibile({}, ISA), true);
  assert.equal(personaleVisibile(null, ISA), true);
});

test('Personale: il dock e i passaggi dello Studio seguono la regola; nessuna casella in Team', () => {
  assert.match(leggi('src/components/poliedron/PoliedronMobileDock.jsx'), /\.filter\(\(item\) => personale \|\| item\.id !== 'perte'\);/);
  assert.match(leggi('src/components/poliedron/Poliedron.jsx'), /mobileDockItems\(\{ archivio: archivioAttivo, personale \}\)/);
  const app = leggi('src/App.jsx');
  assert.match(app, /personaleMostra \? <VaiAPersonale \/>/);
  assert.match(app, /conDestinazione=\{personaleMostra\}/);
  const agenda = leggi('src/components/Agenda.jsx');
  assert.match(agenda, /personale && <AgendaSwitch target="personal"/);
  assert.match(leggi('src/components/Impostazioni.jsx'), /area === 'personale' && personaleOk/);
  assert.doesNotMatch(leggi('src/components/GestioneUtenti.jsx'), /Personale/);
});

const etichette = etichetteDaImpostazioni(null);
const imp = (x) => ({ id: 1, autoreId: LUCA, titolo: 'Dentista bimbe', note: 'via Roma', etichetta: 'famiglia', tipo: 'personale', tuttoIlGiorno: false, oraInizio: '10:00', oraFine: '11:00', visibileStudio: false, ...x });

test('Impegni: l\'autore vede tutto come prima', () => {
  const i = imp();
  assert.equal(vistaImpegno(i, LUCA, etichette), i);
});

test('Impegni: gli altri vedono «Occupato» senza dettagli, sempre nello Studio, in sola lettura', () => {
  const v = vistaImpegno(imp(), ISA, etichette);
  assert.equal(v.titolo, 'Occupato');
  assert.equal(v.note, '');
  assert.equal(v.etichetta, null);
  assert.equal(v.colore, COLORE_OCCUPATO);
  assert.equal(v.visibileStudio, true);
  assert.equal(v._altrui, true);
  assert.equal(v.oraInizio, '10:00');
});

test('Impegni: quelli di tutto il giorno (tipo bimbe) si vedono col titolo, senza note', () => {
  const v = vistaImpegno(imp({ tuttoIlGiorno: true, titolo: 'Gita bimbe' }), ISA, etichette);
  assert.equal(v.titolo, 'Gita bimbe');
  assert.equal(v.note, '');
  assert.equal(v._altrui, true);
});

test('Impegni: Neive e Cavallermaggiore si vedono col nome della collaborazione', () => {
  assert.equal(vistaImpegno(imp({ etichetta: 'neive', titolo: 'Chirurgia sig. X' }), ISA, etichette).titolo, 'Neive');
  assert.equal(vistaImpegno(imp({ etichetta: 'cavallermaggiore' }), ISA, etichette).titolo, 'Cavallermaggiore');
  assert.equal(vistaImpegno(imp({ etichetta: 'neive', titolo: 'Chirurgia sig. X' }), LUCA, etichette).titolo, 'Chirurgia sig. X');
});

test('Etichette Neive e Cavallermaggiore ci sono sempre, anche con una lista salvata', () => {
  const ids = (l) => l.map((e) => e.id);
  assert.ok(ids(etichette).includes('neive') && ids(etichette).includes('cavallermaggiore'));
  const salvata = normalizzaEtichette([{ id: 'personale', nome: 'Personale', colore: '#64748b' }]);
  assert.ok(ids(salvata).includes('neive') && ids(salvata).includes('cavallermaggiore'));
});

test('Impegni senza autore noto restano come sono; mai scritti autoreId/_altrui nel database', () => {
  const i = imp({ autoreId: undefined });
  assert.equal(vistaImpegno(i, ISA, etichette), i);
  assert.equal(impegniVisti(null, ISA, etichette).length, 0);
  const db = leggi('src/lib/supabase.js');
  assert.match(db, /'autoreId', '_altrui'\]\)/);
  assert.match(db, /if \(k === 'user_id' && table === 'impegni_personali'\) \{ out\.autoreId = row\[k\]; return; \}/);
});

test('Agenda: l\'impegno di un collega non si apre, non si sposta, non si cancella', () => {
  const agenda = leggi('src/components/Agenda.jsx');
  assert.match(agenda, /const apriEditImpegno = \(imp\) => \{\n[^\n]*\n\s+if \(imp\?\._altrui\)/);
  assert.match(agenda, /sposta: async \(e, verso\) => \{\n\s+if \(e\.dato\?\._altrui\)/);
  assert.match(agenda, /cancella: async e => \{\n\s+if \(e\.dato\?\._altrui\)/);
  assert.match(leggi('src/App.jsx'), /impegni=\{impegniAgenda\} setImpegni=\{setImpegniSync\}/);
});
