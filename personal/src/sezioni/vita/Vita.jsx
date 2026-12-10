// CORNICE-PERSONAL — «Vita»: tessere delle cose di casa e l'elenco delle altre app (mockup «C · Vita»).
// Solo lettura: la prossima scadenza viene da scadenzeHome (le stesse schede di Auto, Casa, Salute, Bimbe).
import { useEffect, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { scadenzeHome, testoScadenza } from '../../lib/mieCose.js';
import { IconaColore } from '../../IconeColore.jsx';
import { IconaFreccia } from '../../Icone.jsx';
import './vita.css';

// [id, nome, icona, azione, testo se non c'è una scadenza]
export const COSE_VITA = [
  ['casa', 'Casa', 'casa', { apri: 'casa' }, 'Utenze, catasto, manutenzioni'],
  ['auto', 'Auto', 'auto', { apri: 'auto' }, 'Bollo, revisione, tagliandi'],
  ['salute', 'Salute', 'salute', { apri: 'saluteApp' }, 'Medico, esami, controlli'],
  ['bimbe', 'Bimbe', 'bimbe', { apri: 'bimbe' }, 'Scuola, pediatra, attività'],
  ['conti', 'Soldi', 'conti', { vai: 'conti' }, 'Spese, incassi, pagamenti'],
  ['liste', 'Spesa e regali', 'liste', { apri: 'liste' }, 'Lista della spesa e idee regalo'],
];
export const ALTRE_VITA = [
  ['rubrica', 'Rubrica', 'rubrica', { apri: 'rubrica' }, 'Chi chiamare e promemoria'],
  ['banche', 'Banche', 'banche', { apri: 'banche' }, 'Conti, IBAN, carte'],
  ['personali', 'Identità', 'portafoglio', { vai: 'documenti', sotto: 'personali' }, "Carta d'identità, patente, codice fiscale"],
  ['note', 'Note', 'note', { vai: 'note' }, 'Appunti veloci'],
  ['password', 'Password', 'password', { vai: 'password' }, 'Accessi protetti'],
  ['legal', 'Pratiche e Legal', 'pratiche', { vai: 'legal' }, 'Recuperi, consulenti, aggiornamenti'],
  ['concordato', 'Concordato', 'concordato', { vai: 'concordato' }, 'Piano e scadenze'],
  ['dati', 'I miei dati', 'dati', { vai: 'dati' }, 'P.IVA, PEC, IBAN, consulenti'],
  ['foto', 'Foto e video', 'foto', { vai: 'foto' }, 'Album, anni e luoghi'],
  ['diario', 'Diario', 'diario', { vai: 'diario' }, 'Scrivere'],
  ['didattica', 'Biblioteca', 'diario', { vai: 'didattica' }, 'Studiare'],
];

export function VistaVita({ ctx }) {
  const { vai, apri, versione } = ctx;
  const [cose, setCose] = useState(null);
  useEffect(() => {
    let vivo = true;
    scadenzeHome(archivioDb).then((r) => { if (vivo) setCose(r); }).catch(() => { if (vivo) setCose({}); });
    return () => { vivo = false; };
  }, [versione]);
  const esegui = (a) => (a.apri ? apri({ tipo: a.apri }) : vai(a.vai, a.sotto || null));
  const sotto = (id, riserva) => {
    const p = cose?.[id]?.prossima;
    if (!p) return { testo: cose ? riserva : '…', stato: '' };
    return { testo: `${p.voce} · ${testoScadenza(p).split(' · ').pop()}`, stato: p.stato || '' };
  };
  return (
    <div className="ppv">
      <header className="ppv-testa">
        <h1>Vita</h1>
        <p>Le cose di casa, ognuna con la prossima cosa da sapere.</p>
      </header>
      <div className="ppv-griglia">
        {COSE_VITA.map(([id, nome, icona, azione, riserva]) => {
          const s = sotto(id, riserva);
          return (
            <button key={id} type="button" className="ppv-tessera" onClick={() => esegui(azione)}>
              <span className="ppv-icona"><IconaColore id={icona} size={28} /></span>
              <span className="ppv-testo"><strong>{nome}</strong><span className={`ppv-sotto${s.stato ? ` ${s.stato}` : ''}`}>{s.testo}</span></span>
            </button>
          );
        })}
      </div>
      <section className="ppv-elenco" aria-label="Altre app">
        {ALTRE_VITA.map(([id, nome, icona, azione, descr]) => (
          <button key={id} type="button" className="ppv-riga" onClick={() => esegui(azione)}>
            <IconaColore id={icona} size={28} />
            <span className="ppv-testo"><strong>{nome}</strong><span>{descr}</span></span>
            <IconaFreccia size={16} />
          </button>
        ))}
        <button type="button" className="ppv-riga" onClick={() => window.dispatchEvent(new CustomEvent('poliedra:apri-start'))}>
          <IconaColore id="personale" size={28} />
          <span className="ppv-testo"><strong>Tutte le app</strong><span>Google, Office, Scan, Esplora e le altre</span></span>
          <IconaFreccia size={16} />
        </button>
      </section>
    </div>
  );
}
