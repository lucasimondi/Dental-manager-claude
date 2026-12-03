import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { patientDentalOverview, isPlanParked } from '../src/lib/patientDentalOverview.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

// PIANI-STANDBY (PO 2026-12-03): "se ci sono più preventivi (piani cura), quello che non deve essere
// eseguito ma non cancellato deve potersi chiudere … etichetta standby o annullato, e quello che invece
// è da fare che abbia etichetta che sia accettato".
test('a plan in standby (stato rifiutato) keeps its to-do items apart: not pending, not on the teeth', () => {
  const plans = [
    { id: 1, pazienteId: 7, stato: 'accettato', voci: [{ prestazione: 'Estrazione', dente: '44' }] },
    { id: 2, pazienteId: 7, stato: 'rifiutato', voci: [{ prestazione: 'Scheletrato', dente: '' }, { prestazione: 'Devitalizzazione', dente: '23', eseguita: true, dataEsec: '2026-12-03' }, { prestazione: 'Estrazione semplice', dente: '23' }] },
  ];
  const model = patientDentalOverview(plans, 7);
  assert.deepEqual(model.pending.map((r) => r.name), ['Estrazione']);
  assert.deepEqual(model.parked.map((r) => r.name), ['Scheletrato', 'Estrazione semplice']);
  assert.equal(model.done.length, 1);
  assert.deepEqual(model.teeth[23], { done: 1, pending: 0 });
  assert.equal(isPlanParked(plans[1]), true);
  assert.equal(isPlanParked(plans[0]), false);
  assert.equal(isPlanParked({ stato: 'attivo' }), false);
});

test('Denti e cure: each plan header has the state (Accettato · In attesa · Standby), «+ Prestazione» and Apri/Chiudi; only existing states', () => {
  const o = read('../src/components/PatientDentalOverview.jsx');
  assert.match(o, /const PLAN_STATES = \[\['accettato','Accettato'\],\['attivo','In attesa'\],\['rifiutato','Standby'\]\];/);
  assert.match(o, /setPlans\?\.\(cur => cur\.map\(p => String\(p\.id\) === g\.id \? \{ \.\.\.p, stato \} : p\)\)/);
  assert.match(o, /const openPlan = id => aperti\[String\(id\)\] \?\? !isPlanParked/);
  assert.match(o, /isOpen\(g\) \? g\.rows\.map\(renderRow\) : \[\]/);
  assert.match(o, /canAdd && !parked && <button type="button" className="patient-dental-plan-add"/);
  assert.match(o, /onAddTreatment\(\{ tooth: dentalEntryTeeth\(selected\), planId: g\.plan\.id \}\)/);
});

test('«+ Prestazione» of a plan opens the entry form with that plan already chosen', () => {
  const b = read('../src/components/PatientWorkspaceBoundary.jsx');
  assert.match(b, /targetPlanId:options\?\.planId \?\? null/);
  assert.match(b, /targetPlanId=\{entry\.targetPlanId\}/);
  const e = read('../src/components/PatientPlanEntry.jsx');
  assert.match(e, /const target = targetPlanId != null && eligible\.find\(p => String\(p\.id\) === String\(targetPlanId\)\);/);
  assert.match(e, /useState\(target \? String\(target\.id\)/);
});

test('ticked prestazioni open Fattura or Rimborso already filled (description with tooth, voce price)', () => {
  const o = read('../src/components/PatientDentalOverview.jsx');
  assert.match(o, /onClick=\{\(\) => creaFiscale\('fattura'\)\}/);
  assert.match(o, /onClick=\{\(\) => creaFiscale\('rimborso'\)\}/);
  assert.match(o, /desc: `\$\{r\.name\}\$\{r\.dente \? ` \(d\.\$\{r\.dente\}\)` : ''\}`, importo: String\(r\.price\)/);
  const s = read('../src/components/SchedaPaz.jsx');
  assert.match(s, /onCreateFiscal=\{apriFiscaleDaPrestazioni\}/);
  assert.match(s, /<DocFiscale paz=\{paz\} plans=\{plans\} si=\{si\} iniziale=\{fiscaleIniziale\}/);
  const d = read('../src/components/DocFiscale.jsx');
  assert.match(d, /useState\(iniziale\?\.tipo === 'rimborso' \? 'rimborso' : 'fattura'\)/);
  assert.match(d, /if \(Array\.isArray\(iniziale\?\.voci\) && iniziale\.voci\.length\) setVoci\(iniziale\.voci\)/);
});
