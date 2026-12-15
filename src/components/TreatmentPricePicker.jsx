import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { searchTreatmentPrices } from '../lib/patientEntryPresentation.js';
import './TreatmentPricePicker.css';

const money = value => Number.isFinite(Number(value)) && value !== '' && value != null
  ? Number(value).toLocaleString('it-IT', {style:'currency', currency:'EUR'}) : 'Prezzo da inserire';

export default function TreatmentPricePicker({ id, label, value, pricelist = [], onChange, onSelect }) {
  const listId = useId(), resultsRef = useRef(null), rootRef = useRef(null);
  const [open, setOpen] = useState(false), [active, setActive] = useState(-1);
  // SCHEDA-VISITA-RITOCCHI (PO 2026-12-15): suggerimenti solo mentre si scrive (almeno 2 lettere), al massimo 4, discreti.
  const typed = String(value || '').trim().length >= 2;
  const options = typed ? searchTreatmentPrices(pricelist, value, 4) : [];
  const expanded = open && options.length > 0;
  useEffect(() => {
    if (!open) return;
    // Fase di cattura: il foglio dell'appuntamento ferma la propagazione dei click, quindi l'elenco
    // restava aperto. Chiudere non sposta nulla (l'elenco è sopra il contenuto), il tocco arriva al suo controllo.
    const away = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  useLayoutEffect(() => {
    const list = resultsRef.current, option = list?.children[active];
    if (!list || !option) return;
    const bounds = list.getBoundingClientRect(), row = option.getBoundingClientRect();
    if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
    else if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top;
  }, [active]);
  const select = item => { onSelect(item); setOpen(false); setActive(-1); };
  return <div ref={rootRef} className="treatment-price-picker">
    <input id={id} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? listId : undefined} aria-activedescendant={expanded && active >= 0 && active < options.length ? `${listId}-${active}` : undefined}
      autoComplete="off" placeholder="Cerca nel listino o scrivi una prestazione" value={value}
      onFocus={() => { setOpen(true); setActive(-1); }} onBlur={() => setTimeout(() => { if (!rootRef.current?.contains(document.activeElement)) setOpen(false); }, 150)} onChange={event => { onChange(event.target.value); setOpen(true); setActive(-1); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Tab') setOpen(false);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); setActive(current => options.length ? current < 0 ? event.key === 'ArrowDown' ? 0 : options.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length : -1); }
        if (event.key === 'Enter' && expanded && active >= 0 && options[active]) { event.preventDefault(); select(options[active]); }
        if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); setActive(-1); }
      }} />
    {expanded && <div className="treatment-price-results">
      <div ref={resultsRef} id={listId} role="listbox" aria-label="Suggerimenti dal listino">{options.map((item, index) => <button type="button" role="option" tabIndex={-1} aria-selected={active === index} id={`${listId}-${index}`} key={`${item.id ?? item.nome}-${index}`}
        onMouseDown={event => event.preventDefault()} onClick={() => select(item)}>
        <span>{item.nome}</span><b>{money(item.prezzo)}</b>
      </button>)}</div>
    </div>}
    {open && typed && !options.length && <p className="treatment-price-empty">{pricelist.length ? 'Non è nel listino: va bene come voce libera.' : 'Il listino è vuoto. Puoi scrivere una prestazione e il prezzo.'}</p>}
  </div>;
}
