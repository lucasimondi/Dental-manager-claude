import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Btn, Fld, Inp, Modal, SelettorePaziente, PageHeader, EmptyState } from './ui';
import { C, fmt } from '../lib/utils';
import { cercaPazienti } from '../lib/ricercaPazienti';
import { pricelistPerPaziente, useListini } from '../lib/listini.js';
import { planTotals } from '../lib/domain/treatmentPlanService.js';
import { passoPiano, PASSI } from '../lib/domain/flussoPiano.js';
import { usePreventiviEmessi } from '../lib/usePreventiviEmessi.js';
import { useStatoPiano } from '../lib/statoPiano.js';
import PassoPiano from './PassoPiano.jsx';
import PdfView from './PdfView.jsx';
import PianoDrillDown from './PianoDrillDown.jsx';
import './PreventivoRapido.css';

const PianiPaziente = lazy(() => import('./PianiPaziente.jsx'));

/* PREVENTIVO-TRE-TOCCHI (PO 2026-12-21): la pagina è la lista delle cose da fare sui piani, divisa per
   prossimo passo (flussoPiano.js), con il pulsante giusto su ogni riga. «Tutti» è l'elenco dei pazienti
   di POL-FIN-007 (paziente → piani → prestazioni). «Nuovo» apre il piano di cura dal dente (PianiPaziente), lo stesso della
   scheda: niente più secondo modulo con titolo, stato e scadenza da compilare prima di cominciare
   (titolo, data, sconto, scadenza e mascherine restano in «Modifica piano»). */
const FILTRI = ['da_inviare', 'da_rifare', 'in_attesa', 'da_iniziare', 'in_corso'];
const totalePiano = (pl) => planTotals(pl.voci, pl.sconto || 0, pl.scontoTipo || 'pct').finale;
const nomeDi = (p) => [p?.nome, p?.cognome].filter(Boolean).join(' ');

export default function Piani({ patients, plans, setPlans, payments = [], setPayments, pricelist: pricelistBase = [], si, features, initPatId, onClearInitPat, onOpenPaz, onSalvaPiano, onNuovoAppuntamento, autoOpenNew, onAutoOpenNewHandled, quoteClient }) {
  const listini = useListini();
  const { emessi, errore, ricarica } = usePreventiviEmessi({ client: quoteClient });
  const [scelto, setScelto] = useState(null); // null = primo passo con qualcosa da fare
  const [cerca, setCerca] = useState('');
  const [aperto, setAperto] = useState(null); // { pazienteId, pianoId }
  const [invio, setInvio] = useState(null);
  const [scegliPaziente, setScegliPaziente] = useState(false), [cercaNuovo, setCercaNuovo] = useState('');
  const [accettato, setAccettato] = useState(null); // ultimo segnato accettato: si può annullare
  const [nuovoPer, setNuovoPer] = useState(null);

  useEffect(() => {
    if (!initPatId) return;
    setNuovoPer(String(initPatId));
    onClearInitPat?.();
  }, [initPatId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!autoOpenNew) return;
    setScegliPaziente(true);
    onAutoOpenNewHandled?.();
  }, [autoOpenNew]); // eslint-disable-line react-hooks/exhaustive-deps

  const pazientePer = useMemo(() => new Map(patients.map((p) => [String(p.id), p])), [patients]);
  const righe = useMemo(() => plans.filter((pl) => pazientePer.has(String(pl.pazienteId))).map((pl) => ({ pl, paz: pazientePer.get(String(pl.pazienteId)), passo: passoPiano(pl, emessi || [], plans) })), [plans, emessi, pazientePer]);
  const conta = (id) => righe.filter((r) => r.passo.id === id).length;
  const pronto = !!emessi || errore;
  const filtro = scelto || FILTRI.find((id) => conta(id) > 0) || 'tutti';
  const trovati = cerca.trim() ? new Set(cercaPazienti(patients, cerca).map((p) => String(p.id))) : null;
  // In attesa e da rifare: in alto quelli fermi da più tempo; gli altri dal piano più recente.
  const data = (r) => String(r.passo.preventivo?.data || r.pl.data || ''), vecchiPrima = ['in_attesa', 'da_rifare'].includes(filtro);
  const inLista = righe.filter((r) => r.passo.id === filtro && (!trovati || trovati.has(String(r.pl.pazienteId)))).sort((a, b) => (vecchiPrima ? data(a).localeCompare(data(b)) : data(b).localeCompare(data(a))));

  const { cambia: cambiaStato, errore: erroreStato } = useStatoPiano({ client: quoteClient, setPlans, plans });
  const accetta = (pl) => { cambiaStato(pl.id, 'accettato'); setAccettato({ id: String(pl.id), nome: nomeDi(pazientePer.get(String(pl.pazienteId))) }); };
  const annullaAccettato = () => { cambiaStato(accettato.id, 'attivo'); setAccettato(null); };
  const pianoInvio = invio != null ? plans.find((p) => String(p.id) === invio) : null;
  const pazienteNuovo = nuovoPer ? pazientePer.get(nuovoPer) : null;
  const pazienteAperto = aperto ? pazientePer.get(String(aperto.pazienteId)) : null;
  const conPiani = patients.filter((p) => plans.some((pl) => String(pl.pazienteId) === String(p.id)) && (!trovati || trovati.has(String(p.id))));

  return (
    <div className="piani-lavoro">
      <PageHeader icon="plan" title="Piani di cura" actions={onSalvaPiano && <Btn ch="Nuovo" ic="plus" onClick={() => { setCercaNuovo(''); setScegliPaziente(true); }} />} />

      {!pazienteAperto ? (
        <>
          <Fld label="Cerca paziente"><Inp value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Nome o cognome…" /></Fld>
          <div className="piani-lavoro-filtri" role="group" aria-label="Prossimo passo">
            {FILTRI.map((id) => <button type="button" key={id} aria-pressed={filtro === id} onClick={() => setScelto(id)}>{PASSI[id].nome} <b>{pronto ? conta(id) : '…'}</b></button>)}
            <button type="button" aria-pressed={filtro === 'tutti'} onClick={() => setScelto('tutti')}>Tutti</button>
          </div>
          {accettato && <p role="status" className="piani-lavoro-avviso is-ok">Piano di {accettato.nome} accettato: ora è in «Da iniziare». <button type="button" onClick={annullaAccettato}>Annulla</button></p>}
          {erroreStato && <p role="alert" className="piani-lavoro-avviso">{erroreStato}</p>}
          {errore && <p role="alert" className="piani-lavoro-avviso">Non riesco a leggere i preventivi già preparati: «Da inviare» può contenere piani già mandati. <button type="button" onClick={ricarica}>Riprova</button></p>}
          {filtro !== 'tutti' ? (!pronto ? <p role="status">Caricamento…</p> : <>
            {!inLista.length && <EmptyState icon="plan" title={trovati ? 'Nessun piano per questa ricerca' : `Nessun piano «${PASSI[filtro].nome.toLowerCase()}»`} />}
            <ul className="piani-lavoro-lista">{inLista.map(({ pl, paz, passo }) => <li key={pl.id}>
              <button type="button" className="piani-lavoro-apri" aria-label={`Apri ${pl.titolo || 'Piano di cura'} di ${nomeDi(paz)}`} onClick={() => setAperto({ pazienteId: pl.pazienteId, pianoId: pl.id })}>
                <span><strong>{nomeDi(paz)}</strong><small>{pl.titolo || 'Piano di cura'}, {(pl.voci || []).filter((v) => v.eseguita).length} di {(pl.voci || []).length} eseguite</small></span>
                <b>{fmt(totalePiano(pl))}</b>
              </button>
              <PassoPiano passo={passo} noto={!!emessi} titolo={`${pl.titolo || 'Piano'} di ${nomeDi(paz)}`} onInvia={() => setInvio(String(pl.id))} onAccetta={() => accetta(pl)} onPrenota={onNuovoAppuntamento ? () => onNuovoAppuntamento(paz.id) : undefined} />
            </li>)}</ul>
          </>) : <>
            {conPiani.length === 0 && <EmptyState icon="plan" title="Nessun paziente con un piano di cura" />}
            <ul className="piani-lavoro-lista">{conPiani.map((p) => {
              const suoi = plans.filter((pl) => String(pl.pazienteId) === String(p.id));
              return <li key={p.id}><button type="button" className="piani-lavoro-apri" style={{ paddingBottom: 0 }} onClick={() => setAperto({ pazienteId: p.id, pianoId: null })}>
                <span><strong>{nomeDi(p)}</strong><small>{suoi.length} {suoi.length === 1 ? 'piano' : 'piani'}</small></span><b>{fmt(suoi.reduce((s, pl) => s + totalePiano(pl), 0))}</b>
              </button></li>;
            })}</ul>
          </>}
        </>
      ) : (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <Btn ch="Torna alla lista" ic="back" v="sec" sz="sm" onClick={() => setAperto(null)} />
            {onOpenPaz && <Btn ch="Apri scheda paziente" v="sec" sz="sm" onClick={() => onOpenPaz(pazienteAperto, 'piani')} />}
          </div>
          <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 10, color: C.txt }}>{nomeDi(pazienteAperto)}</div>
          <PianoDrillDown
            key={`${aperto.pazienteId}:${aperto.pianoId ?? ''}`}
            openPlanId={aperto.pianoId}
            plans={plans.filter((pl) => String(pl.pazienteId) === String(pazienteAperto.id))}
            patients={patients}
            setPlans={setPlans}
            payments={payments}
            setPayments={setPayments}
            pricelist={pricelistPerPaziente(pricelistBase, pazienteAperto, listini)}
            si={si}
            features={features}
            quoteClient={quoteClient}
          />
        </div>
      )}

      {scegliPaziente && <Modal title="Per quale paziente?" icon="plan" onClose={() => setScegliPaziente(false)}>
        <SelettorePaziente patients={patients} value="" onChange={(id) => { if (!id) return; setScegliPaziente(false); setNuovoPer(String(id)); }} search={cercaNuovo} onSearchChange={setCercaNuovo} />
      </Modal>}
      {pazienteNuovo && onSalvaPiano && <Suspense fallback={<p role="status">Apertura…</p>}>
        <PianiPaziente patient={pazienteNuovo} plans={plans} setPlans={setPlans} payments={payments} pricelist={pricelistBase} si={si} documentClient={quoteClient} onSalvaPiano={onSalvaPiano} inizio={{ vista: 'piano', pianoId: null, aggiungi: true }} onClose={() => setNuovoPer(null)} />
      </Suspense>}
      {pianoInvio && <PdfView pl={pianoInvio} paz={pazientePer.get(String(pianoInvio.pazienteId))} si={si} documentClient={quoteClient} preventivi={emessi || []} onAccetta={() => accetta(pianoInvio)} onClose={() => setInvio(null)} />}
    </div>
  );
}
