// OGGI-PERSONAL (PO 2026-12-10): calcoli della schermata Oggi (dati sintetici).
import test from 'node:test';
import assert from 'node:assert/strict';
import { traQuanto, prossimoImpegno, prossimiGiorni, primeDaFare, testoScadenzaDaFare, normalizzaAppOggi, leggiAppOggi, scriviAppOggi, cambiaAppOggi, APP_OGGI_KEY, APP_OGGI_PREDEFINITE } from '../personal/src/lib/oggi.js';
import { readFileSync } from 'node:fs';

const adesso = new Date(2026, 11, 10, 17, 50); // giovedì 10 dicembre 2026, 17:50
const ev = (id, data_inizio, ora_inizio, ora_fine, extra = {}) => ({ id, titolo: `Impegno ${id}`, data_inizio, data_fine: data_inizio, ora_inizio, ora_fine, tutto_il_giorno: false, ...extra });

test('traQuanto', () => {
  assert.equal(traQuanto(-1), null);
  assert.equal(traQuanto(0), 'adesso');
  assert.equal(traQuanto(40), 'tra 40 min');
  assert.equal(traQuanto(120), 'tra 2 h');
  assert.equal(traQuanto(75), 'tra 1 h 15');
});

test('prossimoImpegno: oggi più tardi, con quanto manca', () => {
  const p = prossimoImpegno([ev(1, '2026-12-10', '09:00', '10:00'), ev(2, '2026-12-10', '18:30', '19:30'), ev(3, '2026-12-11', '08:00', '09:00')], adesso);
  assert.equal(p.id, 2);
  assert.equal(p.quando, '18:30 – 19:30 · tra 40 min');
});

test('prossimoImpegno: in corso conta, finito no', () => {
  assert.equal(prossimoImpegno([ev(1, '2026-12-10', '17:30', '18:00')], adesso).quando, '17:30 – 18:00 · in corso');
  const p = prossimoImpegno([ev(1, '2026-12-10', '16:00', '17:00'), ev(3, '2026-12-11', '08:00', null)], adesso);
  assert.equal(p.id, 3);
  assert.equal(p.quando, 'Domani · 08:00');
});

test('prossimoImpegno: tutto il giorno, più giorni, niente', () => {
  assert.equal(prossimoImpegno([{ id: 9, titolo: 'Ferie', data_inizio: '2026-12-08', data_fine: '2026-12-12', tutto_il_giorno: true }], adesso).quando, 'Oggi · tutto il giorno');
  assert.equal(prossimoImpegno([ev(5, '2026-12-14', '10:00', '11:00')], adesso).quando, 'Lun 14 · 10:00 – 11:00');
  assert.equal(prossimoImpegno([ev(6, '2026-12-30', '10:00', '11:00')], adesso), null);
  assert.equal(prossimoImpegno([], adesso), null);
});

test('prossimiGiorni: i 3 giorni dopo oggi', () => {
  const g = prossimiGiorni([ev(1, '2026-12-11', '08:00'), ev(2, '2026-12-11', '12:00'), ev(3, '2026-12-13', '10:00')], adesso);
  assert.deepEqual(g.map((x) => `${x.nome} · ${x.testo}`), ['Ven · 2 impegni', 'Sab · libero', 'Dom · 1 impegno']);
});

test('testoScadenzaDaFare', () => {
  assert.equal(testoScadenzaDaFare(null, adesso), null);
  assert.deepEqual(testoScadenzaDaFare('2026-12-09', adesso), { testo: 'Scaduta ieri', stato: 'scaduta' });
  assert.deepEqual(testoScadenzaDaFare('2026-12-05', adesso), { testo: 'Scaduta da 5 giorni', stato: 'scaduta' });
  assert.deepEqual(testoScadenzaDaFare('2026-12-10', adesso), { testo: 'Scade oggi', stato: 'scaduta' });
  assert.deepEqual(testoScadenzaDaFare('2026-12-11', adesso), { testo: 'Scade domani', stato: 'vicina' });
  assert.deepEqual(testoScadenzaDaFare('2026-12-14', adesso), { testo: 'Tra 4 giorni', stato: 'vicina' });
  assert.equal(testoScadenzaDaFare('2026-12-28', adesso).testo, 'Entro lun 28/12');
});

test('primeDaFare: stesso ordine di Da fare, rimandate escluse, massimo 3', () => {
  const voci = [
    { id: 'a', titolo: 'Bassa', priorita: 'bassa' },
    { id: 'b', titolo: 'Bollo', priorita: 'media', scadenza: '2026-12-11', importo: 212 },
    { id: 'c', titolo: 'Urgente', priorita: 'alta' },
    { id: 'd', titolo: 'Rimandata', priorita: 'alta', rimanda_al: '2026-12-20' },
    { id: 'e', titolo: 'Condominio', priorita: 'media', ente: 'Condominio di prova' },
  ];
  const r = primeDaFare(voci, 3, adesso);
  assert.equal(r.totale, 4);
  assert.deepEqual(r.voci.map((v) => v.id), ['c', 'b', 'e']);
  assert.equal(r.voci[0].sotto, 'Urgente');
  assert.equal(r.voci[0].stato, 'vicina');
  assert.match(r.voci[1].sotto, /^Scade domani · 212,00/);
  assert.equal(r.voci[2].sotto, 'Condominio di prova');
  assert.deepEqual(primeDaFare([], 3, adesso), { totale: 0, voci: [] });
});

const memoria = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const VALIDI = ['conti', 'documenti', 'scan', 'personali', 'rubrica', 'auto', 'casa'];

test('Le tue app: predefinite, pulizia, massimo 4, per dispositivo', () => {
  assert.deepEqual(normalizzaAppOggi(null, VALIDI), APP_OGGI_PREDEFINITE);
  assert.deepEqual(normalizzaAppOggi(['auto', 'auto', 'nonesiste', 'casa'], VALIDI), ['auto', 'casa']);
  assert.deepEqual(normalizzaAppOggi(['conti', 'scan', 'auto', 'casa', 'rubrica'], VALIDI), ['conti', 'scan', 'auto', 'casa']);
  assert.deepEqual(normalizzaAppOggi([], VALIDI), APP_OGGI_PREDEFINITE);
  const s = memoria();
  assert.deepEqual(leggiAppOggi(VALIDI, s), APP_OGGI_PREDEFINITE);
  scriviAppOggi(['auto', 'casa'], VALIDI, s);
  assert.equal(s.m.get(APP_OGGI_KEY), '["auto","casa"]');
  assert.deepEqual(leggiAppOggi(VALIDI, s), ['auto', 'casa']);
  s.setItem(APP_OGGI_KEY, '{rotto');
  assert.deepEqual(leggiAppOggi(VALIDI, s), APP_OGGI_PREDEFINITE);
  assert.deepEqual(cambiaAppOggi(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(cambiaAppOggi(['a', 'b'], 'c'), ['a', 'b', 'c']);
  assert.deepEqual(cambiaAppOggi(['a', 'b', 'c', 'd'], 'e'), ['a', 'b', 'c', 'd']);
});

test('Le app predefinite esistono fra le app del telefono', () => {
  const home = readFileSync(new URL('../personal/src/sezioni/altro/HomeTelefono.jsx', import.meta.url), 'utf8');
  for (const id of APP_OGGI_PREDEFINITE) assert.match(home, new RegExp(`\\['${id}', `), id);
});

test('Oggi legge solo impegni personali (niente pazienti) e non scrive', () => {
  const src = readFileSync(new URL('../personal/src/sezioni/altro/Oggi.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /appuntamentiTra|patients|paziente/);
  assert.doesNotMatch(src, /\.insert\(|\.update\(|\.delete\(|cambiaStato|salva(Impegno|Appuntamento)/);
});
