// BIMBE-CASA (PO 2026-12-10, tavole 6–11): spese condivise e saldo, pareggio, salute, documenti, colore e simbolo,
// chi sta usando l'app. Nessuna tabella nuova: tutto nelle schede 'bimbe' di mie_cose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  campiConSimbolo, campiNuovoDocumento, chiSonoQui, coloreDiAltre, documentiDi, impegniAdulti, nascondiNumero, pagatiNelMese, ricordaChi,
  rigaPareggio, rigaSpesa, saldo, simboloDi, soloBimbe, speseDi, testoSaldo, traQuanto, visiteDi,
} from '../personal/src/lib/bimbeFamiglia.js';
import { impegniBimbe, coloreBimba } from '../personal/src/lib/bimbeScuola.js';
import { campiCosa, campiDi, daCompilare, nuovaCosa } from '../personal/src/lib/mieCose.js';

const read = (p) => readFileSync(p, 'utf8');
const anna = { id: 'a', ambito: 'bimbe', tipo: 'bimba', nome: 'Anna Prova', colore: 'viola', campi: [], registro: [] };
const giulia = { id: 'g', ambito: 'bimbe', tipo: 'bimba', nome: 'Giulia Prova', colore: 'arancio', campi: [], registro: [] };
const fam = { id: 'f', ambito: 'bimbe', tipo: 'famiglia', nome: 'Famiglia', campi: [], registro: [] };

test('spese condivise: saldo come nel mockup (47,45 € la mamma deve a Luca), divisioni, pareggio', () => {
  const r = (x) => ({ ...rigaSpesa({ data: '2026-12-10', quota: '50', ...x }) });
  const schede = [
    { ...anna, registro: [r({ cosa: 'Scarpe', importo: '59,90', pagato: 'mamma', data: '2026-12-12' }), r({ cosa: 'Pediatra', importo: '90', pagato: 'mamma', data: '2026-11-28' })] },
    { ...giulia, registro: [r({ cosa: 'Libri', importo: '43,20', pagato: 'mamma', data: '2026-12-05' }), r({ cosa: 'Nuoto', importo: '210', pagato: 'luca', quota: '60', data: '2026-12-01' })] },
    { ...fam, registro: [r({ cosa: 'Mensa', importo: '120', pagato: 'luca' })] },
  ];
  const spese = speseDi(schede);
  assert.equal(spese.length, 5);
  assert.equal(spese.find((x) => x.cosa === 'Mensa').per, 'tutte');
  // Luca: 60 (mensa) + 84 (40% nuoto) = 144 a carico della mamma; mamma: 29,95 + 45 + 21,60 = 96,55 a carico di Luca.
  assert.equal(saldo(spese), 47.45);
  assert.equal(testoSaldo(47.45), 'la mamma deve a Luca');
  assert.deepEqual(pagatiNelMese(spese, '2026-12'), { luca: 330, mamma: 103.1 });
  const p = rigaPareggio(saldo(spese), '2026-12-14');
  assert.equal(p.pagato, 'mamma'); assert.equal(p.importo, '47,45');
  schede[2].registro.push(p);
  assert.equal(saldo(speseDi(schede)), 0);
  assert.equal(testoSaldo(0), 'Siete pari');
  assert.throws(() => rigaPareggio(0, '2026-12-14'), /pari/);
  assert.throws(() => rigaSpesa({ importo: '', pagato: 'luca', data: '2026-12-10' }), /importo/);
  assert.throws(() => rigaSpesa({ importo: '5', pagato: 'zia', data: '2026-12-10' }), /pagato/);
  // passa dal controllo di salvataggio con chi ha pagato e la quota
  const salvata = campiCosa({ registro: [r({ cosa: 'X', importo: '10', pagato: 'luca', quota: '60' })] }, 'bimbe').registro[0];
  assert.equal(salvata.pagato, 'luca'); assert.equal(salvata.quota, '60'); assert.equal(salvata.importo, '10,00');
  assert.equal(campiCosa({ registro: [{ data: '2026-12-10', voce: 'X', pagato: 'zia', quota: '60' }] }, 'bimbe').registro[0].quota, undefined);
});

test('una spesa e la scheda Famiglia non diventano impegni; impegni degli adulti a parte', () => {
  const schede = [{ ...anna, registro: [rigaSpesa({ cosa: 'Scarpe', importo: '5', pagato: 'luca', data: '2026-12-14' }), { id: 'v1', data: '2026-12-14', voce: 'Verifica' }] },
    { ...fam, registro: [{ id: 'm1', data: '2026-12-14', ora: '12:30', voce: 'Impegno', note: 'Pranzo con Chiara', chi: 'mamma' }] }];
  assert.deepEqual(impegniBimbe(schede).map((x) => x.voce), ['Verifica']);
  assert.deepEqual(impegniAdulti(schede, '2026-12-14', '2026-12-14').map((x) => [x.titolo, x.chi, x.ora]), [['Pranzo con Chiara', 'mamma', '12:30']]);
  assert.deepEqual(soloBimbe(schede).map((s) => s.id), ['a']);
  assert.equal(campiCosa({ registro: [{ data: '2026-12-14', voce: 'Impegno', chi: 'mamma', accompagna: 'luca', luogo: ' Piscina  comunale ' }] }, 'bimbe').registro[0].luogo, 'Piscina comunale');
});

test('salute e documenti: visite dal registro, documenti con numero nascosto e scadenza', () => {
  const s = { ...anna, campi: campiNuovoDocumento(nuovaCosa('bimbe', 'bimba').campi, 'Tessera piscina', '2027-08-31', 'TP123456'),
    registro: [{ data: '2026-11-28', voce: 'Pediatra', luogo: 'Studio' }, { data: '2026-12-23', voce: 'Vaccino', ora: '09:30' }, { data: '2026-12-01', voce: 'Verifica' }] };
  assert.deepEqual(visiteDi([s]).map((v) => v.voce), ['Vaccino', 'Pediatra']);
  const docs = documentiDi(s).map((d) => d.nome);
  assert.ok(docs.includes("Carta d'identità") && docs.includes('Passaporto') && docs.includes('Tessera piscina'));
  const tp = documentiDi(s).find((d) => d.nome === 'Tessera piscina');
  assert.equal(tp.numero, 'TP123456'); assert.equal(nascondiNumero(tp.numero), '•••• 456');
  assert.throws(() => campiNuovoDocumento([], '', '', ''), /documento/);
  assert.equal(traQuanto(9), 'tra 9 giorni'); assert.equal(traQuanto(90), 'tra 3 mesi'); assert.equal(traQuanto(-3), 'scaduto da 3 giorni');
});

test('colore e simbolo: dodici colori per le bimbe, uno per sorella; simbolo salvato e mai mostrato come campo', () => {
  assert.equal(campiCosa({ colore: 'fragola' }, 'bimbe').colore, 'fragola');
  assert.equal(campiCosa({ colore: 'fragola' }, 'auto').colore, 'blu');
  assert.equal(coloreBimba({ colore: 'mare' }), '#0f6f8f');
  assert.equal(coloreDiAltre([anna, giulia], 'a', 'arancio')?.id, 'g');
  assert.equal(coloreDiAltre([anna, giulia], 'a', 'mare'), null);
  const campi = campiConSimbolo(nuovaCosa('bimbe', 'bimba').campi, 'stella');
  assert.equal(simboloDi({ campi }), 'stella');
  assert.equal(campiConSimbolo(campi, 'luna').filter((c) => c.tipo === 'simbolo').length, 1);
  const salvati = campiCosa({ campi }, 'bimbe').campi;
  assert.equal(salvati.find((c) => c.tipo === 'simbolo').valore, 'stella');
  assert.equal(campiCosa({ campi: [{ tipo: 'simbolo', valore: 'drago' }] }, 'bimbe').campi[0].valore, '');
  assert.ok(!campiDi({ ambito: 'bimbe', campi: salvati }, 'bimba').some((c) => c.tipo === 'simbolo'));
  assert.equal(daCompilare({ campi: [{ tipo: 'simbolo', valore: '' }] }), 0);
});

test('chi sta usando l\'app: Luca sempre; un account famiglia sceglie una volta su questo telefono', () => {
  const mem = new Map(); const m = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(chiSonoQui(false, [anna], m), 'luca');
  assert.equal(chiSonoQui(true, [anna], m), '');
  ricordaChi('mamma', m); assert.equal(chiSonoQui(true, [anna], m), 'mamma');
  ricordaChi('a', m); assert.equal(chiSonoQui(true, [anna], m), 'a');
  ricordaChi('sconosciuta', m); assert.equal(chiSonoQui(true, [anna], m), '');
});

test('app: cinque sezioni, fogli dal basso, niente cancellazioni, nessuna migrazione', () => {
  const app = read('personal/src/cose/AppBimbe.jsx');
  for (const t of ["['oggi', 'Oggi']", "['agenda', 'Agenda']", "['spese', 'Spese']", "['salute', 'Salute']", "['documenti', 'Documenti']"]) assert.ok(app.includes(t), t);
  assert.match(app, /role="dialog" aria-modal="true"/);
  assert.match(app, /e\.key === 'Escape'/);
  assert.match(app, /!\(eBimba && t === 'spese'\)/, 'le bimbe non vedono le spese');
  assert.doesNotMatch(app, /\.delete\(|from\('/);
  const css = read('personal/src/cose/bimbe.css');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /min-height: 44px/);
  assert.ok(!readdirSync('supabase/archivio/migrations').some((f) => f > '20261206120000_bimbe_famiglia.sql'), 'nessuna migrazione');
});
