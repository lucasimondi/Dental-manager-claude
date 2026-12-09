// HOME-STILE-A — la giornata come linea del tempo (solo computer). Calcoli di posizione, niente dati nuovi.
const minuti = (ora) => { const [h, m] = String(ora || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };

export function giornataInLinea(apps, adesso = new Date()) {
  const lista = (apps || []).filter((a) => a && a.ora).map((a) => ({ a, inizio: minuti(a.ora), fine: minuti(a.ora) + Math.max(15, Number(a.durata) || 30) }));
  const primo = Math.min(8 * 60, ...lista.map((x) => Math.floor(x.inizio / 60) * 60));
  const ultimo = Math.max(19 * 60, ...lista.map((x) => Math.ceil(x.fine / 60) * 60));
  const span = ultimo - primo;
  // Un blocco largo almeno ~1 ora e 10 su computer, così nome e tipo si leggono; le corsie lo tengono conto.
  const minimo = Math.max(30, Math.round(span * 0.075));
  // Appuntamenti sovrapposti (più poltrone) su corsie diverse.
  const corsie = [];
  const blocchi = lista.sort((x, y) => x.inizio - y.inizio).map((x) => {
    const durata = Math.max(x.fine - x.inizio, minimo);
    const inizioVisivo = Math.max(primo, Math.min(x.inizio, ultimo - durata));
    const fineVisiva = Math.min(ultimo, inizioVisivo + durata);
    let corsia = corsie.findIndex((fine) => fine <= inizioVisivo);
    if (corsia < 0) { corsia = corsie.length; corsie.push(0); }
    corsie[corsia] = fineVisiva;
    return { ...x, corsia, sinistra: ((inizioVisivo - primo) / span) * 100, larghezza: ((fineVisiva - inizioVisivo) / span) * 100 };
  });
  const ora = adesso.getHours() * 60 + adesso.getMinutes();
  const prossimo = blocchi.find((b) => b.inizio >= ora) || null;
  return {
    blocchi: blocchi.map((b) => ({ ...b, passato: b.fine <= ora, prossimo: b === prossimo })),
    corsie: Math.max(1, corsie.length),
    ore: Array.from({ length: span / 60 }, (_, i) => primo / 60 + i),
    adesso: ora >= primo && ora <= ultimo ? ((ora - primo) / span) * 100 : null,
    prossimo,
  };
}
