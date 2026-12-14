// BIMBE-SCUOLA (PO 2026-12-10): orario settimanale e impegni delle bimbe nelle schede di Bimbe, nell'agenda di
// Personal e nell'agenda unica del telefono. Nessuna tabella nuova, nessuna migrazione.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  aggiungiImpegno, cambiaImpegno, campiConOrario, impegniBimbe, impegniPerAgenda, leggiOrario, lezioniDel, materiaA,
  normalizzaOrario, oraLezione, suggerimentoOrario, titoloImpegno, togliImpegno, quandoImpegno,
} from '../personal/src/lib/bimbeScuola.js';
import { campiCosa, daCompilare, nuovaCosa, testoCosa } from '../personal/src/lib/mieCose.js';

const read = (p) => readFileSync(p, 'utf8');
const orario = { giorni: 5, entrata: '08:15', uscita: '13:15', ore: [
  ['Italiano', 'Matematica', 'Inglese', 'Italiano', 'Scienze', ''],
  ['Matematica', 'Italiano', 'Matematica', 'Storia', 'Italiano', ''],
  ['Inglese', 'Scienze', 'Inglese', 'Matematica', 'Matematica', ''],
] };
const anna = () => ({ ...nuovaCosa('bimbe', 'bimba', 'Anna Rossi', 3), id: 'a1', campi: campiConOrario(nuovaCosa('bimbe', 'bimba').campi, orario), registro: [] });

test('orario: si normalizza, si salva come campo della scheda e passa dal controllo di salvataggio', () => {
  const o = normalizzaOrario('non json');
  assert.equal(o.giorni, 5); assert.equal(o.ore.length, 5);
  const brutto = normalizzaOrario({ giorni: 9, entrata: '25:00', ore: Array(20).fill(['  Mate   matica '.repeat(10)]) });
  assert.equal(brutto.giorni, 5); assert.equal(brutto.entrata, ''); assert.equal(brutto.ore.length, 10);
  assert.ok(brutto.ore[0][0].length <= 40 && !brutto.ore[0][0].includes('  '));
  const s = anna();
  assert.equal(s.campi.filter((c) => c.tipo === 'orario').length, 1);
  const salvati = campiCosa({ campi: s.campi }, 'bimbe').campi;
  const c = salvati.find((x) => x.tipo === 'orario');
  assert.equal(c.gruppo, 'orario');
  assert.deepEqual(JSON.parse(c.valore).ore[1].slice(0, 5), orario.ore[1].slice(0, 5));
  // sostituito, non duplicato
  assert.equal(campiConOrario(salvati, { ...orario, giorni: 6 }).filter((x) => x.tipo === 'orario').length, 1);
  // non conta come «da compilare», non esce in «Copia tutto»
  assert.equal(daCompilare({ campi: [c] }), 0);
  assert.doesNotMatch(testoCosa({ ...s, campi: salvati }), /"ore"/);
  // In un'altra app un campo «orario» non è speciale.
  assert.equal(campiCosa({ campi: [{ tipo: 'orario', gruppo: 'orario', etichetta: 'X', valore: 'y' }] }, 'auto').campi[0].tipo, 'testo');
});

test('lezioni del giorno, materia all\'ora di lezione, suggerimento come nel mockup', () => {
  const o = leggiOrario(anna());
  assert.deepEqual(lezioniDel(o, '2026-12-14').map((l) => l.materia), ['Italiano', 'Matematica', 'Inglese']); // lunedì
  assert.deepEqual(lezioniDel(o, '2026-12-19'), []); // sabato, 5 giorni
  assert.deepEqual(lezioniDel(o, '2026-12-20'), []); // domenica
  assert.equal(materiaA(o, '2026-12-14', 2), 'Matematica');
  assert.equal(suggerimentoOrario(anna(), '2026-12-14', '', '2').testo, "Dall'orario di Anna: lunedì 2ª ora c'è matematica");
  assert.equal(suggerimentoOrario(anna(), '2026-12-16', 'matem', '').testo, "Dall'orario di Anna: mercoledì 2ª ora c'è matematica");
  assert.equal(oraLezione(o, 2), '09:15');
});

test('impegni: aggiunti nel registro con id, ora di lezione e materia; esito, sposta e togli; ordine per giorno e ora', () => {
  const s = anna();
  s.registro = aggiungiImpegno(s, { voce: 'Verifica', materia: 'Matematica', note: 'frazioni', data: '2026-12-14', lezione: '2' });
  s.registro = aggiungiImpegno(s, { voce: 'Sport', materia: 'Nuoto', data: '2026-12-14', ora: '16:30' });
  assert.throws(() => aggiungiImpegno(s, { voce: 'Compito', data: '' }), /giorno/);
  const salvato = campiCosa({ registro: s.registro }, 'bimbe').registro;
  assert.equal(salvato[0].lezione, '2'); assert.equal(salvato[0].materia, 'Matematica'); assert.match(salvato[0].id, /^[a-z0-9]{8}$/);
  assert.equal(salvato[1].ora, '16:30'); assert.ok(!('km' in salvato[0]));
  s.registro = salvato;
  const lista = impegniBimbe([s], '2026-12-01', '2026-12-31');
  assert.deepEqual(lista.map((x) => x.voce), ['Verifica', 'Sport']);
  assert.equal(lista[0].ora, '09:15'); assert.equal(quandoImpegno(lista[0]), '2ª ora · 09:15');
  assert.equal(titoloImpegno(lista[0]), 'Verifica · Matematica');
  const fatto = cambiaImpegno(s, lista[0], { esito: '8½' });
  assert.equal(fatto.find((r) => r.id === lista[0].id).esito, '8½');
  assert.equal(togliImpegno(s, lista[1]).length, 1);
  // Le vecchie righe del registro (visite) restano valide e senza campi nuovi vuoti.
  assert.deepEqual(campiCosa({ registro: [{ data: '2026-01-10', voce: 'Pediatra', note: 'ok' }] }, 'bimbe').registro, [{ data: '2026-01-10', voce: 'Pediatra', note: 'ok' }]);
});

test('agenda: pillole con iniziale e colore della bimba, nelle due agende, solo lettura', () => {
  const s = anna(); s.colore = 'viola';
  s.registro = aggiungiImpegno(s, { voce: 'Verifica', materia: 'Matematica', data: '2026-12-14', lezione: '2' });
  const [p] = impegniPerAgenda([s], '2026-12-14', '2026-12-14');
  assert.equal(p.titolo, 'A · Verifica · Matematica · 2ª ora');
  assert.equal(p.colore, '#7a4fd0');
  assert.deepEqual(impegniPerAgenda([s], '2026-12-15', '2026-12-20'), []);
  const lib = read('src/lib/scadenzePersonali.js');
  assert.match(lib, /caricaCose\(db, 'bimbe'\)\.catch\(\(\) => \[\]\)/);
  assert.match(lib, /export function impegniBimbeDelGiorno/);
  const studio = read('src/components/Agenda.jsx');
  assert.match(studio, /\.\.\.\(isMobile \? impegniBimbeDelGiorno\(impegniBimbe, date, apriBimbe\) : \[\]\)/);
  assert.match(studio, /sectionDestination\('personal', 'bimbe'\)/);
  const personal = read('personal/src/sezioni/agenda/Agenda.jsx');
  assert.match(personal, /caricaCose\(archivioDb, 'bimbe'\)\.then/);
  assert.match(read('personal/src/sezioni/agenda/AgendaGriglia.jsx'), /\(dati\.bimbe \|\| \[\]\)\.filter\(x => x\.data === el\.day\)/);
});

test('app Bimbe: pannello scuola in cima, orario nella scheda; nessuna migrazione nuova', () => {
  const app = read('personal/src/cose/AppCose.jsx');
  assert.match(app, /idAmbito === 'bimbe' && schede\.length > 0 && <PannelloBimbe/);
  assert.match(app, /if \(g === 'orario'\) return <OrarioScuola/);
  const ui = read('personal/src/cose/BimbeScuola.jsx');
  assert.match(ui, /Oggi a scuola/); assert.match(ui, /Prossimi impegni/); assert.match(ui, /Com'è andata/);
  assert.doesNotMatch(ui, /\.delete\(|from\('/, 'si salva solo con cambia() della scheda');
  assert.ok(!readdirSync('supabase/archivio/migrations').some((f) => f > '20261206120000_bimbe_famiglia.sql' && f !== '20261214120000_bimbe_completa.sql'), 'nessuna migrazione (BIMBE-COMPLETA ha la sua)');
});
