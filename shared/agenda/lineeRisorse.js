// LINEA-ESTETICA (PO 2026-12-13): nell'agenda generale (filtri «Tutti») gli appuntamenti di un
// operatore su una poltrona scelta — es. Amira sulla poltrona estetica — non occupano la griglia:
// diventano una linea sottile del colore dell'operatore sul bordo destro del giorno, dall'ora di
// inizio all'ora di fine. Le regole stanno in studio_info.agenda_settings.lineeRisorse
// ([{ operatoreId, poltronaId }]; poltronaId null = qualsiasi poltrona). Filtrando l'operatore
// o la poltrona gli appuntamenti tornano blocchi normali.

const id = v => (v === null || v === undefined || v === '' ? null : String(v));

export function regoleLinee(agendaSettings) {
  const lista = Array.isArray(agendaSettings?.lineeRisorse) ? agendaSettings.lineeRisorse : [];
  return lista
    .map(r => ({ operatoreId: id(r?.operatoreId), poltronaId: id(r?.poltronaId) }))
    .filter(r => r.operatoreId);
}

export function eLinea(a, regole) {
  if (!a || !regole?.length || a.operatoreId == null) return false;
  const op = String(a.operatoreId), po = id(a.poltronaId);
  return regole.some(r => r.operatoreId === op && (r.poltronaId === null || r.poltronaId === po));
}

// Linee solo con tutti i filtri su «Tutti»: chi filtra Amira o la poltrona vuole i blocchi.
export function lineeAttive({ multiOperatore, filtroOperatore, filtroPoltrona, regole }) {
  return Boolean(multiOperatore && regole?.length && filtroOperatore === 'tutti' && filtroPoltrona === 'tutti');
}

export function separaLinee(appuntamenti, regole, attive) {
  if (!attive) return { blocchi: appuntamenti, linee: [] };
  const blocchi = [], linee = [];
  for (const a of appuntamenti) (eLinea(a, regole) ? linee : blocchi).push(a);
  return { blocchi, linee };
}

const minuti = ora => { const [h, m] = String(ora || '00:00').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hhmm = t => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

export function orarioLinea(a) {
  const inizio = minuti(a.ora), fine = inizio + Math.max(Number(a.durata) || 0, 1);
  return `${hhmm(inizio)}–${hhmm(fine)}`;
}

// Posizione verticale nella colonna del giorno, con la stessa scala dei blocchi.
export function posizioneLinea(a, { oraInizioMin, slotMin, slotH }) {
  const inizio = minuti(a.ora) - oraInizioMin;
  const durata = Math.max(Number(a.durata) || 0, 1);
  return { top: (inizio / slotMin) * slotH + 1, height: Math.max((durata / slotMin) * slotH - 2, 6) };
}

// Spessore: sottile per non appesantire. Telefono in settimana 2 px, settimana 3 px, giorno 4 px.
export function spessoreLinea({ isMobile, giorni }) {
  if (giorni === 1) return isMobile ? 3 : 4;
  return isMobile ? 2 : 3;
}

export const COLORE_LINEA_PREDEFINITO = '#A98BF0';

// Tasto «Beauty» nei filtri: nasconde le linee e resta così (su questo dispositivo) finché non lo si
// riattiva a mano.
const CHIAVE_BEAUTY = 'poliedra_agenda_beauty_nascosto';
export function leggiBeautyNascosto(storage = globalThis.localStorage) {
  try { return storage?.getItem(CHIAVE_BEAUTY) === '1'; } catch { return false; }
}
export function salvaBeautyNascosto(nascosto, storage = globalThis.localStorage) {
  try { if (nascosto) storage?.setItem(CHIAVE_BEAUTY, '1'); else storage?.removeItem(CHIAVE_BEAUTY); } catch { /* privato: resta per la sessione */ }
}
