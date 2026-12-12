import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bozzaDaPagamento, validaModificaPagamento, applicaModificaPagamento, rimuoviPagamento } from '../src/lib/domain/paymentEdit.js';

// PO 2026-12-12: «Devo avere la possibilità di modificare i pagamenti … deve
// esserci tastino per cancellare pagamenti».

const rows = [
  { id: 17, pazienteId: 68, data: '2026-07-28', importo: 180, metodo: 'POS', stato: 'pagato', nota: '2 otturazioni', pianoId: 16 },
  { id: 18, pazienteId: 68, data: '2026-08-01', importo: 50, metodo: 'Contanti', stato: 'pagato', nota: '', pianoId: null },
];

test('bozza from a payment keeps every field as text', () => {
  assert.deepEqual(bozzaDaPagamento(rows[0]), { importo: '180', data: '2026-07-28', metodo: 'POS', stato: 'pagato', nota: '2 otturazioni', pianoId: '16' });
  assert.equal(bozzaDaPagamento(rows[1]).pianoId, '');
});

test('valid edit returns a clean patch (comma decimals, plan or no plan)', () => {
  const r = validaModificaPagamento({ importo: '120,5', data: '2026-07-30', metodo: 'Carta', stato: 'acconto', nota: ' x ', pianoId: '16' });
  assert.deepEqual(r, { ok: true, patch: { importo: 120.5, data: '2026-07-30', metodo: 'Carta', stato: 'acconto', nota: 'x', pianoId: 16 } });
  assert.equal(validaModificaPagamento({ importo: '10', data: '2026-07-30', pianoId: '' }).patch.pianoId, null);
});

test('invalid amount or date is refused', () => {
  assert.equal(validaModificaPagamento({ importo: '0', data: '2026-07-30' }).ok, false);
  assert.equal(validaModificaPagamento({ importo: 'abc', data: '2026-07-30' }).ok, false);
  assert.equal(validaModificaPagamento({ importo: '10', data: '' }).ok, false);
  assert.equal(validaModificaPagamento({ importo: '10', data: '2026-13-45' }).ok, false);
});

test('apply edit changes only that row, delete removes only that row', () => {
  const edited = applicaModificaPagamento(rows, 17, { importo: 160 });
  assert.equal(edited[0].importo, 160);
  assert.equal(edited[0].nota, '2 otturazioni');
  assert.strictEqual(edited[1], rows[1]);
  assert.deepEqual(rimuoviPagamento(rows, '17').map((r) => r.id), [18]);
});

test('patient card wires the edit and delete buttons to the synced setter', () => {
  const src = readFileSync(new URL('../src/components/SchedaPaz.jsx', import.meta.url), 'utf8');
  assert.match(src, /Modifica il pagamento di/);
  assert.match(src, /Elimina il pagamento di/);
  assert.match(src, /window\.confirm\(`Eliminare il pagamento/);
  assert.match(src, /setPayments\(\(rows\) => rimuoviPagamento\(rows, p\.id\)\)/);
  assert.match(src, /setPayments\(\(rows\) => applicaModificaPagamento\(rows, modPag\.id, esito\.patch\)\)/);
});
