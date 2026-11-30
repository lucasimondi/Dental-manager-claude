import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linkCall, linkCallImpegno } from '../shared/agenda/linkCall.js';

test('CALL-LINK: trova il link della call nelle note', () => {
  const url = 'https://careers.smile2impress.com/it/video_meetings/729a1f2d-3e46-43cc-a0f8-b4ee6dad543b';
  assert.equal(linkCallImpegno({ titolo: 'Video call', note: `Link call: ${url}` }), url);
  assert.equal(linkCall('Entra qui: https://meet.google.com/abc-defg-hij.'), 'https://meet.google.com/abc-defg-hij');
  assert.equal(linkCall('(https://zoom.us/j/123?pwd=x)'), 'https://zoom.us/j/123?pwd=x');
  assert.equal(linkCallImpegno({ titolo: 'Cena', note: 'da Mario' }), null);
  assert.equal(linkCallImpegno(null), null);
  assert.equal(linkCall('javascript:alert(1)'), null);
});

test('CALL-LINK: il tasto compare negli impegni di Personal e dello studio', () => {
  for (const f of ['personal/src/sezioni/agenda/Evento.jsx', 'personal/src/sezioni/agenda/AgendaGriglia.jsx', 'src/components/Agenda.jsx']) {
    assert.match(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /TastoCall/, f);
  }
  const blocco = readFileSync(new URL('../shared/agenda/AgendaPresentation.jsx', import.meta.url), 'utf8');
  assert.match(blocco, /callUrl/);
  const tasto = readFileSync(new URL('../shared/agenda/TastoCall.jsx', import.meta.url), 'utf8');
  assert.match(tasto, /rel="noopener noreferrer"/);
});
