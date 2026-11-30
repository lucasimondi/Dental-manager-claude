// CALL-LINK: tasto che apre il link della call dell'impegno in una nuova scheda.
// `compatto` è il chip dentro i blocchi dell'agenda: non apre l'impegno sotto.
const ferma = (e) => e.stopPropagation();

export default function TastoCall({ url, compatto = false, style }) {
  if (!url) return null;
  if (compatto) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" onClick={ferma} onMouseDown={ferma} onTouchStart={ferma}
        aria-label="Entra nella call" title="Entra nella call"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '2px 7px', borderRadius: 10, background: '#16a34a', color: '#fff', fontSize: 10, fontWeight: 800, lineHeight: '14px', textDecoration: 'none', whiteSpace: 'nowrap', flexShrink: 0, ...style }}>
        ▶ Call
      </a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={ferma}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', boxSizing: 'border-box', padding: '12px 16px', margin: '4px 0 10px', borderRadius: 12, background: '#16a34a', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none', ...style }}>
      <span aria-hidden="true">🎥</span> Entra nella call
    </a>
  );
}
