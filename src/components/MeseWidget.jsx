import React from 'react';
import { selectHomeFinancialMetric } from '../lib/homeFinancialWidgets.js';
import { euroIntero, quotaIncassata } from '../lib/postit.js';
import './MeseWidget.css';

/* HOME-STILE-A (PO 2026-12-08: «la parte numeri è troppo» → variante 3): una sola card col mese.
   Solo valori del snapshot canonico (get_financial_snapshot_v1) già letti dalla Home: incassato e
   prodotto; la barra è incassato/prodotto, nessuna formula finanziaria nuova. Gli altri numeri
   restano come widget da aggiungere in «Personalizza Home» e nella pagina Controllo. */

export default function MeseWidget({ snapshot, period, loading, error, onApriNumeri }) {
  const incassato = selectHomeFinancialMetric(snapshot, 'fin_incassato');
  const prodotto = selectHomeFinancialMetric(snapshot, 'fin_prodotto');
  const quota = incassato?.available && prodotto?.available ? quotaIncassata(incassato.value, prodotto.value) : null;
  const mese = period?.id === 'current_month' && period?.dateFrom ? new Date(`${period.dateFrom}T12:00:00`).toLocaleDateString('it-IT', { month: 'long' }) : '';
  const titolo = mese ? mese.charAt(0).toUpperCase() + mese.slice(1) : (period?.label || 'Il mese');
  return (
    <section className="mese-widget" aria-label="Il mese in sintesi">
      <div className="mese-widget__testa">
        <h2>{titolo}</h2>
        {onApriNumeri && <button type="button" className="mese-widget__link" onClick={onApriNumeri}>Tutti i numeri</button>}
      </div>
      {loading ? <p className="mese-widget__stato">Caricamento…</p>
        : error || !incassato?.available ? <p className="mese-widget__stato">Numeri non disponibili per il periodo.</p>
          : (
            <>
              <div className="mese-widget__etichetta">Incassato</div>
              <div className="mese-widget__valore">{euroIntero(incassato.value)}</div>
              {quota != null && (
                <div className="mese-widget__barra" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={quota} aria-label="Incassato sul prodotto">
                  <span style={{ width: `${quota}%` }} />
                </div>
              )}
              {prodotto?.available && <div className="mese-widget__nota">{quota != null ? `${quota}% di ` : 'Prodotto '}{euroIntero(prodotto.value)} prodotto</div>}
            </>
          )}
    </section>
  );
}
