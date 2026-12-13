// ACCESSO-PERSONALE (PO 2026-12-13): l'admin sceglie per ogni utente se nello Studio compare Personale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { personaleVisibile, conPersonaleNascosto } from '../src/lib/accessoPersonale.js';

const LUCA = 'u-luca';
const ISA = 'u-isa';

test('per default tutti vedono Personale (nessun cambiamento per chi non è nell\'elenco)', () => {
  assert.equal(personaleVisibile({}, ISA), true);
  assert.equal(personaleVisibile({ dock_settings: { iconStyle: 'vivid' } }, ISA), true);
  assert.equal(personaleVisibile(null, ISA), true);
});

test('nascondere Personale a un utente non tocca gli altri né le altre impostazioni del dock', () => {
  const si = { dock_settings: { iconStyle: 'filled', slots: ['a'] } };
  const dock = conPersonaleNascosto(si, ISA, true);
  assert.deepEqual(dock, { iconStyle: 'filled', slots: ['a'], personaleNascosto: [ISA] });
  const dopo = { dock_settings: dock };
  assert.equal(personaleVisibile(dopo, ISA), false);
  assert.equal(personaleVisibile(dopo, LUCA), true);
  // idempotente e reversibile
  assert.deepEqual(conPersonaleNascosto(dopo, ISA, true).personaleNascosto, [ISA]);
  assert.deepEqual(conPersonaleNascosto(dopo, ISA, false).personaleNascosto, []);
});

test('il dock senza Personale non ha il tasto Personale, né nelle pagine né sull\'Agenda', () => {
  const dock = readFileSync(new URL('../src/components/poliedron/PoliedronMobileDock.jsx', import.meta.url), 'utf8');
  assert.match(dock, /personale = true \} = \{\}\) => \(page === 'agenda' \? AGENDA_DOCK_ITEMS : [\s\S]*?\)\.filter\(\(item\) => personale \|\| item\.id !== 'perte'\);/);
  assert.match(dock, /mobileDockItems\(\{ archivio, page, personale \}\)/);
  const pol = readFileSync(new URL('../src/components/poliedron/Poliedron.jsx', import.meta.url), 'utf8');
  assert.match(pol, /mobileDockItems\(\{ archivio: archivioAttivo, personale \}\)/);
  assert.match(pol, /personale=\{personale\}/);
});

test('i passaggi verso Personale nello Studio rispettano la scelta', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /personaleMostra \? <VaiAPersonale \/>/);
  assert.match(app, /personale=\{personaleMostra\}/);
  assert.match(app, /conDestinazione=\{personaleMostra\}/);
  const agenda = readFileSync(new URL('../src/components/Agenda.jsx', import.meta.url), 'utf8');
  assert.match(agenda, /personale && <AgendaSwitch target="personal"/);
  assert.match(agenda, /if \(!isMobile \|\| !personale\)/);
  const imp = readFileSync(new URL('../src/components/Impostazioni.jsx', import.meta.url), 'utf8');
  assert.match(imp, /area === 'personale' && personaleOk/);
  const team = readFileSync(new URL('../src/components/GestioneUtenti.jsx', import.meta.url), 'utf8');
  assert.match(team, /onAccessoPersonale && !isMe/);
});
