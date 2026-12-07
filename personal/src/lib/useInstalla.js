// «Metti sulla Home» per le app a sé (Scan, PDF): Chrome/Android offre l'installazione, su iPhone si spiega il gesto.
import { useEffect, useRef, useState } from 'react';

export function useInstalla() {
  const evento = useRef(null);
  const [puo, setPuo] = useState(false);
  const installata = (() => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; } })();
  useEffect(() => {
    const prendi = (e) => { e.preventDefault(); evento.current = e; setPuo(true); };
    const fatto = () => setPuo(false);
    window.addEventListener('beforeinstallprompt', prendi);
    window.addEventListener('appinstalled', fatto);
    return () => { window.removeEventListener('beforeinstallprompt', prendi); window.removeEventListener('appinstalled', fatto); };
  }, []);
  const iphone = !installata && /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  const installa = async () => { const e = evento.current; if (!e) return; evento.current = null; setPuo(false); await e.prompt(); };
  return { installata, puo, iphone, installa };
}
