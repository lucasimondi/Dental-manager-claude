// IDENTITA-NUOVA (PO 2026-12-10, passo 3, mockup «Identità»): i documenti d'identità delle persone di casa,
// con lo stato (valido, in scadenza, scaduto) e una riga di riepilogo. Stesse regole di Personali
// (documentoDaPersonal): mai foto, mai documenti storici, mai documenti clinici dei pazienti.
import { categoriaDi, personaDi } from './impostazioni.js';
import { documentoDaPersonal, avvisoDocumento } from './portafoglio.js';

export const nomeBreve = (persona) => String(persona || '').trim().split(/\s+/)[0] || '';
const PESO = { scaduto: 0, 'in-scadenza': 1, valido: 2 };

// Le voci pronte da mostrare, ordinate per persona (ordine di Impostazioni), poi scaduti e in scadenza prima.
export function vociIdentita(docs, { persone = [], categorie = [] } = {}, oggi) {
  return (docs || [])
    .map((d) => ({ ...d, _cat: categoriaDi(d, categorie), _persona: personaDi(d, persone) }))
    .filter((d) => documentoDaPersonal(d, d._cat) && persone.includes(d._persona))
    .map((d) => {
      const avviso = avvisoDocumento(d, ...(oggi ? [oggi] : []));
      return { ...d, avviso, stato: avviso?.stato || 'senza-data', nomeCategoria: categorie.find((c) => c.id === d._cat)?.nome || null };
    })
    .sort((a, b) => persone.indexOf(a._persona) - persone.indexOf(b._persona)
      || (PESO[a.stato] ?? 3) - (PESO[b.stato] ?? 3)
      || String(a.nomeCategoria || a.titolo || '').localeCompare(String(b.nomeCategoria || b.titolo || ''), 'it'));
}

// Testo breve dello stato, per il bollino: «Valido», «Scade tra 40 g», «Scaduto».
export function bollino(voce) {
  const a = voce?.avviso;
  if (!a) return { testo: 'Senza scadenza', stato: 'senza-data' };
  if (a.stato === 'scaduto') return { testo: 'Scaduto', stato: 'scaduto' };
  if (a.stato === 'in-scadenza') return { testo: a.giorni === 0 ? 'Scade oggi' : `Scade tra ${a.giorni} g`, stato: 'in-scadenza' };
  return { testo: 'Valido', stato: 'valido' };
}

// Una riga sopra l'elenco quando c'è qualcosa da fare: «Passaporto scaduto · Patente scade tra 40 giorni».
export function riepilogoIdentita(voci, persona = null) {
  const da = (voci || []).filter((v) => (!persona || v._persona === persona) && (v.stato === 'scaduto' || v.stato === 'in-scadenza'));
  if (!da.length) return null;
  const nome = (v) => v.nomeCategoria || v.titolo || 'Documento';
  const chi = (v) => (persona ? '' : ` di ${nomeBreve(v._persona)}`);
  const parti = da.slice(0, 3).map((v) => (v.stato === 'scaduto'
    ? `${nome(v)}${chi(v)} scaduto`
    : `${nome(v)}${chi(v)} ${v.avviso.giorni === 0 ? 'scade oggi' : `scade tra ${v.avviso.giorni} giorni`}`));
  if (da.length > 3) parti.push(`altri ${da.length - 3}`);
  return parti.join(' · ');
}
