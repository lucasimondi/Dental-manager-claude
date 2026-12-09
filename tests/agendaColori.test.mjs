import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizzaAgendaColori, AGENDA_COLORI_CLASSE } from '../src/lib/agendaColori.js';

const leggi = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('AGENDA-COLORI: solo «classici» e «pastello», default classici', () => {
  assert.equal(normalizzaAgendaColori('pastello'), 'pastello');
  assert.equal(normalizzaAgendaColori('classici'), 'classici');
  assert.equal(normalizzaAgendaColori(null), 'classici');
  assert.equal(normalizzaAgendaColori('altro'), 'classici');
});

test('AGENDA-COLORI: i colori pastello valgono solo con la scelta attiva, i classici restano', async () => {
  const css = await leggi('src/styles/agendaPastello.css');
  const regole = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((r) => r.trim()).filter(Boolean);
  assert.ok(regole.length > 0);
  for (const r of regole) assert.match(r, new RegExp(`^:root\\.${AGENDA_COLORI_CLASSE}`), r);
  const classico = await leggi('shared/agenda/agenda.css');
  assert.match(classico, /--agenda-today: #FF3B30;/);
});

test('AGENDA-COLORI: scelta in Impostazioni › Aspetto e applicata dall\'app', async () => {
  const imp = await leggi('src/components/Impostazioni.jsx');
  assert.match(imp, /<AgendaColoriScelta \/>/);
  assert.match(imp, /aria-label="Colori dell’Agenda"/);
  const app = await leggi('src/App.jsx');
  assert.match(app, /import '\.\/styles\/agendaPastello\.css'/);
  assert.match(app, /useAgendaColori\(\)/);
});
