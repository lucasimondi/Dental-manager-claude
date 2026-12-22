// PIANO-DAL-DENTE: ogni modifica si salva subito sul piano riletto dal server, mai su una copia
// vecchia: se un altro dispositivo ha cambiato la stessa voce la modifica si ferma.
const canonico = (v) => (Array.isArray(v) ? v.map(canonico) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonico(v[k])])) : v);
export const uguali = (a, b) => JSON.stringify(canonico(a)) === JSON.stringify(canonico(b));

export async function salvaPiano({ db, id = null, nuovo, trasforma, onApplied = () => {} }) {
  let salvato;
  if (id == null) {
    const { id: _, ...riga } = nuovo;
    salvato = await db.insert('dm_pl', riga);
  } else {
    const prima = await db.getById('dm_pl', id);
    if (!prima) throw new Error('Non riesco a leggere il piano. Controlla la connessione e riprova.');
    const dopo = trasforma(prima);
    const cambi = Object.fromEntries(Object.keys(dopo).filter((k) => k !== 'id' && !uguali(dopo[k], prima[k])).map((k) => [k, dopo[k]]));
    if (!Object.keys(cambi).length) return prima;
    await db.update('dm_pl', id, cambi);
    salvato = await db.getById('dm_pl', id);
    if (!salvato || (cambi.voci && !uguali(salvato.voci, dopo.voci))) throw new Error('Salvataggio non confermato. Riapri il piano prima di riprovare.');
  }
  if (!salvato?.id) throw new Error('Salvataggio non confermato. Riprova.');
  onApplied(salvato);
  return salvato;
}
/** Cambia una voce solo se è ancora quella che si vede sullo schermo. */
export const suVoce = (indice, attesa, cambia) => (piano) => {
  if (!uguali(piano.voci?.[indice], attesa)) throw new Error('Questa prestazione è cambiata nel frattempo. Riaprila e riprova.');
  return { ...piano, voci: cambia(piano.voci, indice) };
};
