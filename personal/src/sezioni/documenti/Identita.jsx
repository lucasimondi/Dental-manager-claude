// IDENTITA-NUOVA (PO 2026-12-10, passo 3, mockup «Identità»): i documenti d'identità delle persone di casa.
// IDENTITA-TESSERE (PO 2026-12-11: "tessere visibili belle ordinate … cancellabili … troppi documenti …
// come fosse esattamente un documento valido intero … cliccandolo la pagina del documento con PIN e info
// copiabili"): ogni tessera mostra l'immagine vera del documento, intera; una tessera per persona e tipo
// (le altre copie restano nella scheda); ordine fisso per persona e tipo; «Modifica» toglie un documento da
// Identità (va fra i Documenti vecchi, si può ripristinare: nulla si cancella); un tocco apre la scheda.
import { useEffect, useMemo, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { documentiPersonali } from '../../lib/archivio.js';
import { archiviaPersonale } from '../../lib/portafoglio.js';
import { vociIdentita, bollino, riepilogoIdentita, nomeBreve } from '../../lib/identita.js';
import { raggruppaTessere, ordinaTessere } from '../../lib/tessere.js';
import { preparaFile, comeFile, inviaCon, scaricaDocumento } from '../../lib/condividi.js';
import { titoloDoc, tokenSessione } from '../../ui.jsx';
import { IconaPiu, IconaFreccia, IconaCuore } from '../../Icone.jsx';
import { Glifo, Stato, Spunta, scadenzaTessera, useImmagineDocumento } from './TessereUi.jsx';
import './documentiNuovo.css';

const MASSIMO_INVIO = 10;
const nomeDi = (v) => v.nomeCategoria || titoloDoc(v);

function Tessera({ v, modo, scelta, piena, onApri, onScegli, onTogli }) {
  const [el, src] = useImmagineDocumento(v);
  const b = bollino(v);
  const nome = nomeDi(v);
  const chi = nomeBreve(v._persona);
  const props = modo === 'invia'
    ? { role: 'checkbox', 'aria-checked': scelta, 'aria-label': `Seleziona ${nome} di ${chi}`, disabled: !scelta && piena, onClick: onScegli }
    : { 'aria-label': `${nome} di ${chi}, ${b.testo.toLowerCase()}`, onClick: onApri, disabled: modo === 'modifica' };
  return (
    <div className={`ppi-cella${modo === 'modifica' ? ' in-modifica' : ''}`}>
      <button type="button" className={`ppi-tessera t-${v.tipo} s-${b.stato}${src ? ' con-immagine' : ''}${scelta ? ' scelta' : ''}`} {...props}>
        <span ref={el} className="ppi-foto">
          {src ? <img src={src} alt="" /> : <span className="ppi-segnaposto"><Glifo tipo={v.tipo} /></span>}
          {v.copie.length > 0 && <span className="ppi-copie">{v.copie.length + 1} copie</span>}
          {modo === 'invia' && <span className="ppi-spunta" aria-hidden="true">{scelta && <Spunta />}</span>}
        </span>
        <span className="ppi-fascia">
          <strong className="ppi-nome">{nome}</strong>
          <span className="ppi-data">{scadenzaTessera(v)}</span>
          <Stato b={b} />
        </span>
      </button>
      {modo === 'modifica' && (
        <button type="button" className="ppi-togli" aria-label={`Togli ${nome} di ${chi} da Identità`} onClick={onTogli}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12h10" /></svg>
        </button>
      )}
    </div>
  );
}

export function PaginaIdentita({ ctx, persona: personaIniziale = null }) {
  const { esegui, apri, versione, impostazioni, aggiorna, mostra } = ctx;
  const persone = useMemo(() => impostazioni?.persone || [], [impostazioni?.persone]);
  const categorie = impostazioni?.categorie || [];
  const [docs, setDocs] = useState(null);
  const [persona, setPersona] = useState(personaIniziale && persone.includes(personaIniziale) ? personaIniziale : null);
  const [modo, setModo] = useState(null); // null | 'invia' | 'modifica'
  const [scelti, setScelti] = useState([]);
  const [files, setFiles] = useState(null);
  const [tolti, setTolti] = useState([]); // tolti adesso: spariscono subito, anche prima del ricaricamento
  useEffect(() => { let vivo = true; esegui(async () => { const d = await documentiPersonali(archivioDb); if (vivo) { setDocs(d); setTolti([]); } }); return () => { vivo = false; }; }, [esegui, versione]);
  const voci = useMemo(() => vociIdentita(docs, { persone, categorie }).filter((v) => !tolti.includes(v.id)), [docs, persone, categorie, tolti]);
  const tessere = useMemo(() => ordinaTessere(raggruppaTessere(voci), persone), [voci, persone]);
  const visibili = tessere.filter((v) => !persona || v._persona === persona);
  // Da rinnovare: solo la copia buona (una carta vecchia già rinnovata non chiede nulla).
  const urgenti = useMemo(() => tessere.filter((v) => v.stato === 'scaduto' || v.stato === 'in-scadenza')
    .sort((a, c) => (a.stato === c.stato ? (a.avviso?.data || '').localeCompare(c.avviso?.data || '') : a.stato === 'scaduto' ? -1 : 1)), [tessere]);
  const riepilogo = riepilogoIdentita(urgenti, persona);
  const daRinnovare = urgenti.filter((v) => !persona || v._persona === persona);

  // I file scelti si preparano subito, così il tocco su WhatsApp o Mail apre la condivisione del telefono.
  const chiave = scelti.slice().sort().join(',');
  useEffect(() => {
    setFiles(null);
    const scelte = tessere.filter((v) => scelti.includes(v.id));
    if (!scelte.length) return undefined;
    let vivo = true;
    (async () => {
      try { const token = await tokenSessione(); const fs = await Promise.all(scelte.map((v) => preparaFile(v.drive_file_id, token).then(comeFile))); if (vivo) setFiles({ chiave, fs }); } catch { if (vivo) setFiles({ chiave, errore: true }); }
    })();
    return () => { vivo = false; };
  }, [chiave, docs]); // eslint-disable-line react-hooks/exhaustive-deps
  const pronti = files && files.chiave === chiave && !files.errore;
  const invia = async (canale) => {
    try {
      const r = await inviaCon(canale, { titolo: 'Documenti personali', files: files.fs, links: tessere.filter((v) => scelti.includes(v.id)).map((v) => v.drive_url).filter(Boolean) });
      if (r === 'non_disponibile') mostra('Scegli Scarica, poi allega da Download o Drive nella tua app mail.');
    } catch (e) { mostra(e.message); }
  };
  const cambia = (id) => setScelti((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : xs.length >= MASSIMO_INVIO ? xs : [...xs, id]));
  const fine = () => { setModo(null); setScelti([]); };
  const aggiungi = (p) => apri({ tipo: 'aggiungi-documento', opzioni: { persona: p, fascicolo: 'identita', portafoglio: true } });
  const apriTessera = (v) => apri({ tipo: 'scheda-documento', id: v.id });
  // Togliere = archiviare fra i Documenti vecchi (tag storico): il documento resta nell'archivio e su Drive.
  const togli = (v) => esegui(async () => {
    await archiviaPersonale(archivioDb, v, true);
    setTolti((xs) => [...xs, v.id]);
    mostra(`${nomeDi(v)} di ${nomeBreve(v._persona)} tolto da Identità`, {
      etichetta: 'Annulla',
      fai: async () => { await archiviaPersonale(archivioDb, v, false); setTolti((xs) => xs.filter((x) => x !== v.id)); aggiorna(); return 'Rimesso in Identità'; },
    });
  });

  return (
    <div className={`ppd ppd-identita${scelti.length ? ' con-invio' : ''}`}>
      <div className="ppi-testa">
        <p className="ppd-sotto">{docs ? `${tessere.length} ${tessere.length === 1 ? 'documento' : 'documenti'} delle persone di casa` : 'Documenti delle persone di casa'}</p>
        {tessere.length > 0 && (modo
          ? <button type="button" className="ppi-fine" onClick={fine}>Fine</button>
          : <span className="ppi-azioni-testa">
            <button type="button" className="ppd-link" onClick={() => setModo('invia')}>Invia</button>
            <button type="button" className="ppd-link" onClick={() => setModo('modifica')}>Modifica</button>
          </span>)}
      </div>
      {modo === 'modifica' && <p className="ppi-aiuto">Tocca <strong>−</strong> per togliere un documento da Identità. Non si cancella: lo ritrovi in Documenti vecchi.</p>}
      {modo === 'invia' && <p className="ppi-aiuto">Scegli fino a {MASSIMO_INVIO} documenti da mandare insieme.</p>}
      {persone.length > 1 && <div className="ppd-schede" role="tablist" aria-label="Persona">
        {[[null, 'Tutti'], ...persone.map((p) => [p, nomeBreve(p)])].map(([p, nome]) => (
          <button key={p || 'tutti'} type="button" role="tab" aria-selected={persona === p} className={persona === p ? 'attiva' : ''} onClick={() => setPersona(p)}>{nome}</button>
        ))}
      </div>}
      {!modo && daRinnovare.length > 0 && (
        <section className="ppi-rinnovare" role="status" aria-label={riepilogo || 'Da rinnovare'}>
          <h2>Da rinnovare</h2>
          {daRinnovare.map((v) => (
            <button key={v.id} type="button" className="ppi-rinnova" onClick={() => apriTessera(v)}>
              <span className={`ppi-rinnova-glifo t-${v.tipo}`}><Glifo tipo={v.tipo} /></span>
              <span className="ppd-testi"><strong>{nomeDi(v)}{persona ? '' : ` di ${nomeBreve(v._persona)}`}</strong><span>{scadenzaTessera(v)}</span></span>
              <Stato b={bollino(v)} />
            </button>
          ))}
        </section>
      )}
      {docs === null && <p className="ppd-nota">Carico…</p>}
      {docs && (persona ? [persona] : persone).map((p) => {
        const sue = visibili.filter((v) => v._persona === p);
        if (modo && !sue.length) return null;
        return (
          <section key={p} className="ppd-sezione" aria-label={`Documenti di ${nomeBreve(p)}`}>
            {!persona && <h2 className="ppi-persona"><span aria-hidden="true">{nomeBreve(p).charAt(0)}</span>{nomeBreve(p)}<small>{sue.length ? `${sue.length} ${sue.length === 1 ? 'documento' : 'documenti'}` : 'nessun documento'}</small></h2>}
            <div className="ppi-portafoglio">
              {sue.map((v) => (
                <Tessera key={v.id} v={v} modo={modo} scelta={scelti.includes(v.id)} piena={scelti.length >= MASSIMO_INVIO}
                  onApri={() => apriTessera(v)} onScegli={() => cambia(v.id)} onTogli={() => togli(v)} />
              ))}
              {!modo && <button type="button" className="ppi-nuova" onClick={() => aggiungi(p)} aria-label={`Aggiungi documento di ${nomeBreve(p)}`}>
                <IconaPiu size={22} /><span>Aggiungi</span>
              </button>}
            </div>
          </section>
        );
      })}
      {!modo && <button type="button" className="ppd-carta ppd-riga" onClick={() => apri({ tipo: 'salute' })}>
        <span className="ppd-icona-tonda"><IconaCuore size={20} /></span>
        <span className="ppd-testi"><strong>La mia salute ed esami</strong><span>Referti, esami e ricette</span></span><IconaFreccia size={16} />
      </button>}
      {scelti.length > 0 && (
        <div className="ppd-invio" role="region" aria-label="Invia documenti insieme">
          <div className="ppd-invio-testa"><strong>{scelti.length === 1 ? '1 selezionato' : `${scelti.length} selezionati`}</strong><button type="button" onClick={fine}>Annulla</button></div>
          <div className="ppd-invio-tasti">
            <button type="button" className="whatsapp" disabled={!pronti} onClick={() => invia('whatsapp')}>{files ? 'WhatsApp' : 'Preparo…'}</button>
            <button type="button" disabled={!pronti} onClick={() => invia('mail')}>Mail</button>
            <button type="button" disabled={!pronti} onClick={() => files.fs.forEach((f) => scaricaDocumento(f))}>Scarica</button>
          </div>
          {files?.errore && <p role="alert">File non disponibili. Riprova dalla scheda del documento.</p>}
        </div>
      )}
    </div>
  );
}
