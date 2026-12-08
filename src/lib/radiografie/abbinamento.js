// RADIOGRAFIE-IMPORTA (PO 2026-12-08: «fare in modo che io possa caricare su Poliedra tutte le
// panoramiche che ho su desktop nei pazienti corretti»). Abbina ogni file al paziente usando i dati
// del DICOM (nome, data di nascita, ID = codice fiscale) o il nome del file. Funzioni pure.
// Tutto avviene nel browser: nessun dato del paziente esce dal computer se non verso l'archivio dello studio.

export const normalizza = (s) => String(s || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const parole = (s) => normalizza(s).split(' ').filter((p) => p.length > 1);

/** Data DICOM AAAAMMGG → AAAA-MM-GG. */
export const dataDicom = (s) => (/^\d{8}$/.test(String(s || '').trim()) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null);

/** Data di nascita utile: le date segnaposto (es. 19000101 di Carestream quando manca) non contano. */
export const nascitaDicom = (s) => { const d = dataDicom(s); return d && d >= '1901-01-01' ? d : null; };

// Soprannomi frequenti: valgono solo per un abbinamento «da controllare», mai «sicuro».
const SOPRANNOMI = [['giuseppe', 'beppe', 'peppe', 'pino', 'peppino'], ['giovanni', 'gianni', 'nanni'], ['francesco', 'franco', 'checco'], ['alessandro', 'sandro'], ['antonio', 'tonino', 'totò', 'toto'], ['salvatore', 'turi', 'toto'], ['giacomo', 'mino'], ['domenico', 'mimmo'], ['vincenzo', 'enzo'], ['luigi', 'gino'], ['roberto', 'bob'], ['maria', 'mary'], ['giuseppina', 'pina', 'giusy'], ['margherita', 'rita'], ['elisabetta', 'betta', 'elisa'], ['francesca', 'franca'], ['giovanna', 'gianna'], ['alessandra', 'sandra']];
const equivalenti = (w) => { const g = SOPRANNOMI.find((x) => x.includes(w)); return g || [w]; };
function contieneNomeSoprannome(insieme, p) {
  const nome = parole(p.nome); const cognome = parole(p.cognome);
  if (!nome.length || !cognome.length) return false;
  return cognome.every((w) => insieme.has(w)) && nome.every((w) => equivalenti(w).some((e) => insieme.has(e)));
}

/** Nome DICOM «COGNOME^NOME^...» → parole. */
export const paroleNomeDicom = (s) => parole(String(s || '').replace(/\^/g, ' '));

const cfPaziente = (p) => normalizza(p.cf || p.codiceFiscale || p.codice_fiscale).replace(/ /g, '');
const nascitaPaziente = (p) => String(p.dataNascita || p.data_nascita || '').slice(0, 10) || null;

/** true se tutte le parole del nome e del cognome del paziente sono in `insieme` (ordine libero). */
function contieneNome(insieme, p) {
  const nome = parole(p.nome); const cognome = parole(p.cognome);
  if (!nome.length || !cognome.length) return false;
  return [...nome, ...cognome].every((w) => insieme.has(w));
}

/**
 * Abbina un file a un paziente.
 * info = { nomeFile, dicom: { nome, id, nascita } | null }
 * Restituisce { pazienteId, certezza: 'sicuro' | 'probabile' | null, motivo, candidati: [id] }.
 */
export function abbina(info, pazienti) {
  const d = info.dicom || {};
  const idDicom = normalizza(d.id).replace(/ /g, '');
  // 1) ID del DICOM uguale al codice fiscale
  if (idDicom.length === 16) {
    const p = pazienti.find((x) => cfPaziente(x) === idDicom);
    if (p) return { pazienteId: p.id, certezza: 'sicuro', motivo: 'codice fiscale', candidati: [p.id] };
  }
  const nascita = nascitaDicom(d.nascita);
  // 2) nome nel DICOM
  const nomeDicom = new Set(paroleNomeDicom(d.nome));
  if (nomeDicom.size) {
    const trovati = pazienti.filter((p) => contieneNome(nomeDicom, p));
    const conData = nascita ? trovati.filter((p) => nascitaPaziente(p) === nascita) : [];
    if (conData.length === 1) return { pazienteId: conData[0].id, certezza: 'sicuro', motivo: 'nome e data di nascita', candidati: [conData[0].id] };
    if (trovati.length === 1) {
      const np = nascitaPaziente(trovati[0]);
      if (nascita && np && np !== nascita) return { pazienteId: null, certezza: null, motivo: 'stesso nome ma data di nascita diversa', candidati: [trovati[0].id] };
      return { pazienteId: trovati[0].id, certezza: nascita && np === nascita ? 'sicuro' : 'probabile', motivo: 'nome nel DICOM', candidati: [trovati[0].id] };
    }
    if (trovati.length > 1) return { pazienteId: null, certezza: null, motivo: 'più pazienti con lo stesso nome', candidati: trovati.map((p) => p.id) };
    const simili = pazienti.filter((p) => contieneNomeSoprannome(nomeDicom, p));
    const similiOk = simili.filter((p) => !nascita || !nascitaPaziente(p) || nascitaPaziente(p) === nascita);
    if (similiOk.length === 1) return { pazienteId: similiOk[0].id, certezza: 'probabile', motivo: 'nome simile (soprannome)', candidati: [similiOk[0].id] };
    if (simili.length) return { pazienteId: null, certezza: null, motivo: 'nome simile, da scegliere', candidati: simili.map((p) => p.id) };
  }
  // 3) nome del file e delle cartelle (es. «Panoramiche/Rossi Mario/OPT.jpg»)
  const nomeFile = new Set(parole(String(info.nomeFile || '').replace(/\.[^./]+$/, '')));
  const daFile = pazienti.filter((p) => contieneNome(nomeFile, p));
  if (daFile.length === 1) return { pazienteId: daFile[0].id, certezza: 'probabile', motivo: 'nome del file', candidati: [daFile[0].id] };
  if (daFile.length > 1) {
    // a parità, preferisci chi ha più parole in comune (es. secondo nome)
    const punti = daFile.map((p) => [p, [...parole(p.nome), ...parole(p.cognome)].length]).sort((a, b) => b[1] - a[1]);
    if (punti[0][1] > punti[1][1]) return { pazienteId: punti[0][0].id, certezza: 'probabile', motivo: 'nome del file', candidati: daFile.map((p) => p.id) };
    return { pazienteId: null, certezza: null, motivo: 'più pazienti con lo stesso nome', candidati: daFile.map((p) => p.id) };
  }
  return { pazienteId: null, certezza: null, motivo: 'paziente non trovato', candidati: [] };
}

/** File da ignorare in una cartella (sistema, indici DICOM, file nascosti). */
export const daIgnorare = (percorso) => {
  const nome = String(percorso || '').split('/').pop();
  return !nome || nome.startsWith('.') || /^(dicomdir|thumbs\.db|desktop\.ini)$/i.test(nome) || /\.(txt|xml|html?|exe|dll|ini|inf|pdf|zip|json|log)$/i.test(nome);
};
