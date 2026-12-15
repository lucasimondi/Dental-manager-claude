import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Agenda from '../../src/components/Agenda.jsx';
import AppointmentWorkspace from '../../src/components/AppointmentWorkspace.jsx';
import { persistBookingTreatment, persistAppointmentEntry } from '../../src/lib/appointmentEntry.js';
import { appointmentPatientAction } from '../../src/lib/appointmentQuickHub.js';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/components/PremiumVisualSystem.css';
const patient={id:7,nome:'Paziente',cognome:'Test',telefono:'3330000000',email:'test@example.invalid'};
const quoteDocuments=[];
const documentClient={
 auth:{getSession:async()=>({data:{session:{user:{id:'synthetic-user',app_metadata:{studio_id:'synthetic-studio'}}}}})},
 from(table){
  let filters=[],payload,single=false,offset=0,end=49;
  const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},or(){return q},range(a,b){offset=a;end=b;return q},single(){single=true;return q},upsert(row){payload=row;return q},update(row){payload=row;return q},
   then(resolve,reject){return Promise.resolve().then(async()=>{
    if(table==='preventivi'){
     if(payload?.pdf_base64&&!quoteDocuments.some(d=>d.id===payload.id))quoteDocuments.push({...payload,archiviato:false,created_at:new Date().toISOString()});
     const rows=quoteDocuments.filter(row=>filters.every(([k,v])=>row[k]===v));
     return {data:single?rows[0]:rows.slice(offset,end+1),error:null};
    }
    if(single){window.__pdfReads=(window.__pdfReads||0)+1;const {buildRicettaPdf}=await import('../../src/lib/documenti/pdfLayout.js');return {data:{pdf_base64:buildRicettaPdf({si:{nome:'Studio test'},paziente:patient,data:'2026-10-20',farmaci:[{farmaco:'Farmaco sintetico',posologia:'Di prova'}]}).dataUrl},error:null};}
    return {data:[{id:55,paziente_id:7,paziente_nome:'Paziente Test',tipo:'ricetta',titolo:'Ricetta archiviata',data:'2026-10-20'}],error:null};
   }).then(resolve,reject)}
  };return q;
 }
};
const settings={oraInizio:8,oraFine:20,slotMin:30,durataDefault:30,hiddenWeekdays:[]};
function Fixture(){
 const [patients,setPatients]=useState([patient]);
 window.__patients=patients;
 const [appointments,setAppointments]=useState([{id:3,pazienteId:7,data:'2026-10-23',ora:'10:00',durata:60,tipo:'Visita',stato:'confermato'}]);
 const [plans,setPlans]=useState(new URLSearchParams(location.search).has('empty') ? [] : [{id:20,pazienteId:7,titolo:'Piano test',data:'2026-10-21',stato:'attivo',voci:new URLSearchParams(location.search).has('voci')?[{prestazione:'Otturazione',dente:'36',prezzo:90,eseguita:false}]:[],sconto:0,scontoTipo:'pct'}]);
 const [payments,setPayments]=useState([]),[record,setRecord]=useState(null);
 window.__plans=plans;window.__payments=payments;window.__appointments=appointments;
 const open=(p,a,action)=>{const target=appointmentPatientAction(p,a,action);if(target)setRecord({...target,patient:p,documentRequest:target.documentType?{type:target.documentType,requestId:'fixture-'+action}:null})};
 return <div className="app-shell--mobile" style={{display:'flex',height:'100dvh',flexDirection:'column'}}><main style={{display:'flex',flex:1,minHeight:0,padding:6}}><Agenda plans={plans} pricelist={[{id:1,nome:'Prestazione listino',prezzo:120}]} onSaveBookingTreatment={async args=>persistBookingTreatment({...args,db:{getById:async(k,id)=>k==='dm_p'?window.__patients.find(p=>String(p.id)===String(id)):window.__plans.find(p=>String(p.id)===String(id)),getAll:async()=>window.__plans,insert:async(k,row)=>({...row,id:777}),update:async(k,id,row)=>{Object.assign(window.__plans.find(p=>String(p.id)===String(id)),row)}},onApplied:row=>setPlans(curr=>curr.some(p=>p.id===row.id)?curr.map(p=>p.id===row.id?row:p):[...curr,row])})} patients={patients} setPatients={setPatients} appointments={appointments} setAppointments={setAppointments} impegni={[]} appTypes={[{id:1,nome:'Visita',colore:'#2563eb'},{id:2,nome:'Visita',colore:'#2563eb'},{id:3,nome:'Visita',colore:'#2563eb'}]} si={{vertical:'dentistico',agenda_settings:settings}} features={{}} renderAppointmentWorkspace={(p,a,onClose,onBusyChange,registerClose)=><AppointmentWorkspace documentClient={documentClient} patient={p} appointment={a} plans={plans} onBusyChange={onBusyChange} registerClose={registerClose} setPlans={setPlans} onNoShow={async()=>{}} onOpenPatient={tab=>{window.__openedTab=tab}} onSave={async draft=>{
    window.__saveCalls=(window.__saveCalls||0)+1;
    if(new URLSearchParams(location.search).has('fail'))throw new Error('Errore di prova');
    let nextId=100+plans.length;
    await new Promise(r=>setTimeout(r,150));
    const db={getById:async(key,id)=>key==='dm_p'?p:key==='dm_a'?a:plans.find(x=>x.id===id),getAll:async()=>plans,insert:async(key,row)=>({...row,id:key==='dm_py'?900:nextId++}),update:async(key,id,row)=>{Object.assign(plans.find(x=>x.id===id),row)}};
    const result=await persistAppointmentEntry({db,patient:p,appointment:a,draft,onApplied:(kind,row)=>{const setter=kind==='plan'?setPlans:setPayments;setter(current=>current.some(x=>x.id===row.id)?current.map(x=>x.id===row.id?row:x):[...current,row])}});return result;
  }} pricelist={[{id:1,nome:'Prestazione listino',prezzo:120}]} si={{vertical:new URLSearchParams(location.search).get('vertical')||'dentistico'}} onClose={onClose}/>} onPatientAction={open} onOpenPatient={p=>setRecord({patient:p,tab:'info'})} /></main>{record&&<div>Scheda paziente richiesta</div>}</div>
}
createRoot(document.getElementById('root')).render(<Fixture/>);
