// IDENTITA-NUOVA (PO 2026-12-10, passo 3, mockup «Identità»): i documenti d'identità delle persone di casa.
// Schede per persona, bollino di stato, riga di riepilogo, selezione e invio insieme (WhatsApp, Mail,
// Scarica). Stessi documenti e stesso invio di Personali (che resta nella vista classica). Solo letture.
import { useEffect, useMemo, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { documentiPersonali } from '../../lib/archivio.js';
import { vociIdentita, bollino, riepilogoIdentita, nomeBreve } from '../../lib/identita.js';
import { preparaFile, comeFile, inviaCon, scaricaDocumento } from '../../lib/condividi.js';
import { dataBreve, titoloDoc, tokenSessione } from '../../ui.jsx';
import { IconaPiu, IconaFreccia, IconaCuore } from '../../Icone.jsx';
import './documentiNuovo.css';

const MASSIMO_INVIO = 10;
const Spunta = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

// IDENTITA-TESSERE (PO 2026-12-10: "Identita non mi piace devi usare sia ui pro max che grafica skill pro"):
// ogni documento è una tessera con le proporzioni di una carta d'identità e il colore del suo tipo, in un
// portafoglio a due colonne per persona. Lo stato ha sempre icona + testo (mai solo il colore).
const TIPI = [
  [/identit|cie/i, 'ci', 'Carta d’identità'],
  [/patente/i, 'patente', 'Patente'],
  [/passaport/i, 'passaporto', 'Passaporto'],
  [/fiscal|sanitari/i, 'cf', 'Codice fiscale'],
];
export function tipoTessera(v) {
  const testo = `${v.categoria || ''} ${v.nomeCategoria || ''} ${v.titolo || ''}`;
  const t = TIPI.find(([re]) => re.test(testo));
  return t ? t[1] : 'altro';
}
const GLIFI = {
  ci: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="11" r="2.2" /><path d="M5.8 16.2c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h4M14.5 13.5h3" /></>,
  patente: <><path d="M5 16l1.6-5.2A2 2 0 0 1 8.5 9.4h7a2 2 0 0 1 1.9 1.4L19 16" /><rect x="3.5" y="15" width="17" height="4" rx="1.5" /><circle cx="7.5" cy="17" r=".6" /><circle cx="16.5" cy="17" r=".6" /></>,
  passaporto: <><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="10.5" r="3.2" /><path d="M8.8 10.5h6.4M12 7.3c-1.2 1.5-1.2 4.9 0 6.4M12 7.3c1.2 1.5 1.2 4.9 0 6.4M9 17h6" /></>,
  cf: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10h18M6.5 14h4M13.5 14h4" /></>,
  altro: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /></>,
};
const Glifo = ({ tipo }) => <svg className="ppi-glifo" viewBox="0 0 24 24" aria-hidden="true">{GLIFI[tipo] || GLIFI.altro}</svg>;
const SEGNI = {
  scaduto: <path d="M12 7v6M12 16.5v.5" />,
  'in-scadenza': <><circle cx="12" cy="12" r="6.5" /><path d="M12 8.8V12l2.2 1.6" /></>,
  valido: <path d="M7 12.5l3.2 3.2L17 9" />,
  'senza-data': <path d="M8 12h8" />,
};
const Stato = ({ b }) => (
  <span className={`ppi-stato ${b.stato}`}><svg viewBox="0 0 24 24" aria-hidden="true">{SEGNI[b.stato]}</svg>{b.testo}</span>
);
// La riga sotto il nome della tessera: la data che conta.
function scadenzaTessera(v) {
  if (!v.avviso) return 'Senza scadenza';
  return `${v.avviso.stato === 'scaduto' ? 'Scaduto il' : 'Scade il'} ${dataBreve(v.avviso.data)}`;
}

export function PaginaIdentita({ ctx, persona: personaIniziale = null }) {
  const { esegui, apri, versione, impostazioni } = ctx;
  const persone = useMemo(() => impostazioni?.persone || [], [impostazioni?.persone]);
  const categorie = impostazioni?.categorie || [];
  const [docs, setDocs] = useState(null);
  const [persona, setPersona] = useState(personaIniziale && persone.includes(personaIniziale) ? personaIniziale : null);
  const [scelti, setScelti] = useState([]);
  const [files, setFiles] = useState(null);
  const [selezione, setSelezione] = useState(false);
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
  const aggiungi = (p) => apri({ tipo: 'aggiungi-documento', opzioni: { persona: p, fascicolo: 'identita', portafoglio: true } });

  const daRinnovare = visibili.filter((v) => v.stato === 'scaduto' || v.stato === 'in-scadenza');
  const fine = () => { setSelezione(false); setScelti([]); };

  return (
    <div className={`ppd ppd-identita${scelti.length ? ' con-invio' : ''}`}>
      <div className="ppi-testa">
        <p className="ppd-sotto">{docs ? `${voci.length} ${voci.length === 1 ? 'documento' : 'documenti'} delle persone di casa` : 'Documenti delle persone di casa'}</p>
        {voci.length > 0 && <button type="button" className="ppd-link" aria-pressed={selezione} onClick={() => (selezione ? fine() : setSelezione(true))}>{selezione ? 'Fine' : 'Seleziona e invia'}</button>}
      </div>
      {persone.length > 1 && <div className="ppd-schede" role="tablist" aria-label="Persona">
        {[[null, 'Tutti'], ...persone.map((p) => [p, nomeBreve(p)])].map(([p, nome]) => (
          <button key={p || 'tutti'} type="button" role="tab" aria-selected={persona === p} className={persona === p ? 'attiva' : ''} onClick={() => setPersona(p)}>{nome}</button>
        ))}
      </div>}
      {daRinnovare.length > 0 && (
        <section className="ppi-rinnovare" role="status" aria-label={riepilogo || 'Da rinnovare'}>
          <h2>Da rinnovare</h2>
          {daRinnovare.map((v) => (
            <button key={v.id} type="button" className="ppi-rinnova" onClick={() => apri({ tipo: 'documento', id: v.id })}>
              <span className={`ppi-rinnova-glifo t-${tipoTessera(v)}`}><Glifo tipo={tipoTessera(v)} /></span>
              <span className="ppd-testi"><strong>{v.nomeCategoria || titoloDoc(v)}{persona ? '' : ` di ${nomeBreve(v._persona)}`}</strong><span>{scadenzaTessera(v)}</span></span>
              <Stato b={bollino(v)} />
            </button>
          ))}
        </section>
      )}
      {docs === null && <p className="ppd-nota">Carico…</p>}
      {docs && (persona ? [persona] : persone).map((p) => {
        const sue = visibili.filter((v) => v._persona === p);
        return (
          <section key={p} className="ppd-sezione" aria-label={`Documenti di ${nomeBreve(p)}`}>
            {!persona && <h2 className="ppi-persona"><span aria-hidden="true">{nomeBreve(p).charAt(0)}</span>{nomeBreve(p)}<small>{sue.length ? `${sue.length} ${sue.length === 1 ? 'documento' : 'documenti'}` : 'nessun documento'}</small></h2>}
            <div className="ppi-portafoglio">
              {sue.map((v) => {
                const b = bollino(v);
                const on = scelti.includes(v.id);
                const tipo = tipoTessera(v);
                const nome = v.nomeCategoria || titoloDoc(v);
                return (
                  <button key={v.id} type="button" className={`ppi-tessera t-${tipo} s-${b.stato}${on ? ' scelta' : ''}`}
                    {...(selezione ? { role: 'checkbox', 'aria-checked': on, 'aria-label': `Seleziona ${nome} di ${nomeBreve(p)}`, disabled: !on && scelti.length >= MASSIMO_INVIO, onClick: () => cambia(v.id) }
                      : { 'aria-label': `${nome} di ${nomeBreve(p)}, ${b.testo.toLowerCase()}`, onClick: () => apri({ tipo: 'documento', id: v.id }) })}>
                    <span className="ppi-tessera-testa"><Glifo tipo={tipo} />{selezione && <span className="ppi-spunta" aria-hidden="true">{on && <Spunta />}</span>}</span>
                    <strong className="ppi-nome">{nome}</strong>
                    <span className="ppi-piede"><span className="ppi-data">{scadenzaTessera(v)}</span><Stato b={b} /></span>
                  </button>
                );
              })}
              {!selezione && <button type="button" className="ppi-tessera ppi-nuova" onClick={() => aggiungi(p)} aria-label={`Aggiungi documento di ${nomeBreve(p)}`}>
                <IconaPiu size={22} /><span>Aggiungi</span>
              </button>}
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
