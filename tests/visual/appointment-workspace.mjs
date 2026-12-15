import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='tests/visual/results-appointment-workspace';await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort'],{stdio:'ignore'});
try{
 for(let i=0;i<80;i++){try{if((await fetch('http://127.0.0.1:5173')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 for(const engine of (process.env.CHROMIUM_EXECUTABLE?['chromium']:['chromium','webkit'])){
  const browser=await({chromium,webkit}[engine]).launch(process.env.CHROMIUM_EXECUTABLE&&engine==='chromium'?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{});
  for(const width of [375,768,1024,1440]){
   const context=await browser.newContext({viewport:{width,height:900},timezoneId:'Europe/Rome'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.emulateMedia({reducedMotion:'reduce'});
   await page.clock.install({time:new Date('2026-10-21T06:00:00Z')});
   await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
   const open=async(suffix='')=>{
    await page.goto('http://127.0.0.1:5173/tests/visual/appointment-workspace.html?agenda=1&agendaDate=2026-10-23&agendaView=giorno'+suffix);
    const card=page.locator('[data-appointment-id="3"]');await card.evaluate(el=>el.scrollIntoView({block:'center'}));await card.click();await page.getByLabel('Prestazione 1',{exact:true}).waitFor();
   };
   const ws=page.getByRole('region',{name:'Scheda appuntamento'}),section=name=>ws.locator('details.appointment-form-section').filter({has:page.locator('summary > span',{hasText:name})});
   await open();
   assert.equal(await ws.getByRole('navigation').count(),1);assert.equal(await ws.locator('.plan-drilldown,.appointment-embedded-form,.appointment-document-editor').count(),0);
   assert.equal(await page.getByLabel('Prestazione 1',{exact:true}).isVisible(),true);assert.equal(await page.getByLabel('Prezzo prestazione 1 (€)',{exact:true}).isVisible(),true);
   assert.equal(await page.getByRole('button',{name:'Chiudi appuntamento',exact:true}).evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}),true);
   assert.equal(await page.getByRole('navigation',{name:'Azioni paziente e appuntamento'}).getByRole('button',{name:'WhatsApp',exact:true}).isVisible(),true);
   assert.equal(await page.getByRole('button',{name:'Modifica appuntamento',exact:true}).isVisible(),true);assert.equal(await ws.getByRole('button',{name:'Concludi visita',exact:true}).isVisible(),true);
   assert.equal(await page.getByLabel('Incassato (€)').isVisible(),true);
   await ws.getByRole('button',{name:'Nuovo preventivo',exact:false}).click();
   const quoteEditor=page.getByRole('dialog',{name:'Paziente Test',exact:true});
   await quoteEditor.waitFor();
   assert.equal(await quoteEditor.getByRole('button',{name:'Invia PDF',exact:true}).isVisible(),true);
   assert.equal(await quoteEditor.getByRole('button',{name:'Invia JPG',exact:true}).isVisible(),true);
   await quoteEditor.getByRole('button',{name:'Chiudi',exact:true}).click();
   await quoteEditor.waitFor({state:'detached'});
   await page.locator('.agenda-appointment-menu-actions').evaluate(el=>el.scrollTop=0);
   await page.screenshot({path:`${out}/${engine}-${width}-apertura.png`});
   // SCHEDA-VISITA-RITOCCHI: i suggerimenti compaiono solo scrivendo e si chiudono toccando altrove.
   await page.getByLabel('Prestazione 1',{exact:true}).focus();assert.equal(await page.getByRole('listbox',{name:'Suggerimenti dal listino'}).count(),0);
   await page.getByLabel('Prestazione 1',{exact:true}).fill('Prest');await page.getByRole('listbox',{name:'Suggerimenti dal listino'}).waitFor();
   await ws.getByRole('heading',{name:'Fatto oggi',exact:true}).click();await page.getByRole('listbox',{name:'Suggerimenti dal listino'}).waitFor({state:'detached'});
   assert.equal(await ws.getByRole('button',{name:'Apri piano di cura',exact:true}).isVisible(),true);assert.equal(await ws.getByRole('button',{name:'Apri scheda',exact:true}).isVisible(),true);
   await page.getByLabel('Prestazione 1',{exact:true}).fill('Bozza conservata');
   const docs=ws.locator('details.appointment-document-access');await docs.locator('summary').first().click();
   await docs.getByRole('button',{name:'Apri Ricetta archiviata',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.__pdfReads||0),0);
   await docs.getByRole('button',{name:'Ricette',exact:true}).click();assert.equal(await docs.getByRole('button',{name:'Apri Piano test',exact:true}).count(),0);
   await docs.getByLabel('Cerca nei documenti').fill('inesistente');assert.equal(await docs.getByText('Nessun documento trovato.',{exact:true}).isVisible(),true);
   await docs.getByLabel('Cerca nei documenti').fill('');await docs.getByRole('button',{name:'Apri Ricetta archiviata',exact:true}).click();
   await page.getByRole('button',{name:'Scarica',exact:true}).waitFor();await page.getByRole('button',{name:'Chiudi anteprima documento',exact:true}).click();
   assert.equal(await page.getByLabel('Prestazione 1',{exact:true}).isVisible(),true);
   await docs.getByRole('button',{name:'Preventivi',exact:true}).click();await docs.getByRole('button',{name:'Apri Piano test',exact:true}).click();await page.getByRole('button',{name:'Anteprima senza inviare',exact:true}).click();await page.getByRole('button',{name:'Scarica',exact:true}).waitFor();await page.getByRole('button',{name:'Chiudi anteprima documento',exact:true}).click();await page.getByRole('button',{name:'Torna alla scheda',exact:true}).click();
   assert.equal(await page.getByLabel('Prestazione 1',{exact:true}).inputValue(),'Bozza conservata');
   await page.screenshot({path:`${out}/${engine}-${width}-documenti.png`});await docs.locator('summary').first().click();

   await page.getByLabel('Prestazione 1',{exact:true}).fill('Igiene manuale');await page.getByLabel('Prezzo prestazione 1 (€)',{exact:true}).fill('85');
   const pay=section('Incasso');await pay.getByLabel('Incassato (€)').fill('25');await pay.getByLabel('Metodo',{exact:true}).selectOption('Carta');await pay.locator('summary').first().click();
   const quote=section('Preventivo');await quote.locator('summary').first().click();await quote.getByLabel('Titolo preventivo').fill('Preventivo prova');await quote.getByLabel('Voce preventivo 1',{exact:true}).fill('Voce manuale');await quote.getByLabel('Prezzo voce preventivo 1 (€)',{exact:true}).fill('90');await quote.getByRole('button',{name:'+ Altra voce preventivo',exact:true}).click();await quote.getByLabel('Voce preventivo 2',{exact:true}).fill('Prestazione listino');assert.equal(await quote.getByLabel('Prezzo voce preventivo 2 (€)',{exact:true}).inputValue(),'120');await quote.locator('summary').first().click();
   const med=section('Ricetta e documenti');await med.locator('summary').first().click();await med.getByLabel('Farmaco 1',{exact:true}).fill('Farmaco sintetico');await med.getByLabel('Posologia 1').fill('Posologia di prova');await med.locator('summary').first().click();await med.locator('summary').first().click();assert.equal(await med.getByLabel('Farmaco 1',{exact:true}).inputValue(),'Farmaco sintetico');
   await med.getByRole('button',{name:'Genera PDF',exact:true}).click();await med.getByRole('button',{name:'Apri anteprima',exact:true}).waitFor();
   await med.getByLabel('Tipo documento').selectOption('diagnostica');await med.getByLabel('Esami richiesti').fill('Ecografia di prova');await med.getByLabel('Quesito clinico',{exact:true}).fill('Quesito sintetico');await med.getByRole('button',{name:'Genera PDF',exact:true}).click();await med.getByRole('button',{name:'Apri anteprima',exact:true}).waitFor();
   await page.screenshot({path:`${out}/${engine}-${width}-campi-documento.png`});await med.locator('summary').first().click();
   assert.equal(await page.getByLabel('Prestazione 1',{exact:true}).inputValue(),'Igiene manuale');await pay.locator('summary').first().click();assert.equal(await pay.getByLabel('Incassato (€)').inputValue(),'25');
   assert.equal(await page.evaluate(()=>window.__payments.length),0);await page.screenshot({path:`${out}/${engine}-${width}-compilazione.png`});
   await ws.getByRole('button',{name:'Concludi visita',exact:true}).evaluate(el=>{el.click();el.click()});await page.locator('.appointment-workspace-sheet').waitFor({state:'detached'});
   const saved=await page.evaluate(()=>({plans:window.__plans,payments:window.__payments,calls:window.__saveCalls}));assert.equal(saved.calls,1);assert.equal(saved.plans[0].voci[0].prezzo,85);assert.equal(saved.plans[0].voci[0].eseguita,false);assert.equal(saved.plans[0].voci[0].incassata,false);assert.equal(saved.plans[1].voci.length,2);assert.equal(saved.payments[0].pianoId,20);assert.equal(saved.payments[0].metodo,'Carta');assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden');
   const savedCard=page.locator('[data-appointment-id="3"]');await savedCard.evaluate(el=>el.scrollIntoView({block:'center'}));await savedCard.click();await ws.locator('.appointment-document-access > summary').click();await ws.getByRole('button',{name:'Apri Preventivo prova',exact:true}).waitFor();await page.getByRole('button',{name:'Chiudi appuntamento',exact:true}).click();
   await open('&empty=1');await page.getByLabel('Prestazione 1',{exact:true}).fill('Prestazione listino');assert.equal(await page.getByLabel('Prezzo prestazione 1 (€)',{exact:true}).inputValue(),'120');await page.getByLabel('Incassato (€)').fill('10');await ws.getByRole('button',{name:'Concludi visita'}).click();await page.locator('.appointment-workspace-sheet').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.__payments[0].pianoId===window.__plans[0].id),true);
   await open('&empty=1');await section('Preventivo').locator('summary').first().click();await page.getByLabel('Voce preventivo 1',{exact:true}).fill('Solo preventivo');await page.getByLabel('Prezzo voce preventivo 1 (€)',{exact:true}).fill('200');await page.getByLabel('Incassato (€)').fill('20');await page.getByLabel('Collega incasso').selectOption('quote');await ws.getByRole('button',{name:'Concludi visita'}).click();await page.locator('.appointment-workspace-sheet').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.__plans.length===1&&window.__payments[0].pianoId===window.__plans[0].id),true);
   await open('&empty=1');
   await page.getByLabel('Prestazione 1',{exact:true}).fill('Impianto');await page.getByLabel('Totale impianto 1 (€)',{exact:true}).fill('1800.99');
   assert.equal(await ws.locator('.appointment-primary-fields .appointment-tooth-picker').count(),0,'niente odontogramma nelle prestazioni di oggi');await page.getByLabel('Dente prestazione 1 (facoltativo)',{exact:true}).fill('16');
   assert.equal(await ws.getByText('Corona composito ceramica',{exact:true}).isVisible(),true);assert.equal((await ws.locator('.appointment-implant-preview > div').filter({hasText:'Corona composito ceramica'}).locator('b').textContent()).replace(/[^0-9]/g,''),'115099');
   assert.equal(await ws.getByRole('button',{name:'Duplica prestazione 1',exact:true}).count(),0);await ws.getByRole('button',{name:'+ Altra prestazione',exact:true}).click();await page.getByLabel('Prestazione 2',{exact:true}).fill('Impianto');await page.getByLabel('Totale impianto 2 (€)',{exact:true}).fill('1800.99');await page.getByLabel('Dente prestazione 2 (facoltativo)',{exact:true}).fill('26');assert.equal(await page.getByLabel('Dente prestazione 1 (facoltativo)',{exact:true}).inputValue(),'16');
   await page.getByLabel('Incassato (€)').fill('100');await page.screenshot({path:`${out}/${engine}-${width}-impianto.png`});
   await ws.getByRole('button',{name:'Concludi visita',exact:true}).click();await page.locator('.appointment-workspace-sheet').waitFor({state:'detached'});
   const implants=await page.evaluate(()=>({plans:window.__plans,payments:window.__payments}));assert.equal(implants.plans.length,1);assert.equal(implants.plans[0].voci.length,6);assert.equal(implants.plans[0].voci[2].prezzo,1150.99);assert.equal(implants.plans[0].voci[5].dente,'26');assert.equal(implants.payments[0].pianoId,implants.plans[0].id);
   await open('&empty=1');await section('Ricetta e documenti').locator('summary').first().click();const favorites=ws.locator('.appointment-drug-favorites');await favorites.locator('summary').click();await favorites.getByRole('button',{name:'Amoxicillina 1 g',exact:true}).click();assert.equal(await page.getByLabel('Farmaco 1',{exact:true}).inputValue(),'Amoxicillina 1 g');assert.equal(await page.getByLabel('Posologia 1',{exact:true}).inputValue(),'1 compressa ogni 8 ore');await page.getByLabel('Farmaco 1',{exact:true}).fill('Paracetamolo 1000 mg');assert.equal(await page.getByLabel('Posologia 1',{exact:true}).inputValue(),'1 compressa ogni 8 ore, al bisogno');await page.screenshot({path:`${out}/${engine}-${width}-farmaci.png`});
   await open('&fail=1');await page.getByLabel('Prestazione 1',{exact:true}).fill('Resta qui');await page.getByLabel('Prezzo prestazione 1 (€)',{exact:true}).fill('30');await ws.getByRole('button',{name:'Concludi visita'}).click();await ws.getByRole('alert').waitFor();assert.equal(await page.getByLabel('Prestazione 1',{exact:true}).inputValue(),'Resta qui');assert.equal(await page.locator('.appointment-workspace-sheet').isVisible(),true);
   await open('&vertical=fisioterapista');await section('Ricetta e documenti').locator('summary').first().click();assert.equal(await page.getByLabel('Tipo documento').locator('option[value="ricetta"]').count(),0);assert.equal(await page.getByLabel('Tipo documento').locator('option[value="diagnostica"]').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const label of ['Chiama','WhatsApp','Sposta','Annulla appuntamento'])assert.equal(await page.getByRole('navigation',{name:'Azioni paziente e appuntamento'}).getByRole('button',{name:label,exact:true}).isVisible(),true);
   assert.equal(await page.locator('.agenda-appointment-menu-header').getByRole('button',{name:'Modifica appuntamento',exact:true}).isVisible(),true);
   await page.getByRole('button',{name:'Annulla appuntamento',exact:true}).click();const cancel=page.getByRole('dialog',{name:'Annulla appuntamento',exact:true});await cancel.waitFor();await page.screenshot({path:`${out}/${engine}-${width}-annulla.png`});await cancel.getByRole('button',{name:"Tieni l'appuntamento",exact:true}).click();await cancel.waitFor({state:'detached'});
   await page.getByRole('button',{name:'Chiudi appuntamento',exact:true}).click();
   await open('&voci=1');const stato=n=>ws.getByRole('button',{name:new RegExp('^Otturazione 36: '+n)});
   await stato('Da fare').click();await stato('In corso').waitFor();await page.screenshot({path:`${out}/${engine}-${width}-in-corso.png`});await stato('In corso').click();await stato('Fatto oggi').waitFor();await stato('Fatto oggi').click();await stato('Da fare').waitFor();
   await ws.getByRole('button',{name:'Apri piano di cura',exact:true}).click();await page.locator('.appointment-workspace-sheet').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.__openedTab),'piani');
   // HOME-AGENDA-CENTRIC (PO 2026-11-07): su telefono niente tasto +; si tocca un orario libero e si sceglie cosa creare.
   if(width<720){
    assert.equal(await page.getByRole('button',{name:'Nuovo',exact:true}).count(),0);
    const freeSlot=page.locator('[data-agenda-date="2026-10-23"][data-agenda-slot="15:00"]');await freeSlot.evaluate(el=>el.scrollIntoView({block:'center'}));await freeSlot.click();
    const chooser=page.getByRole('dialog',{name:'Crea',exact:true});await chooser.waitFor();
    assert.equal(await chooser.getByRole('button',{name:'Impegno',exact:true}).isVisible(),true);
    await chooser.getByRole('button',{name:'Appuntamento paziente',exact:true}).click();
   }else{
    // Computer e tablet: invariati, resta il tasto Nuovo.
    await page.getByRole('button',{name:'Nuovo',exact:true}).click();
    await page.getByRole('button',{name:'Appuntamento',exact:true}).click();
   }
   const booking=page.getByRole('dialog',{name:'Nuovo appuntamento',exact:true});
   await booking.waitFor();
   const geometry=await booking.evaluate(el=>({top:el.getBoundingClientRect().top,animation:getComputedStyle(el).animationName,focused:el.contains(document.activeElement)}));
   assert.ok(geometry.top<=25,'booking opens near the top');assert.equal(geometry.animation,'none');assert.equal(geometry.focused,false,'keyboard is not opened automatically');
   await booking.getByRole('button',{name:'+ Nuovo paziente',exact:true}).click();
   await booking.getByLabel('Nome nuovo paziente',{exact:true}).fill('Nuovo');await booking.getByLabel('Cognome nuovo paziente',{exact:true}).fill('Sintetico');await booking.getByLabel('Telefono nuovo paziente').fill('3331112233');
   await booking.getByRole('button',{name:'Crea e seleziona',exact:true}).click();
   assert.equal(await booking.getByText('Nuovo Sintetico',{exact:true}).isVisible(),true);
   assert.equal(await page.evaluate(()=>window.__patients.filter(p=>p.nome==='Nuovo'&&p.cognome==='Sintetico'&&p.telefono==='3331112233').length),1);
   assert.equal(await booking.getByRole('group',{name:'Tipo visita e colore'}).getByRole('button',{name:'Visita',exact:true}).count(),1);
   await booking.getByLabel('Prestazione da aggiungere al piano').fill('Prestazione prenotata');
   await booking.getByLabel('Prezzo prestazione nel piano').fill('125');
   await booking.getByRole('button',{name:'Salva',exact:true}).click();await booking.waitFor({state:'detached'});
   assert.equal(await page.evaluate(()=>window.__plans.filter(p=>p.voci.some(v=>v.prestazione==='Prestazione prenotata'&&v.prezzo===125)).length),1);
   const savedAppointment=await page.evaluate(()=>window.__appointments.find(a=>a.id!==3));assert.equal('bookingPrice' in savedAppointment,false);

   assert.deepEqual(errors,[]);await context.close();console.log(`${engine}/${width}: immediate fields, collapsible drafts, PDFs, single save, actual plan ID, error retention and vertical gate OK`);
  }await browser.close();
 }
}finally{server.kill()}
