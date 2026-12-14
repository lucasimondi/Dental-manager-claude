// Synthetic integration fixture; no account, real patient, network writes or production data.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import PatientWorkspaceBoundary from '../../src/components/PatientWorkspaceBoundary.jsx';
import { persistPatientEntry } from '../../src/lib/appointmentEntry.js';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/components/PremiumVisualSystem.css';
import { setListiniCorrenti } from '../../src/lib/listini.js';
const patient = {id:7,nome:'Paziente',cognome:'Sintetico',telefono:'0000000000',cf:'CODICE-TEST'};
const params = new URLSearchParams(location.search);
// LISTINI-CONVENZIONI: ?listino=1 = paziente con il listino sintetico «Convenzione Test».
if (params.get('listino') === '1') { patient.listinoId = 9; setListiniCorrenti([{id:9,nome:'Convenzione Test',prezzi:{1:40,2:70},vociExtra:[{nome:'Modifica scheletrato',cat:'Protesi',prezzo:350}]}]); }
const count = Number(params.get('plans') || 0);
let stored = Array.from({length:count},(_,i)=>({id:20+i,pazienteId:7,titolo:`Piano ${i+1}`,stato:'attivo',data:'2026-11-01',sconto:Number(params.get('discount')||0),scontoTipo:'eur',voci:params.get('seed')==='1'?[{prestazione:'Controllo precedente',prezzo:60,dente:'36',eseguita:false}]:[]}));
if (['1','2'].includes(params.get('history'))) stored = [{id:20,pazienteId:7,titolo:'Piano di cura',stato:'attivo',data:'2026-10-01',sconto:0,voci:[
 {prestazione:'Otturazione estetica',dente:'36',prezzo:100,eseguita:true,dataEsec:'2026-10-20'},
 {prestazione:'Igiene professionale',dente:'',prezzo:85,eseguita:true,dataEsec:'2026-10-15'},
 {prestazione:'Otturazione estetica',dente:'16',prezzo:100,eseguita:true,dataEsec:'2026-10-05'},
 {prestazione:'Corona',dente:'36',prezzo:500,eseguita:false},
 {prestazione:'Otturazione estetica',dente:'46',prezzo:100,eseguita:false},
]}];
// PREVENTIVO-DA-PRESTAZIONI: a second plan, to check quotes across plans and «Tutto il piano».
if (params.get('history') === '2') stored = [...stored, {id:21,pazienteId:7,titolo:'Prestazioni occasionali',stato:'attivo',data:'2026-11-05',sconto:0,voci:[
 {prestazione:'Estrazione complessa',dente:'45',prezzo:150,eseguita:false},
 {prestazione:'Estrazione complessa',dente:'32',prezzo:150,eseguita:false},
]}];
window.__writes = [];
const db = {getById:async(table,id)=>table==='dm_p'?patient:stored.find(p=>p.id===id),getAll:async()=>stored,
 insert:async(table,payload)=>{await new Promise(r=>setTimeout(r,250));if(window.__failSave)throw Error('Errore sintetico');const saved={...payload,id:100+window.__writes.length};stored.push(saved);window.__writes.push({table,...saved});return saved;},
 update:async(table,id,payload)=>{const saved={...payload,id};stored=stored.map(p=>p.id===id?saved:p);window.__writes.push({table,...saved});}};
if (params.get('keyboard') === 'test') {
 const viewport = new EventTarget(); Object.assign(viewport,{height:740,offsetTop:0});
 Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});
 window.addEventListener('message',event=>{if(event.source !== window.parent || event.data?.type !== 'test-keyboard')return;viewport.height=event.data.open?340:740;viewport.offsetTop=event.data.open?35:0;viewport.dispatchEvent(new Event('resize'));});
}
function Fixture() {
 const [plans,setPlans] = useState(stored);
 const save = async(patient,draft)=>{let savedPlan;const result=await persistPatientEntry({db,patient,draft,onApplied:(kind,row)=>{savedPlan=row;setPlans([...stored]);}});return {...result,savedPlan};};
 return <PatientWorkspaceBoundary paz={patient} plans={plans} setPlans={setPlans} payments={[]} appointments={[]} si={{nome:'Studio Test',vertical:'dentistico'}} saldiPiani={{}} pricelist={[{id:1,nome:'Igiene professionale',cat:'Prevenzione',cod:'IG1',prezzo:85},{id:2,nome:'Otturazione estetica',cat:'Conservativa',prezzo:100},{id:3,nome:'Visita di controllo',cat:'Visite',prezzo:0}]} features={{patientWorkspaceV2:params.get('v2')==='1'}} onClose={()=>{}} onNuovoPiano={()=>{}} onSavePatientEntry={save} />;
}
createRoot(document.getElementById('root')).render(<Fixture />);
