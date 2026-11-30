// PO 2026-11-30 «possibilità di trasformare il Word in PDF con un tasto»: lo script crea il PDF accanto
// all'originale (che resta com'è) e lo registra; poi si apre il PDF nuovo.
import { useState } from 'react';
import { eWord, pdfDaWordDrive } from '../../lib/esplora.js';
import { tokenSessione } from '../../ui.jsx';

export function BottonePdfDaWord({ doc, ctx, mostra, prima, className = 'pp-bottone pp-bottone-chiaro' }) {
  const [lavoro, setLavoro] = useState(false);
  if (!eWord(doc)) return null;
  const avvisa = mostra || ctx?.mostra || (() => {});
  const trasforma = async () => {
    setLavoro(true);
    try {
      const r = await pdfDaWordDrive({ token: await tokenSessione(), id: doc.id });
      avvisa(`PDF creato: ${r.titolo || 'documento'}`);
      ctx?.aggiorna?.();
      prima?.();
      if (r.id) ctx?.apri?.({ tipo: 'documento', id: r.id });
    } catch (e) {
      avvisa(e.message || 'Conversione non riuscita');
    } finally { setLavoro(false); }
  };
  return <button className={className} disabled={lavoro} onClick={trasforma}>{lavoro ? 'Creo il PDF…' : 'Trasforma in PDF'}</button>;
}
