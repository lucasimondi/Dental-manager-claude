/* DA-PRENDERE (PO 2026-12-14) — Incassi › «Da prendere»: soldi da prendere
   (lavoro eseguito e non pagato) e preventivi eseguiti.
   Pure functions, no I/O. Every amount comes from get_saldi_aperti_studio
   (totale_piano, totale_eseguito, totale_pagato, saldo_piano,
   eseguito_non_pagato, acconto): the balance formula stays server-side.
   Here the returned columns are only split for display:
   - pagato      = totale_pagato
   - da prendere = eseguito_non_pagato                     (server column)
   - da fare     = saldo_piano − eseguito_non_pagato       (preventivato non eseguito e non pagato)
   so pagato + da prendere + da fare = totale_piano for every open plan.
   «Ancora da fare» = totale_piano − totale_eseguito (cure non eseguite, pagate o no). */

import { aggregateSaldi } from './incassiMath.js';

const n = (value) => {
  const x = Number(value);
  return Number.isFinite(x) ? x : 0;
};

export const SOGLIA_ATTESA = 30;
export const SOGLIA_ATTESA_LUNGA = 60;

/** 'lunga' over 60 days, 'media' over 30, otherwise null. */
export function fasciaAttesa(giorni) {
  const g = n(giorni);
  if (g > SOGLIA_ATTESA_LUNGA) return 'lunga';
  if (g > SOGLIA_ATTESA) return 'media';
  return null;
}

/** Treatments done/total from the plan's voci; null when the plan is not loaded. */
export function curePiano(plan) {
  const voci = Array.isArray(plan?.voci) ? plan.voci : null;
  if (!voci || voci.length === 0) return null;
  return { fatte: voci.filter((voce) => voce?.eseguita).length, totali: voci.length };
}

/** 'completato' | 'in_corso' | 'da_iniziare' — from the voci when available,
 *  otherwise from the server's executed amount. */
export function statoPreventivo(row, cure) {
  if (cure) {
    if (cure.fatte === 0) return 'da_iniziare';
    return cure.fatte >= cure.totali ? 'completato' : 'in_corso';
  }
  const eseguito = n(row?.totale_eseguito);
  if (eseguito <= 0) return 'da_iniziare';
  return eseguito >= n(row?.totale_piano) ? 'completato' : 'in_corso';
}

/** One display row per open plan. */
export function rigaDaPrendere(row, plan) {
  const totale = n(row?.totale_piano);
  const pagato = n(row?.totale_pagato);
  const daPrendere = n(row?.eseguito_non_pagato);
  const daFare = Math.max(0, n(row?.saldo_piano) - daPrendere);
  const cure = curePiano(plan);
  return {
    row,
    pianoId: row?.piano_id,
    pazienteId: row?.paziente_id,
    titolo: row?.titolo || plan?.titolo || 'Piano',
    giorni: n(row?.giorni_apertura),
    totale,
    eseguito: n(row?.totale_eseguito),
    pagato,
    daPrendere,
    daFare,
    acconto: n(row?.acconto),
    saldo: n(row?.saldo_piano),
    cure,
    stato: statoPreventivo(row, cure),
    attesa: fasciaAttesa(row?.giorni_apertura),
    // Bar parts, in order; they add up to totale (a part at zero draws nothing).
    parti: [
      { id: 'pagato', valore: Math.min(pagato, totale) },
      { id: 'daPrendere', valore: daPrendere },
      { id: 'daFare', valore: daFare },
    ],
  };
}

const ordina = (righe, ordine, chiave) => [...righe].sort((a, b) => (ordine === 'giorni'
  ? b.giorni - a.giorni || b[chiave] - a[chiave]
  : b[chiave] - a[chiave] || b.giorni - a.giorni));

/** Everything the «Da prendere» panel shows, from the RPC rows and the loaded plans. */
export function riepilogoDaPrendere(rows, plans, { ordine = 'saldo', soloAttesa = false, filtroPreventivi = 'eseguiti' } = {}) {
  const planById = new Map((plans || []).map((plan) => [String(plan.id), plan]));
  const righe = (rows || []).map((row) => rigaDaPrendere(row, planById.get(String(row?.piano_id))));
  const totali = aggregateSaldi(rows);

  const conSoldi = righe.filter((riga) => riga.daPrendere > 0);
  const soldi = ordina(soloAttesa ? conSoldi.filter((riga) => riga.giorni > SOGLIA_ATTESA) : conSoldi, ordine, 'daPrendere');

  const eseguiti = righe.filter((riga) => riga.stato !== 'da_iniziare');
  const conteggi = {
    eseguiti: eseguiti.length,
    in_corso: righe.filter((riga) => riga.stato === 'in_corso').length,
    completato: righe.filter((riga) => riga.stato === 'completato').length,
    da_iniziare: righe.filter((riga) => riga.stato === 'da_iniziare').length,
    soldi: conSoldi.length,
    attesa: conSoldi.filter((riga) => riga.giorni > SOGLIA_ATTESA).length,
  };
  const preventiviFiltrati = filtroPreventivi === 'eseguiti' ? eseguiti : righe.filter((riga) => riga.stato === filtroPreventivi);
  const preventivi = ordina(preventiviFiltrati, ordine, 'daPrendere');

  const pagato = righe.reduce((sum, riga) => sum + riga.parti[0].valore, 0);
  const daFare = righe.reduce((sum, riga) => sum + riga.daFare, 0);
  return {
    soldi,
    preventivi,
    conteggi,
    totali: {
      totale: totali.totale_piano,
      pagato,
      daPrendere: totali.eseguito_non_pagato,
      daFare,
      ancoraDaFare: Math.max(0, totali.totale_piano - totali.totale_eseguito),
      acconti: totali.acconto,
      pazientiDaPrendere: new Set(conSoldi.map((riga) => String(riga.pazienteId))).size,
      eseguitoSoldi: soldi.reduce((sum, riga) => sum + riga.eseguito, 0),
      pagatoSoldi: soldi.reduce((sum, riga) => sum + riga.pagato, 0),
      daPrendereSoldi: soldi.reduce((sum, riga) => sum + riga.daPrendere, 0),
    },
  };
}

/** Whole-number percentage of a part over the whole (0 when the whole is 0). */
export function percentuale(parte, intero) {
  const tot = n(intero);
  return tot > 0 ? Math.round((n(parte) / tot) * 100) : 0;
}
