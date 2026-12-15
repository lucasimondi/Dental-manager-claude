import TastoCall from './TastoCall.jsx';
import CalendarIcon from './CalendarIcon.jsx';
import { agendaDestination } from './navigation.js';
import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { getVisibleWeekDays } from './visibleDays.js';
import './agenda.css';
import { C_LIGHT as DEFAULT_PALETTE } from './palette.js';
import { labelColor, labelOn } from './labelPalette.js';
const WD_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const toISO = d => d.toISOString().slice(0,10);
const startOfWeek = d => { const dt = new Date(d + 'T12:00'); const day = dt.getDay(); dt.setDate(dt.getDate() + (day === 0 ? -6 : 1 - day)); return dt; };
export function ViewPicker({ view, setView, touchSafe = false, palette: C = DEFAULT_PALETTE, weekendsHidden = false, onToggleWeekends, sundayHidden = false, onToggleSunday, hiddenCount = 0, showHidden = false, onToggleHidden }) {
  const [open, setOpen] = useState(false);
  const LABEL = { giorno: 'Giorno', settimana: 'Settimana', settimana_lavoro: 'Settimana lavoro', mese: 'Mese' };
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <button
        className={touchSafe ? 'agenda-mobile-touch-target' : 'agenda-view-picker'}
        onClick={() => setOpen(v => !v)}
        style={touchSafe
          ? { display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 44, height: 44, padding: 0, background: 'transparent', border: 'none', cursor: 'pointer' }
          : { display: 'flex', alignItems: 'center', gap: 4, background: C.priL, color: C.pri, border: 'none', borderRadius: 14, padding: '5px 8px 5px 11px', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
      >
        <span className={touchSafe ? 'agenda-view-picker' : undefined} style={touchSafe ? { display: 'flex', alignItems: 'center', gap: 4, borderRadius: 14, padding: '5px 8px 5px 11px', fontSize: 12, fontWeight: 800, pointerEvents: 'none' } : { display: 'contents' }}>
          {LABEL[view]}
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke={C.pri} strokeWidth="3" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="M6 9l6 6 6-6" /></svg>
        </span>
      </button>
      {open && <div className="agenda-floating-interactive" onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 34 }} />}
      {open && (
        <div className="agenda-floating-interactive" style={{ position: 'absolute', top: touchSafe ? 48 : 30, right: 0, background: C.sur, border: `1px solid ${C.brd}`, borderRadius: 10, boxShadow: '0 8px 22px rgba(0,0,0,0.18)', width: 178, overflow: 'hidden', zIndex: 35 }}>
          {['giorno', 'settimana', 'settimana_lavoro', 'mese'].map((v) => (
            <button key={v} onClick={() => { setView(v); setOpen(false); }} style={{ display: 'block', width: '100%', padding: '9px 12px', border: 'none', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', textAlign: 'left', background: view === v ? C.priL : 'transparent', color: view === v ? C.pri : C.txt }}>{LABEL[v]}</button>
          ))}
          {onToggleHidden && (hiddenCount > 0 || showHidden) && <button onClick={() => { onToggleHidden(); setOpen(false); }} aria-label="Mostra tutto: Studio e Personal" aria-pressed={showHidden} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, padding: '12px', border: 'none', borderTop: `1px solid ${C.brd}`, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', textAlign: 'left', background: showHidden ? C.priL : 'transparent', color: C.txt }}><span aria-hidden="true">{showHidden ? '✓' : '○'}</span>Tutto (Studio e Personal){hiddenCount > 0 && <span style={{ marginLeft: 'auto', color: C.pri }}>{hiddenCount}</span>}</button>}
          {onToggleWeekends && <button onClick={() => { onToggleWeekends(); setOpen(false); }} aria-pressed={weekendsHidden} style={{ display: 'block', width: '100%', padding: '9px 12px', border: 'none', borderTop: `1px solid ${C.brd}`, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', textAlign: 'left', background: weekendsHidden ? C.priL : 'transparent', color: weekendsHidden ? C.pri : C.txt }}>{weekendsHidden ? 'Mostra sabato e domenica' : 'Nascondi sabato e domenica'}</button>}
          {onToggleSunday && !weekendsHidden && <button onClick={() => { onToggleSunday(); setOpen(false); }} aria-pressed={sundayHidden} style={{ display: 'block', width: '100%', padding: '9px 12px', border: 'none', borderTop: `1px solid ${C.brd}`, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', textAlign: 'left', background: sundayHidden ? C.priL : 'transparent', color: sundayHidden ? C.pri : C.txt }}>{sundayHidden ? 'Mostra domenica' : 'Nascondi domenica'}</button>}
        </div>
      )}
    </div>
  );
}

export function DayStrip({ palette: C = DEFAULT_PALETTE, selDay, setSelDay, today: t, onWeekChange, highlightSelected = true, viewPicker, compact, oraColW, onPrevWeek, onNextWeek, hiddenWeekdays = [], singleDay = false, overlayRef, floatingFooter, shortMonth = false, searchBar = null }) {
  const scrollRef = useRef(null);
  const [stripBaseWeek, setStripBaseWeek] = useState(() => toISO(startOfWeek(selDay)));
  const settleTimer = useRef(null);
  const itemWidthRef = useRef(0);
  useEffect(() => () => clearTimeout(settleTimer.current), []);

  useEffect(() => {
    const wk = toISO(startOfWeek(selDay));
    if (wk !== stripBaseWeek) setStripBaseWeek(wk);
  }, [selDay]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const w = el.clientWidth;
    itemWidthRef.current = w;
    el.scrollLeft = w * 2;
    if (onWeekChange) onWeekChange(stripBaseWeek);
  }, [stripBaseWeek]);

  const windowStart = new Date(stripBaseWeek + 'T12:00');
  windowStart.setDate(windowStart.getDate() - 14);
  const weeks = singleDay
    ? [[new Date(selDay + 'T12:00')]]
    : Array.from({ length: 5 }, (_, wi) => {
      const ws = new Date(windowStart);
      ws.setDate(ws.getDate() + wi * 7);
      return getVisibleWeekDays(ws, hiddenWeekdays);
    });

  const onScroll = () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const el = scrollRef.current;
      if (!el || !itemWidthRef.current) return;
      const idx = Math.round(el.scrollLeft / itemWidthRef.current);
      if (!singleDay && idx !== 2) {
        const nb = new Date(stripBaseWeek + 'T12:00');
        nb.setDate(nb.getDate() + (idx - 2) * 7);
        setStripBaseWeek(toISO(nb));
      }
    }, 120);
  };

  // Etichetta mese, fissa, calcolata dalla settimana attualmente mostrata (si aggiorna
  // anche solo scorrendo, senza dover toccare un giorno) — se la settimana attraversa
  // due mesi (o due anni) li mostra entrambi, es. "Lug – Ago 2026".
  const wkMonStart = new Date(stripBaseWeek + 'T12:00');
  const wkMonEnd = new Date(wkMonStart); wkMonEnd.setDate(wkMonEnd.getDate() + 6);
  // shortMonth (Personal, toolbar affollata): "Ott 2026" su una riga sola invece di "Ottobre 2026" a capo.
  const meseLabel = wkMonStart.getMonth() === wkMonEnd.getMonth()
    ? `${shortMonth ? MESI[wkMonStart.getMonth()].slice(0, 3) : MESI[wkMonStart.getMonth()]} ${wkMonStart.getFullYear()}`
    : wkMonStart.getFullYear() === wkMonEnd.getFullYear()
      ? `${MESI[wkMonStart.getMonth()].slice(0, 3)} – ${MESI[wkMonEnd.getMonth()].slice(0, 3)} ${wkMonStart.getFullYear()}`
      : `${MESI[wkMonStart.getMonth()].slice(0, 3)} ${wkMonStart.getFullYear()} – ${MESI[wkMonEnd.getMonth()].slice(0, 3)} ${wkMonEnd.getFullYear()}`;

  // "compact" (mobile): striscia più bassa, per lasciare più spazio verticale
  // alla griglia oraria sotto — cerchio del giorno e padding ridotti, il
  // gutter resta 46px (deve coincidere con la colonna ore della griglia).
  const circleD = compact ? 25 : 30;
  return (
    <div ref={overlayRef} className={compact ? 'agenda-mobile-floating-controls' : undefined} style={{ flexShrink: 0 }}>
      {/* HOME-AGENDA-CENTRIC: su telefono ricerca, mese e giorni formano un'unica barra
          traslucida (stile iOS); gli impegni del giorno restano flottanti sotto. */}
      <div className={compact ? 'agenda-mobile-chrome' : undefined}>
      {compact && searchBar}
      <div className={compact ? 'agenda-mobile-floating-toolbar' : undefined} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: compact ? '0 4px 4px' : '0 4px 6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {/* POL-UI-006: controlli espliciti settimana precedente/successiva
              per desktop, oltre allo scroll/swipe già esistente sulla
              striscia sotto — stesso pattern già usato dalla vista Mese
              (frecce ‹/›). Cambiano realmente la settimana mostrata: usano
              lo stesso navSettimana(n) del gesto di swipe, non un
              placeholder finto. Non mostrati su mobile (compact), dove lo
              swipe resta l'interazione primaria. */}
          {!compact && onPrevWeek && (
            <button onClick={onPrevWeek} aria-label="Settimana precedente" style={{ background: C.bg, border: 'none', borderRadius: 7, width: 26, height: 26, cursor: 'pointer', fontSize: 15, color: C.txm, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>‹</button>
          )}
          <span className={compact ? 'agenda-mobile-floating-month' : undefined} style={{ fontSize: 13, fontWeight: 800, color: C.txt, textTransform: 'capitalize', ...(shortMonth ? { whiteSpace: 'nowrap', flexShrink: 0 } : {}) }}>{compact && wkMonStart.getMonth() === wkMonEnd.getMonth()
            ? <><span className="agenda-month-name">{MESI[wkMonStart.getMonth()]}</span> <span className="agenda-month-year">{wkMonStart.getFullYear()}</span></>
            : meseLabel}</span>
          {!compact && onNextWeek && (
            <button onClick={onNextWeek} aria-label="Settimana successiva" style={{ background: C.bg, border: 'none', borderRadius: 7, width: 26, height: 26, cursor: 'pointer', fontSize: 15, color: C.txm, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>›</button>
          )}
        </div>
        {viewPicker}
      </div>
      {/* Gutter da 46px, identico alla colonna ore della griglia sotto: senza, le colonne di
          questa striscia non coinciderebbero con quelle della griglia (uno sfasamento che
          confonde su quale giorno si sta guardando). */}
      <div className={compact ? 'agenda-mobile-floating-week-strip' : undefined} style={{ display: 'flex', marginBottom: compact ? 6 : 8, borderRadius: 12, background: C.sur, border: `1px solid ${C.brd}`, overflow: 'hidden', boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 6px 16px rgba(15,23,42,.06)' }}>
        <div style={{ width: oraColW || 46, flexShrink: 0, borderRight: `1px solid ${C.brd}` }} />
        <div ref={scrollRef} onScroll={onScroll} style={{ flex: 1, minWidth: 0, display: 'flex', overflowX: singleDay ? 'hidden' : 'auto', scrollSnapType: singleDay ? 'none' : 'x mandatory', WebkitOverflowScrolling: 'touch' }}>
          {weeks.map((week, wi) => (
            <div key={wi} style={{ flex: '0 0 100%', scrollSnapAlign: 'start', display: 'grid', gridTemplateColumns: `repeat(${week.length}, minmax(0, 1fr))`, padding: compact ? '3px 0' : '8px 4px' }}>
              {week.map((d, di) => {
                const ds = toISO(d);
                const isToday = ds === t;
                const isSel = highlightSelected && ds === selDay;
                return (
                  <div className={compact ? 'agenda-mobile-day-item' : undefined} key={di} onClick={() => setSelDay(ds)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: compact ? 1 : 3, cursor: 'pointer', padding: compact ? 0 : '2px 0' }}>
                    <span style={{ fontSize: compact ? 8 : 9, fontWeight: 700, color: compact && isToday ? C.dan : isToday ? C.pri : C.txl, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{WD_SHORT[d.getDay()]}</span>
                    <span
                      className={compact ? `agenda-mobile-day-number${isToday ? ' is-today' : ''}${isSel && !isToday ? ' is-selected' : ''}` : undefined}
                      style={{ fontSize: compact ? 13 : 15, fontWeight: 800, width: circleD, height: circleD, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: compact ? 'transparent' : isSel ? C.pri : isToday ? C.priL : 'transparent', color: compact ? (isToday ? C.dan : isSel ? C.pri : C.txt) : isSel ? '#fff' : isToday ? C.pri : C.txt, boxShadow: compact ? 'none' : isSel ? `0 4px 10px -2px ${C.pri}66` : 'none', transition: 'background .14s ease, box-shadow .14s ease' }}
                    >
                      {d.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      </div>
      {floatingFooter}
    </div>
  );
}

export function TimeGrid({ palette: C = DEFAULT_PALETTE, containerRef, isMobile, slots, slotH, effectiveSlotH, oraColW, days, today: t, showNowLine, nowTop, selectionMode = false, onSlot, renderDay }) {
  return (
        <div ref={containerRef} className={isMobile ? 'agenda-mobile-calendar-scroller' : undefined} style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y', overscrollBehavior: 'contain', position: 'relative' }}>
          {/* POL-UI-010 (slot fit): minHeight ora usa slots.length*effectiveSlotH
              — coerente con ogni altro uso di effectiveSlotH sopra — invece del
              precedente max(100%, slots.length*slotH). Quando il range orario è
              corto, effectiveSlotH si è già espanso per riempire gridHeight, quindi
              slots.length*effectiveSlotH combacia esattamente con lo spazio
              disponibile (niente più margine di sicurezza necessario); quando il
              range è lungo, effectiveSlotH resta lo slotH base e il contenitore
              scrolla come sempre. Desktop invariato. */}
          <div style={{ display: 'flex', flexDirection: 'column', minHeight: isMobile ? slots.length * effectiveSlotH : slots.length * slotH, background: C.sur }}>
            {isMobile && <div aria-hidden="true" className="agenda-mobile-scroll-spacer agenda-mobile-scroll-spacer--top" />}
            <div className="agenda-time-grid" style={{ display: 'flex', flex: 1 }}>

            {/* Colonna ore — sticky. Compatta su mobile (oraColW), per rubare meno spazio
                possibile alle 7 colonne giorno; deve restare identica al gutter di DayStrip. */}
            <div className="agenda-time-gutter" style={{ width: oraColW || 46, flexShrink: 0, borderRight: `1px solid ${C.brd}`, background: C.sur, position: 'sticky', left: 0, zIndex: 3 }}>
              {slots.map((slot) => {
                const isHour = slot.endsWith(':00');
                return (
                  <div key={slot} style={{ height: effectiveSlotH, position: 'relative', boxSizing: 'border-box' }}>
                    {isHour && <span className="agenda-hour-label" style={{ position: 'absolute', top: slot === slots[0] ? 2 : 0, right: isMobile ? 4 : 7, transform: slot === slots[0] ? 'none' : 'translateY(-50%)', fontSize: 10, lineHeight: '12px', color: C.txl, fontWeight: 500, fontVariantNumeric: 'tabular-nums', background: C.sur, padding: '0 1px' }}>{slot}</span>}
                  </div>
                );
              })}
            </div>

            {/* Griglia giorni */}
            <div style={{ flex: 1, display: 'flex', position: 'relative' }}>
          {days.map((d, di) => {
            const ds = toISO(d);
            const isToday = ds === t;
            const isWeekend = d.getDay() === 0 || d.getDay() === 6;
            return (
              <div className="agenda-grid-day" key={di} style={{ flex: 1, position: 'relative', borderLeft: di > 0 ? `1px solid ${C.brd}` : 'none', background: isWeekend ? `color-mix(in srgb, ${C.bg} 60%, ${C.sur})` : C.sur }}>
                {slots.map((slot) => {
                  const isHour = slot.endsWith(':00');
                  return (
                    <div key={slot} data-agenda-date={ds} data-agenda-slot={slot} onClick={() => { if (!selectionMode) onSlot(ds, slot); }} style={{ height: effectiveSlotH, borderTop: isHour && slot !== slots[0] ? `1px solid ${C.brd}` : 'none', cursor: selectionMode ? 'default' : 'pointer', boxSizing: 'border-box' }}
                      onMouseEnter={e => e.currentTarget.style.background = C.priL + '70'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'} />
                  );
                })}
                {isToday && showNowLine && (
                  <div className="agenda-now-line" style={{ position: 'absolute', top: nowTop - 1, left: 0, right: 0, height: 2, background: '#D93A2B', zIndex: 5, pointerEvents: 'none' }}>
                    <div style={{ position: 'absolute', left: -5, top: -4, width: 10, height: 10, borderRadius: '50%', background: '#D93A2B' }} />
                    {isMobile && days.length === 1 && <span className="agenda-now-pill">{new Date().toTimeString().slice(0, 5)}</span>}
                  </div>
                )}
                {renderDay(ds, di)}
              </div>
            );
          })}
            </div>
            </div>
            {isMobile && <div aria-hidden="true" className="agenda-mobile-scroll-spacer agenda-mobile-scroll-spacer--bottom" />}
          </div>
        </div>
  );
}
export function MonthCalendar({ palette: C = DEFAULT_PALETTE, date: vd, selDay, today: t, onNavigate: navMese, onSelect, daySummary }) {
  const wheelRef = useRef(null), touchXRef = useRef(null);
  const K = vd.getFullYear(), mese = vd.getMonth();
  const primo = new Date(K, mese, 1).getDay();
  const giorni = new Date(K, mese + 1, 0).getDate();
  const celle = Array(primo === 0 ? 6 : primo - 1).fill(null).concat(Array.from({ length: giorni }, (_, i) => i + 1));
  return (            <div
              onWheel={e => {
                const now = Date.now();
                if (now - (wheelRef.current || 0) < 350) return; // throttle: uno scatto di mese per volta
                if (Math.abs(e.deltaY) < 15) return;
                wheelRef.current = now;
                navMese(e.deltaY > 0 ? 1 : -1);
              }}
              onTouchStart={e => { touchXRef.current = e.touches[0].clientX; }}
              onTouchEnd={e => {
                if (touchXRef.current == null) return;
                const dx = e.changedTouches[0].clientX - touchXRef.current;
                if (Math.abs(dx) > 50) navMese(dx < 0 ? 1 : -1);
                touchXRef.current = null;
              }}
              style={{ background: C.sur, borderRadius: 16, padding: 14, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 8px 20px rgba(15,23,42,.07)', border: `1px solid ${C.brd}`, cursor: 'default', marginBottom: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <button onClick={() => navMese(-1)} style={{ background: C.bg, border: 'none', borderRadius: 7, width: 32, height: 32, cursor: 'pointer', fontSize: 17, color: C.txm }}>‹</button>
                <span style={{ fontWeight: 700 }}>{MESI[mese]} {K}</span>
                <button onClick={() => navMese(1)} style={{ background: C.bg, border: 'none', borderRadius: 7, width: 32, height: 32, cursor: 'pointer', fontSize: 17, color: C.txm }}>›</button>
              </div>
              <div style={{ textAlign: 'center', fontSize: 10, color: C.txl, marginBottom: 6 }}>Scorri con la rotellina o trascina per cambiare mese</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2, marginBottom: 4 }}>
                {['L','M','M','G','V','S','D'].map((d, i) => <div key={i} style={{ textAlign: 'center', fontSize: 10, fontWeight: 700, color: C.txm, padding: '2px 0' }}>{d}</div>)}
                {celle.map((g, i) => {
                  if (!g) return <div key={i} />;
                  const ds = `${K}-${String(mese+1).padStart(2,'0')}-${String(g).padStart(2,'0')}`;
                  const { count: cnt = 0, marks: dayImp = [] } = daySummary(ds);
                  const isSel = ds === selDay, isTod = ds === t;
                  return (
                    <div key={i} onClick={() => { onSelect(ds); }} style={{ textAlign: 'center', padding: '5px 2px', borderRadius: 7, cursor: 'pointer', background: isSel ? C.pri : isTod ? C.priL : 'transparent', color: isSel ? '#fff' : isTod ? C.pri : C.txt, fontWeight: isSel || isTod ? 700 : 400, fontSize: 12, position: 'relative', minHeight: 28 }}>
                      {dayImp.length > 0 && (
                        <div style={{ display: 'flex', gap: 1, position: 'absolute', top: 2, left: 3, right: 3, height: 3 }}>
                          {dayImp.slice(0, 3).map((imp) => (
                            <div key={imp.id} data-agenda-tone="" style={{ flex: 1, height: 3, borderRadius: 2, background: labelColor(imp.colore, C.pri) }} />
                          ))}
                        </div>
                      )}
                      {g}
                      {cnt > 0 && <div style={{ display: 'flex', gap: 1, justifyContent: 'center', position: 'absolute', bottom: 1, left: '50%', transform: 'translateX(-50%)' }}>
                        {Array.from({ length: Math.min(cnt, 3) }, (_, j) => <div key={j} style={{ width: 4, height: 4, borderRadius: '50%', background: isSel ? '#fff' : C.pri }} />)}
                      </div>}
                    </div>
                  );
                })}
              </div>
            </div>);
}

// PO 2026-11-04: restyling agenda Studio e Personal. Impegni "tonali": fondo chiaro e testo
// scuro dello stesso colore, barra laterale piena; niente tratteggio (sembrava provvisorio).
// Il colore salvato è mostrato col colore palette più vicino (labelPalette.js).
// Niente ombre: in WebKit rallentano lo scroll della griglia (tests/visual/agenda.motion.mjs).
export function eventTone(co) {
  const c = labelColor(co);
  return {
    bg: `color-mix(in srgb, ${c} 18%, var(--agenda-tint-anchor, #fff))`,
    border: c,
    text: `color-mix(in srgb, ${c} 55%, var(--agenda-ink-anchor, #0f172a))`,
  };
}

// Testo che va a capo dentro un blocco della griglia e si ferma all'ultima riga che ci sta.
export function righeDisponibili(height, occupato, riga) {
  return Math.max(1, Math.floor((Number(height) - occupato) / riga));
}
// Come dividere l'altezza del blocco: orario in alto su una riga e testo a capo sotto; se
// non c'è posto per entrambe le righe, orario e testo stanno su un'unica riga.
export function impaginaBlocco(height, riserva, rigaOrario, rigaTesto) {
  for (const [sopra, riduzione] of [[3, 0], [1, 1], [0, 2]]) {
    const ro = rigaOrario - riduzione, rt = rigaTesto - riduzione;
    const libero = Number(height) - sopra - riserva - ro;
    if (libero >= rt) return { inLinea: false, sopra, rigaOrario: ro, rigaTesto: rt, righe: Math.floor(libero / rt) };
  }
  const rt = Math.max(9, Math.min(rigaTesto, Number(height) - riserva));
  return { inLinea: true, sopra: Math.max(0, Math.min(2, Math.floor((Number(height) - riserva - rt) / 2))), rigaOrario: rt, rigaTesto: rt, righe: 1 };
}
function testoACapo(righe, sillabe = false) {
  // Sul telefono (sillabe) le parole lunghe vanno a capo con il trattino italiano, non a metà a caso.
  return sillabe
    ? { whiteSpace: 'normal', hyphens: 'auto', WebkitHyphens: 'auto', overflowWrap: 'break-word', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: righe, overflow: 'hidden' }
    : { whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: righe, overflow: 'hidden' };
}

// PO 2026-11-09 (variante B): in Settimana su telefono il paziente è «Cognome I.»
// e il tipo è la sua prima parola; il testo completo resta nel tooltip e nella scheda.
const PARTICELLE = new Set(['de', 'di', 'del', 'della', 'dello', 'dei', 'degli', 'da', 'dal', 'dalla', 'la', 'lo', 'le', 'li', 'van', 'von', 'mc', 'mac', 'san', 'santa', 'st']);
export function etichettaBreve(cognome, nome) {
  const parti = String(cognome || '').trim().split(/\s+/).filter(Boolean);
  let c = parti.join(' ');
  if (c.length > 12 && parti.length > 1) {
    let n = 1;
    while (n < parti.length && PARTICELLE.has(parti[n - 1].toLowerCase().replace(/'$/, ''))) n += 1;
    c = parti.slice(0, n).join(' ');
  }
  const iniziale = String(nome || '').trim().charAt(0).toUpperCase();
  return [c, iniziale && iniziale + '.'].filter(Boolean).join(' ') || String(nome || '').trim();
}
export function tipoBreve(tipo) {
  const parole = String(tipo || '').trim().split(/\s+/).filter(Boolean);
  return parole[0] || '';
}

// a capo = true (solo Personal, vista settimana): orario e titolo su righe proprie, non troncati.
export function EventBlock({ title, top, height, co, onClick, startTime, description, aCapo = false, compatto = false, col = 0, totalCols = 1, callUrl = null }) {
  const t = eventTone(co);
  // CALL-LINK: chip «▶ Call» in alto a destra, apre la call senza aprire l'impegno.
  const call = callUrl ? <TastoCall url={callUrl} compatto style={{ position: 'absolute', top: 2, right: 2, zIndex: 2, padding: aCapo ? '1px 4px' : undefined, fontSize: aCapo ? 9 : 10 }} /> : null;
  if (aCapo) {
    // PO 2026-11-09: in settimana il titolo va a capo dentro il blocco, tante righe quante
    // ne entrano nell'altezza (2 ore = titolo intero, 15 minuti = una riga); orario in alto su una riga.
    const fitto = totalCols > 1;
    const l = startTime ? impaginaBlocco(height, 2, 11, fitto ? 11 : 12) : { inLinea: false, sopra: 2, rigaTesto: fitto ? 11 : 12, righe: righeDisponibili(height, 4, fitto ? 11 : 12) };
    const testo = { fontSize: fitto ? 9 : 10, lineHeight: `${l.rigaTesto}px`, fontWeight: 600 };
    return (
    <div onClick={onClick} title={[startTime, title, description].filter(Boolean).join(' · ')} style={{ position: 'absolute', top, left: `calc(${col * 100 / totalCols}% + 1px)`, width: `calc(${100 / totalCols}% - 2px)`, height, zIndex: 1, cursor: 'pointer', background: t.bg, borderLeft: `3px solid ${t.border}`, borderRadius: 6, padding: `${l.sopra}px 3px 0`, boxSizing: 'border-box', overflow: 'hidden', color: t.text }}>
      {l.inLinea
        ? <div lang="it" style={{ ...testo, ...testoACapo(1, compatto) }}><span style={{ fontSize: 9, fontWeight: 500 }}>{startTime}</span> {title}</div>
        : <>
          {startTime && <div style={{ fontSize: 9, lineHeight: `${l.rigaOrario}px`, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{startTime}</div>}
          <div lang="it" style={{ ...testo, ...testoACapo(l.righe, compatto) }}>{title}</div>
        </>}
      {call}
    </div>);
  }

  const showDetails = Boolean(startTime || description);
  return (                    <div onClick={onClick} title={[startTime, title, description].filter(Boolean).join(' · ')} style={{
                      position: 'absolute', top, left: `calc(${col * 100 / totalCols}% + 2px)`, width: `calc(${100 / totalCols}% - 4px)`, height, zIndex: 1, cursor: 'pointer',
                      background: t.bg, borderLeft: `3px solid ${t.border}`, borderRadius: 6,
                      display: 'flex', ...(showDetails ? { flexDirection: 'column', gap: 1, padding: '2px 6px' } : {}), alignItems: 'flex-start', ...(showDetails ? {} : { padding: '2px 6px' }), boxSizing: 'border-box', overflow: 'hidden',
                    }}>
                      <span style={{ ...(showDetails ? { width: '100%' } : {}), ...(call ? { paddingRight: 44, boxSizing: 'border-box' } : {}), fontSize: 11, lineHeight: '14px', fontWeight: 600, color: t.text, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{startTime ? startTime + ' ' : ''}{title}</span>
                      {height > 36 && description && <span style={{ width: '100%', fontSize: 10, lineHeight: '12px', fontWeight: 500, opacity: 0.85, color: t.text, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, whiteSpace: 'normal', overflowWrap: 'anywhere', overflow: 'hidden' }}>{description}</span>}
                      {call}
                    </div>);
}

export function AppointmentBlock({ a, label, aCapo = false, compatto = false, co, top, height, col = 0, totalCols = 1, isBeingResized = false, isBeingMoved = false, selectionMode: selModeWA = false, selectable: isSelezionabileWA = false, selected: isSelected = false, operatore, poltrona, onMoveMouse, onMoveTouch, onOpen, onResizeMouse, onResizeTouch, selectionIndicator, readOnly = false, touchScroll = false }) {
  const widthPct = 100 / totalCols, leftPct = col * widthPct;
  const dense = aCapo && totalCols > 1;
  // Settimana: righe di testo sotto l'orario, al netto della maniglia di ridimensionamento se visibile.
  const maniglia = height > 26 && !selModeWA && !touchScroll;
  const l = impaginaBlocco(height, maniglia ? 9 : 1, 12, 12);
  // Il tipo va sotto il nome solo nelle righe che il nome lascia libere (misurate dopo il layout).
  const nomeRef = useRef(null), [righeTipo, setRigheTipo] = useState(0);
  const tipo = compatto ? tipoBreve(a.tipo) : a.tipo;
  const conTipo = aCapo && !l.inLinea && Boolean(tipo && a.tipo !== label);
  useLayoutEffect(() => {
    const el = nomeRef.current;
    if (!conTipo || !el) { setRigheTipo(0); return undefined; }
    const misura = () => setRigheTipo(Math.max(0, l.righe - Math.round(el.offsetHeight / l.rigaTesto)));
    misura();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(misura);
    ro.observe(el);
    return () => ro.disconnect();
  }, [conTipo, l.righe, l.rigaTesto, label]);
  // PO 2026-11-08: gli appuntamenti dello studio restano blocchi pieni (più "pro"); solo gli
  // impegni personali (EventBlock) usano la tinta trasparente.
  const fill = labelColor(co), ink = labelOn(fill), inkSoft = ink === '#FFFFFF' ? 'rgba(255,255,255,0.88)' : 'rgba(27,27,31,0.78)';
  const timeRange = (() => { const [h, m] = String(a.ora || '00:00').split(':').map(Number); const fine = ((h || 0) * 60 + (m || 0) + Number(a.durata || 0)) % (24 * 60); return `${String(h || 0).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}–${String(Math.floor(fine / 60)).padStart(2, '0')}:${String(fine % 60).padStart(2, '0')}`; })();
  return (                    <div title={[a.ora, label, a.tipo].filter(Boolean).join(' · ')} data-appointment-id={a.id} onClick={readOnly || touchScroll ? onOpen : undefined} style={{ position: 'absolute', top, left: `calc(${leftPct}% + 2px)`, width: `calc(${widthPct}% - 4px)`, height, background: fill, borderRadius: 6, overflow: 'hidden', zIndex: isBeingResized || isBeingMoved ? 10 : 2, boxShadow: isBeingResized || isBeingMoved ? '0 6px 16px rgba(0,0,0,0.35)' : '0 0 0 1px var(--agenda-ring, #fff)', userSelect: 'none', opacity: isBeingMoved ? 0.85 : (selModeWA && !isSelezionabileWA ? 0.35 : 1), outline: isSelected ? '2.5px solid #25D366' : 'none', outlineOffset: -1 }}>
                      {/* Contenuto appuntamento — in modalità selezione tocca per selezionare/deselezionare;
                          altrimenti trascina per spostare l'orario, tocca/clicca senza muovere per aprire il menu azioni */}
                      <div
                        onMouseDown={touchScroll ? undefined : onMoveMouse}
                        onTouchStart={touchScroll ? undefined : onMoveTouch}
                        onClick={onOpen}
                        style={{ padding: aCapo ? `${l.sopra}px ${dense ? 2 : 6}px 0` : dense ? '2px 2px' : '3px 6px', cursor: selModeWA ? (isSelezionabileWA ? 'pointer' : 'not-allowed') : (readOnly ? 'pointer' : isBeingMoved ? 'grabbing' : 'grab'), ...(aCapo ? {} : { paddingBottom: height > 26 ? 9 : 2 }), touchAction: readOnly || touchScroll ? 'pan-y' : 'none' }}
                      >
                        {operatore && !selModeWA && (
                          <div title={operatore.nome} style={{ position: 'absolute', top: 3, right: 3, width: 7, height: 7, borderRadius: '50%', background: operatore.colore, border: '1px solid rgba(255,255,255,0.8)' }} />
                        )}
                        {poltrona && !selModeWA && (
                          <div title={poltrona.nome} style={{ position: 'absolute', top: 3, right: operatore ? 13 : 3, width: 7, height: 7, borderRadius: 2, background: poltrona.colore, border: '1px solid rgba(255,255,255,0.8)' }} />
                        )}
                        {aCapo ? (l.inLinea
                          ? <div lang="it" style={{ fontSize: dense ? 9 : 10.5, lineHeight: `${l.rigaTesto}px`, fontWeight: 600, color: ink, ...testoACapo(1, compatto) }}><span style={{ fontSize: dense ? 8.5 : 9.5, fontVariantNumeric: 'tabular-nums' }}>{String(a.ora || '').slice(0, 5)}</span> {label || a.tipo || 'Appuntamento'}</div>
                          : <>
                          <div style={{ fontSize: dense ? 8.5 : 10, lineHeight: `${l.rigaOrario}px`, fontWeight: 600, color: ink, fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...(compatto ? { opacity: 0.88 } : {}) }}>{compatto ? String(a.ora || '').slice(0, 5) : timeRange}</div>
                          {/* Settimana: nome a capo con tutte le righe disponibili; il tipo segue sotto solo se resta spazio. */}
                          <div ref={nomeRef} lang="it" style={{ fontSize: dense ? 9 : 10.5, lineHeight: `${l.rigaTesto}px`, fontWeight: compatto ? 700 : 600, color: ink, ...testoACapo(l.righe, compatto) }}>{label || a.tipo || 'Appuntamento'}</div>
                          {conTipo && righeTipo > 0 && <div lang="it" style={{ fontSize: dense ? 9 : 9.5, lineHeight: `${l.rigaTesto}px`, color: inkSoft, ...testoACapo(righeTipo, compatto) }}>{tipo}</div>}
                          </>) : <>
                        <div style={{ fontSize: dense ? 8.5 : 10, lineHeight: '12px', fontWeight: 600, color: ink, fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{timeRange}</div>
                        {height > 18 && <div style={{ fontSize: dense ? 9 : 10.5, lineHeight: '12px', fontWeight: 600, color: ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label || a.tipo || 'Appuntamento'}</div>}
                        {height > 44 && a.tipo && a.tipo !== label && <div style={{ fontSize: 9.5, lineHeight: '12px', color: inkSoft, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.tipo}</div>}
                        </>}
                      </div>
                      {/* Checkbox selezione — solo in modalità invio WhatsApp di massa */}
                      {selModeWA && isSelezionabileWA && (
                        <div style={{ position: 'absolute', top: 2, right: 2, width: 13, height: 13, borderRadius: 4, background: isSelected ? '#25D366' : 'rgba(255,255,255,0.85)', border: `1.5px solid ${isSelected ? '#25D366' : 'rgba(0,0,0,0.2)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 3 }}>
                          {isSelected && selectionIndicator}
                        </div>
                      )}
                      {/* RESIZE HANDLE - nascosta sugli appuntamenti troppo brevi per contenerla senza sovrapporsi al testo, e comunque disattivata in modalità selezione */}
                      {height > 26 && !selModeWA && !touchScroll && <div
                        onMouseDown={touchScroll ? undefined : onResizeMouse}
                        onTouchStart={touchScroll ? undefined : onResizeTouch}
                        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 8, cursor: 'ns-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.12)', borderBottomLeftRadius: 6, borderBottomRightRadius: 6, touchAction: readOnly || touchScroll ? 'pan-y' : 'none' }}>
                        <div style={{ width: 16, height: 2, background: inkSoft, borderRadius: 1 }} />
                      </div>}
                    </div>);
}

// PO 2026-11-09 (variante B): appuntamenti sovrapposti in Settimana su telefono, un solo blocco
// con una riga toccabile per ciascuno (pallino del suo colore, ora, «Cognome I.»).
// AGENDA-GRUPPO-ELENCO (PO 2026-12-15): con `onOpenGroup` tutto il blocco è un unico tasto che apre
// l'elenco completo (anche quelli finiti nel «+N»); senza, ogni riga apre il suo appuntamento come prima.
export function AppointmentGroupBlock({ items, top, height, onOpenGroup }) {
  const testa = height >= 40 ? 13 : 0;
  const spazio = Math.max(12, height - 6 - testa);
  const entrano = Math.max(1, Math.floor(spazio / 12));
  const visibili = items.length <= entrano ? items : items.slice(0, Math.max(1, entrano - 1));
  const altri = items.length - visibili.length;
  const righe = Math.max(1, Math.min(4, Math.floor((entrano - (altri ? 1 : 0)) / visibili.length)));
  const tuttoTasto = typeof onOpenGroup === 'function';
  const apri = e => { e.stopPropagation(); if (tuttoTasto) onOpenGroup(e); };
  const tasti = tuttoTasto ? { role: 'button', tabIndex: 0, 'aria-label': `${items.length} appuntamenti sovrapposti: apri l'elenco`, onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apri(e); } } } : {};
  const riga = { boxSizing: 'border-box', width: '100%', fontSize: 10, lineHeight: '12px', fontWeight: 700, color: '#fff', fontVariantNumeric: 'tabular-nums', flexShrink: 0, ...testoACapo(righe, true) };
  return <div data-appointment-group={items.map(x => x.a.id).join(',')} onClick={apri} {...tasti} title={items.map(x => [x.a.ora, x.label, x.a.tipo].filter(Boolean).join(' · ')).join('\n')} style={{ position: 'absolute', top, left: 2, right: 2, height, zIndex: 2, background: 'var(--agenda-group-bg, #1f2937)', color: '#fff', borderRadius: 6, boxShadow: '0 0 0 1px var(--agenda-ring, #fff)', padding: '3px 3px 3px 4px', boxSizing: 'border-box', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 0, cursor: tuttoTasto ? 'pointer' : undefined }}>
    {testa > 0 && <div style={{ fontSize: 9, lineHeight: '12px', fontWeight: 600, opacity: 0.75, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flexShrink: 0 }}>{items.length} appunt.</div>}
    {visibili.map(x => {
      const testo = <><span aria-hidden="true" style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, marginRight: 3, verticalAlign: 1, background: labelColor(x.co), boxShadow: '0 0 0 1px rgba(255,255,255,0.7)' }} />{String(x.a.ora || '').slice(0, 5)} {x.label}</>;
      return tuttoTasto
        ? <div key={x.a.id} data-appointment-id={x.a.id} lang="it" style={riga}>{testo}</div>
        : <button key={x.a.id} type="button" data-appointment-id={x.a.id} onClick={x.onOpen} lang="it" style={{ all: 'unset', cursor: 'pointer', ...riga }}>{testo}</button>;
    })}
    {altri > 0 && <div style={{ fontSize: 9, lineHeight: '12px', fontWeight: 600, opacity: 0.75, flexShrink: 0 }}>+{altri}</div>}
  </div>;
}

const IconaTelefono = () => <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>;
const IconaWhatsApp = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3z" /></svg>;

// Elenco dal basso degli appuntamenti di un blocco raggruppato. Ogni riga: tocco sul nome = apre
// l'appuntamento; tasti Chiama (tel:) e WhatsApp. `righe`: { id, colore, ora, fine, nome, dettagli,
// telefono, telHref, onOpen, onWhatsApp | waHref }. `onAggiungi`: tasto per un nuovo appuntamento in quella fascia
// (il blocco copre gli spazi vuoti, quindi da lì non si potrebbe toccare lo slot).
export function AppointmentGroupSheet({ titolo, sottotitolo, righe, onClose, onAggiungi, aggiungiLabel = 'Aggiungi appuntamento' }) {
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  // Portale nel body: fuori dalla griglia, sopra intestazione e tasti flottanti.
  return createPortal(<div className="agenda-slot-sheet-backdrop" onClick={onClose}>
    <div className="agenda-slot-sheet agenda-group-sheet" role="dialog" aria-modal="true" aria-label={[titolo, sottotitolo].filter(Boolean).join(', ')} onClick={e => e.stopPropagation()}>
      <div className="agenda-slot-sheet-group">
        <div className="agenda-slot-sheet-title agenda-group-sheet-title"><b>{titolo}</b><span>{sottotitolo}</span></div>
        <div className="agenda-group-sheet-list">
          {righe.map(r => <div key={r.id} className="agenda-group-row" data-group-row={r.id}>
            <button type="button" className="agenda-group-open" onClick={r.onOpen} aria-label={`Apri appuntamento ${r.ora} ${r.nome}`}>
              <span className="agenda-group-bar" style={{ background: labelColor(r.colore) }} aria-hidden="true" />
              <span className="agenda-group-ora">{r.ora}{r.fine && <small>{r.fine}</small>}</span>
              <span className="agenda-group-who"><b>{r.nome}</b>{r.dettagli && <span>{r.dettagli}</span>}<span className="agenda-group-tel">{r.telefono || 'Nessun telefono'}</span></span>
            </button>
            {r.telHref
              ? <a className="agenda-group-azione agenda-group-call" href={r.telHref} aria-label={`Chiama ${r.nome}`} title="Chiama" onClick={e => e.stopPropagation()}><IconaTelefono /></a>
              : <button type="button" className="agenda-group-azione agenda-group-call" disabled aria-label={`Chiama ${r.nome}: telefono non disponibile`} title="Telefono non disponibile"><IconaTelefono /></button>}
            {r.waHref
              ? <a className="agenda-group-azione agenda-group-wa" href={r.waHref} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp a ${r.nome}`} title="WhatsApp" onClick={e => e.stopPropagation()}><IconaWhatsApp /></a>
              : <button type="button" className="agenda-group-azione agenda-group-wa" disabled={!r.onWhatsApp} onClick={r.onWhatsApp} aria-label={`WhatsApp a ${r.nome}`} title={r.onWhatsApp ? 'WhatsApp' : 'Telefono non disponibile'}><IconaWhatsApp /></button>}
          </div>)}
        </div>
        {onAggiungi && <button type="button" className="agenda-group-add" onClick={onAggiungi}><span aria-hidden="true">+</span> {aggiungiLabel}</button>}
      </div>
      <button type="button" className="agenda-slot-sheet-cancel" onClick={onClose}>Chiudi</button>
    </div>
  </div>, document.body);
}

export function useSlotHeight(containerRef, isMobile, slots, slotH, resetKey) {
  const [gridHeight, setGridHeight] = useState(0);
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const update = () => setGridHeight(el.clientHeight);
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile, resetKey]);

  // effectiveSlotH è l'UNICA altezza-slot usata ovunque su mobile — righe,
  // posizione/durata appuntamenti, now-line, drag, resize, scroll iniziale —
  // per non avere metà codice su slotH e metà su un valore diverso. Se il
  // range orario configurato (slots.length * slotH) è più corto dello
  // spazio reale disponibile, gli slot si espandono uniformemente fino a
  // riempirlo; altrimenti resta lo slotH base e la vista scrolla come
  // sempre. Desktop invariato: usa sempre e solo lo slotH base del padre.
  const effectiveSlotH = isMobile && gridHeight > 0
    ? Math.max(slotH, gridHeight / slots.length)
    : slotH;

  return effectiveSlotH;
}

// Barra di ricerca in cima all'agenda su telefono: un solo tocco apre la ricerca dell'app
// (Poliedron in Studio, l'assistente in Personal). `extra` ospita un'icona accanto, es. l'altra app.
export function AgendaSearchBar({ onOpen, label = 'Cerca paziente, documento, sezione…', extra = null }) {
  return <div className="agenda-search-row">
    <button type="button" className="agenda-search agenda-floating-interactive" onClick={onOpen} aria-label="Cerca">
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      <span>{label}</span>
    </button>
    {extra}
  </div>;
}

export function AgendaSwitch({ target, day, view, month, inline = false }) {
  return <a className={`agenda-app-switch${inline ? ' agenda-app-switch-inline' : ''}`} href={agendaDestination(target, day, view, globalThis.location, month)}>Vai a {target === 'studio' ? 'Studio' : 'Personal'} <span aria-hidden="true">↗</span></a>;
}

// Original month list card. Apps provide labels and permitted actions, never clinical services.
export function MonthDetailCard({ palette: C = DEFAULT_PALETTE, co: saved, title, subtitle, badge, time, duration, actions, onClick }) {
  const co = labelColor(saved);
  return <div className="pol-card--interactive" data-agenda-tone="" onClick={onClick} style={{ background: C.sur, borderRadius: 16, padding: 14, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 8px 20px rgba(15,23,42,.07)', border: `1px solid ${C.brd}`, marginBottom: 8, borderLeft: `4px solid ${co}`, cursor: 'pointer' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ background: eventTone(co).bg, borderRadius: 7, padding: badge ? '4px 9px' : '4px 7px', textAlign: 'center', flexShrink: 0 }}>
        {badge ? <div style={{ fontSize: 10, fontWeight: 900, color: eventTone(co).text, textTransform: 'uppercase' }}>{badge}</div> : <><div style={{ fontSize: 13, fontWeight: 900, color: eventTone(co).text }}>{time}</div><div style={{ fontSize: 9, color: eventTone(co).text }}>{duration}m</div></>}
      </div>
      <div style={{ flex: 1 }}><div style={{ fontWeight: 700 }}>{title}</div><div style={{ fontSize: 11, color: C.txm }}>{subtitle}</div></div>
      {actions && <div style={{ display: 'flex', gap: 5 }}>{actions}</div>}
    </div>
  </div>;
}
export function MonthDateLabel({ palette: C = DEFAULT_PALETTE, day }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: C.txm, marginBottom: 8 }}>{new Date(day + 'T12:00').toLocaleDateString('it-IT')}</div>;
}

export function MonthToolbar({ date, overlayRef, children, floatingFooter, searchBar = null }) {
  return <div ref={overlayRef} className="agenda-mobile-floating-controls">{searchBar}<div className="agenda-mobile-floating-toolbar">
    <span className="agenda-mobile-floating-month">{MESI[date.getMonth()]} {date.getFullYear()}</span>
    <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>{children}</div>
  </div>{floatingFooter}</div>;
}

export function CalendarEmptyState({ palette: C = DEFAULT_PALETTE }) {
  return <div style={{ width: '100%', padding: '32px 16px', borderRadius: 14, textAlign: 'center' }}>
    <div style={{ width: 48, height: 48, margin: '0 auto 12px', borderRadius: 14, display: 'grid', placeItems: 'center', background: C.bg }}><CalendarIcon color={C.txl} /></div>
    <div style={{ color: C.txm, fontSize: 14, fontWeight: 800 }}>Nessun appuntamento</div>
    <div style={{ color: C.txl, marginTop: 4, fontSize: 12, lineHeight: 1.5 }}>Tocca un giorno per aggiungerne uno</div>
  </div>;
}

export function useGridSwipe(days, onSwipeDay, resizing, moving) {
  const swipeStartRef = useRef(null);
  const swipeAttivo = (days.length === 1 || days.length === 7) && typeof onSwipeDay === 'function';
  const onTouchStartSwipe = (e) => {
    if (swipeAttivo && e.touches.length === 1 && !resizing && !moving) {
      swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else {
      swipeStartRef.current = null;
    }
  };
  const onTouchEndSwipe = (e) => {
    if (!swipeAttivo || !swipeStartRef.current || resizing || moving) { swipeStartRef.current = null; return; }
    const touch = e.changedTouches[0];
    const dx = touch.clientX - swipeStartRef.current.x;
    const dy = touch.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      onSwipeDay(dx < 0 ? 1 : -1);
    }
  };

  return { onTouchStartSwipe, onTouchEndSwipe };
}
