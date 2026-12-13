// Su iPhone la tastiera non accorcia 100dvh: il fondo del modulo finirebbe sotto la tastiera e
// non si potrebbe scorrere fino in fondo. Il fondo dello sfondo segue l'area davvero visibile.
export function fitToVisualViewport(el, g = globalThis) {
  const vv = g.visualViewport;
  if (!el || !vv) return () => {};
  const base = { top: el.style.top, bottom: el.style.bottom };
  let ultimaAltezza = vv.height;
  const update = () => {
    const hidden = Math.max(0, g.innerHeight - vv.height - vv.offsetTop);
    el.style.bottom = hidden > 0 ? `${Math.round(hidden)}px` : base.bottom;
    el.style.top = vv.offsetTop > 0 ? `${Math.round(vv.offsetTop)}px` : base.top;
    // TASTIERA-FINESTRE: quando la tastiera si apre (area visibile più bassa) il campo in cui si sta
    // scrivendo torna in vista dentro la finestra, invece di restare nascosto sotto la tastiera.
    const piuBassa = vv.height < ultimaAltezza - 40;
    ultimaAltezza = vv.height;
    const attivo = g.document?.activeElement;
    if (piuBassa && attivo && el.contains(attivo) && /^(INPUT|TEXTAREA|SELECT)$/.test(attivo.tagName)) {
      g.requestAnimationFrame?.(() => attivo.scrollIntoView?.({ block: 'center', inline: 'nearest' }));
    }
  };
  update();
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
}
