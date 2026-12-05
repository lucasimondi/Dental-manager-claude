import React, { useEffect, useState } from 'react';
import { msAllaMezzanotte } from './giorno.js';

// «Gemma pastello» con il numero del giorno: solo dentro l'app.
// L'icona sulla Home del telefono resta fissa (public/poliedron-v3-*.png).
const FACCE = [
  ['50,20 76,35 50,36', '#FFB59E'], ['50,20 50,36 24,35', '#FFD3C2'], ['76,35 62,57 50,36', '#EE7B95'],
  ['76,35 76,65 62,57', '#9C6BC0'], ['76,65 50,80 62,57', '#7E62B8'], ['50,80 38,57 62,57', '#B873B8'],
  ['50,80 24,65 38,57', '#D978A8'], ['24,65 24,35 38,57', '#FFA08A'], ['24,35 50,36 38,57', '#FFE2D5'],
  ['50,36 62,57 38,57', '#F98A8F'],
];

export function useGiorno() {
  const [giorno, setGiorno] = useState(() => new Date().getDate());
  useEffect(() => {
    let timer;
    const aggiorna = () => {
      setGiorno(new Date().getDate());
      clearTimeout(timer);
      timer = setTimeout(aggiorna, msAllaMezzanotte() + 1000);
    };
    aggiorna();
    // Il telefono sospende i timer: al ritorno nell'app ricontrolla.
    const visibile = () => { if (document.visibilityState === 'visible') aggiorna(); };
    document.addEventListener('visibilitychange', visibile);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visibile); };
  }, []);
  return giorno;
}

export default function IconaGiorno({ size = 24, giorno: fisso, className, style }) {
  const oggi = useGiorno();
  const giorno = fisso ?? oggi;
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Poliedron, oggi ${giorno}`}>
      <rect width="100" height="100" fill="#FFF1E8" />
      <svg x="26" y="2" width="48" height="48" viewBox="0 0 100 100">
        <g stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.8" strokeLinejoin="round">
          {FACCE.map(([p, f]) => <polygon key={p} points={p} fill={f} />)}
        </g>
      </svg>
      <text x="50" y="89" textAnchor="middle" fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" fontSize="44" fontWeight="700" fill="#6E4FA8">{giorno}</text>
    </svg>
  );
}
