// IDENTITA-TESSERE — pezzi grafici comuni a Identità e alla scheda del documento: disegno del tipo,
// stato (sempre icona + testo, mai solo il colore) e la tessera con l'immagine vera del documento.
import { useEffect, useRef, useState } from 'react';
import { miniatura } from '../../lib/miniature.js';
import { dataBreve } from '../../ui.jsx';

const GLIFI = {
  ci: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="11" r="2.2" /><path d="M5.8 16.2c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h4M14.5 13.5h3" /></>,
  patente: <><path d="M5 16l1.6-5.2A2 2 0 0 1 8.5 9.4h7a2 2 0 0 1 1.9 1.4L19 16" /><rect x="3.5" y="15" width="17" height="4" rx="1.5" /><circle cx="7.5" cy="17" r=".6" /><circle cx="16.5" cy="17" r=".6" /></>,
  passaporto: <><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="10.5" r="3.2" /><path d="M8.8 10.5h6.4M12 7.3c-1.2 1.5-1.2 4.9 0 6.4M12 7.3c1.2 1.5 1.2 4.9 0 6.4M9 17h6" /></>,
  cf: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10h18M6.5 14h4M13.5 14h4" /></>,
  altro: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /></>,
};
export const Glifo = ({ tipo }) => <svg className="ppi-glifo" viewBox="0 0 24 24" aria-hidden="true">{GLIFI[tipo] || GLIFI.altro}</svg>;

const SEGNI = {
  scaduto: <path d="M12 7v6M12 16.5v.5" />,
  'in-scadenza': <><circle cx="12" cy="12" r="6.5" /><path d="M12 8.8V12l2.2 1.6" /></>,
  valido: <path d="M7 12.5l3.2 3.2L17 9" />,
  'senza-data': <path d="M8 12h8" />,
};
export const Stato = ({ b }) => (
  <span className={`ppi-stato ${b.stato}`}><svg viewBox="0 0 24 24" aria-hidden="true">{SEGNI[b.stato]}</svg>{b.testo}</span>
);

// La data che conta, sotto il nome.
export function scadenzaTessera(v) {
  if (!v?.avviso) return 'Senza scadenza';
  return `${v.avviso.stato === 'scaduto' ? 'Scaduto il' : 'Scade il'} ${dataBreve(v.avviso.data)}`;
}

// L'immagine vera del documento (miniatura di Drive), intera e senza tagli; si carica quando entra nello
// schermo. Mai per i documenti dei pazienti (Identità non li mostra, la miniatura non li chiede).
export function useImmagineDocumento(doc) {
  const [src, setSrc] = useState(null);
  const el = useRef(null);
  const id = doc?.fascicolo === 'clinico_pazienti' ? null : doc?.drive_file_id;
  useEffect(() => {
    setSrc(null);
    if (!id || !el.current) return undefined;
    let vivo = true;
    const carica = () => miniatura(id).then((v) => { if (vivo) setSrc(v); });
    if (typeof IntersectionObserver === 'undefined') { carica(); return () => { vivo = false; }; }
    const oss = new IntersectionObserver((voci) => { if (voci.some((v) => v.isIntersecting)) { oss.disconnect(); carica(); } }, { rootMargin: '200px' });
    oss.observe(el.current);
    return () => { vivo = false; oss.disconnect(); };
  }, [id]);
  return [el, src];
}

// Spunta per la selezione.
export const Spunta = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
