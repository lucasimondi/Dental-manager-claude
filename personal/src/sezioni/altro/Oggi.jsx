// OGGI-PERSONAL (PO 2026-12-10, passo 2, mockup «Oggi»): sotto la ricerca della Home del telefono, con la
// cornice nuova: «Adesso» (prossimo impegno + 3 giorni), «Da fare» (prime 3 voci) e «Le tue app» (4, scelte
// sul dispositivo). Solo letture; un tocco porta alla sezione. Gli appuntamenti dei pazienti restano in Agenda.
import { useEffect, useState } from 'react';
import { IconaColore } from '../../IconeColore.jsx';
import { sessioneStudio, impegniTra } from '../../lib/studio.js';
import { isoData, piuGiorni } from '../../lib/agenda.js';
import { prossimoImpegno, prossimiGiorni, primeDaFare, leggiAppOggi, scriviAppOggi, cambiaAppOggi, APP_OGGI_MASSIMO } from '../../lib/oggi.js';
import './oggi.css';

const Freccia = () => <svg className="ppo-freccia" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>;

// Impegni personali da oggi a 7 giorni (null = sto caricando, false = studio non collegato).
function useImpegni(versione) {
  const [impegni, setImpegni] = useState(null);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const s = await sessioneStudio().catch(() => null);
      if (!s) { if (vivo) setImpegni(false); return; }
      const da = isoData(new Date());
      const righe = await impegniTra(da, piuGiorni(da, 7)).catch(() => []);
      if (vivo) setImpegni(righe);
    })();
    return () => { vivo = false; };
  }, [versione]);
  return impegni;
}

function Adesso({ impegni, vai }) {
  const prossimo = impegni ? prossimoImpegno(impegni) : null;
  const giorni = impegni ? prossimiGiorni(impegni) : [];
  return (
    <section className="ppo-carta ppo-adesso" aria-labelledby="ppo-adesso">
      <div className="ppo-titolo"><h2 id="ppo-adesso">Adesso</h2><button type="button" className="ppo-link" onClick={() => vai('agenda')}>Agenda</button></div>
      {impegni === null && <p className="ppo-nota">Carico gli impegni…</p>}
      {impegni === false && <button type="button" className="ppo-riga" onClick={() => vai('agenda')}>
        <IconaColore id="agenda" size={28} /><span className="ppo-testi"><strong>Apri l’Agenda</strong><span>Collega lo studio per gli impegni</span></span><Freccia /></button>}
      {impegni && (prossimo
        ? <button type="button" className="ppo-riga ppo-prossimo" onClick={() => vai('agenda')}>
          <span className="ppo-barretta" style={prossimo.colore ? { background: prossimo.colore } : undefined} aria-hidden="true" />
          <span className="ppo-testi"><strong>{prossimo.titolo}</strong><span>{prossimo.quando}</span></span><Freccia /></button>
        : <p className="ppo-nota">Nessun impegno nei prossimi 7 giorni.</p>)}
      {impegni && <div className="ppo-giorni">
        {giorni.map((g) => <button key={g.giorno} type="button" className={`ppo-giorno${g.n ? '' : ' libero'}`} onClick={() => vai('agenda')}><strong>{g.nome}</strong> · {g.testo}</button>)}
      </div>}
    </section>
  );
}

function DaFare({ voci, vai }) {
  if (voci === undefined) return null; // archivio non raggiungibile: la sezione Da fare lo spiega
  const { totale, voci: prime } = voci ? primeDaFare(voci) : { totale: 0, voci: [] };
  return (
    <section className="ppo-sezione" aria-labelledby="ppo-dafare">
      <div className="ppo-titolo"><h2 id="ppo-dafare">Da fare</h2>{totale > 0 && <button type="button" className="ppo-link" onClick={() => vai('dafare')}>Tutto ({totale})</button>}</div>
      <div className="ppo-carta ppo-elenco">
        {voci === null && <p className="ppo-nota">Carico…</p>}
        {voci && !prime.length && <button type="button" className="ppo-riga" onClick={() => vai('dafare')}>
          <IconaColore id="dafare" size={28} /><span className="ppo-testi"><strong>Niente da gestire</strong><span>Scadenze e risposte arrivano qui</span></span><Freccia /></button>}
        {prime.map((p) => <button key={p.id} type="button" className="ppo-riga" onClick={() => vai('dafare')}>
          <span className={`ppo-punto ppo-${p.stato}`} aria-hidden="true" />
          <span className="ppo-testi"><strong>{p.titolo}</strong><span className={p.stato !== 'ok' ? `ppo-${p.stato}` : ''}>{p.sotto}</span></span><Freccia /></button>)}
      </div>
    </section>
  );
}

function LeTueApp({ app, esegui, vai }) {
  const validi = app.map(([id]) => id);
  const [scelte, setScelte] = useState(() => leggiAppOggi(validi));
  const [cambio, setCambio] = useState(false);
  const perId = new Map(app.map((a) => [a[0], a]));
  const scegli = (id) => setScelte((s) => scriviAppOggi(cambiaAppOggi(s, id), validi));
  return (
    <section className="ppo-sezione" aria-labelledby="ppo-app">
      <div className="ppo-titolo"><h2 id="ppo-app">Le tue app</h2><button type="button" className="ppo-link" aria-expanded={cambio} onClick={() => setCambio((c) => !c)}>{cambio ? 'Fatto' : 'Cambia'}</button></div>
      {!cambio ? <>
        <div className="ppo-app">
          {scelte.map((id) => { const [, nome, icona, a] = perId.get(id); return <button key={id} type="button" onClick={() => esegui(a)}><span className="ppo-tessera"><IconaColore id={icona} size={34} /></span><span>{nome}</span></button>; })}
        </div>
        <button type="button" className="ppo-link ppo-altre" onClick={() => vai('vita')}>Le altre app sono in Vita ›</button>
      </> : <div className="ppo-carta ppo-scelta">
        <p className="ppo-nota" aria-live="polite">Scegline fino a {APP_OGGI_MASSIMO} · {scelte.length} di {APP_OGGI_MASSIMO}</p>
        <div className="ppo-scelte">
          {app.map(([id, nome, icona]) => { const on = scelte.includes(id); const pieno = !on && scelte.length >= APP_OGGI_MASSIMO;
            return <button key={id} type="button" aria-pressed={on} disabled={pieno} className={on ? 'on' : ''} onClick={() => scegli(id)}><IconaColore id={icona} size={26} /><span>{nome}</span></button>; })}
        </div>
      </div>}
    </section>
  );
}

export function OggiCorpo({ ctx, voci, esegui, app }) {
  const impegni = useImpegni(ctx.versione);
  return (
    <div className="ppo">
      <Adesso impegni={impegni} vai={ctx.vai} />
      <DaFare voci={voci} vai={ctx.vai} />
      <LeTueApp app={app} esegui={esegui} vai={ctx.vai} />
    </div>
  );
}
