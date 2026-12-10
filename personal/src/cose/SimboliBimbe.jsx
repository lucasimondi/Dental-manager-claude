// BIMBE-CASA: i simboli che ogni bimba sceglie (SVG, niente emoji): stella, cuore, luna, fiore, fulmine, nota.
const TRATTI = {
  stella: <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9L3.4 9.5l6-.8z" />,
  cuore: <path d="M12 20s-7.5-4.6-7.5-10.1A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />,
  luna: <path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z" />,
  fiore: <><circle cx="12" cy="12" r="2.6" /><path d="M12 9.4a3 3 0 1 1 0-6 3 3 0 1 1 0 6zm0 11.2a3 3 0 1 1 0-6 3 3 0 1 1 0 6zM9.4 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0zm11.2 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0z" /></>,
  fulmine: <path d="M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z" />,
  nota: <path d="M9 18.5a2.8 2.8 0 1 1-2-2.7V5.2l11-2v12.3a2.8 2.8 0 1 1-2-2.7V7.4l-7 1.3z" />,
};
export function IconaSimbolo({ id, size = 18 }) {
  const t = TRATTI[id]; if (!t) return null;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">{t}</svg>;
}
