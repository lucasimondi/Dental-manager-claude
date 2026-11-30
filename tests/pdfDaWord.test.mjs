// PO 2026-11-30 «possibilità di trasformare il Word in PDF con un tasto».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eWord, pdfDaWordDrive } from '../personal/src/lib/esplora.js';

test('eWord: Word, ODT, RTF e Documenti Google con file su Drive; non PDF, immagini, email', () => {
  assert.equal(eWord({ drive_file_id: 'x', mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), true);
  assert.equal(eWord({ drive_file_id: 'x', mime_type: 'application/msword' }), true);
  assert.equal(eWord({ drive_file_id: 'x', mime_type: 'application/octet-stream', nome_file_originale: 'lettera.DOCX' }), true);
  assert.equal(eWord({ drive_file_id: 'x', mime_type: 'application/vnd.google-apps.document' }), true);
  assert.equal(eWord({ drive_file_id: 'x', mime_type: 'application/pdf', nome_file_originale: 'a.pdf' }), false);
  assert.equal(eWord({ drive_file_id: 'x', mime_type: 'image/jpeg' }), false);
  assert.equal(eWord({ mime_type: 'application/msword' }), false, 'senza file su Drive niente tasto');
});

test('pdfDaWordDrive chiama l’azione pdf_da_word con token e id', async () => {
  let corpo;
  const r = await pdfDaWordDrive({ token: 't', id: 'd1' }, async (_u, o) => { corpo = JSON.parse(o.body); return { json: async () => ({ ok: true, id: 'd2', titolo: 'CV (PDF)' }) }; });
  assert.equal(corpo.azione, 'pdf_da_word'); assert.equal(corpo.id, 'd1'); assert.equal(corpo.token, 't');
  assert.equal(r.id, 'd2');
});

test('Code.gs: pdf_da_word registrata, originale intatto, copia temporanea nel Cestino, nessun modello', () => {
  const gs = readFileSync('poliedron/archivio/Code.gs', 'utf8');
  assert.match(gs, /req\.azione === 'pdf_da_word'\) return rispostaJson_\(pdfDaWord_\(req\)\)/);
  const f = gs.slice(gs.indexOf('function pdfDaWord_('), gs.indexOf("// Cestino dell'app: «Ripristina»"));
  assert.match(f, /getAs\(MimeType\.PDF\)/);
  assert.match(f, /setTrashed\(true\)/);
  assert.doesNotMatch(f, /modello_|claude_|gemini_|testoAI_|originale\.setTrashed|setContent|\.remove\(/);
  assert.match(f, /rpc\/registra_documento/);
});
