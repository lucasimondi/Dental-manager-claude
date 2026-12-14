// La Cassaforte di Personal (nata in Banche, PO 2026-11-28), condivisa con Password (PASSWORD-MIE, PO 2026-12-14):
// una sola password o impronta per tutte le app; si chiude da sola dopo `durata` secondi senza toccarla, quando si
// esce dall'app o si nasconde la pagina. La chiave resta solo in memoria.
import { useCallback, useEffect, useRef, useState } from 'react';
import { archivioDb } from './supabasePersonal.js';
import { apriCassaforte, apriConImpronta, attivaImpronta, cambiaPassword, creaCassaforte, dimentica, leggiCassaforte, salvaCassaforte, togliImpronta } from './cassaforte.js';

export function useCassaforte(mostra, durata = 60) {
  const [valore, setValore] = useState(undefined), [aperta, setAperta] = useState(null), [resta, setResta] = useState(0);
  const scade = useRef(0), corrente = useRef(null);
  useEffect(() => { let vivo = true; leggiCassaforte(archivioDb).then((v) => { if (vivo) setValore(v); }).catch(() => { if (vivo) setValore(undefined); mostra?.('Cassaforte non raggiungibile'); }); return () => { vivo = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const chiudi = useCallback(() => { dimentica(corrente.current); corrente.current = null; setAperta(null); setResta(0); scade.current = 0; }, []);
  const tocca = useCallback(() => { if (scade.current) { scade.current = Date.now() + durata * 1000; setResta(durata); } }, [durata]);
  const apriCon = (a) => { dimentica(corrente.current); corrente.current = a; setAperta(a); scade.current = Date.now() + durata * 1000; setResta(durata); };
  useEffect(() => {
    if (!aperta) return undefined;
    const t = setInterval(() => { const r = Math.ceil((scade.current - Date.now()) / 1000); if (r <= 0) chiudi(); else setResta(r); }, 1000);
    const nascosta = () => { if (document.hidden) chiudi(); };
    document.addEventListener('visibilitychange', nascosta); window.addEventListener('pagehide', chiudi);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', nascosta); window.removeEventListener('pagehide', chiudi); };
  }, [aperta, chiudi]);
  useEffect(() => () => dimentica(corrente.current), []);
  const salva = async (nuovo) => setValore(await salvaCassaforte(archivioDb, nuovo));
  return {
    valore, chiave: aperta?.chiave || null, resta, chiudi, tocca,
    apri: async (password) => apriCon(await apriCassaforte(valore, password)),
    apriImpronta: async () => apriCon(await apriConImpronta(valore)),
    crea: async (password) => { const r = await creaCassaforte(archivioDb, password); setValore(r.valore); apriCon({ chiave: r.chiave, grezza: r.grezza }); },
    cambiaPassword: async (nuova) => salva(await cambiaPassword(valore, corrente.current?.grezza, nuova)),
    attivaImpronta: async (nome) => salva(await attivaImpronta(valore, corrente.current?.grezza, nome)),
    togliImpronta: async (id) => salva(togliImpronta(valore, id)),
  };
}
