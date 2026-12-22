import React, { useEffect, useRef, useState } from 'react';
import { quoteJpgFiles } from '../lib/quoteFiles.js';

/** Le pagine vere del PDF, dentro la pagina: quello che si vede è quello che si manda. */
export default function AnteprimaPdf({ pdf }) {
  const [pagine, setPagine] = useState(null), [errore, setErrore] = useState(false), indirizzi = useRef([]);
  useEffect(() => {
    let vivo = true;
    setPagine(null); setErrore(false);
    quoteJpgFiles(pdf).then((files) => { if (!vivo) return; indirizzi.current = files.map((f) => URL.createObjectURL(f)); setPagine(indirizzi.current); }).catch(() => { if (vivo) setErrore(true); });
    return () => { vivo = false; indirizzi.current.forEach((u) => URL.revokeObjectURL(u)); indirizzi.current = []; };
  }, [pdf]);
  if (errore) return <p role="alert">Anteprima non disponibile. Il PDF è pronto: puoi scaricarlo o inviarlo.</p>;
  if (!pagine) return <p role="status">Apertura del preventivo…</p>;
  return pagine.map((src, i) => <img key={src} src={src} alt={`Preventivo, pagina ${i + 1} di ${pagine.length}`} />);
}
