// SCAN-HUB: i Recenti di questo telefono (IndexedDB `poliedron-scan`, lib/recenti.js): riapri, condividi,
// scarica, archivia, togli. PDF-APP (2026-12-07): componente comune a Scan e all'app PDF; `soloPdf` mostra solo i PDF.
import { useCallback, useEffect, useState } from 'react';
import { elencoRecenti, fileRecente, formatoPeso, gruppoData, svuotaRecenti, togliRecenti } from '../lib/recenti.js';
import { condividi, scaricaDocumento } from '../lib/condividi.js';
import { IconaCondividi, IconaCestino } from '../Icone.jsx';

const ePdf = (r) => /pdf$/i.test(r.tipo || '') || /\.pdf$/i.test(r.nome || '');

export function RecentiFile({ ctx, versione = 0, soloPdf = false, vuoto = null }) {
  const { mostra } = ctx;
  const [tutti, setRecenti] = useState(null);
  const [menu, setMenu] = useState(null); // id del file con le azioni aperte
  const [svuota, setSvuota] = useState(false);
  const carica = useCallback(() => { elencoRecenti().then(setRecenti).catch(() => setRecenti([])); }, []);
  useEffect(carica, [carica, versione]);
  const recenti = tutti && (soloPdf ? tutti.filter(ePdf) : tutti);

  const apriRecente = async (r) => {
    try {
      const file = await fileRecente(r.id);
      if (ePdf(r)) ctx.apri({ tipo: 'pdf', file });
      else scaricaDocumento(file);
    } catch (e) { mostra(e.message); carica(); }
  };
  const condividiRecente = async (r) => {
    try {
      const file = await fileRecente(r.id);
      const esito = await condividi({ titolo: r.nome.replace(/\.[^.]+$/, ''), file });
      if (esito === 'non_disponibile' || esito === 'link') { scaricaDocumento(file); mostra('Condivisione file non disponibile: file scaricato.'); }
    } catch (e) { mostra(e.message); }
  };
  const gruppi = [];
  for (const r of recenti || []) {
    const g = gruppoData(r.data);
    if (gruppi.at(-1)?.[0] !== g) gruppi.push([g, []]);
    gruppi.at(-1)[1].push(r);
  }

  return (
    <section className="scan-recenti" aria-label="Recenti">
      <div className="scan-recenti-testa"><h2>Recenti</h2>{recenti?.length > 0 && <button className="pp-testo-link" onClick={() => setSvuota(true)}>Svuota</button>}</div>
      {recenti && !recenti.length && (
        <div className="scan-recenti-vuoto">
          {vuoto || <><strong>Inizia la tua prima scansione</strong>
          <p>I PDF che crei, condividi o scarichi da Scan restano qui, solo su questo telefono, per riaprirli o rimandarli.</p></>}
        </div>
      )}
      {svuota && (
        <div className="scan-conferma" role="alertdialog" aria-label="Svuota recenti">
          <p>Togliere tutti i file dall'elenco Recenti di questo telefono? L'archivio e i file già condivisi o scaricati non cambiano.</p>
          <div><button className="pp-bottone pp-bottone-chiaro" onClick={() => setSvuota(false)}>Annulla</button>
            <button className="pp-bottone" onClick={async () => { setSvuota(false); try { await svuotaRecenti(); } catch (e) { mostra(e.message); } carica(); }}>Svuota</button></div>
        </div>
      )}
      {gruppi.map(([g, righe]) => (
        <div key={g} className="scan-recenti-gruppo">
          <h3>{g}</h3>
          {righe.map((r) => (
            <div key={r.id} className="scan-recente">
              <button className="scan-recente-apri" onClick={() => apriRecente(r)}>
                <span className={`scan-recente-tipo${ePdf(r) ? ' pdf' : ''}`} aria-hidden="true">{ePdf(r) ? 'PDF' : 'TXT'}</span>
                <span className="scan-recente-testo"><strong>{r.nome.replace(/\.[^.]+$/, '')}</strong>
                  <small>{new Date(r.data).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {formatoPeso(r.dimensione)}</small></span>
              </button>
              <button className="scan-recente-azione" aria-label={`Condividi ${r.nome}`} onClick={() => condividiRecente(r)}><IconaCondividi size={20} /></button>
              <button className="scan-recente-azione" aria-label={`Altre azioni per ${r.nome}`} aria-expanded={menu === r.id} onClick={() => setMenu(menu === r.id ? null : r.id)}>⋮</button>
              {menu === r.id && (
                <div className="scan-recente-menu">
                  <button onClick={async () => { setMenu(null); try { scaricaDocumento(await fileRecente(r.id)); } catch (e) { mostra(e.message); } }}>Scarica</button>
                  {ePdf(r) && <button onClick={async () => { setMenu(null); try { ctx.apri({ tipo: 'carica', file: await fileRecente(r.id), opzioni: { descrizione: r.nome.replace(/\.pdf$/i, ''), scelto: true, soloArchiviazione: true, nonAnalizzare: true, destinazione: true } }); } catch (e) { mostra(e.message); } }}>Archivia</button>}
                  <button onClick={async () => { setMenu(null); try { await togliRecenti([r.id]); } catch (e) { mostra(e.message); } carica(); }}><IconaCestino size={16} /> Togli dai recenti</button>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
