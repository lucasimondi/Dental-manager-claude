import React from 'react';
import { fmtD } from '../lib/utils';
import './PreventivoRapido.css';

// Il prossimo passo di un piano: una riga che dice a che punto è e un solo pulsante.
// «Preparato», mai «inviato»: la condivisione del telefono non prova che il paziente l'abbia ricevuto.
export function notaPasso(passo, noto = true) {
  const q = passo.preventivo, del = q ? ` del ${fmtD(q.data)}` : '';
  const accettato = q?.accettato_il ? `Accettato il ${new Date(q.accettato_il).toLocaleDateString('it-IT')} con il preventivo N° ${q.numero}` : 'Accettato';
  switch (passo.id) {
    case 'da_inviare': return noto ? 'Preventivo non ancora preparato' : 'Preventivo da mandare al paziente';
    case 'da_rifare': return `Il piano è cambiato dopo il preventivo${del}`;
    case 'in_attesa': return `Preventivo${del}: il paziente deve rispondere`;
    case 'da_iniziare': return `${accettato}, da iniziare`;
    case 'in_corso': return `${accettato}, cure in corso`;
    default: return '';
  }
}

export default function PassoPiano({ passo, noto = true, titolo = '', onInvia, onAccetta, onPrenota }) {
  const invia = passo.id === 'da_inviare' || passo.id === 'da_rifare', prenota = passo.id === 'da_iniziare' || passo.id === 'in_corso';
  if (!passo.azione || (prenota && !onPrenota)) return null;
  return <div className={`passo-piano is-${passo.id}`} role="group" aria-label={`Prossimo passo${titolo ? `: ${titolo}` : ''}`}>
    <span>{notaPasso(passo, noto)}</span>
    <div>
      {passo.id === 'in_attesa' && <button type="button" className="is-quiet" onClick={onInvia}>Rimanda</button>}
      <button type="button" className={prenota ? 'is-quiet' : 'is-main'} onClick={invia ? onInvia : prenota ? onPrenota : onAccetta}>{passo.azione}</button>
    </div>
  </div>;
}
