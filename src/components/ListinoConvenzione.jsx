import React, { useEffect, useState } from 'react';
import { Btn, Crd, Inp, Toast } from './ui';
import { C, fmt } from '../lib/utils';
import { DB } from '../lib/supabase.js';
import { getListiniCorrenti, normalizzaListino, setListiniCorrenti } from '../lib/listini.js';

// LISTINI-CONVENZIONI (PO 2026-12-13): prezzi di un listino convenzionato accanto al listino base.
// Campo vuoto = prezzo base. Le voci extra esistono solo in questo listino. Salva su `listini`.
export default function ListinoConvenzione({ listino, pricelist = [], pazienti = 0 }) {
  const [prezzi, setPrezzi] = useState({});
  const [extra, setExtra] = useState([]);
  const [salvataggio, setSalvataggio] = useState(false);
  const [toast, setToast] = useState('');
  const [errore, setErrore] = useState('');

  useEffect(() => {
    const p = {};
    Object.entries(listino?.prezzi || {}).forEach(([k, v]) => { p[k] = String(v); });
    setPrezzi(p);
    setExtra((listino?.vociExtra || []).map((v) => ({ nome: v.nome, cat: v.cat || '', prezzo: String(v.prezzo) })));
    setErrore('');
  }, [listino]);

  const cats = [...new Set(pricelist.map((p) => p.cat))];
  const modificati = Object.values(prezzi).filter((v) => String(v).trim() !== '').length;

  const salva = async () => {
    setSalvataggio(true); setErrore('');
    try {
      const dati = normalizzaListino({ nome: listino.nome, prezzi, vociExtra: extra, note: listino.note });
      await DB.update('dm_li', listino.id, { prezzi: dati.prezzi, vociExtra: dati.vociExtra });
      const fresco = await DB.getById('dm_li', listino.id);
      if (!fresco) throw new Error('Salvataggio non verificato');
      setListiniCorrenti(getListiniCorrenti().map((l) => (String(l.id) === String(listino.id) ? fresco : l)));
      setToast('Listino salvato ✓');
    } catch (e) {
      setErrore('Non salvato: riprova. Nessun prezzo è stato cambiato.');
    } finally { setSalvataggio(false); }
  };

  return (
    <div>
      {toast && <Toast msg={toast} onDone={() => setToast('')} />}
      <div style={{ fontSize: 12, color: C.txm, marginBottom: 12 }}>
        {pazienti === 1 ? '1 paziente' : `${pazienti} pazienti`} con questo listino · {modificati} prezzi diversi dal base. Campo vuoto = prezzo base.
      </div>
      {cats.map((cat) => (
        <div key={cat} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 7 }}>{cat}</div>
          <Crd style={{ padding: 0, overflow: 'hidden' }}>
            {pricelist.filter((p) => p.cat === cat).map((item, i, arr) => {
              const v = prezzi[String(item.id)] ?? '';
              return (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 13px', borderBottom: i < arr.length - 1 ? `1px solid ${C.brd}` : 'none' }}>
                  <span style={{ flex: 1, fontWeight: 600, fontSize: 13 }}>{item.nome}</span>
                  <span style={{ fontSize: 11, color: C.txl, textDecoration: v !== '' ? 'line-through' : 'none', flexShrink: 0 }}>{fmt(item.prezzo)}</span>
                  <Inp aria-label={`Prezzo ${listino.nome} per ${item.nome}`} type="number" min="0" inputMode="decimal" value={v} placeholder="base"
                    onChange={(e) => setPrezzi((p) => ({ ...p, [String(item.id)]: e.target.value }))}
                    style={{ width: 84, flexShrink: 0, textAlign: 'right', fontWeight: 800 }} />
                </div>
              );
            })}
          </Crd>
        </div>
      ))}
      <div style={{ fontSize: 11, fontWeight: 800, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 7 }}>Solo in {listino.nome}</div>
      <Crd style={{ padding: 0, overflow: 'hidden', marginBottom: 12 }}>
        {extra.map((v, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 13px', borderBottom: `1px solid ${C.brd}` }}>
            <Inp aria-label="Nome voce" value={v.nome} placeholder="Prestazione" onChange={(e) => setExtra((x) => x.map((r, j) => (j === i ? { ...r, nome: e.target.value } : r)))} style={{ flex: 1 }} />
            <Inp aria-label="Prezzo voce" type="number" min="0" inputMode="decimal" value={v.prezzo} placeholder="€" onChange={(e) => setExtra((x) => x.map((r, j) => (j === i ? { ...r, prezzo: e.target.value } : r)))} style={{ width: 84, textAlign: 'right', fontWeight: 800 }} />
            <button type="button" aria-label={`Togli ${v.nome || 'voce'}`} onClick={() => setExtra((x) => x.filter((_, j) => j !== i))} style={{ background: 'none', border: 'none', color: C.dan, fontWeight: 800, fontSize: 16, cursor: 'pointer', minWidth: 32, minHeight: 32 }}>×</button>
          </div>
        ))}
        <button type="button" onClick={() => setExtra((x) => [...x, { nome: '', cat: 'Altro', prezzo: '' }])} style={{ width: '100%', background: 'none', border: 'none', padding: '11px 13px', textAlign: 'left', color: C.pri, fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>+ Aggiungi voce</button>
      </Crd>
      {errore && <div role="alert" style={{ color: C.dan, fontSize: 12, fontWeight: 700, marginBottom: 8 }}>{errore}</div>}
      <Btn ch={salvataggio ? 'Salvataggio…' : `Salva listino ${listino.nome}`} onClick={salva} dis={salvataggio} full />
    </div>
  );
}
