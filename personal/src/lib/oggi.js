// OGGI-PERSONAL (PO 2026-12-10, passo 2 della proposta «Si vai»): calcoli puri della schermata Oggi.
// «Adesso» = il prossimo impegno personale e i 3 giorni dopo; «Da fare» = le prime 3 voci aperte;
// «Le tue app» = 4 app scelte sul dispositivo. Solo impegni personali: gli appuntamenti dei pazienti
// restano nell'Agenda (qui non compaiono nomi di pazienti).
import { isoData, daIso, piuGiorni, minuti, ora as oraDaMinuti } from './agenda.js';
import { filtra } from './daFare.js';

const GIORNI = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const quanti = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;

// «tra 40 min», «tra 2 h», «tra 1 h 15»; null se è già passato.
export function traQuanto(minutiDaOra) {
  if (minutiDaOra < 0) return null;
  if (minutiDaOra < 1) return 'adesso';
  if (minutiDaOra < 60) return `tra ${Math.round(minutiDaOra)} min`;
  const h = Math.floor(minutiDaOra / 60), m = Math.round(minutiDaOra % 60);
  return m ? `tra ${h} h ${m}` : `tra ${h} h`;
}

// Le occorrenze di un impegno in un giorno (gli impegni di più giorni valgono per ognuno).
const nelGiorno = (impegni, giorno) => impegni.filter((e) => e && giorno >= e.data_inizio && giorno <= (e.data_fine || e.data_inizio));

function etichettaGiorno(giorno, oggiIso) {
  if (giorno === oggiIso) return 'Oggi';
  if (giorno === piuGiorni(oggiIso, 1)) return 'Domani';
  const d = daIso(giorno);
  return `${GIORNI[d.getDay()]} ${d.getDate()}`;
}

// Il prossimo impegno da adesso in poi (entro `giorniAvanti`), con il testo pronto per la scheda.
export function prossimoImpegno(impegni = [], adesso = new Date(), giorniAvanti = 7) {
  const oggiIso = isoData(adesso);
  const minOra = adesso.getHours() * 60 + adesso.getMinutes();
  for (let i = 0; i <= giorniAvanti; i += 1) {
    const g = piuGiorni(oggiIso, i);
    const delGiorno = nelGiorno(impegni, g);
    const aOrario = delGiorno.filter((e) => !e.tutto_il_giorno && e.ora_inizio)
      .map((e) => ({ e, inizio: minuti(e.ora_inizio), fine: e.ora_fine ? minuti(e.ora_fine) : null }))
      // Oggi conta anche quello in corso (finisce dopo adesso).
      .filter((x) => i > 0 || (x.fine ?? x.inizio) >= minOra)
      .sort((a, b) => a.inizio - b.inizio);
    const tutto = delGiorno.filter((e) => e.tutto_il_giorno || !e.ora_inizio);
    const primo = aOrario[0];
    if (primo) {
      const orario = `${oraDaMinuti(primo.inizio)}${primo.fine != null && primo.fine > primo.inizio ? ` – ${oraDaMinuti(primo.fine)}` : ''}`;
      const tra = i === 0 ? (primo.inizio <= minOra ? 'in corso' : traQuanto(primo.inizio - minOra)) : null;
      return { id: primo.e.id, titolo: primo.e.titolo || 'Impegno', colore: primo.e.colore || null, giorno: g,
        quando: [i === 0 ? null : etichettaGiorno(g, oggiIso), orario, tra].filter(Boolean).join(' · ') };
    }
    if (tutto[0]) return { id: tutto[0].id, titolo: tutto[0].titolo || 'Impegno', colore: tutto[0].colore || null, giorno: g,
      quando: `${etichettaGiorno(g, oggiIso)} · tutto il giorno` };
  }
  return null;
}

// I 3 giorni dopo oggi: «Gio · 2 impegni», «Ven · libero».
export function prossimiGiorni(impegni = [], adesso = new Date(), quantiGiorni = 3) {
  const oggiIso = isoData(adesso);
  return Array.from({ length: quantiGiorni }, (_, i) => {
    const g = piuGiorni(oggiIso, i + 1);
    const n = nelGiorno(impegni, g).length;
    return { giorno: g, nome: GIORNI[daIso(g).getDay()], n, testo: n ? quanti(n, 'impegno', 'impegni') : 'libero' };
  });
}

const euro = (n) => `${Number(n).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

// Testo della scadenza di una voce Da fare: «Scade domani», «Scaduta da 3 giorni», «Entro ven 12».
export function testoScadenzaDaFare(scadenza, adesso = new Date()) {
  if (!scadenza) return null;
  const oggiIso = isoData(adesso);
  const giorni = Math.round((daIso(String(scadenza).slice(0, 10)) - daIso(oggiIso)) / 86400000);
  if (giorni < 0) return { testo: giorni === -1 ? 'Scaduta ieri' : `Scaduta da ${-giorni} giorni`, stato: 'scaduta' };
  if (giorni === 0) return { testo: 'Scade oggi', stato: 'scaduta' };
  if (giorni === 1) return { testo: 'Scade domani', stato: 'vicina' };
  if (giorni <= 7) return { testo: `Tra ${giorni} giorni`, stato: 'vicina' };
  const d = daIso(String(scadenza).slice(0, 10));
  return { testo: `Entro ${GIORNI[d.getDay()].toLowerCase()} ${d.getDate()}/${d.getMonth() + 1}`, stato: 'ok' };
}

// Le prime voci aperte (stesso ordine della sezione Da fare), con la riga sotto già scritta.
export function primeDaFare(voci = [], quanteVoci = 3, adesso = new Date()) {
  const aperte = filtra(voci, 'tutte', isoData(adesso));
  return {
    totale: aperte.length,
    voci: aperte.slice(0, quanteVoci).map((p) => {
      const sc = testoScadenzaDaFare(p.scadenza, adesso);
      const sotto = [sc?.testo, Number(p.importo) ? euro(p.importo) : null].filter(Boolean);
      if (!sotto.length) sotto.push(p.priorita === 'alta' ? 'Urgente' : (p.pratica?.titolo || p.ente || 'Da fare'));
      return { id: p.id, titolo: p.titolo || 'Da fare', sotto: sotto.join(' · '), stato: p.priorita === 'alta' && !sc ? 'vicina' : (sc?.stato || 'ok') };
    }),
  };
}

// «Le tue app»: 4 app scelte per dispositivo (le altre sono in Vita e in Tutte le app).
export const APP_OGGI_KEY = 'poliedra_personal_app_oggi';
export const APP_OGGI_PREDEFINITE = ['conti', 'scan', 'personali', 'rubrica'];
export const APP_OGGI_MASSIMO = 4;

export function normalizzaAppOggi(valore, validi) {
  const ok = new Set(validi);
  const scelte = [...new Set(Array.isArray(valore) ? valore.filter((id) => typeof id === 'string' && ok.has(id)) : [])].slice(0, APP_OGGI_MASSIMO);
  return scelte.length ? scelte : APP_OGGI_PREDEFINITE.filter((id) => ok.has(id));
}

export function leggiAppOggi(validi, archivio = globalThis.localStorage) {
  try { return normalizzaAppOggi(JSON.parse(archivio?.getItem(APP_OGGI_KEY) || 'null'), validi); } catch { return normalizzaAppOggi(null, validi); }
}

export function scriviAppOggi(scelte, validi, archivio = globalThis.localStorage) {
  const pulite = normalizzaAppOggi(scelte, validi);
  try { archivio?.setItem(APP_OGGI_KEY, JSON.stringify(pulite)); } catch { /* facoltativo */ }
  return pulite;
}

// Aggiunge o toglie un'app; oltre il massimo non aggiunge (l'interfaccia lo dice).
export function cambiaAppOggi(scelte, id) {
  if (scelte.includes(id)) return scelte.filter((x) => x !== id);
  return scelte.length >= APP_OGGI_MASSIMO ? scelte : [...scelte, id];
}
