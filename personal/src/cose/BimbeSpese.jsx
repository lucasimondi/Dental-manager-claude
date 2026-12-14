// BIMBE-COMPLETA (tavola 9, PO 2026-12-14: «Metà, modificabile»): spese condivise delle bimbe tra Luca e la mamma.
// Ogni spesa parte da metà e metà e si cambia (60/40, tutta mia…); il saldo è a fine mese, compresi i mesi prima;
// «Pareggia» registra il versamento di chi deve. Solo Luca e la mamma: le bimbe non vedono le spese.
import { useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import { primoNome } from '../lib/bimbeScuola.js';
import {
  archiviaSpesa, euroCent, meseDi, meseVicino, nomeMese, oggiIso, QUOTE, rigaPareggio, saldo, salvaSpesa, speseMese, testoQuota, testoSaldo, totaliMese,
} from '../lib/bimbeCasa.js';
import { dataBreve } from '../lib/mieCose.js';
import { Conferma } from '../ui.jsx';
import { Bimba } from './BimbaPallino.jsx';

export function NonAttiva({ cosa }) {
  return <div className="pp-bc-card pp-bc-attesa"><h3>{cosa}: quasi pronta</h3>
    <p>Questa parte si accende con un passo sul database dell'archivio (tabelle e cartella privata delle bimbe), che Luca deve approvare. Il resto di Bimbe funziona già.</p></div>;
}

export function BimbeSpese({ ctx, schede, chi, spese, setSpese }) {
  const io = chi.chi === 'luca' ? 'luca' : 'mamma';
  const [mese, setMese] = useState(meseDi(oggiIso())), [filtro, setFiltro] = useState('tutte');
  const [modulo, setModulo] = useState(null), [aperta, setAperta] = useState(null), [pareggia, setPareggia] = useState(false);
  if (spese === undefined) return <p className="pp-md-mancano">Carico…</p>;
  if (spese === null) return <NonAttiva cosa="Spese condivise" />;
  const s = saldo(spese, mese), tot = totaliMese(spese, mese), righe = speseMese(spese, mese, filtro, io);
  const nomeBimba = (id) => (id ? primoNome(schede.find((b) => b.id === id) || {}) : 'Tutte');
  const salva = (r, id) => ctx.esegui(async () => {
    const nuova = await salvaSpesa(archivioDb, r, id);
    setSpese((v) => (id ? v.map((x) => (x.id === id ? nuova : x)) : [nuova, ...v]));
    setModulo(null); setAperta(null); ctx.mostra?.(id ? 'Spesa aggiornata' : 'Spesa salvata');
  });
  const archivia = (id) => ctx.esegui(async () => {
    await archiviaSpesa(archivioDb, id);
    setSpese((v) => v.filter((x) => x.id !== id)); setAperta(null); ctx.mostra?.('Spesa archiviata');
  });

  return <section className="pp-bc-spese" aria-label="Spese condivise">
    <div className="pp-bc-agenda-testa">
      <button type="button" className="pp-bc-freccia" aria-label="Mese prima" onClick={() => setMese(meseVicino(mese, -1))}>‹</button>
      <h2>Spese · {nomeMese(mese)}</h2>
      <button type="button" className="pp-bc-freccia" aria-label="Mese dopo" onClick={() => setMese(meseVicino(mese, 1))}>›</button>
    </div>

    <div className="pp-bc-saldo">
      <span className="pp-bc-saldo-eti">Saldo a fine {nomeMese(mese).split(' ')[0]}</span>
      <div className="pp-bc-saldo-chi"><span className="pp-bc-bimba" style={{ '--c': '#b5179e' }} aria-hidden="true">M</span><span className="pp-bc-bimba" style={{ '--c': '#0c447c' }} aria-hidden="true">L</span>
        <strong>{testoSaldo(s)}</strong></div>
      <p>Nel mese Luca ha pagato <b>{euroCent(tot.luca)}</b>, la mamma <b>{euroCent(tot.mamma)}</b>. Il saldo comprende i mesi prima.</p>
      {s.chiDeve && mese === meseDi(oggiIso()) && (pareggia
        ? <Conferma testo={`Registrare che ${s.chiDeve === 'mamma' ? 'la mamma ha dato a Luca' : 'Luca ha dato alla mamma'} ${euroCent(s.importo)}?`} etichetta="Pareggia"
          onSi={() => { setPareggia(false); salva(rigaPareggio(s, oggiIso())); }} onNo={() => setPareggia(false)} />
        : <button type="button" className="pp-bottone" onClick={() => setPareggia(true)}>Pareggia</button>)}
    </div>

    <div className="pp-ac-tipi" role="group" aria-label="Filtro">
      {[['tutte', 'Tutte'], ...schede.map((b) => [b.id, primoNome(b)]), ['mie', 'Solo mie']].map(([k, n]) => <button key={k} type="button" className={filtro === k ? 'scelto' : ''} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{n}</button>)}
    </div>

    {modulo && !modulo.id && <ModuloSpesa iniziale={modulo} schede={schede} onSalva={(r) => salva(r)} onChiudi={() => setModulo(null)} />}
    {!modulo && <button type="button" className="pp-bottone pp-bc-nuova" onClick={() => setModulo({ data: oggiIso().startsWith(mese) ? oggiIso() : `${mese}-01`, descrizione: '', importo: '', bimba: null, pagato_da: io, quota_luca: 50 })}>+ Spesa</button>}

    <div className="pp-bc-card pp-bc-lista">
      {!righe.length && <p className="pp-md-mancano">Nessuna spesa in {nomeMese(mese)}.</p>}
      {righe.map((r) => <div key={r.id}>
        <button type="button" className={`pp-bc-spesa${r.tipo === 'pareggio' ? ' pareggio' : ''}`} onClick={() => setAperta(aperta === r.id ? null : r.id)} aria-expanded={aperta === r.id}>
          <span className="pp-bc-bimba piccolo" style={{ '--c': r.pagato_da === 'luca' ? '#0c447c' : '#b5179e' }} aria-hidden="true">{r.pagato_da === 'luca' ? 'L' : 'M'}</span>
          <span className="pp-bc-riga-testo"><strong>{r.descrizione}{r.tipo !== 'pareggio' && <em className="pp-bc-chi">{nomeBimba(r.bimba)}</em>}</strong>
            <em>{dataBreve(r.data).slice(0, 5)} · pagato da {r.pagato_da === 'luca' ? 'Luca' : 'Mamma'} · {testoQuota(r)}</em></span>
          <span className="pp-bc-euro">{euroCent(Math.round(Number(r.importo) * 100))}</span>
        </button>
        {aperta === r.id && <ModuloSpesa iniziale={r} schede={schede} onSalva={(x) => salva(x, r.id)} onChiudi={() => setAperta(null)} onArchivia={() => archivia(r.id)} />}
      </div>)}
    </div>
  </section>;
}

function ModuloSpesa({ iniziale, schede, onSalva, onChiudi, onArchivia }) {
  const [r, setR] = useState({ ...iniziale, importo: iniziale.importo === '' ? '' : String(iniziale.importo).replace('.', ',') });
  const [errore, setErrore] = useState(''), [chiedi, setChiedi] = useState(false);
  const metti = (k, v) => setR((x) => ({ ...x, [k]: v }));
  const salva = () => { try { setErrore(''); onSalva(r); } catch (e) { setErrore(e.message); } };
  const pareggio = r.tipo === 'pareggio';
  return <div className="pp-bs-nuovo pp-bc-modulo" role="group" aria-label={iniziale.id ? 'Modifica spesa' : 'Nuova spesa'}>
    <div className="pp-ac-nuovo">
      <input value={r.descrizione} placeholder="Cos'è (es. Scarpe da ginnastica)" aria-label="Cos'è" onChange={(e) => metti('descrizione', e.target.value)} />
      <input inputMode="decimal" value={r.importo} placeholder="Importo €" aria-label="Importo" onChange={(e) => metti('importo', e.target.value)} />
      <input type="date" value={r.data} aria-label="Giorno" onChange={(e) => metti('data', e.target.value)} />
    </div>
    {!pareggio && <>
      <span className="pp-bs-etichetta">Per chi</span>
      <div className="pp-ac-tipi">
        <button type="button" className={!r.bimba ? 'scelto' : ''} onClick={() => metti('bimba', null)}>Tutte</button>
        {schede.map((b) => <button key={b.id} type="button" className={r.bimba === b.id ? 'scelto' : ''} onClick={() => metti('bimba', b.id)}><Bimba s={b} piccolo />{primoNome(b)}</button>)}
      </div>
      <span className="pp-bs-etichetta">Chi ha pagato</span>
      <div className="pp-ac-tipi">{[['luca', 'Luca'], ['mamma', 'Mamma']].map(([k, n]) => <button key={k} type="button" className={r.pagato_da === k ? 'scelto' : ''} onClick={() => metti('pagato_da', k)}>{n}</button>)}</div>
      <span className="pp-bs-etichetta">Come si divide (Luca / mamma)</span>
      <div className="pp-ac-tipi">
        {QUOTE.map((q) => <button key={q} type="button" className={Number(r.quota_luca) === q ? 'scelto' : ''} onClick={() => metti('quota_luca', q)}>{q === 50 ? 'Metà' : `${q} / ${100 - q}`}</button>)}
        <label className="pp-bc-quota">Luca %<input inputMode="numeric" value={r.quota_luca} aria-label="Quota di Luca in percentuale" onChange={(e) => metti('quota_luca', e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
      </div>
    </>}
    {errore && <p className="pp-messaggio pp-messaggio-errore">{errore}</p>}
    {chiedi ? <Conferma testo="Archiviare la spesa? Non si cancella, esce dal conto." etichetta="Archivia" onSi={onArchivia} onNo={() => setChiedi(false)} />
      : <div className="pp-ac-nuovo-azioni">
        <button type="button" className="pp-bottone" onClick={salva}>Salva</button>
        <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Annulla</button>
        {onArchivia && <button type="button" className="pp-md-archivia" onClick={() => setChiedi(true)}>Archivia</button>}
      </div>}
  </div>;
}
