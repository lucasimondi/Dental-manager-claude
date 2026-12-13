// ACCESSO-PERSONALE (PO 2026-12-13): Isa admin vede tutta l'agenda ma non Personal; Luca sì.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { personaleVisibile } from '../src/lib/accessoPersonale.js';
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

test('Etichette Neive e Cavallermaggiore ci sono sempre, anche con una lista salvata', () => {
  const ids = (l) => l.map((e) => e.id);
  assert.ok(ids(etichette).includes('neive') && ids(etichette).includes('cavallermaggiore'));
  const salvata = normalizzaEtichette([{ id: 'personale', nome: 'Personale', colore: '#64748b' }]);
  assert.ok(ids(salvata).includes('neive') && ids(salvata).includes('cavallermaggiore'));
});

test('Agenda completa per tutti: nessuna riduzione degli impegni', () => {
  assert.match(leggi('src/App.jsx'), /impegni=\{impegni\} setImpegni=\{setImpegniSync\}/);
  assert.doesNotMatch(leggi('src/App.jsx'), /impegniAltrui|impegniAgenda/);
});
