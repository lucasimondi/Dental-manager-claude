import React, { useMemo, useState } from 'react';
import { Btn, EmptyState, Ic } from './ui';
import { percentuale, riepilogoDaPrendere } from '../lib/domain/daPrendere.js';
import { buildStatoCurePdf, buildSituazioneIncassiPdf } from '../lib/documenti/statoCurePdf.js';
import PdfViewerModal from './ui/PdfViewerModal.jsx';
import './DaPrendere.css';

// DA-PRENDERE (PO 2026-12-14, mockup «Incassi – Da prendere e preventivi
// eseguiti» approvato con «Costruisci»): dentro Incassi › Da incassare.
// Mostra quanto c'è da prendere per il lavoro già fatto e l'avanzamento dei
// preventivi aperti. Tutti gli importi arrivano da get_saldi_aperti_studio
// (vedi src/lib/domain/daPrendere.js): qui nessun saldo viene ricalcolato.

const euro = (value) => {
  const x = Number(value || 0);
  return x.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 });
};

const PARTI = {
  pagato: { label: 'Pagato', spiega: 'già incassato' },
  daPrendere: { label: 'Da prendere', spiega: 'lavoro eseguito e non pagato' },
  daFare: { label: 'Da fare', spiega: 'cure ancora da eseguire e non pagate' },
};

const STATI = {
  in_corso: { label: 'In corso', cls: 'is-corso' },
  completato: { label: 'Completato · da saldare', cls: 'is-completo' },
  da_iniziare: { label: 'Da iniziare', cls: 'is-iniziare' },
};

const descriviBarra = (riga) => `Preventivo ${euro(riga.totale)}: ${riga.parti
  .filter((parte) => parte.valore > 0)
  .map((parte) => `${PARTI[parte.id].label.toLowerCase()} ${euro(parte.valore)} (${percentuale(parte.valore, riga.totale)}%)`)
  .join(', ')}`;

function BarraPiano({ riga }) {
  const testo = descriviBarra(riga);
  return (
    <span className="dp-bar dp-bar--sottile" role="img" aria-label={testo} title={testo}>
      {riga.parti.filter((parte) => parte.valore > 0).map((parte) => (
        <span key={parte.id} className={`dp-bar__parte dp-${parte.id}`} style={{ flexGrow: parte.valore }} />
      ))}
    </span>
  );
}

function Attesa({ riga }) {
  const testo = `${riga.giorni} ${riga.giorni === 1 ? 'giorno' : 'giorni'}`;
  if (!riga.attesa) return <span className="dp-attesa">{testo}</span>;
  return (
    <span className={`dp-attesa dp-attesa--${riga.attesa}`}>
      <Ic n="clk" s={13} />{testo}
    </span>
  );
}

export default function DaPrendere({ rows = [], plans = [], patients = [], payments = [], si = {}, sortBy = 'saldo', onSort, onIncassa, onOpenPatient }) {
  // STATO-CURE-PDF (PO 2026-12-15): PDF per il paziente e situazione interna.
  const [pdf, setPdf] = useState(null);
  const [vista, setVista] = useState('soldi');
  const [soloAttesa, setSoloAttesa] = useState(false);
  const [filtro, setFiltro] = useState('eseguiti');
  const [parteScelta, setParteScelta] = useState(null);

  const dati = useMemo(
    () => riepilogoDaPrendere(rows, plans, { ordine: sortBy, soloAttesa, filtroPreventivi: filtro }),
    [rows, plans, sortBy, soloAttesa, filtro],
  );
  const patientById = useMemo(() => new Map(patients.map((patient) => [String(patient.id), patient])), [patients]);
  const nome = (riga) => {
    const patient = patientById.get(String(riga.pazienteId));
    return patient ? `${patient.cognome || ''} ${patient.nome || ''}`.trim() : `Paziente #${riga.pazienteId}`;
  };
  const apri = (riga) => onOpenPatient?.(riga.row);
  const pdfPaziente = (riga) => {
    const paziente = patientById.get(String(riga.pazienteId));
    if (paziente) setPdf(buildStatoCurePdf({ si, paziente, rows, plans, payments }));
  };
  const pdfSituazione = () => setPdf(buildSituazioneIncassiPdf({ si, rows, plans, patients }));
  const bottonePdf = (riga) => (
    <button type="button" className="dp-pdf" onClick={() => pdfPaziente(riga)} disabled={!patientById.has(String(riga.pazienteId))} aria-label={`Stato delle cure in PDF per ${nome(riga)}`} title="Stato delle cure per il paziente (PDF)">
      <Ic n="file" s={14} /><span>PDF</span>
    </button>
  );

  const { totali, conteggi } = dati;
  const partiTotali = [
    { id: 'pagato', valore: totali.pagato },
    { id: 'daPrendere', valore: totali.daPrendere },
    { id: 'daFare', valore: totali.daFare },
  ];
  const scelta = partiTotali.find((parte) => parte.id === parteScelta);

  const chip = (attivo, label, onClick) => (
    <button key={label} type="button" className={`dp-chip${attivo ? ' is-active' : ''}`} aria-pressed={attivo} onClick={onClick}>{label}</button>
  );

  return (
    <div className="dp">
      <div className="dp-top">
        <section className="dp-hero" aria-labelledby="dp-hero-t">
          <div className="dp-hero__head">
            <div className="dp-hero__main">
              <h2 id="dp-hero-t">Da prendere ora</h2>
              <strong className="dp-hero__value">{euro(totali.daPrendere)}</strong>
              <span className="dp-hero__sub">eseguito e non pagato · {totali.pazientiDaPrendere} {totali.pazientiDaPrendere === 1 ? 'paziente' : 'pazienti'}</span>
            </div>
            <div className="dp-hero__whole"><span>Preventivi aperti</span><strong>{euro(totali.totale)}</strong></div>
          </div>
          {totali.totale > 0 && (
            <>
              <div className="dp-bar dp-bar--grande" role="group" aria-label="Preventivi aperti divisi in pagato, da prendere e da fare" onMouseLeave={() => setParteScelta(null)}>
                {partiTotali.filter((parte) => parte.valore > 0).map((parte) => {
                  const pct = percentuale(parte.valore, totali.totale);
                  return (
                    <button
                      key={parte.id}
                      type="button"
                      className={`dp-bar__parte dp-${parte.id}${parteScelta === parte.id ? ' is-scelta' : ''}`}
                      style={{ flexGrow: parte.valore }}
                      aria-label={`${PARTI[parte.id].label} ${euro(parte.valore)}, ${pct}% dei preventivi aperti`}
                      aria-pressed={parteScelta === parte.id}
                      onMouseEnter={() => setParteScelta(parte.id)}
                      onFocus={() => setParteScelta(parte.id)}
                      onClick={() => setParteScelta(parte.id)}
                    >{pct >= 8 ? `${pct}%` : ''}</button>
                  );
                })}
              </div>
              <div className="dp-hero__legend" aria-live="polite">
                {scelta ? (
                  <span className="dp-legend__item is-detail"><span className={`dp-swatch dp-${scelta.id}`} aria-hidden="true" /><strong>{PARTI[scelta.id].label}</strong> {euro(scelta.valore)} · {percentuale(scelta.valore, totali.totale)}% · {PARTI[scelta.id].spiega}</span>
                ) : (
                  <>
                    {partiTotali.map((parte) => (
                      <span key={parte.id} className="dp-legend__item"><span className={`dp-swatch dp-${parte.id}`} aria-hidden="true" />{PARTI[parte.id].label} <strong>{euro(parte.valore)}</strong></span>
                    ))}
                    <span className="dp-legend__hint">Tocca la barra per i dettagli</span>
                  </>
                )}
              </div>
            </>
          )}
        </section>
        <div className="dp-tiles">
          <div className="dp-tile"><span>Ancora da fare</span><strong>{euro(totali.ancoraDaFare)}</strong><small>{totali.acconti > 0 ? `di cui ${euro(totali.acconti)} già in acconto` : 'preventivato non ancora eseguito'}</small></div>
          <div className="dp-tile"><span>Acconti ricevuti</span><strong>{euro(totali.acconti)}</strong><small>pagato oltre l'eseguito</small></div>
        </div>
      </div>

      <div className="dp-stampa">
        <span className="dp-stampa__testo"><strong>PDF da stampare</strong><span>Situazione di tutti i piani per lo studio, oppure lo stato delle cure di un paziente col tasto PDF sulla sua riga.</span></span>
        <Btn ch="Situazione incassi" ic="prt" v="sec" onClick={pdfSituazione} />
      </div>

      <section className="dp-lista" aria-label={vista === 'soldi' ? 'Soldi da prendere' : 'Preventivi eseguiti'}>
        <div className="dp-lista__bar">
          <div className="dp-tabs" role="tablist" aria-label="Vista">
            {[['soldi', 'Soldi da prendere', conteggi.soldi], ['preventivi', 'Preventivi eseguiti', conteggi.eseguiti]].map(([id, label, count]) => (
              <button key={id} type="button" role="tab" aria-selected={vista === id} className={`dp-tab${vista === id ? ' is-active' : ''}`} onClick={() => setVista(id)}>
                <span className="dp-tab__label">{label}</span><span className="dp-tab__count">{count}</span>
              </button>
            ))}
          </div>
          <div className="dp-chips" role="group" aria-label={vista === 'soldi' ? 'Ordina e filtra' : 'Filtra'}>
            {vista === 'soldi' ? [
              chip(sortBy !== 'giorni', 'Importo più alto', () => onSort?.('saldo')),
              chip(sortBy === 'giorni', 'Più vecchi', () => onSort?.('giorni')),
              chip(soloAttesa, `Oltre 30 giorni · ${conteggi.attesa}`, () => setSoloAttesa((v) => !v)),
            ] : [
              chip(filtro === 'eseguiti', `Tutti · ${conteggi.eseguiti}`, () => setFiltro('eseguiti')),
              chip(filtro === 'in_corso', `In corso · ${conteggi.in_corso}`, () => setFiltro('in_corso')),
              chip(filtro === 'completato', `Completati · ${conteggi.completato}`, () => setFiltro('completato')),
              chip(filtro === 'da_iniziare', `Da iniziare · ${conteggi.da_iniziare}`, () => setFiltro('da_iniziare')),
            ]}
          </div>
        </div>

        {vista === 'soldi' && dati.soldi.length === 0 && (
          soloAttesa
            ? <EmptyState icon="ok" title="Nessun saldo oltre 30 giorni" subtitle="Chi deve pagare lavoro già fatto aspetta da meno di 30 giorni." />
            : <EmptyState icon="ok" title="Nessun saldo da prendere" subtitle="Tutto il lavoro eseguito risulta pagato." />
        )}
        {vista === 'soldi' && dati.soldi.length > 0 && (
          <div className="dp-table-wrap">
            <table className="dp-table dp-table--soldi">
              <thead><tr>
                <th scope="col">Paziente</th><th scope="col">Preventivo</th>
                <th scope="col" className="is-num">Eseguito</th><th scope="col" className="is-num">Pagato</th>
                <th scope="col" className="is-num">Da prendere</th><th scope="col">Aperto da</th>
                <th scope="col" className="is-num"><span className="dp-sr">Azione</span></th>
              </tr></thead>
              <tbody>
                {dati.soldi.map((riga) => (
                  <tr key={riga.pianoId}>
                    <th scope="row" className="dp-c-paz"><button type="button" className="dp-link" onClick={() => apri(riga)}>{nome(riga)}</button></th>
                    <td className="dp-c-prev"><span className="dp-prev-line"><span className="dp-prev">{riga.titolo}</span><span className="dp-solo-tel"><Attesa riga={riga} /></span></span><BarraPiano riga={riga} /></td>
                    <td className="is-num dp-c-ese">{euro(riga.eseguito)}</td>
                    <td className="is-num dp-c-pag dp-muted">{euro(riga.pagato)}</td>
                    <td className="is-num dp-c-dp"><strong>{euro(riga.daPrendere)}</strong></td>
                    <td className="dp-c-age"><Attesa riga={riga} /></td>
                    <td className="is-num dp-c-act"><span className="dp-act"><span className="dp-solo-tel dp-muted">Eseguito {euro(riga.eseguito)} · pagato {euro(riga.pagato)}</span> {bottonePdf(riga)}<Btn ch="Incassa" ic="eur" sz="sm" dis={!patientById.has(String(riga.pazienteId))} onClick={() => onIncassa?.(riga.row)} /></span></td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr>
                <th scope="row">Totale</th>
                <td className="dp-muted dp-c-n">{dati.soldi.length} {dati.soldi.length === 1 ? 'preventivo' : 'preventivi'}</td>
                <td className="is-num dp-c-ese">{euro(totali.eseguitoSoldi)}</td>
                <td className="is-num dp-muted dp-c-pag">{euro(totali.pagatoSoldi)}</td>
                <td className="is-num dp-c-dp"><span className="dp-solo-tel">Totale da prendere </span><strong>{euro(totali.daPrendereSoldi)}</strong></td>
                <td className="dp-c-age" /><td className="dp-c-act" />
              </tr></tfoot>
            </table>
          </div>
        )}

        {vista === 'preventivi' && dati.preventivi.length === 0 && (
          <EmptyState icon="plan" title="Nessun preventivo in questo elenco" subtitle="Cambia filtro per vedere gli altri preventivi aperti." />
        )}
        {vista === 'preventivi' && dati.preventivi.length > 0 && (
          <div className="dp-table-wrap">
            <table className="dp-table dp-table--prev">
              <thead><tr>
                <th scope="col">Paziente</th><th scope="col">Preventivo</th><th scope="col">Avanzamento</th>
                <th scope="col" className="is-num">Totale</th><th scope="col" className="is-num">Eseguito</th><th scope="col">Stato</th>
              </tr></thead>
              <tbody>
                {dati.preventivi.map((riga) => {
                  const stato = STATI[riga.stato];
                  const etichetta = riga.stato === 'in_corso'
                    ? (riga.daPrendere > 0 ? `In corso · da prendere ${euro(riga.daPrendere)}` : riga.acconto > 0 ? `In corso · acconto ${euro(riga.acconto)}` : 'In corso')
                    : stato.label;
                  return (
                    <tr key={riga.pianoId}>
                      <th scope="row" className="dp-c-paz"><button type="button" className="dp-link" onClick={() => apri(riga)}>{nome(riga)}</button></th>
                      <td className="dp-c-prev"><span className="dp-prev">{riga.titolo}</span><span className="dp-solo-tel dp-muted"> · eseguito {euro(riga.eseguito)} di {euro(riga.totale)}</span></td>
                      <td className="dp-c-av">{riga.cure && <span className="dp-cure">{riga.cure.fatte} di {riga.cure.totali} cure</span>}<BarraPiano riga={riga} /></td>
                      <td className="is-num dp-c-tot">{euro(riga.totale)}</td>
                      <td className="is-num dp-c-ese2">{euro(riga.eseguito)}</td>
                      <td className="dp-c-st"><span className="dp-st-wrap"><span className={`dp-stato ${riga.stato === 'in_corso' && riga.daPrendere === 0 && riga.acconto > 0 ? 'is-acconto' : stato.cls}`}>{riga.stato === 'completato' && <Ic n="ok" s={13} />}{etichetta}</span>{bottonePdf(riga)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="dp-legend">
          {partiTotali.map((parte) => <span key={parte.id} className="dp-legend__item"><span className={`dp-swatch dp-${parte.id}`} aria-hidden="true" />{PARTI[parte.id].label}</span>)}
          <span>La barra è il preventivo intero · passaci sopra per le cifre</span>
        </div>
      </section>
      {pdf && <PdfViewerModal titolo={pdf.titolo} dataUrl={pdf.dataUrl} filename={pdf.filename} onClose={() => setPdf(null)} />}
    </div>
  );
}
