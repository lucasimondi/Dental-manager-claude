// IDENTITA-TESSERE (PO 2026-12-11: "tessere visibili belle ordinate … cancellabili … troppi documenti …
// come fosse esattamente un documento valido intero … cliccandolo la pagina del documento con PIN e info
// copiabili"). Solo funzioni pure: raggruppo le copie, ordino le tessere, preparo i dati da copiare.

// Tipo di tessera dal documento (categoria, nome della categoria o titolo).
const TIPI = [
  [/identit|\bcie\b/i, 'ci', 'Carta d’identità'],
  [/patente/i, 'patente', 'Patente'],
  [/passaport/i, 'passaporto', 'Passaporto'],
  [/fiscal|sanitari/i, 'cf', 'Codice fiscale'],
];
export const ORDINE_TIPI = ['ci', 'patente', 'passaporto', 'cf', 'altro'];

export function tipoTessera(v) {
  const testo = `${v?.categoria || ''} ${v?.nomeCategoria || ''} ${v?.titolo || ''}`.replace(/_/g, ' ');
  const t = TIPI.find(([re]) => re.test(testo));
  return t ? t[1] : 'altro';
}

const scadenzaDi = (v) => v?.avviso?.data || '';
// La copia «buona» di un gruppo: la scadenza più lontana; a parità (o senza date) la più recente.
const migliore = (a, b) => (scadenzaDi(b).localeCompare(scadenzaDi(a)) || String(b.creato_il || '').localeCompare(String(a.creato_il || '')));

// Una tessera per persona e tipo: le altre copie (fronte/retro scansionati due volte, la carta vecchia
// già rinnovata…) restano dietro, nella scheda. I documenti «altro» non si uniscono tra loro.
export function raggruppaTessere(voci = []) {
  const gruppi = new Map();
  for (const v of voci) {
    const tipo = tipoTessera(v);
    const chiave = tipo === 'altro' ? `id:${v.id}` : `${v._persona}|${tipo}`;
    if (!gruppi.has(chiave)) gruppi.set(chiave, []);
    gruppi.get(chiave).push(v);
  }
  return [...gruppi.values()].map((xs) => {
    const [principale, ...copie] = [...xs].sort(migliore);
    return { ...principale, tipo: tipoTessera(principale), copie };
  });
}

// Ordine fisso e tranquillo: persona (come nelle impostazioni), poi tipo (carta, patente, passaporto, codice fiscale, altro).
export function ordinaTessere(tessere, persone = []) {
  const posPersona = (p) => { const i = persone.indexOf(p); return i < 0 ? persone.length : i; };
  return [...tessere].sort((a, b) => posPersona(a._persona) - posPersona(b._persona)
    || ORDINE_TIPI.indexOf(a.tipo) - ORDINE_TIPI.indexOf(b.tipo)
    || String(a.nomeCategoria || a.titolo || '').localeCompare(String(b.nomeCategoria || b.titolo || ''), 'it'));
}

// Dati estratti da copiare: mai PIN, PUK, password o token; date in formato italiano; ordine utile.
const RISERVATO = /pin|puk|password|token|cvv/i;
const PRIORITA = [/numero|n\.\s*doc|n°/i, /codice fiscale|c\.\s*f\./i, /cognome/i, /^nome$|^nome\b/i, /nascita/i, /luogo/i, /cittadinanza|nazionalit/i, /rilasci|emess|ente|autorit/i, /scadenz|validit/i, /categori|classe/i];
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
export const dataItaliana = (s) => { const m = DATA_ISO.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s ?? ''); };
export function etichettaCampo(k) {
  const t = String(k).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
export function campiCopiabili(doc) {
  const voci = Object.entries(doc?.dati_estratti || {})
    .filter(([k, v]) => v !== null && v !== undefined && String(v).trim() !== '' && typeof v !== 'object' && !RISERVATO.test(k))
    .map(([k, v]) => ({ chiave: k, etichetta: etichettaCampo(k), valore: dataItaliana(String(v).trim()) }));
  const peso = (e) => { const i = PRIORITA.findIndex((re) => re.test(e.etichetta)); return i < 0 ? PRIORITA.length : i; };
  return voci.sort((a, b) => peso(a) - peso(b) || a.etichetta.localeCompare(b.etichetta, 'it'));
}
