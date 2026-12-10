// IDENTITA-NUOVA (PO 2026-12-10, passo 3, mockup «Identità»): i documenti d'identità delle persone di casa.
// Schede per persona, bollino di stato, riga di riepilogo, selezione e invio insieme (WhatsApp, Mail,
// Scarica). Stessi documenti e stesso invio di Personali (che resta nella vista classica). Solo letture.
import { useEffect, useMemo, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { documentiPersonali } from '../../lib/archivio.js';
import { vociIdentita, bollino, riepilogoIdentita, nomeBreve } from '../../lib/identita.js';
import { preparaFile, comeFile, inviaCon, scaricaDocumento } from '../../lib/condividi.js';
import { dataBreve, titoloDoc, tokenSessione } from '../../ui.jsx';
import { Miniatura } from '../../Miniatura.jsx';
import { IconaPiu, IconaFreccia, IconaCuore } from '../../Icone.jsx';
import './documentiNuovo.css';

const MASSIMO_INVIO = 10;
const Spunta = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

// Sotto il nome: la data che conta («scaduto il 2 mar 2026», «valido fino al 19 gen 2027»); senza data, il titolo.
function dettaglio(v) {
  if (v.avviso) return v.avviso.stato === 'scaduto' ? `Scaduto il ${dataBreve(v.avviso.data)}` : `Valido fino al ${dataBreve(v.avviso.data)}`;
  return v.nomeCategoria && titoloDoc(v) !== v.nomeCategoria ? titoloDoc(v) : 'Apri per vedere';
}

export function PaginaIdentita({ ctx, persona: personaIniziale = null }) {
  const { esegui, apri, versione, impostazioni } = ctx;
  const persone = useMemo(() => impostazioni?.persone || [], [impostazioni?.persone]);
  const categorie = impostazioni?.categorie || [];
  const [docs, setDocs] = useState(null);
  const [persona, setPersona] = useState(personaIniziale && persone.includes(personaIniziale) ? personaIniziale : null);
  const [scelti, setScelti] = useState([]);
  const [files, setFiles] = useState(null);
  useEffect(() => { let vivo = true; esegui(async () => { const d = await documentiPersonali(archivioDb); if (vivo) setDocs(d); }); return () => { vivo = false; }; }, [esegui, versione]);
  const voci = useMemo(() => vociIdentita(docs, { persone, categorie }), [docs, persone, categorie]);
  const visibili = voci.filter((v) => !persona || v._persona === persona);
  const riepilogo = riepilogoIdentita(voci, persona);

  // I file scelti si preparano subito, così il tocco su WhatsApp o Mail apre la condivisione del telefono.
  const chiave = scelti.slice().sort().join(',');
  useEffect(() => {
    setFiles(null);
    const scelte = voci.filter((v) => scelti.includes(v.id));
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
      const r = await inviaCon(canale, { titolo: 'Documenti personali', files: files.fs, links: voci.filter((v) => scelti.includes(v.id)).map((v) => v.drive_url).filter(Boolean) });
      if (r === 'non_disponibile') ctx.mostra('Scegli Scarica, poi allega da Download o Drive nella tua app mail.');
    } catch (e) { ctx.mostra(e.message); }
  };
  const cambia = (id) => setScelti((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : xs.length >= MASSIMO_INVIO ? xs : [...xs, id]));
  const aggiungi = (p) => apri({ tipo: 'carica', opzioni: { persona: p, categoria: null, fascicolo: 'identita', portafoglio: true } });

  return (
    <div className={`ppd ppd-identita${scelti.length ? ' con-invio' : ''}`}>
      <p className="ppd-sotto">Documenti delle persone di casa</p>
      {persone.length > 1 && <div className="ppd-schede" role="tablist" aria-label="Persona">
        {[[null, 'Tutti'], ...persone.map((p) => [p, nomeBreve(p)])].map(([p, nome]) => (
          <button key={p || 'tutti'} type="button" role="tab" aria-selected={persona === p} className={persona === p ? 'attiva' : ''} onClick={() => setPersona(p)}>{nome}</button>
        ))}
      </div>}
      {riepilogo && <p className="ppd-avviso" role="status"><span aria-hidden="true">!</span>{riepilogo}</p>}
      {docs === null && <p className="ppd-nota">Carico…</p>}
      {docs && (persona ? [persona] : persone).map((p) => {
        const sue = visibili.filter((v) => v._persona === p);
        return (
          <section key={p} className="ppd-sezione" aria-label={`Documenti di ${nomeBreve(p)}`}>
            {!persona && <h2 className="ppd-h2">{nomeBreve(p)}</h2>}
            <div className="ppd-carta ppd-elenco">
              {sue.map((v) => {
                const b = bollino(v);
                const on = scelti.includes(v.id);
                const nome = v.nomeCategoria || titoloDoc(v);
                return (
                  <div key={v.id} className={`ppd-doc${on ? ' scelto' : ''}`}>
                    <button type="button" className="ppd-doc-apri" onClick={() => apri({ tipo: 'documento', id: v.id })}>
                      <span className="ppd-mini"><Miniatura doc={v} /></span>
                      <span className="ppd-testi"><strong>{nome}</strong><span>{dettaglio(v)}</span></span>
                      <span className={`ppd-bollino ${b.stato}`}>{b.testo}</span>
                    </button>
                    <button type="button" className="ppd-spunta" role="checkbox" aria-checked={on} aria-label={`Seleziona ${nome} di ${nomeBreve(p)}`}
                      disabled={!on && scelti.length >= MASSIMO_INVIO} onClick={() => cambia(v.id)}><span>{on && <Spunta />}</span></button>
                  </div>
                );
              })}
              <button type="button" className="ppd-riga ppd-aggiungi" onClick={() => aggiungi(p)}><IconaPiu size={20} /><span>Aggiungi documento di {nomeBreve(p)}</span></button>
            </div>
          </section>
        );
      })}
      <button type="button" className="ppd-carta ppd-riga" onClick={() => apri({ tipo: 'salute' })}>
        <span className="ppd-icona-tonda"><IconaCuore size={20} /></span>
        <span className="ppd-testi"><strong>La mia salute ed esami</strong><span>Referti, esami e ricette</span></span><IconaFreccia size={16} />
      </button>
      {scelti.length > 0 && (
        <div className="ppd-invio" role="region" aria-label="Invia documenti insieme">
          <div className="ppd-invio-testa"><strong>{scelti.length === 1 ? '1 selezionato' : `${scelti.length} selezionati`}</strong><button type="button" onClick={() => setScelti([])}>Annulla</button></div>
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
