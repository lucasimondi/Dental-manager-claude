import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

// RICERCA-AI (PO 2026-12-03): "La barra di ricerca deve già essere quella di poliedron … se mi porta lì deve già
// essere scritta la cosa che cercavo … deve funzionare esattamente come ai, come quando cerco con gemini".
test('Home search bar: Invio asks Poliedron AI and the answer appears under the bar', () => {
  const home = read('../personal/src/sezioni/altro/HomeTelefono.jsx');
  assert.match(home, /<form className="ppt-cerca" role="search" onSubmit=\{\(e\) => \{ e\.preventDefault\(\); chiediAi\(\); \}\}>/);
  assert.match(home, /<RispostaRicerca key=\{domandaAi\} domanda=\{domandaAi\} ctx=\{ctx\} \/>/);
  assert.match(home, /Chiedi a Poliedron AI/);
  assert.doesNotMatch(home, /Chiedi all'Assistente/, 'no more button that opens an empty chat');
});

test('one answer function for chat and search bar; «Continua nella chat» carries question and answer', () => {
  const p = read('../personal/src/sezioni/poliedron/Poliedron.jsx');
  assert.match(p, /export async function rispostaPoliedron\(/);
  assert.equal((p.match(/chiediPoliedronCompleto\(\{/g) || []).length, 1, 'the AI is called in one place only');
  assert.match(p, /messaggi: \[\.\.\.c\.messaggi, utente, m\]/);
  assert.match(p, /invia: domanda/);
});

test('a question sent from a search bar (chat.invia) is sent at once in the chat', () => {
  const p = read('../personal/src/sezioni/poliedron/Poliedron.jsx');
  assert.match(p, /const daInviare = useRef\(chat\.invia \|\| ''\);/);
  assert.match(read('../personal/src/sezioni/agenda/Agenda.jsx'), /setChat\(\(c\) => \(\{ \.\.\.c, invia: domanda \}\)\)/);
});
