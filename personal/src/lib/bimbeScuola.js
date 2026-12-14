// BIMBE-SCUOLA (PO 2026-12-10: "Riprendi l'app per bimbe, quella con agenda orario scuola e mettiamola su";
// mockup «Bimbe nell'agenda» del 2026-12-06). Orario settimanale della scuola e impegni delle bimbe (verifiche,
// interrogazioni, compiti, sport, colloqui) dentro la scheda di ogni bimba in `mie_cose`, senza tabelle nuove:
//  * orario:   un campo { gruppo: 'orario', tipo: 'orario', valore: JSON } della scheda
//              { giorni: 5|6, ore: [[materia lun, mar, …], …], entrata, uscita, note }
//  * impegni:  le righe del registro della scheda, con in più { id, ora: 'HH:MM', lezione: '1'…'10', materia, esito }
// La mamma e le bimbe li vedono e li scrivono già (RLS famiglia sulle schede 'bimbe'); l'agenda di Luca li legge.
const pulito = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export const GIORNI_SCUOLA = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const GIORNI_LUNGHI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
export const MAX_ORE = 10;
export const TIPI_IMPEGNO = ['Verifica', 'Interrogazione', 'Compito', 'Sport', 'Colloquio', 'Riunione', 'Scadenza', 'Gita', 'Festa', 'Altro'];
export const ETICHETTA_ORARIO = 'Orario settimanale';
// Gli stessi colori delle schede (personal.css, .pp-md-*).
// BIMBE-COMPLETA: le 12 tinte che una bimba sceglie per sé (tavola 8); le vecchie restano per le schede già fatte.
export const COLORI_BIMBE = [
  ['viola', 'Viola', '#7a4fd0'], ['fucsia', 'Fucsia', '#b5179e'], ['fragola', 'Fragola', '#d1284f'], ['arancio', 'Arancio', '#d0561b'],
  ['sole', 'Sole', '#a8730a'], ['prato', 'Prato', '#2f8a2f'], ['mare', 'Mare', '#0b6e8a'], ['cielo', 'Cielo', '#1d8bb0'],
  ['notte', 'Notte', '#2b3f8f'], ['lilla', 'Lilla', '#8e5bd6'], ['laguna', 'Laguna', '#0f8073'], ['pietra', 'Pietra', '#5f5a55'],
];
export const COLORE_HEX = { blu: '#2f6fd6', ambra: '#c27c0e', verde: '#1f8a5b', rosa: '#c2477e', ...Object.fromEntries(COLORI_BIMBE.map(([id, , hex]) => [id, hex])) };
export const coloreBimba = (s) => COLORE_HEX[s?.colore] || COLORE_HEX.viola;
export const inizialeBimba = (s) => (pulito(s?.nome).slice(0, 1) || '?').toUpperCase();
export const primoNome = (s) => pulito(s?.nome).split(' ')[0] || 'Bimba';

const ORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const oraValida = (v) => (ORA.test(String(v ?? '')) ? String(v) : '');
export const lezioneValida = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= MAX_ORE ? String(n) : ''; };
export const idImpegno = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

/* ---------- orario ---------- */

export function orarioVuoto(giorni = 5, ore = 5) {
  return { giorni, ore: Array.from({ length: ore }, () => Array(6).fill('')), entrata: '', uscita: '', note: '' };
}

// Qualsiasi valore (JSON o oggetto, anche rovinato) → orario valido: 5 o 6 giorni, da 1 a 10 ore, materie brevi.
export function normalizzaOrario(o) {
  let x = o;
  if (typeof x === 'string') { try { x = JSON.parse(x); } catch { x = null; } }
  if (!x || typeof x !== 'object') return orarioVuoto();
  const righe = Array.isArray(x.ore) ? x.ore.slice(0, MAX_ORE) : [];
  const ore = (righe.length ? righe : orarioVuoto().ore).map((r) => Array.from({ length: 6 }, (_, g) => pulito(Array.isArray(r) ? r[g] : '').slice(0, 40)));
  return {
    giorni: Number(x.giorni) === 6 ? 6 : 5,
    ore,
    entrata: oraValida(x.entrata),
    uscita: oraValida(x.uscita),
    note: pulito(x.note).slice(0, 300),
  };
}

export const campoOrario = (s) => (s?.campi || []).find((c) => c.tipo === 'orario') || null;
export const haOrario = (s) => Boolean(campoOrario(s));
export const leggiOrario = (s) => { const c = campoOrario(s); return c ? normalizzaOrario(c.valore) : null; };
// I campi della scheda con l'orario nuovo (sostituito o aggiunto in fondo).
export function campiConOrario(campi = [], orario) {
  const c = { gruppo: 'orario', etichetta: ETICHETTA_ORARIO, tipo: 'orario', avviso: false, valore: JSON.stringify(normalizzaOrario(orario)) };
  const i = campi.findIndex((x) => x.tipo === 'orario');
  return i < 0 ? [...campi, c] : campi.map((x, j) => (j === i ? c : x));
}
// Una riga del campo orario pronta da salvare (usata da campiCosa).
export const campoOrarioPulito = (c) => ({ gruppo: 'orario', etichetta: ETICHETTA_ORARIO, valore: JSON.stringify(normalizzaOrario(c.valore)), tipo: 'orario', avviso: false });

const giornoDi = (iso) => { const [a, m, g] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, g)).getUTCDay(); };
export const nomeGiornoLungo = (iso) => GIORNI_LUNGHI[giornoDi(iso)];
// Le lezioni di un giorno: [{ lezione: 1, materia }] (vuoto la domenica, il sabato se la scuola fa 5 giorni).
export function lezioniDel(orario, iso) {
  if (!orario || !ISO.test(String(iso))) return [];
  const g = giornoDi(iso); // 0 = domenica
  if (g === 0 || g > orario.giorni) return [];
  const out = orario.ore.map((r, i) => ({ lezione: i + 1, materia: r[g - 1] || '' }));
  while (out.length && !out[out.length - 1].materia) out.pop();
  return out;
}
export const materiaA = (orario, iso, lezione) => lezioniDel(orario, iso).find((l) => l.lezione === Number(lezione))?.materia || '';
// Dove cade una materia nel giorno: «lunedì 2ª ora c'è matematica».
export function suggerimentoOrario(s, iso, materia, lezione) {
  const o = leggiOrario(s); if (!o) return null;
  const lez = lezioniDel(o, iso); if (!lez.length) return null;
  const nome = primoNome(s), giorno = nomeGiornoLungo(iso);
  if (lezione) { const m = materiaA(o, iso, lezione); return m ? { testo: `Dall'orario di ${nome}: ${giorno} ${lezione}ª ora c'è ${m.toLowerCase()}`, materia: m } : null; }
  const m = pulito(materia).toLowerCase();
  const trovate = m ? lez.filter((l) => l.materia.toLowerCase().startsWith(m.slice(0, 4))) : [];
  if (trovate.length) return { testo: `Dall'orario di ${nome}: ${giorno} ${trovate.map((l) => `${l.lezione}ª`).join(' e ')} ora c'è ${trovate[0].materia.toLowerCase()}`, lezione: trovate[0].lezione };
  return { testo: `${giorno[0].toUpperCase()}${giorno.slice(1)} ${nome} ha ${lez.filter((l) => l.materia).map((l) => l.materia.toLowerCase()).join(', ')}` };
}
// Ora indicativa di una lezione (entrata + un'ora per lezione): «2ª ora» → 09:15 se si entra alle 8:15.
export function oraLezione(orario, lezione) {
  const n = Number(lezione); if (!n) return '';
  const [h, m] = (oraValida(orario?.entrata) || '08:00').split(':').map(Number);
  const t = h * 60 + m + (n - 1) * 60;
  return t < 24 * 60 ? `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` : '';
}

/* ---------- impegni ---------- */

// Tutte le righe datate del registro delle bimbe, con chi è la bimba: per la lista, la Home e l'agenda.
export function impegniBimbe(schede = [], da = '0000-01-01', a = '9999-12-31') {
  const out = [];
  for (const s of schede) {
    if (s.ambito && s.ambito !== 'bimbe') continue;
    const o = leggiOrario(s);
    (s.registro || []).forEach((r, indice) => {
      if (!ISO.test(String(r.data)) || r.data < da || r.data > a) return;
      out.push({
        chiave: `${s.id}:${r.id || indice}`, bimba: s.id, nome: primoNome(s), iniziale: inizialeBimba(s), colore: coloreBimba(s), indice,
        id: r.id || '', data: r.data, voce: pulito(r.voce) || 'Impegno', materia: pulito(r.materia), note: pulito(r.note), esito: pulito(r.esito),
        lezione: lezioneValida(r.lezione), ora: oraValida(r.ora) || (r.lezione ? oraLezione(o, r.lezione) : ''),
      });
    });
  }
  return out.sort((x, y) => `${x.data} ${x.ora || '99'}`.localeCompare(`${y.data} ${y.ora || '99'}`) || x.nome.localeCompare(y.nome));
}
export const titoloImpegno = (x) => [x.voce, x.materia].filter(Boolean).join(' · ') + (x.note && !x.materia ? ` · ${x.note}` : '');
export const quandoImpegno = (x) => [x.lezione && `${x.lezione}ª ora`, x.ora].filter(Boolean).join(' · ') || 'tutto il giorno';
// Gli stessi impegni in un'unica pillola per l'agenda: «A · Verifica · Matematica · 2ª ora».
export function impegniPerAgenda(schede = [], da, a) {
  return impegniBimbe(schede, da, a).map((x) => ({
    id: `bimba-${x.chiave}`, data: x.data, ora: x.ora, colore: x.colore, bimba: x.nome,
    titolo: `${x.iniziale} · ${titoloImpegno(x)}${x.lezione ? ` · ${x.lezione}ª ora` : x.ora ? ` · ${x.ora}` : ''}`,
  }));
}
// Lo stesso impegno scritto in più schede (per «Tutte») resta una riga per bimba.
export function aggiungiImpegno(s, imp) {
  const r = {
    id: imp.id || idImpegno(), data: imp.data, voce: pulito(imp.voce) || 'Altro', materia: pulito(imp.materia), note: pulito(imp.note),
    lezione: lezioneValida(imp.lezione), ora: oraValida(imp.ora),
  };
  if (!ISO.test(String(r.data))) throw new Error('Scegli il giorno');
  return [...(s.registro || []), r];
}
// Modifica (esito, giorno, ecc.) della riga indicata: per id se c'è, altrimenti per posizione.
export function cambiaImpegno(s, x, patch) {
  return (s.registro || []).map((r, i) => ((x.id ? r.id === x.id : i === x.indice) ? { ...r, ...patch } : r));
}
export function togliImpegno(s, x) {
  return (s.registro || []).filter((r, i) => !(x.id ? r.id === x.id : i === x.indice));
}
