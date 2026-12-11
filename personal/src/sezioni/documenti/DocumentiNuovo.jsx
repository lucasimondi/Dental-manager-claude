// DOCUMENTI-NUOVO (PO 2026-12-10, passo 3, mockup «Documenti»): con la cornice «Nuovo» Documenti si apre su
// Home · Le mie cose · Tempo · Sfoglia. Home = la casella che capisce (Chiedi: risultati come nel mockup
// «Risultati») e, a casella vuota: Da fare, Identità, Accesso rapido, Le mie cartelle, Ultimi arrivati.
// Sfoglia = la vista classica (cartelle, categorie, pratiche, recenti, Drive). Solo letture.
import { useEffect, useMemo, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { documentiRecenti, documentiPersonali, documentiPersonaliStorici } from '../../lib/archivio.js';
import { vociIdentita, bollino, nomeBreve } from '../../lib/identita.js';
import { raggruppaTessere } from '../../lib/tessere.js';
import { dataBreve, titoloDoc, colore } from '../../ui.jsx';
import { IconaPiu, IconaFreccia } from '../../Icone.jsx';
import { IconaColore } from '../../IconeColore.jsx';
import { VistaChiedi } from './Chiedi.jsx';
import { VistaCose } from './Cose.jsx';
import { VistaTempo } from './Tempo.jsx';
import { CartelleInCima } from './CartelleMie.jsx';
import './documentiNuovo.css';

export const MODO_NUOVO_KEY = 'poliedron-personal-documenti-nuovo';
export const SCHEDE_DOCUMENTI = [['home', 'Home'], ['cose', 'Le mie cose'], ['tempo', 'Tempo'], ['sfoglia', 'Sfoglia']];
const leggiScheda = () => { try { const m = localStorage.getItem(MODO_NUOVO_KEY); return SCHEDE_DOCUMENTI.some(([k]) => k === m) ? m : 'home'; } catch { return 'home'; } };
const scriviScheda = (m) => { try { localStorage.setItem(MODO_NUOVO_KEY, m); } catch { /* facoltativo */ } };
const nonClinico = (d) => d && d.fascicolo !== 'clinico_pazienti';
const euro = (n) => Number(n).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const POCO_UTILI = ['pubblicita', 'foto_video', 'corrispondenza'];

// Quanti documenti (senza i clinici): la somma delle categorie che l'app ha già caricato.
export const totaleDocumenti = (fascicoli) => (fascicoli || []).filter((f) => f.codice !== 'clinico_pazienti').reduce((s, f) => s + (Number(f.n) || 0), 0);

function Titolo({ id, children, azione }) {
  return <div className="ppd-titolo"><h2 id={id} className="ppd-h2">{children}</h2>{azione}</div>;
}

function IdentitaInCima({ ctx }) {
  const { apri, versione, impostazioni } = ctx;
  const [docs, setDocs] = useState(null);
  useEffect(() => { let vivo = true; documentiPersonali(archivioDb).then((d) => vivo && setDocs(d)).catch(() => vivo && setDocs([])); return () => { vivo = false; }; }, [versione]);
  // Una per persona e tipo (le copie stanno nella scheda), le urgenti prima.
  const voci = useMemo(() => { const tutte = vociIdentita(docs, impostazioni || {}); const buone = new Set(raggruppaTessere(tutte).map((v) => v.id)); return tutte.filter((v) => buone.has(v.id)); }, [docs, impostazioni]);
  if (!docs) return null;
  return (
    <section className="ppd-sezione" aria-labelledby="ppd-identita">
      <Titolo id="ppd-identita" azione={<button type="button" className="ppd-link" onClick={() => apri({ tipo: 'identita' })}>{voci.length ? 'Tutti' : 'Apri'}</button>}>Identità</Titolo>
      {voci.length ? (
        <div className="ppd-fila">
          {voci.slice(0, 8).map((v) => { const b = bollino(v); return (
            <button key={v.id} type="button" className="ppd-carta ppd-tessera-id" onClick={() => apri({ tipo: 'scheda-documento', id: v.id })}>
              <span className="ppd-chi">{nomeBreve(v._persona)}</span>
              <strong>{v.nomeCategoria || titoloDoc(v)}</strong>
              <span className={`ppd-bollino ${b.stato}`}>{b.testo}</span>
            </button>); })}
        </div>
      ) : <button type="button" className="ppd-carta ppd-riga" onClick={() => apri({ tipo: 'identita' })}><IconaColore id="portafoglio" size={28} /><span className="ppd-testi"><strong>Carta d’identità, patente, codice fiscale</strong><span>Aggiungili per averli sempre a portata</span></span><IconaFreccia size={16} /></button>}
    </section>
  );
}

const ACCESSI = [
  ['esplora', 'Esplora file', 'Come sul computer', 'esplora'],
  ['firmati', 'Firmati', 'Documenti firmati', 'pratiche'],
  ['revisione', 'Da valutare', 'Pagamenti, inviti', 'dafare'],
  ['fotovideo', 'Foto e video', 'Album e luoghi', 'foto'],
];

function UltimiArrivati({ ctx, onTutti }) {
  const { apri, versione } = ctx;
  const [docs, setDocs] = useState(null);
  useEffect(() => { let vivo = true; documentiRecenti(archivioDb, 12).then((d) => vivo && setDocs(d.filter((x) => nonClinico(x) && !POCO_UTILI.includes(x.fascicolo)).slice(0, 3))).catch(() => vivo && setDocs([])); return () => { vivo = false; }; }, [versione]);
  if (!docs?.length) return null;
  return (
    <section className="ppd-sezione" aria-labelledby="ppd-ultimi">
      <Titolo id="ppd-ultimi" azione={<button type="button" className="ppd-link" onClick={onTutti}>Tutti</button>}>Ultimi arrivati</Titolo>
      <div className="ppd-carta ppd-elenco">
        {docs.map((d) => (
          <button key={d.id} type="button" className="ppd-riga" onClick={() => apri({ tipo: 'documento', id: d.id })}>
            <span className="ppd-foglio" style={{ '--c': colore(d.fascicolo) }} aria-hidden="true"><i /><i /><i /></span>
            <span className="ppd-testi"><strong>{titoloDoc(d)}</strong><span>{[d.ente, dataBreve(d.data_documento || d.email_data || d.creato_il?.slice(0, 10))].filter(Boolean).join(' · ')}</span></span>
            {d.importo != null && <span className="ppd-importo">{euro(d.importo)}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

function HomeDocumenti({ ctx, onSfoglia }) {
  const { apri } = ctx;
  return (
    <div className="ppd-home">
      <IdentitaInCima ctx={ctx} />
      <section className="ppd-sezione" aria-labelledby="ppd-rapido">
        <Titolo id="ppd-rapido">Accesso rapido</Titolo>
        <div className="ppd-rapido">
          {ACCESSI.map(([tipo, nome, sotto, icona]) => (
            <button key={tipo} type="button" className="ppd-carta ppd-accesso" onClick={() => apri({ tipo })}>
              <IconaColore id={icona} size={28} /><span className="ppd-testi"><strong>{nome}</strong><span>{sotto}</span></span>
            </button>
          ))}
        </div>
      </section>
      <div className="ppd-cartelle"><CartelleInCima ctx={ctx} /></div>
      <UltimiArrivati ctx={ctx} onTutti={() => onSfoglia('recenti')} />
      <nav className="ppd-piede" aria-label="Altro nell'archivio">
        <button type="button" onClick={() => apri({ tipo: 'legal' })}>Legal</button>
        <button type="button" onClick={() => apri({ tipo: 'elenco', titolo: 'Documenti vecchi e originali', carica: () => documentiPersonaliStorici(archivioDb) })}>Documenti vecchi</button>
        <button type="button" onClick={() => apri({ tipo: 'suggerimenti-cartelle' })}>Cartelle da unire</button>
        <button type="button" onClick={() => onSfoglia('categorie')}>Categorie</button>
      </nav>
    </div>
  );
}

export function DocumentiNuovo({ ctx, Classica }) {
  const [scheda, setSchedaStato] = useState(leggiScheda);
  const [sfogliaDa, setSfogliaDa] = useState(null);
  const setScheda = (m) => { setSchedaStato(m); scriviScheda(m); };
  const sfoglia = (sotto) => { setSfogliaDa(sotto); setScheda('sfoglia'); };
  // Chi arriva da «Identità» (Oggi, Vita) trova la pagina Identità nuova.
  useEffect(() => { if (ctx.sotto === 'personali') ctx.apri({ tipo: 'identita' }); }, [ctx.sotto]); // eslint-disable-line react-hooks/exhaustive-deps
  const totale = totaleDocumenti(ctx.fascicoli);
  return (
    <div className="ppd">
      <header className="ppd-testa">
        <div><h1>Documenti</h1>{totale > 0 && <span>{totale.toLocaleString('it-IT', { useGrouping: 'always' })} documenti</span>}</div>
        <button type="button" className="ppd-piu" aria-label="Aggiungi un documento" onClick={() => ctx.apri({ tipo: 'aggiungi-documento' })}><IconaPiu size={24} /></button>
      </header>
      <div className="ppd-schede" role="tablist" aria-label="Documenti">
        {SCHEDE_DOCUMENTI.map(([k, nome]) => <button key={k} type="button" role="tab" aria-selected={scheda === k} className={scheda === k ? 'attiva' : ''} onClick={() => { setSfogliaDa(null); setScheda(k); }}>{nome}</button>)}
      </div>
      {scheda === 'home' && <VistaChiedi ctx={ctx} segnaposto="Chiedi o cerca: «bollette luce 2025»" home={<HomeDocumenti ctx={ctx} onSfoglia={sfoglia} />} />}
      {scheda === 'cose' && <VistaCose ctx={ctx} />}
      {scheda === 'tempo' && <VistaTempo ctx={ctx} />}
      {scheda === 'sfoglia' && <Classica key={sfogliaDa || 'sfoglia'} ctx={sfogliaDa ? { ...ctx, sotto: sfogliaDa } : { ...ctx, sotto: null }} />}
    </div>
  );
}
