import test from 'node:test';
import assert from 'node:assert/strict';
import { prossimoStatoVoce } from '../src/lib/domain/visitaStato.js';
import { today } from '../src/lib/utils.js';

const piano = (voce) => ({ id: 1, pazienteId: 5, stato: 'attivo', voci: [voce, { prestazione: 'Altra', prezzo: 10, eseguita: false }] });

test('da fare → in corso → fatta oggi → da fare', () => {
  const a = prossimoStatoVoce(piano({ prestazione: 'Otturazione', dente: '36', prezzo: 90, eseguita: false }), 0);
  assert.equal(a.voci[0].stato, 'in_corso'); assert.equal(a.voci[0].eseguita, false);
  const b = prossimoStatoVoce(a, 0);
  assert.equal(b.voci[0].eseguita, true); assert.equal(b.voci[0].dataEsec, today()); assert.equal('stato' in b.voci[0], false);
  const c = prossimoStatoVoce(b, 0);
  assert.equal(c.voci[0].eseguita, false); assert.equal('dataEsec' in c.voci[0], false); assert.equal('stato' in c.voci[0], false);
  assert.equal(c.voci[0].prezzo, 90); assert.equal(c.voci[0].dente, '36');
  assert.deepEqual(c.voci[1], { prestazione: 'Altra', prezzo: 10, eseguita: false });
});

test('voce inesistente: piano invariato', () => {
  const p = piano({ prestazione: 'X', prezzo: 1, eseguita: false });
  assert.equal(prossimoStatoVoce(p, 9), p);
});
