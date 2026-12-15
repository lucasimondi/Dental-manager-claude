import ProfiloUtente from './ProfiloUtente.jsx';
import GestioneUtenti from './GestioneUtenti.jsx';
import { personaleVisibile } from '../lib/accessoPersonale.js';
import GestioneRisorseAgenda from './GestioneRisorseAgenda.jsx';
import { etichetteDaImpostazioni, nuovaEtichetta } from '../../shared/agenda/etichette.js';
import { regoleLinee, COLORE_LINEA_PREDEFINITO } from '../../shared/agenda/lineeRisorse.js';
import { leggiVista, salvaVista } from '../lib/vistaAgenda.js';
import LabelSwatches from '../../shared/agenda/LabelSwatches.jsx';
import { sectionDestination } from '../../shared/agenda/navigation.js';
import FarmaciPreferitiSettings from './FarmaciPreferitiSettings.jsx';
import WhatsAppEmbeddedSignup from './WhatsAppEmbeddedSignup.jsx';
import React, { useState, useEffect, useRef } from 'react';
import { Btn, Crd, Fld, Inp, Sel, Txt, Modal, Toast, Ic, Toggle, DockIc, DOCK_ICON_STYLES, PageHeader, EmptyState } from './ui';
import { C, uid, DEF_STUDIO, COLORI_DISPONIBILI, VERTICALI_DISPONIBILI, VERTICALI_CON_RICETTA, DEF_DOCK_SETTINGS, mergeDockSettings, DEF_AGENDA_SETTINGS, DEF_DOCUMENTI_SETTINGS, STORIA_CLINICA_MODELLO_BASE } from '../lib/utils';
import { supabase } from '../lib/supabase';
import { normalizeManagementControlMode } from '../lib/canonicalFinancialSelectors';
import { loadResolvedHomeLayout, saveUserHomeLayout } from '../lib/homeLayoutPersistence.js';
import { setHomeWidgetConfig } from '../lib/homeWidgetRegistry.js';
import { buildHomePermissions, createRolePresetLayout } from '../lib/homeDashboardModel.js';
import { DEFAULT_QUICK_ACTION_IDS, filterQuickActionsCatalog, getQuickAction } from '../lib/quickActionsCatalog.js';
import { useNavTelefono, scriviNavTelefono } from '../lib/navTelefono.js';
import { useAgendaColori, scriviAgendaColori } from '../lib/agendaColori.js';
import { MOBILE_DOCK_BOTTOM, MOBILE_DOCK_HEIGHT, MOBILE_DOCK_PROTECTED_GAP } from '../lib/poliedron/poliedronMobileDock.js';
const ImpostazioniPersonali = React.lazy(() => import('./ImpostazioniPersonali.jsx'));

const GIORNI_SETTIMANA = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];

// Estrae i due colori più rappresentativi (non bianco/nero/grigio, cioè quelli
// che danno l'identità visiva) da un logo caricato come base64, campionando i
// pixel su un canvas rimpicciolito. Usata solo per pre-compilare i color
// picker: il risultato resta sempre modificabile a mano dopo l'estrazione.
function estraiColoriDaLogo(base64) {
  return new Promise((resolve) => {
    if (!base64) { resolve(null); return; }
    const img = new Image();
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        const buckets = {};
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
          if (a < 128) continue; // trasparente
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const lum = (max + min) / 2;
          const sat = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
          if (lum > 240 || lum < 15 || sat < 0.15) continue; // bianco/nero/grigio: quasi sempre sfondo
          const key = `${Math.round(r / 16)}-${Math.round(g / 16)}-${Math.round(b / 16)}`;
          if (!buckets[key]) buckets[key] = { r: 0, g: 0, b: 0, n: 0 };
          buckets[key].r += r; buckets[key].g += g; buckets[key].b += b; buckets[key].n++;
        }
        const arr = Object.values(buckets).sort((a, b) => b.n - a.n);
        if (arr.length === 0) { resolve(null); return; }
        const toHex = (c) => '#' + [c.r, c.g, c.b].map((s) => Math.round(s / c.n).toString(16).padStart(2, '0')).join('');
        resolve({ pri: toHex(arr[0]), acc: arr[1] ? toHex(arr[1]) : null });
      } catch {
        resolve(null); // es. canvas "tainted" se mai il logo non fosse data-URI
      }
    };
    img.onerror = () => resolve(null);
    img.src = base64;
  });
}



export default function Impostazioni({ studioInfo, setStudioInfo, appTypes, setAppTypes, currentUserId, onNomeChange, features, theme, toggleTheme, isStudioAdmin, isSuperAdmin, onLogout, onCheckUpdate, onOpenHomeCustomizer, studioMembership }) {
  // ACCESSO-PERSONALE: chi non è il titolare di Personale non vede l'area «Personale» delle impostazioni.
  const personaleOk = personaleVisibile(studioInfo, currentUserId);
  const [si, setSi] = useState({ ...DEF_STUDIO, ...(studioInfo || {}) });
  const [toast, setToast] = useState('');
  const firmaInputRef = useRef(null);
  const logoInputRef = useRef(null);
  const [tipoModal, setTipoModal] = useState(null);
  const [sezione, setSezione] = useState('studio');
  // IMPOSTAZIONI-UNICHE (PO 2026-11-21): una pagina sola. In cima l'Agenda (comune a Studio e
  // Personal: tipi, etichette, visualizzazione), poi i tasti Studio e Personale. «?imp=» sceglie l'area.
  const [area, setArea] = useState(() => {
    try { const v = new URLSearchParams(window.location.search).get('imp'); return ['agenda', 'studio', 'personale'].includes(v) ? v : 'agenda'; } catch { return 'agenda'; }
  });
  const [tipoForm, setTipoForm] = useState({ nome: '', colore: COLORI_DISPONIBILI[0], durata: '', online_abilitato: false, online_giorni: [1, 2, 3, 4, 5], online_ora_inizio: '09:00', online_ora_fine: '18:00' });
  const S = (f) => setSi((s) => ({ ...s, ...f }));
  const agSet = { ...DEF_AGENDA_SETTINGS, ...(si.agenda_settings || {}) };
  const SA = (f) => S({ agenda_settings: { ...agSet, ...f } });
  const docSet = { ...DEF_DOCUMENTI_SETTINGS, ...(si.documenti_settings || {}) };
  const SD = (f) => S({ documenti_settings: { ...docSet, ...f } });
  // POL-UI-046: "Salvato ✓" solo se il database ha davvero salvato.
  const ERRORE_SALVATAGGIO = 'Non salvato — riprova';
  const save = async () => {
    const ok = await setStudioInfo(si);
    setToast(ok === false ? ERRORE_SALVATAGGIO : 'Salvato ✓');
  };
  // POL-UI-044: le scorciatoie farmaci si salvano subito, solo quel campo —
  // non trascinano con sé altre modifiche non ancora salvate della pagina.
  const salvaFarmaciPreferiti = async (lista) => {
    const precedente = si.farmaci_preferiti;
    S({ farmaci_preferiti: lista });
    const ok = await setStudioInfo((prev) => ({ ...prev, farmaci_preferiti: lista }));
    if (ok === false) {
      S({ farmaci_preferiti: precedente });
      setToast(ERRORE_SALVATAGGIO);
      return;
    }
    setToast('Scorciatoie salvate ✓');
  };

  // Slug pubblico per il link di prenotazione online: non è parte del blob
  // studio_info come le altre impostazioni sopra, è una colonna diretta
  // sulla tabella studios — va caricata/salvata separatamente.
  const [studioId, setStudioId] = useState(null);
  const [slug, setSlug] = useState('');
  const [slugSalvato, setSlugSalvato] = useState('');
  const [slugStato, setSlugStato] = useState(''); // '', 'salvando', 'ok', 'occupato', 'errore'
  const [modalitaPrenotazione, setModalitaPrenotazione] = useState('richiesta');
  const [piano, setPiano] = useState(null);
  const [multiAgendaSalvando, setMultiAgendaSalvando] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const id = session?.user?.app_metadata?.studio_id;
      if (!id) return;
      setStudioId(id);
      supabase.from('studios').select('slug, modalita_prenotazione, piano').eq('id', id).maybeSingle().then(({ data }) => {
        if (data?.slug) { setSlug(data.slug); setSlugSalvato(data.slug); }
        if (data?.modalita_prenotazione) setModalitaPrenotazione(data.modalita_prenotazione);
        if (data?.piano) setPiano(data.piano);
      });
    });
  }, []);

  const toggleMultiAgenda = async (attivo) => {
    setMultiAgendaSalvando(true);
    const { error } = await supabase.rpc('set_multi_operatore', { p_attivo: attivo });
    setMultiAgendaSalvando(false);
    if (error) { setToast('Errore: ' + error.message); return; }
    setToast(attivo ? 'Multi-agenda attivata ✓' : 'Multi-agenda disattivata ✓');
    window.location.reload(); // features viene calcolato all'avvio in App.jsx, un reload lo rilegge subito
  };

  const cambiaModalitaPrenotazione = async (nuova) => {
    setModalitaPrenotazione(nuova); // ottimistico, l'interazione resta fluida
    if (!studioId) return;
    await supabase.from('studios').update({ modalita_prenotazione: nuova }).eq('id', studioId);
  };

  /* POL-UI-017 R2 round 2 (Product Owner follow-up) — "Personalizza azioni
     rapide" moved here from an on-widget "+"/"Altro" toggle on Home. This
     reads/writes the SAME persisted `quick_actions` widget entry Home's
     "Personalizza Home" modal already edits (identical persistence path:
     `loadResolvedHomeLayout`/`saveUserHomeLayout` + `setHomeWidgetConfig`),
     so there is one underlying source of truth with two entry points, not
     a second customization system. The full resolved layout is loaded (not
     just quick_actions) so saving here can never drop or reorder any other
     widget's visibility/size/order — only the `quick_actions.config.actions`
     entry is touched before writing the layout back. */
  const [qaLayout, setQaLayout] = useState(null);
  const [qaIds, setQaIds] = useState(null);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaSaving, setQaSaving] = useState(false);
  const [qaError, setQaError] = useState('');
  const [qaSaved, setQaSaved] = useState(false);

  useEffect(() => {
    if (sezione !== 'azioni_rapide' || !studioId || !currentUserId) return;
    let cancelled = false;
    setQaLoading(true); setQaError('');
    loadResolvedHomeLayout(supabase, studioId, currentUserId, createRolePresetLayout(studioMembership?.capabilities))
      .then(({ layout }) => {
        if (cancelled) return;
        setQaLayout(layout);
        const item = layout.find((w) => w.id === 'quick_actions');
        setQaIds(item?.config?.actions?.length ? [...item.config.actions] : [...DEFAULT_QUICK_ACTION_IDS]);
      })
      .catch(() => { if (!cancelled) setQaError('Impossibile caricare le azioni rapide. Riprova.'); })
      .finally(() => { if (!cancelled) setQaLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sezione, studioId, currentUserId, JSON.stringify(studioMembership?.capabilities || [])]);

  const homePermissions = buildHomePermissions({ membership: studioMembership, features, vertical: studioInfo?.vertical });
  const allowedQuickActions = filterQuickActionsCatalog({ permissions: homePermissions, features, vertical: studioInfo?.vertical });
  const allowedQuickActionIds = new Set(allowedQuickActions.map((a) => a.id));
  const activeQuickActionIds = (qaIds || []).filter((id) => allowedQuickActionIds.has(id));
  const availableQuickActions = allowedQuickActions.filter((a) => !activeQuickActionIds.includes(a.id));

  const moveQuickAction = (id, offset) => {
    const idx = activeQuickActionIds.indexOf(id);
    const target = idx + offset;
    if (idx < 0 || target < 0 || target >= activeQuickActionIds.length) return;
    const next = [...activeQuickActionIds];
    [next[idx], next[target]] = [next[target], next[idx]];
    setQaIds(next); setQaSaved(false);
  };
  const addQuickAction = (id) => { setQaIds([...activeQuickActionIds, id]); setQaSaved(false); };
  const removeQuickAction = (id) => { setQaIds(activeQuickActionIds.filter((x) => x !== id)); setQaSaved(false); };

  const saveQuickActions = async () => {
    if (!studioId || !currentUserId || !qaLayout) return;
    setQaSaving(true); setQaError(''); setQaSaved(false);
    try {
      const nextLayout = setHomeWidgetConfig(qaLayout, 'quick_actions', { actions: activeQuickActionIds });
      const saved = await saveUserHomeLayout(supabase, studioId, currentUserId, nextLayout);
      setQaLayout(saved);
      setQaSaved(true);
    } catch (error) {
      setQaError(error?.message ? `Salvataggio non riuscito: ${error.message}` : 'Salvataggio non riuscito. Nessuna modifica è stata applicata.');
    } finally { setQaSaving(false); }
  };

  const slugPulito = (v) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  // Modelli di consenso informato, usati poi in scheda paziente per la firma.
  const [modelliConsenso, setModelliConsenso] = useState([]);
  const [modelloModal, setModelloModal] = useState(null); // 'new' | id | null
  const [modelloForm, setModelloForm] = useState({ titolo: '', testo: '', tipo: 'generico' });

  const caricaModelliConsenso = async () => {
    if (!studioId) return;
    const { data } = await supabase.from('consenso_modelli').select('*').eq('studio_id', studioId).order('created_at', { ascending: false });
    setModelliConsenso(data || []);
  };
  useEffect(() => { if (studioId) caricaModelliConsenso(); }, [studioId]);

  const apriModelloModal = (m) => {
    setModelloForm(m ? { ...m } : { titolo: '', testo: '', tipo: 'generico' });
    setModelloModal(m ? m.id : 'new');
  };

  const salvaModello = async () => {
    if (!modelloForm.titolo.trim() || !modelloForm.testo.trim()) return;
    if (modelloModal === 'new') {
      await supabase.from('consenso_modelli').insert([{ studio_id: studioId, titolo: modelloForm.titolo, testo: modelloForm.testo, tipo: modelloForm.tipo }]);
    } else {
      await supabase.from('consenso_modelli').update({ titolo: modelloForm.titolo, testo: modelloForm.testo, tipo: modelloForm.tipo }).eq('id', modelloModal);
    }
    setModelloModal(null);
    caricaModelliConsenso();
    setToast('Modello salvato ✓');
  };

  const eliminaModello = async (id) => {
    await supabase.from('consenso_modelli').update({ attivo: false }).eq('id', id);
    setModelloModal(null);
    caricaModelliConsenso();
  };

  // Voci di storia clinica personalizzabili — solo per verticali non
  // medici (l'anamnesi medica standard è fissa, non compare qui).
  const usaAnamnesiFissa = !si?.vertical || si.vertical === 'dentistico' || si.vertical === 'medico_chirurgo';
  const [vociStoriaClinica, setVociStoriaClinica] = useState([]);
  const [voceModal, setVoceModal] = useState(null); // 'new' | id | null
  const [voceForm, setVoceForm] = useState({ titolo: '' });

  const caricaVociStoriaClinica = async () => {
    if (!studioId) return;
    const { data } = await supabase.from('storia_clinica_voci').select('*').eq('studio_id', studioId).eq('attiva', true).order('ordine');
    if (data && data.length > 0) setVociStoriaClinica(data);
    else setVociStoriaClinica(STORIA_CLINICA_MODELLO_BASE.map((v, i) => ({ id: `base_${i}`, ...v, ordine: i })));
  };
  useEffect(() => { if (studioId && !usaAnamnesiFissa) caricaVociStoriaClinica(); }, [studioId]);

  const apriVoceModal = (v) => { setVoceForm(v ? { titolo: v.titolo } : { titolo: '' }); setVoceModal(v ? v.id : 'new'); };

  const salvaVoce = async () => {
    if (!voceForm.titolo.trim()) return;
    if (voceModal === 'new' || String(voceModal).startsWith('base_')) {
      const chiave = `voce_${Date.now()}`;
      await supabase.from('storia_clinica_voci').insert([{ studio_id: studioId, chiave, titolo: voceForm.titolo, ordine: vociStoriaClinica.length }]);
      // Se stavamo ancora mostrando il modello base, va "promosso" a personalizzazione reale:
      // le voci base non salvate finora vanno inserite anche loro come righe vere.
      if (String(voceModal).startsWith('base_')) {
        const altre = vociStoriaClinica.filter(v => String(v.id).startsWith('base_') && v.id !== voceModal);
        for (const v of altre) await supabase.from('storia_clinica_voci').insert([{ studio_id: studioId, chiave: v.chiave, titolo: v.titolo, ordine: v.ordine }]);
      }
    } else {
      await supabase.from('storia_clinica_voci').update({ titolo: voceForm.titolo }).eq('id', voceModal);
    }
    setVoceModal(null);
    caricaVociStoriaClinica();
    setToast('Voce salvata ✓');
  };

  const eliminaVoce = async (id) => {
    if (!String(id).startsWith('base_')) await supabase.from('storia_clinica_voci').update({ attiva: false }).eq('id', id);
    setVoceModal(null);
    caricaVociStoriaClinica();
  };

  const salvaSlug = async () => {
    const pulito = slugPulito(slug);
    if (!pulito || !studioId) return;
    setSlugStato('salvando');
    const { error } = await supabase.from('studios').update({ slug: pulito }).eq('id', studioId);
    if (error) {
      // violazione unique constraint = slug già usato da un altro studio
      setSlugStato(error.code === '23505' ? 'occupato' : 'errore');
      return;
    }
    setSlug(pulito);
    setSlugSalvato(pulito);
    setSlugStato('ok');
  };

  const linkPrenotazione = slugSalvato ? `${window.location.origin}/prenota/${slugSalvato}` : '';
  const [linkCopiato, setLinkCopiato] = useState(false);
  const copiaLink = async () => {
    try { await navigator.clipboard.writeText(linkPrenotazione); setLinkCopiato(true); setTimeout(() => setLinkCopiato(false), 2000); } catch {}
  };

  // ── WhatsApp Business (automazione) ──
  // Tabella separata (whatsapp_config), non fa parte di studioInfo: si legge/scrive
  // direttamente, protetta dalla stessa RLS studio-scoped di tutto il resto.
  const [waConfig, setWaConfig] = useState(null); // riga esistente (null finché non caricata/creata)
  const [waForm, setWaForm] = useState({ phone_number_id: '', waba_id: '', attivo: true, promemoria_attivi: false, promemoria_ora: 18, promemoria_template: 'promemoria_appuntamento' });
  const [waLoading, setWaLoading] = useState(true);
  const [waSaving, setWaSaving] = useState(false);
  const [waMsg, setWaMsg] = useState('');

  useEffect(() => {
    let annullato = false;
    (async () => {
      if (!si.studio_id) { setWaLoading(false); return; }
      const { data, error } = await supabase
        .from('whatsapp_config')
        .select('*')
        .eq('studio_id', si.studio_id)
        .maybeSingle();
      if (annullato) return;
      if (!error && data) {
        setWaConfig(data);
        setWaForm({
          phone_number_id: data.phone_number_id || '',
          waba_id: data.waba_id || '',
          attivo: data.attivo !== false,
          promemoria_attivi: data.promemoria_attivi === true,
          promemoria_ora: data.promemoria_ora ?? 18,
          promemoria_template: data.promemoria_template || 'promemoria_appuntamento',
        });
      }
      setWaLoading(false);
    })();
    return () => { annullato = true; };
  }, [si.studio_id]);

  const WF = (f) => setWaForm((p) => ({ ...p, ...f }));

  // POL-WA-002: stessi permessi della RLS su whatsapp_config — il numero lo
  // registra/cambia solo il super admin; il titolare dello studio può solo
  // accendere/spegnere l'assistente; gli altri membri vedono e basta.
  const waPuoModificareNumero = !!isSuperAdmin;
  const waPuoAttivare = !!isSuperAdmin || (!!isStudioAdmin && !!waConfig);

  const saveWaConfig = async () => {
    if (waPuoModificareNumero && !waForm.phone_number_id) {
      setWaMsg('Serve almeno il Phone Number ID (te lo dà Meta quando aggiunge il numero dello studio alla App).');
      return;
    }
    setWaSaving(true);
    setWaMsg('');
    const payload = waPuoModificareNumero
      ? { ...waForm, studio_id: si.studio_id }
      : { attivo: waForm.attivo, promemoria_attivi: waForm.promemoria_attivi, promemoria_ora: Number(waForm.promemoria_ora) };
    const { data, error } = waConfig
      ? await supabase.from('whatsapp_config').update(payload).eq('id', waConfig.id).select().single()
      : await supabase.from('whatsapp_config').insert(payload).select().single();
    setWaSaving(false);
    if (error) { setWaMsg('Errore: ' + error.message); return; }
    setWaConfig(data);
    setWaMsg('Salvato ✓');
  };

  const openNewTipo = () => { setTipoForm({ nome: '', colore: COLORI_DISPONIBILI[Math.floor(Math.random() * COLORI_DISPONIBILI.length)] }); setTipoModal('new'); };
  const openEditTipo = (t) => { setTipoForm({ durata: '', online_abilitato: false, online_giorni: [1, 2, 3, 4, 5], online_ora_inizio: '09:00', online_ora_fine: '18:00', ...t }); setTipoModal(t.id); };
  const saveTipo = () => {
    if (!tipoForm.nome) return;
    if (tipoModal === 'new') setAppTypes((p) => [...p, { ...tipoForm, id: uid() }]);
    else setAppTypes((p) => p.map((t) => (t.id === tipoModal ? { ...tipoForm } : t)));
    setTipoModal(null);
  };
  const delTipo = (id) => {
    if (confirm('Eliminare questo tipo di appuntamento?')) {
      setAppTypes((p) => p.filter((t) => t.id !== id));
      setTipoModal(null);
    }
  };

  return (
    <div>
      {toast && <Toast msg={toast} onDone={() => setToast('')} />}

      {/* POL-UI-031: Product Owner — "mettimi un pulsante esci da qualche
          parte" — l'unico Esci esistente (sotto, tab Profilo e team) era a
          diversi tap e uno scroll di distanza dall'apertura di Impostazioni.
          Stesso handleLogout, nessuna nuova logica: solo un secondo punto
          d'accesso sempre visibile in cima, qualunque sia la tab aperta.
          POL-UI-035: Product Owner — "impiega tanto e qualche volta non
          [aggiorna]... dobbiamo fare una cosa che piuttosto sia manuale?" —
          un secondo tasto accanto che forza un controllo aggiornamenti
          esplicito (registration.update(), che ignora la cache HTTP dello
          script del service worker) seguito da un reload, come rete di
          sicurezza indipendente dal rilevamento automatico. */}
      <PageHeader icon="set" title="Impostazioni" actions={(onLogout || onCheckUpdate) && (
        <>
          {onCheckUpdate && (
            <button
              onClick={onCheckUpdate}
              className="pol-btn"
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 13px', background: 'none', border: `1.5px solid ${C.brd}`, borderRadius: 10, color: C.pri, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              <Ic n="refresh" s={13} c={C.pri} />
              Controlla aggiornamenti
            </button>
          )}
          {onLogout && (
            <button
              onClick={onLogout}
              className="pol-btn"
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 13px', background: 'none', border: `1.5px solid ${C.brd}`, borderRadius: 10, color: C.dan, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              <Ic n="x" s={13} c={C.dan} />
              Esci
            </button>
          )}
        </>
      )} />

      {/* Navigazione a sezioni: prima era tutto in un unico scroll lunghissimo,
          scomodo su mobile — ora ogni area si apre da sola, il resto resta
          fuori dal DOM (nessun costo di render nascosto). */}
      <div className="impostazioni-aree" role="tablist" aria-label="Impostazioni" style={{ display: 'grid', gridTemplateColumns: `repeat(${personaleOk ? 3 : 2}, minmax(0, 1fr))`, gap: 8, marginBottom: 16 }}>
        {[['agenda', 'cal', 'Agenda'], ['studio', 'brief', 'Studio'], ...(personaleOk ? [['personale', 'user', 'Personale']] : [])].map(([id, ic, lbl]) => (
          <button key={id} type="button" role="tab" aria-selected={area === id} onClick={() => setArea(id)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 46, borderRadius: 12, fontWeight: 800, fontSize: 13.5, cursor: 'pointer', border: `1.5px solid ${area === id ? C.pri : C.brd}`, background: area === id ? C.pri : C.sur, color: area === id ? '#fff' : C.txt }}>
            <Ic n={ic} s={15} c={area === id ? '#fff' : C.txm} />{lbl}
          </button>
        ))}
      </div>
      {area === 'agenda' && <div style={{ fontSize: 12, color: C.txl, marginTop: -6, marginBottom: 6 }}>Un'agenda sola per Studio e Personal: queste impostazioni valgono in entrambe.</div>}

      {area === 'studio' && <div className="pol-tabbar" style={{ marginBottom: 16, paddingBottom: 2 }}>
        {[
          ['studio', 'brief', 'Studio'],
          ['home', 'home', 'Home'],
          ['documenti', 'file', 'Documenti'],
          ['testi_pdf', 'prt', 'Testi PDF'],
          ['privacy', 'lock', 'Privacy GDPR'],
          ['prenotazione', 'link', 'Prenotazione online'],
          ['aspetto', 'palette', 'Aspetto'],
          ['azioni_rapide', 'zap', 'Azioni rapide'],
          ['whatsapp', 'wa', 'WhatsApp'],
          ['team', 'users', 'Profilo e team'],
        ].map(([id, ic, lbl]) => (
          <button
            key={id}
            onClick={() => setSezione(id)}
            className={`pol-tab${sezione === id ? ' is-active' : ''}`}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 20, fontWeight: 700, fontSize: 12.5,
              border: `1.5px solid ${sezione === id ? C.pri : C.brd}`,
              background: sezione === id ? C.pri : C.sur, color: sezione === id ? '#fff' : C.txm,
            }}
          >
            <Ic n={ic} s={13} c={sezione === id ? '#fff' : C.txm} />
            {lbl}
          </button>
        ))}
      </div>}

      {/* POL-UI-036: Product Owner — "il tasto impostazioni deve essere il
          tasto setup in cui ci sarà anche personalizzazione home, così è
          tutto più lineare". L'editor vero e proprio resta dov'è, dentro
          Dashboard.jsx (già passato per diversi giri di bugfix sul
          salvataggio — non vale la pena duplicarlo): questo tasto naviga a
          Home e le chiede di aprirlo, stesso principio già usato per la
          duplicazione del tasto Esci (POL-UI-031/033). */}
      {area === 'studio' && sezione === 'home' && (
      <>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Home</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Scegli quali widget mostrare in Home, il loro ordine e la loro dimensione</div>
      </div>
      <Crd>
        <div style={{ fontSize: 13, color: C.txm, marginBottom: 12 }}>L'editor si apre direttamente sulla Home, dove puoi vedere in anteprima ogni modifica mentre la fai.</div>
        {onOpenHomeCustomizer && <Btn ic="home" ch="Personalizza Home" onClick={onOpenHomeCustomizer} />}
      </Crd>
      </>
      )}

      {area === 'studio' && sezione === 'studio' && (
      <>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Impostazioni Studio</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Dati che appaiono sul PDF preventivo</div>
      </div>
      {toggleTheme && (
        <Crd style={{ marginBottom: 11 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Aspetto</div>
              <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Tema chiaro per il lavoro diurno, scuro per le sessioni serali</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <Btn ch="Chiaro" sz="sm" v={theme === 'light' ? 'pri' : 'sec'} onClick={() => theme !== 'light' && toggleTheme()} ic="sun" />
              <Btn ch="Scuro" sz="sm" v={theme === 'dark' ? 'pri' : 'sec'} onClick={() => theme !== 'dark' && toggleTheme()} ic="moon" />
            </div>
          </div>
        </Crd>
      )}
      <Crd style={{ marginBottom: 11, background: `linear-gradient(135deg,${C.priL},${C.sucL})`, border: `1px solid ${C.pri}30` }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 19, fontStyle: 'italic', fontWeight: 700 }}>{si.nome || 'Nome Studio'}</div>
          {si.spec && <div style={{ fontSize: 11, color: '#4A90C4', marginTop: 2 }}>{si.spec}</div>}
          {si.iscr && <div style={{ fontSize: 10, color: '#4A90C4' }}>{si.iscr}</div>}
        </div>
        <div style={{ borderTop: `1px solid ${C.brd}`, marginTop: 8, paddingTop: 7, display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 5 }}>
          {si.tel && <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, color: C.txm }}><Ic n="ph" s={9} c={C.txl} />{si.tel}</span>}
          {si.addr1 && <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, color: C.txm }}><Ic n="pin" s={9} c={C.txl} />{si.addr1}</span>}
          {si.email && <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, color: C.txm }}><Ic n="mail" s={9} c={C.txl} />{si.email}</span>}
        </div>
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Tipo di studio</div>
        <Fld label="Ambito professionale">
          <div style={{ padding: '11px 13px', borderRadius: 10, background: C.bg, border: `1.5px solid ${C.brd}`, fontSize: 14, fontWeight: 700, color: C.txt }}>
            {si.vertical === 'altro' && si.vertical_altro ? si.vertical_altro : (VERTICALI_DISPONIBILI.find((v) => v.id === (si.vertical || 'dentistico')) || {}).label}
          </div>
        </Fld>
        <div style={{ fontSize: 11, color: C.txl, marginTop: 4 }}>Impostato in fase di registrazione e non modificabile, per evitare incoerenze tra i dati (es. listino, template). Contattaci se hai bisogno di cambiarlo.</div>
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Intestazione PDF</div>
        <Fld label="Nome / Ragione sociale"><Inp value={si.nome} onChange={(e) => S({ nome: e.target.value })} /></Fld>
        <Fld label="Specializzazione"><Inp value={si.spec} onChange={(e) => S({ spec: e.target.value })} /></Fld>
        <Fld label="Iscrizione ordine"><Inp value={si.iscr} onChange={(e) => S({ iscr: e.target.value })} /></Fld>
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Contatti</div>
        <Fld label="Telefono"><Inp type="tel" value={si.tel} onChange={(e) => S({ tel: e.target.value })} /></Fld>
        <Fld label="Email"><Inp type="email" value={si.email} onChange={(e) => S({ email: e.target.value })} /></Fld>
        <Fld label="Sede 1"><Inp value={si.addr1} onChange={(e) => S({ addr1: e.target.value })} /></Fld>
        <Fld label="Sede 2"><Inp value={si.addr2} onChange={(e) => S({ addr2: e.target.value })} /></Fld>
        <Fld label="P.IVA"><Inp value={si.piva} onChange={(e) => S({ piva: e.target.value })} /></Fld>
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Regime fiscale e fatturazione elettronica</div>
        <Fld label="Regime fiscale">
          <Sel value={si.regime_fiscale || 'sanitario_esente_art10'} onChange={(e) => S({ regime_fiscale: e.target.value })}>
            <option value="sanitario_esente_art10">Sanitario — esente IVA art. 10 DPR 633/72</option>
            <option value="forfettario">Forfettario (L. 190/2014)</option>
            <option value="ordinario">Ordinario (IVA applicata)</option>
          </Sel>
        </Fld>
        {si.regime_fiscale === 'sanitario_esente_art10' || !si.regime_fiscale ? (
          <div style={{ fontSize: 11, color: C.txl, background: C.bg, borderRadius: 8, padding: 10 }}>
            Corretto per professioni sanitarie vigilate (medico, dentista, psicologo, fisioterapista...).
            Le fatture restano in formato PDF/cartaceo: dal 2026 la fattura elettronica via SdI è vietata
            in modo permanente per le prestazioni sanitarie verso privati, a tutela dei dati sanitari
            (DLgs 81/2025). Resta comunque obbligatorio l'invio dei dati al Sistema Tessera Sanitaria
            (gestito separatamente, vedi scheda paziente per il diritto di opposizione del paziente).
          </div>
        ) : (
          <>
            <div style={{ fontSize: 11, color: C.txl, background: C.bg, borderRadius: 8, padding: 10, marginBottom: 10 }}>
              Non essendo un'attività sanitaria esente, la fattura elettronica via Sistema di Interscambio
              è obbligatoria. Puoi generare l'XML pronto per l'upload manuale gratuito sul portale
              "Fatture e Corrispettivi" dell'Agenzia delle Entrate — servono i dati sotto per un XML valido.
            </div>
            {si.regime_fiscale === 'ordinario' && (
              <Fld label="Aliquota IVA %"><Inp type="number" value={si.aliquota_iva ?? 22} onChange={(e) => S({ aliquota_iva: Number(e.target.value) })} /></Fld>
            )}
            <Fld label="Nome e cognome titolare (se persona fisica, non ditta)"><Inp value={si.nome_cognome_titolare || ''} onChange={(e) => S({ nome_cognome_titolare: e.target.value })} placeholder="es. Mario Rossi" /></Fld>
            <Fld label="Via e numero civico"><Inp value={si.via || ''} onChange={(e) => S({ via: e.target.value })} /></Fld>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <Fld label="CAP"><Inp value={si.cap || ''} onChange={(e) => S({ cap: e.target.value })} /></Fld>
              <Fld label="Comune"><Inp value={si.comune || ''} onChange={(e) => S({ comune: e.target.value })} /></Fld>
              <Fld label="Provincia"><Inp value={si.provincia || ''} onChange={(e) => S({ provincia: e.target.value.toUpperCase().slice(0, 2) })} placeholder="es. MI" /></Fld>
            </div>
          </>
        )}
      </Crd>

      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Impostazioni economiche</div>
        <Fld label="Esperienza Controllo di Gestione">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 8 }}>
            {[
              { id: 'base', title: 'Base', text: 'Pochi indicatori essenziali, spiegati in modo immediato.' },
              { id: 'advanced', title: 'Avanzato', text: 'Lifecycle, crediti, margini, ore e drill-down canonici.' },
            ].map((option) => {
              const selected = normalizeManagementControlMode(si.management_control_mode) === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => S({ management_control_mode: option.id })}
                  aria-pressed={selected}
                  style={{ textAlign: 'left', padding: 12, borderRadius: 10, cursor: 'pointer', border: `1.5px solid ${selected ? C.pri : C.brd}`, background: selected ? C.priL : C.sur, color: C.txt }}
                >
                  <div style={{ fontSize: 14, fontWeight: 800 }}>{option.title}</div>
                  <div style={{ fontSize: 11, color: C.txl, marginTop: 4 }}>{option.text}</div>
                </button>
              );
            })}
          </div>
        </Fld>
        <div style={{ fontSize: 10, color: C.txl, background: C.bg, borderRadius: 8, padding: 10, marginBottom: 12 }}>
          Questa scelta cambia soltanto profondità e visibilità della futura esperienza canonica. Formule e dati POL-003 restano identici. Le dashboard attuali rimangono attive fino al gate di reconciliation.
        </div>
        <div style={{ fontSize: 11, color: C.txl, marginBottom: 10 }}>
          Determina come vengono calcolati i costi variabili in Controllo di Gestione, Dashboard e Assistente AI —
          fonte unica: modificando qui, si aggiorna automaticamente ovunque nel software.
        </div>
        <Fld label="Metodo di calcolo costi variabili">
          <Sel value={si.costi_variabili_metodo || 'manuale'} onChange={(e) => S({ costi_variabili_metodo: e.target.value })}>
            <option value="manuale">Somma delle spese taggate "variabile" (default)</option>
            <option value="percentuale">Percentuale sul fatturato</option>
          </Sel>
        </Fld>
        {si.costi_variabili_metodo === 'percentuale' ? (
          <>
            <Fld label="Percentuale costi variabili sul fatturato (%)">
              <Inp type="number" min="0" max="99" value={si.costi_variabili_percentuale ?? ''} onChange={(e) => S({ costi_variabili_percentuale: e.target.value === '' ? null : Number(e.target.value) })} placeholder="es. 20" />
            </Fld>
            <div style={{ fontSize: 10, color: C.txl }}>
              Con questo metodo il Break-even in Controllo di Gestione viene calcolato correttamente: Costi fissi ÷ (1 − percentuale).
            </div>
          </>
        ) : (
          <div style={{ fontSize: 10, color: C.txl, background: C.bg, borderRadius: 8, padding: 10 }}>
            Con questo metodo i costi variabili sono la somma reale delle spese che marchi come "variabile" in
            Costi/Spese. Il Break-even non è calcolabile matematicamente con questo metodo (i costi variabili
            non seguono un rapporto fisso col fatturato) — passa a "percentuale sul fatturato" per attivarlo.
          </div>
        )}
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Timbro professionale e firma</div>
        <div style={{ fontSize: 11, color: C.txl, marginBottom: 10 }}>Usati nei documenti medici (ricette, certificati, lettere) e nei rimborsi spese. Nome, specializzazione, iscrizione e contatti sono già presi dalle sezioni sopra.</div>
        <Fld label="IBAN (per rimborsi)"><Inp value={si.iban || ''} onChange={(e) => S({ iban: e.target.value })} placeholder="es. IT60X0542811101000000123456" style={{ fontFamily: 'monospace' }} /></Fld>
        <Fld label="Firma scansionata">
          {si.firma_b64 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <img src={si.firma_b64} alt="Firma" style={{ height: 50, background: '#fff', border: `1px solid ${C.brd}`, borderRadius: 6, padding: 4 }} />
              <Btn ch="Rimuovi" v="sec" sz="sm" onClick={() => S({ firma_b64: null })} />
            </div>
          ) : (
            <div>
              <input
                ref={firmaInputRef}
                type="file"
                accept="image/png,image/jpeg"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 1_500_000) { setToast('Immagine troppo grande (max 1.5MB)'); return; }
                  const reader = new FileReader();
                  reader.onload = () => S({ firma_b64: reader.result });
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              <Btn ch="Carica firma" ic="upload" v="sec" sz="sm" onClick={() => firmaInputRef.current?.click()} />
              <div style={{ fontSize: 10, color: C.txl, marginTop: 6 }}>PNG o JPG, meglio se con sfondo trasparente. Comparirà nel timbro dei documenti medici, nella stessa posizione della firma.</div>
            </div>
          )}
        </Fld>
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Logo personalizzato</div>
        {!features?.custom_logo ? (
          <div style={{ background: C.bg, borderRadius: 12, padding: 18, textAlign: 'center' }}>
            <Ic n="lock" s={22} c={C.txl} />
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Non disponibile</div>
            <div style={{ fontSize: 12, color: C.txm }}>Carica il tuo logo al posto di quello Poliedra nell'intestazione dell'app.</div>
          </div>
        ) : (
          <Fld label="Logo personalizzato (sostituisce quello Poliedra nell'header)">
            {si.custom_logo_b64 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img src={si.custom_logo_b64} alt="Logo" style={{ height: 40, background: C.priD, borderRadius: 6, padding: 6 }} />
                <Btn ch="Rimuovi" v="sec" sz="sm" onClick={() => S({ custom_logo_b64: null })} />
              </div>
            ) : (
              <div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 1_500_000) { setToast('Immagine troppo grande (max 1.5MB)'); return; }
                    const reader = new FileReader();
                    reader.onload = () => S({ custom_logo_b64: reader.result });
                    reader.readAsDataURL(file);
                    e.target.value = '';
                  }}
                />
                <Btn ch="Carica logo" ic="upload" v="sec" sz="sm" onClick={() => logoInputRef.current?.click()} />
                <div style={{ fontSize: 10, color: C.txl, marginTop: 6 }}>PNG o JPG, meglio se con sfondo trasparente. Comparirà al posto del logo Poliedra nell'header scuro dell'app.</div>
              </div>
            )}
          </Fld>
        )}
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Colori del brand (Premium)</div>
        {!features?.custom_colors ? (
          <div style={{ background: C.bg, borderRadius: 12, padding: 18, textAlign: 'center' }}>
            <Ic n="lock" s={22} c={C.txl} />
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Disponibile nel piano Premium</div>
            <div style={{ fontSize: 12, color: C.txm }}>Coordina i colori dell'app (header, pulsanti, evidenziazioni) con quelli del tuo logo.</div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="color" value={si.custom_colore_primario || C.pri} onChange={(e) => S({ custom_colore_primario: e.target.value })} style={{ width: 34, height: 34, border: `1.5px solid ${C.brd}`, borderRadius: 8, padding: 2, cursor: 'pointer' }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>Primario</div>
                  <div style={{ fontSize: 10, color: C.txl }}>Header, pulsanti, nav</div>
                </div>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="color" value={si.custom_colore_accento || C.acc} onChange={(e) => S({ custom_colore_accento: e.target.value })} style={{ width: 34, height: 34, border: `1.5px solid ${C.brd}`, borderRadius: 8, padding: 2, cursor: 'pointer' }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>Accento</div>
                  <div style={{ fontSize: 10, color: C.txl }}>Dettagli, evidenziazioni</div>
                </div>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Btn
                ic="palette"
                ch="Estrai dal logo"
                v="sec" sz="sm"
                dis={!si.custom_logo_b64}
                onClick={async () => {
                  const estratti = await estraiColoriDaLogo(si.custom_logo_b64);
                  if (!estratti) { setToast('Non sono riuscito a leggere i colori del logo'); return; }
                  S({ custom_colore_primario: estratti.pri, custom_colore_accento: estratti.acc || si.custom_colore_accento });
                  setToast('Colori estratti dal logo ✓');
                }}
              />
              <Btn ch="Ripristina predefiniti" v="sec" sz="sm" onClick={() => S({ custom_colore_primario: null, custom_colore_accento: null, header_colore: null, header_opacita: 1 })} />
            </div>
            {!si.custom_logo_b64 && <div style={{ fontSize: 10.5, color: C.txl, marginTop: 6 }}>Carica prima un logo qui sopra per poterne estrarre i colori automaticamente.</div>}

            <div style={{ borderTop: `1px solid ${C.brd}`, marginTop: 16, paddingTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 2 }}>Colore header</div>
              <div style={{ fontSize: 10.5, color: C.txl, marginBottom: 10 }}>Indipendente dal colore primario: scegli tinta e trasparenza della barra in alto.</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="color" value={si.header_colore || si.custom_colore_primario || C.priD} onChange={(e) => S({ header_colore: e.target.value })} style={{ width: 34, height: 34, border: `1.5px solid ${C.brd}`, borderRadius: 8, padding: 2, cursor: 'pointer' }} />
                  <div style={{ fontSize: 11, color: C.txm }}>{si.header_colore ? 'Personalizzato' : 'Usa il colore primario'}</div>
                </label>
                {si.header_colore && (
                  <button onClick={() => S({ header_colore: null })} style={{ background: 'none', border: 'none', color: C.txl, fontSize: 11, fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>Rimuovi</button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 11, color: C.txm, flexShrink: 0, width: 60 }}>Opacità</span>
                <input type="range" min={20} max={100} step={5} value={Math.round((si.header_opacita ?? 1) * 100)} onChange={(e) => S({ header_opacita: Number(e.target.value) / 100 })} style={{ flex: 1 }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: C.txm, width: 36, textAlign: 'right' }}>{Math.round((si.header_opacita ?? 1) * 100)}%</span>
              </div>
              <div style={{ borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.brd}` }}>
                <div style={{ background: C.bg, padding: 10 }}>
                  <div style={{
                    background: (() => {
                      const hex = si.header_colore || si.custom_colore_primario || C.priD;
                      const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
                      if (!m) return hex;
                      const [r, g, b] = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
                      return `rgba(${r}, ${g}, ${b}, ${si.header_opacita ?? 1})`;
                    })(),
                    borderRadius: 8, padding: '10px 14px', color: '#fff', fontSize: 12, fontWeight: 700,
                  }}>
                    Anteprima header
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </Crd>
      <Crd style={{ marginBottom: 11 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Note legali PDF</div>
        <Txt value={si.note} onChange={(e) => S({ note: e.target.value })} rows={3} placeholder="Il preventivo è valido 30 giorni…" />
      </Crd>
      <Btn ic="save" ch="Salva impostazioni" onClick={save} full sz="lg" />
      </>
      )}

      {area === 'agenda' && (
      <>
      <div style={{ marginTop: 26, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Agenda</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Tipi di appuntamento e colori associati</div>
      </div>
      <Crd style={{ marginBottom: 14, padding: 0, overflow: 'hidden' }}>
        {appTypes.map((t, i) => (
          <div key={t.id} onClick={() => openEditTipo(t)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 13px', borderBottom: i < appTypes.length - 1 ? `1px solid ${C.brd}` : 'none', cursor: 'pointer' }}>
            <div style={{ width: 20, height: 20, borderRadius: 6, background: t.colore, flexShrink: 0, border: '1px solid rgba(0,0,0,0.08)' }} />
            <span style={{ flex: 1, fontWeight: 600, fontSize: 13 }}>{t.nome}</span>
            <Ic n="edit" s={12} c={C.txl} />
          </div>
        ))}
        {appTypes.length === 0 && <EmptyState icon="tag" title="Nessun tipo configurato" />}
      </Crd>
      <Btn ch="+ Nuovo tipo appuntamento" v="sec" onClick={openNewTipo} full />

      <div style={{ marginTop: 26, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Visualizzazione</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Orari, slot e giorni visibili — valgono per tutto lo studio</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        <Fld label="Ora inizio giornata">
          <Sel value={agSet.oraInizio} onChange={(e) => SA({ oraInizio: Number(e.target.value) })}>
            {Array.from({ length: 16 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
          </Sel>
        </Fld>
        <Fld label="Ora fine giornata">
          <Sel value={agSet.oraFine} onChange={(e) => SA({ oraFine: Number(e.target.value) })}>
            {Array.from({ length: 16 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
          </Sel>
        </Fld>
        <Fld label="Dimensione slot">
          <Sel value={agSet.slotMin} onChange={(e) => SA({ slotMin: Number(e.target.value) })}>
            <option value={15}>15 minuti</option>
            <option value={30}>30 minuti (consigliato)</option>
            <option value={60}>60 minuti</option>
          </Sel>
        </Fld>
        <Fld label="Durata predefinita nuovo appuntamento">
          <Sel value={agSet.durataDefault} onChange={(e) => SA({ durataDefault: Number(e.target.value) })}>
            <option value={15}>15 minuti</option>
            <option value={30}>30 minuti</option>
            <option value={45}>45 minuti</option>
            <option value={60}>60 minuti</option>
            <option value={90}>90 minuti</option>
          </Sel>
        </Fld>
        <Fld label="Zoom griglia">
          <Sel value={agSet.zoom} onChange={(e) => SA({ zoom: Number(e.target.value) })}>
            <option value={0.6}>Compatto — vedo più ore insieme</option>
            <option value={0.8}>Ridotto</option>
            <option value={1}>Normale (consigliato)</option>
            <option value={1.3}>Grande</option>
            <option value={1.6}>Molto grande — più leggibile</option>
          </Sel>
        </Fld>
        {agSet.oraInizio >= agSet.oraFine && <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.danL, borderRadius: 8, padding: '8px 12px', marginBottom: 10, fontSize: 12, color: C.dan, fontWeight: 700 }}><Ic n="warn" s={13} c={C.dan} />L'ora di inizio deve essere prima dell'ora di fine</div>}
        <div style={{ background: C.bg, borderRadius: 9, padding: '9px 12px', marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: C.txm, fontWeight: 700 }}>{String(agSet.oraInizio).padStart(2, '0')}:00 — {String(agSet.oraFine).padStart(2, '0')}:00 · slot da {agSet.slotMin} min · {Math.ceil((agSet.oraFine - agSet.oraInizio) * 60 / agSet.slotMin)} slot totali</div>
        </div>
        <Fld label="Giorni visibili in vista Settimana">
          <div style={{ display: 'flex', gap: 4 }}>
            {GIORNI_SETTIMANA.map((lbl, wd) => {
              const hidden = (agSet.hiddenWeekdays || []).includes(wd);
              return (
                <button key={wd} onClick={() => SA({ hiddenWeekdays: hidden ? agSet.hiddenWeekdays.filter((x) => x !== wd) : [...(agSet.hiddenWeekdays || []), wd] })} style={{ flex: 1, padding: '8px 0', borderRadius: 8, border: `1.5px solid ${hidden ? C.brd : C.pri}`, background: hidden ? C.bg : C.priL, color: hidden ? C.txl : C.pri, fontWeight: 700, fontSize: 10.5, cursor: 'pointer' }}>{lbl}</button>
              );
            })}
          </div>
          <div style={{ fontSize: 10.5, color: C.txl, marginTop: 5 }}>Tocca un giorno per nasconderlo dalla vista Settimana (es. domenica se lo studio è chiuso)</div>
        </Fld>
      </Crd>
      <Btn ch="Salva impostazioni agenda" ic="save" onClick={save} dis={agSet.oraInizio >= agSet.oraFine} full sz="lg" />

      {/* AGENDA-ETICHETTE (PO 2026-11-20): etichette degli impegni comuni a Studio e Personal. */}
      <EtichetteAgenda studioInfo={studioInfo} setStudioInfo={setStudioInfo} onSaved={(etichette) => S({ agenda_settings: { ...agSet, etichette } })} setToast={setToast} />

      <div style={{ marginTop: 26, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Multi-agenda</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Più professionisti e più {(!si?.vertical || si.vertical === 'dentistico') ? 'poltrone' : 'postazioni'}, ognuno con la propria agenda filtrabile</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{features?.multi_operatore ? 'Attiva' : 'Non attiva'}</div>
            <div style={{ fontSize: 11.5, color: C.txm, marginTop: 2 }}>
              {features?.multi_operatore
                ? `Assegna operatore e ${(!si?.vertical || si.vertical === 'dentistico') ? 'poltrona' : 'postazione'} a ogni appuntamento, filtra l'agenda per ciascuno.`
                : (piano === 'base' ? 'Disponibile dal piano Pro in su.' : `Attivala per gestire più professionisti e ${(!si?.vertical || si.vertical === 'dentistico') ? 'poltrone' : 'postazioni'} in agenda.`)}
            </div>
          </div>
          {(piano && piano !== 'base') || features?.multi_operatore ? (
            <Toggle
              on={!!features?.multi_operatore}
              onChange={() => toggleMultiAgenda(!features?.multi_operatore)}
              disabled={multiAgendaSalvando || (!features?.multi_operatore && piano === 'base')}
              color={C.suc}
              ariaLabel="Multi-agenda"
            />
          ) : (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 700, color: C.txl, background: C.bg, borderRadius: 20, padding: '5px 10px', flexShrink: 0 }}><Ic n="lock" s={10} c={C.txl} />Pro+</span>
          )}
        </div>
      </Crd>
      {features?.multi_operatore && (
        <>
          <GestioneRisorseAgenda tipo="operatori" studioId={studioId} currentUserId={currentUserId} titolareNome={si.nome} features={features} isStudioAdmin={isStudioAdmin} />
          <GestioneRisorseAgenda tipo="poltrone" studioId={studioId} currentUserId={currentUserId} titolareNome={si.nome} features={features} isStudioAdmin={isStudioAdmin} vertical={si.vertical} />
          <LineeAgenda studioId={studioId} studioInfo={studioInfo} setStudioInfo={setStudioInfo} onSaved={(lineeRisorse) => S({ agenda_settings: { ...agSet, lineeRisorse } })} setToast={setToast} labelPoltrona={(!si?.vertical || si.vertical === 'dentistico') ? 'poltrona' : 'postazione'} />
          <MiaVistaAgenda studioId={studioId} studioInfo={studioInfo} setToast={setToast} labelPoltrona={(!si?.vertical || si.vertical === 'dentistico') ? 'poltrona' : 'postazione'} />
        </>
      )}
      </>
      )}

      {area === 'studio' && sezione === 'documenti' && (
      <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Archiviazione documenti</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Quali PDF generati restano salvati in scheda paziente (consultabili e cancellabili in seguito). Se disattivato, il documento resta comunque scaricabile/condivisibile ma non ne tieni una copia nell'app.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        {[
          ['ricetta', 'pill', 'Ricetta medica'],
          ['esami', 'drop', 'Richieste esami (ematici e diagnostici)'],
          ['certificato', 'clip', 'Certificato di visita'],
          ['lettera', 'mail', 'Lettera per specialista'],
          ['protocollo', 'book', 'Protocollo post-trattamento'],
          ['vuoto', 'file', 'Foglio bianco intestato'],
          ['fattura', 'receipt', 'Fattura'],
          ['rimborso', 'bank', 'Rimborso spese'],
        ].map(([key, ic, label], i, arr) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 2px', borderBottom: i < arr.length - 1 ? `1px solid ${C.brd}` : 'none' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, color: C.txt }}><Ic n={ic} s={14} c={C.txm} />{label}</span>
            <Toggle on={!!docSet[key]} onChange={() => SD({ [key]: !docSet[key] })} ariaLabel={label} />
          </div>
        ))}
      </Crd>
      <Btn ch="Salva impostazioni documenti" ic="save" onClick={save} full sz="lg" />
      {(VERTICALI_CON_RICETTA.has(si.vertical) || !si.vertical) && (
        <div style={{ marginTop: 22 }}>
          <FarmaciPreferitiSettings si={si} onSalva={salvaFarmaciPreferiti} />
        </div>
      )}
      </>
      )}

      {/* STATO-CURE-PDF (PO 2026-12-15): testo libero in fondo ai PDF dello
          stato delle cure e della situazione incassi. Vuoto = nessun testo. */}
      {area === 'studio' && sezione === 'testi_pdf' && (
      <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Testi in fondo ai PDF</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Quello che scrivi qui compare in fondo al PDF, prima dei saluti. Lascia vuoto per non scrivere niente.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        {[
          ['testo_fondo_stato_cure', 'Stato delle cure (per il paziente)', 'es. Per qualsiasi domanda sulle cure ci trova in studio dal lunedì al venerdì.'],
          ['testo_fondo_situazione_incassi', 'Situazione incassi (uso interno)', 'es. Richiamare entro venerdì chi non ha risposto.'],
        ].map(([key, label, placeholder], i) => (
          <Fld key={key} label={label}>
            <textarea
              rows={4}
              maxLength={600}
              value={docSet[key] || ''}
              placeholder={placeholder}
              aria-label={label}
              onChange={(e) => SD({ [key]: e.target.value })}
              style={{ width: '100%', padding: '11px 12px', border: `1.5px solid ${C.brd}`, borderRadius: 10, fontSize: 13, color: C.txt, background: C.sur, boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit', marginBottom: i === 0 ? 4 : 0 }}
            />
          </Fld>
        ))}
      </Crd>
      <Btn ch="Salva testi PDF" ic="save" onClick={save} full sz="lg" />
      </>
      )}

      {area === 'studio' && sezione === 'privacy' && (
      <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Modelli di consenso</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Testi riusabili per i consensi informati: generici per l'uso rapido, o specifici per un singolo trattamento quando serve maggior dettaglio.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        {modelliConsenso.length === 0 && (
          <EmptyState icon="clip" title="Nessun modello configurato" />
        )}
        {modelliConsenso.map((m, i) => (
          <button
            key={m.id}
            onClick={() => apriModelloModal(m)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '11px 4px', borderBottom: i < modelliConsenso.length - 1 ? `1px solid ${C.brd}` : 'none', background: 'none', border: 'none', cursor: 'pointer' }}
          >
            <Ic n={m.tipo === 'trattamento_specifico' ? 'clip' : 'file'} s={16} c={C.txm} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: C.txt }}>{m.titolo}</div>
              <div style={{ fontSize: 10.5, color: C.txl }}>{m.tipo === 'trattamento_specifico' ? 'Trattamento specifico' : 'Generico'}</div>
            </div>
            <span style={{ color: C.txl }}>›</span>
          </button>
        ))}
      </Crd>
      <Btn ch="+ Nuovo modello" onClick={() => apriModelloModal(null)} full sz="lg" />

      {!usaAnamnesiFissa && (
        <>
          <div style={{ marginTop: 26, marginBottom: 14 }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>Voci storia clinica</div>
            <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Personalizza le domande che compaiono nella storia clinica del paziente. Parti dal modello base, aggiungi o togli voci a piacere.</div>
          </div>
          <Crd style={{ marginBottom: 14 }}>
            {vociStoriaClinica.map((v, i) => (
              <button
                key={v.id}
                onClick={() => apriVoceModal(v)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '11px 4px', borderBottom: i < vociStoriaClinica.length - 1 ? `1px solid ${C.brd}` : 'none', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <span style={{ fontSize: 13, fontWeight: 700, color: C.txt, flex: 1 }}>{v.titolo}</span>
                <span style={{ color: C.txl }}>›</span>
              </button>
            ))}
          </Crd>
          <Btn ch="+ Nuova voce" onClick={() => apriVoceModal(null)} full sz="lg" />
        </>
      )}
      </>
      )}

      {area === 'studio' && sezione === 'prenotazione' && (
      <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Prenotazione online</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Link pubblico da condividere con i pazienti per fissare un appuntamento.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.txt, marginBottom: 10 }}>Modalità</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            onClick={() => cambiaModalitaPrenotazione('richiesta')}
            style={{ display: 'flex', alignItems: 'flex-start', gap: 10, textAlign: 'left', padding: '12px 14px', borderRadius: 10, border: `1.5px solid ${modalitaPrenotazione === 'richiesta' ? C.pri : C.brd}`, background: modalitaPrenotazione === 'richiesta' ? C.priL : C.sur, cursor: 'pointer' }}
          >
            <div style={{ flexShrink: 0, marginTop: 2, width: 16, height: 16, borderRadius: '50%', border: `1.5px solid ${modalitaPrenotazione === 'richiesta' ? C.pri : C.brd}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {modalitaPrenotazione === 'richiesta' && <div style={{ width: 8, height: 8, borderRadius: '50%', background: C.pri }} />}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: C.txt }}>Richiesta</div>
              <div style={{ fontSize: 11.5, color: C.txm, marginTop: 2 }}>Il paziente indica date preferite, tu confermi a mano dall'Agenda</div>
            </div>
          </button>
          <button
            onClick={() => cambiaModalitaPrenotazione('diretta')}
            style={{ display: 'flex', alignItems: 'flex-start', gap: 10, textAlign: 'left', padding: '12px 14px', borderRadius: 10, border: `1.5px solid ${modalitaPrenotazione === 'diretta' ? C.pri : C.brd}`, background: modalitaPrenotazione === 'diretta' ? C.priL : C.sur, cursor: 'pointer' }}
          >
            <div style={{ flexShrink: 0, marginTop: 2, width: 16, height: 16, borderRadius: '50%', border: `1.5px solid ${modalitaPrenotazione === 'diretta' ? C.pri : C.brd}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {modalitaPrenotazione === 'diretta' && <div style={{ width: 8, height: 8, borderRadius: '50%', background: C.pri }} />}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: C.txt }}>Diretta</div>
              <div style={{ fontSize: 11.5, color: C.txm, marginTop: 2 }}>Il paziente vede gli orari liberi e prenota subito, senza conferma manuale</div>
            </div>
          </button>
        </div>
        {modalitaPrenotazione === 'diretta' && (
          <div style={{ fontSize: 11, color: C.txl, marginTop: 10 }}>
            Per attivarla, apri ogni Tipo Appuntamento che vuoi rendere prenotabile online (qui sopra ↑) e abilita "Prenotabile online".
          </div>
        )}
      </Crd>

      <Crd style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.txt, marginBottom: 8 }}>Indirizzo del link</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', flex: 1, border: `1.5px solid ${C.brd}`, borderRadius: 10, overflow: 'hidden' }}>
            <span style={{ padding: '11px 0 11px 12px', fontSize: 13, color: C.txl, whiteSpace: 'nowrap' }}>/prenota/</span>
            <input
              value={slug}
              onChange={(e) => { setSlug(slugPulito(e.target.value)); setSlugStato(''); }}
              placeholder="nome-studio"
              style={{ flex: 1, border: 'none', outline: 'none', padding: '11px 12px 11px 0', fontSize: 13, color: C.txt, minWidth: 0 }}
            />
          </div>
          <button
            onClick={salvaSlug}
            disabled={!slug || slug === slugSalvato || slugStato === 'salvando'}
            style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: (!slug || slug === slugSalvato) ? C.brd : C.pri, color: (!slug || slug === slugSalvato) ? C.txl : '#fff', fontWeight: 700, fontSize: 13, cursor: (!slug || slug === slugSalvato) ? 'default' : 'pointer' }}
          >
            {slugStato === 'salvando' ? '…' : 'Salva'}
          </button>
        </div>
        {slugStato === 'ok' && <div style={{ fontSize: 11.5, color: C.suc, marginBottom: 8 }}>✓ Indirizzo salvato</div>}
        {slugStato === 'occupato' && <div style={{ fontSize: 11.5, color: C.dan, marginBottom: 8 }}>Questo indirizzo è già in uso, scegline un altro</div>}
        {slugStato === 'errore' && <div style={{ fontSize: 11.5, color: C.dan, marginBottom: 8 }}>Errore nel salvataggio, riprova</div>}

        {linkPrenotazione && (
          <>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: C.txt, marginBottom: 8, marginTop: 6 }}>Link da condividere</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ flex: 1, border: `1.5px solid ${C.brd}`, borderRadius: 10, padding: '11px 12px', fontSize: 12, color: C.txm, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', background: C.bg }}>
                {linkPrenotazione}
              </div>
              <button onClick={copiaLink} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '0 16px', borderRadius: 10, border: `1.5px solid ${C.brd}`, background: C.sur, color: C.pri, fontWeight: 700, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <Ic n={linkCopiato ? 'ok' : 'clip'} s={13} c={C.pri} />{linkCopiato ? 'Copiato' : 'Copia'}
              </button>
            </div>
            <div style={{ fontSize: 11, color: C.txl, marginTop: 8 }}>Condividilo su WhatsApp, sito web, biglietti da visita, o QR code stampato in studio.</div>
          </>
        )}
      </Crd>
      </>
      )}

      {area === 'studio' && sezione === 'aspetto' && (
      <>
      <NavTelefonoScelta />
      <AgendaColoriScelta />
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Menu mobile</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Stile delle icone nel menu del poliedro, su telefono</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        <Fld label="Stile icone">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
            {DOCK_ICON_STYLES.map((opt) => {
              const active = (si.dock_settings?.iconStyle || DEF_DOCK_SETTINGS.iconStyle) === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => S({ dock_settings: { ...mergeDockSettings(si.dock_settings), iconStyle: opt.id } })}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '12px 6px', borderRadius: 12, border: `1.5px solid ${active ? C.pri : C.brd}`, background: active ? C.priL : C.sur, cursor: 'pointer' }}
                >
                  <div style={{ width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <DockIc n="cal" style={opt.id} s={28} c={C.pri} />
                  </div>
                  <span style={{ fontSize: 11.5, fontWeight: active ? 800 : 600, color: active ? C.pri : C.txm }}>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </Fld>
        <div style={{ fontSize: 11, color: C.txl, marginTop: 2 }}>"Vivid" è lo stile consigliato — icone a duotono, più riconoscibili al tocco.</div>
      </Crd>
      <Btn ic="save" ch="Salva impostazioni" onClick={save} full sz="lg" />
      </>
      )}

      {area === 'studio' && sezione === 'azioni_rapide' && (
      <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Azioni rapide</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Scegli quali azioni rapide mostrare in Home e in che ordine. Le azioni non disponibili per il tuo ruolo/piano non sono elencate.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        {qaLoading ? (
          <div style={{ fontSize: 13, color: C.txl, padding: '8px 0' }}>Caricamento…</div>
        ) : qaIds === null ? (
          <div style={{ fontSize: 13, color: C.txl, padding: '8px 0' }}>{qaError || 'Impossibile caricare le azioni rapide.'}</div>
        ) : (
          <>
            <div style={{ fontSize: 10, color: C.txl, fontWeight: 800, textTransform: 'uppercase', marginBottom: 6 }}>Attive</div>
            <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
              {activeQuickActionIds.length === 0 && <div style={{ fontSize: 12, color: C.txl, padding: '8px 0' }}>Nessuna azione rapida attiva.</div>}
              {activeQuickActionIds.map((id, i) => {
                const action = getQuickAction(id);
                if (!action) return null;
                return (
                  <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', background: C.bg, borderRadius: 9, border: `1px solid ${C.brd}` }}>
                    <Ic n={action.ic} s={13} c={C.pri} />
                    <span style={{ flex: 1, fontSize: 12, fontWeight: 700 }}>{action.label}</span>
                    <button type="button" disabled={i === 0} onClick={() => moveQuickAction(id, -1)} style={{ minWidth: 32, minHeight: 32, border: `1px solid ${C.brd}`, borderRadius: 7, background: C.sur, cursor: i === 0 ? 'not-allowed' : 'pointer', opacity: i === 0 ? 0.4 : 1 }} aria-label={`Sposta su ${action.label}`}>↑</button>
                    <button type="button" disabled={i === activeQuickActionIds.length - 1} onClick={() => moveQuickAction(id, 1)} style={{ minWidth: 32, minHeight: 32, border: `1px solid ${C.brd}`, borderRadius: 7, background: C.sur, cursor: i === activeQuickActionIds.length - 1 ? 'not-allowed' : 'pointer', opacity: i === activeQuickActionIds.length - 1 ? 0.4 : 1 }} aria-label={`Sposta giù ${action.label}`}>↓</button>
                    <button type="button" onClick={() => removeQuickAction(id)} style={{ minWidth: 32, minHeight: 32, border: 'none', borderRadius: 7, background: C.danL, color: C.dan, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-label={`Rimuovi ${action.label}`}><Ic n="x" s={13} c={C.dan} /></button>
                  </div>
                );
              })}
            </div>
            {availableQuickActions.length > 0 && <>
              <div style={{ fontSize: 10, color: C.txl, fontWeight: 800, textTransform: 'uppercase', marginBottom: 6 }}>Disponibili</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 6, marginBottom: 4 }}>
                {availableQuickActions.map((action) => (
                  <button key={action.id} type="button" onClick={() => addQuickAction(action.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', background: C.sur, border: `1px solid ${C.brd}`, borderRadius: 9, cursor: 'pointer', fontSize: 12, fontWeight: 700, color: C.txt, textAlign: 'left' }}>
                    <Ic n={action.ic} s={13} c={C.pri} /><span style={{ flex: 1 }}>{action.label}</span><span style={{ color: C.pri, fontWeight: 800 }}>+</span>
                  </button>
                ))}
              </div>
            </>}
            {qaError && <div role="alert" style={{ marginTop: 10, fontSize: 12, color: C.dan, fontWeight: 700 }}>{qaError}</div>}
            {qaSaved && !qaError && <div style={{ marginTop: 10, fontSize: 12, color: C.suc, fontWeight: 700 }}>Azioni rapide aggiornate ✓</div>}
          </>
        )}
      </Crd>
      <Btn ic="save" ch={qaSaving ? 'Salvataggio…' : 'Salva azioni rapide'} onClick={saveQuickActions} dis={qaSaving || qaLoading || qaIds === null} full sz="lg" />
      </>
      )}

      {area === 'studio' && sezione === 'whatsapp' && (
      <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>WhatsApp Business — Automazione</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Credenziali per i promemoria automatici e l'assistente AI su WhatsApp</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        {!features?.whatsapp_automatico ? (
          <div style={{ textAlign: 'center', padding: '20px 10px' }}>
            <Ic n="lock" s={28} c={C.txl} />
            <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>Non incluso nel tuo piano</div>
            <div style={{ fontSize: 12.5, color: C.txm, lineHeight: 1.5 }}>
              Promemoria automatici e assistente AI su WhatsApp sono un modulo a parte rispetto
              al WhatsApp manuale già incluso. Contatta l'assistenza per attivarlo sul tuo studio.
            </div>
          </div>
        ) : waLoading ? (
          <div style={{ fontSize: 13, color: C.txl, padding: '8px 0' }}>Caricamento…</div>
        ) : (
          <>
            {!waConfig && (
              <div style={{ background: C.priL, borderRadius: 9, padding: '9px 12px', marginBottom: 14, fontSize: 12, color: C.pri }}>
                Collega il numero WhatsApp Business dello studio senza scollegarlo dall'app sul telefono.
              </div>
            )}
            {waPuoModificareNumero && (
              <WhatsAppEmbeddedSignup
                studioId={si.studio_id}
                onConnected={(config) => {
                  setWaConfig(config);
                  setWaForm((prev) => ({
                    ...prev,
                    phone_number_id: config.phone_number_id || prev.phone_number_id,
                    waba_id: config.waba_id || prev.waba_id,
                    attivo: config.attivo !== false,
                  }));
                  setWaMsg('WhatsApp Business collegato ✓');
                }}
              />
            )}
            {waConfig && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: waForm.attivo ? `${C.suc}1A` : C.bg, borderRadius: 9, padding: '9px 12px', marginBottom: 14 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: waForm.attivo ? C.suc : C.txl, flexShrink: 0 }} />
                <span style={{ fontSize: 12, fontWeight: 700, color: waForm.attivo ? C.suc : C.txm }}>{waForm.attivo ? 'Configurato e attivo' : 'Configurato ma disattivato'}</span>
              </div>
            )}
            <Fld label="Phone Number ID">
              <Inp value={waForm.phone_number_id} onChange={(e) => WF({ phone_number_id: e.target.value })} placeholder="es. 109876543210987" disabled={!waPuoModificareNumero} />
            </Fld>
            <Fld label="WABA ID (opzionale)">
              <Inp value={waForm.waba_id} onChange={(e) => WF({ waba_id: e.target.value })} placeholder="ID del WhatsApp Business Account" disabled={!waPuoModificareNumero} />
            </Fld>
            <button
              type="button"
              onClick={() => WF({ attivo: !waForm.attivo })}
              disabled={!waPuoAttivare}
              style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', textAlign: 'left', padding: '9px 11px', marginBottom: 14, borderRadius: 9, border: `1.5px solid ${waForm.attivo ? C.pri : C.brd}`, background: waForm.attivo ? C.priL : C.sur, cursor: waPuoAttivare ? 'pointer' : 'default', opacity: waPuoAttivare ? 1 : 0.6 }}
            >
              <div style={{ flexShrink: 0, width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${waForm.attivo ? C.pri : C.brd}`, background: waForm.attivo ? C.pri : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {waForm.attivo && <Ic n="ok" s={11} c="#fff" />}
              </div>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: C.txm }}>Attivo — se spento, l'assistente smette di rispondere su questo numero</span>
            </button>
            {/* POL-WA-003b: promemoria automatici del giorno prima, solo ai pazienti
                con consenso WhatsApp in anagrafica, con il modello approvato da Meta. */}
            {waConfig && (
              <div style={{ border: `1px solid ${C.brd}`, borderRadius: 10, padding: '10px 12px', marginBottom: 14 }}>
                <button
                  type="button"
                  onClick={() => WF({ promemoria_attivi: !waForm.promemoria_attivi })}
                  disabled={!waPuoAttivare}
                  style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', textAlign: 'left', padding: 0, marginBottom: 8, border: 'none', background: 'none', cursor: waPuoAttivare ? 'pointer' : 'default', opacity: waPuoAttivare ? 1 : 0.6 }}
                >
                  <div style={{ flexShrink: 0, width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${waForm.promemoria_attivi ? C.pri : C.brd}`, background: waForm.promemoria_attivi ? C.pri : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {waForm.promemoria_attivi && <Ic n="ok" s={11} c="#fff" />}
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: C.txt }}>Promemoria automatici il giorno prima</span>
                </button>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <Fld label="Ora di invio">
                    <Sel value={waForm.promemoria_ora} onChange={(e) => WF({ promemoria_ora: Number(e.target.value) })} disabled={!waPuoAttivare}>
                      {Array.from({ length: 14 }, (_, i) => i + 8).map((h) => <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>)}
                    </Sel>
                  </Fld>
                  <Fld label="Modello Meta">
                    <Inp value={waForm.promemoria_template} onChange={(e) => WF({ promemoria_template: e.target.value.trim() })} disabled={!waPuoModificareNumero} />
                  </Fld>
                </div>
                <div style={{ fontSize: 11, color: C.txl, lineHeight: 1.45 }}>
                  Partono solo ai pazienti con la spunta "Acconsente a ricevere messaggi WhatsApp" in anagrafica. Le risposte "Confermo" o "Devo spostarlo" le gestisce l'assistente.
                </div>
              </div>
            )}
            {waMsg && <div style={{ fontSize: 12, color: waMsg.startsWith('Errore') ? C.dan : C.suc, marginBottom: 10, fontWeight: 700 }}>{waMsg}</div>}
            {waPuoAttivare && <Btn ch={waSaving ? 'Salvataggio…' : 'Salva'} ic={waSaving ? undefined : 'save'} onClick={saveWaConfig} dis={waSaving} full />}
            {!waPuoAttivare && waConfig && (
              <div style={{ fontSize: 11.5, color: C.txl }}>Solo il titolare dello studio può accendere o spegnere l'assistente.</div>
            )}
            {waPuoModificareNumero && (
              <div style={{ fontSize: 11, color: C.txl, marginTop: 10, wordBreak: 'break-all' }}>
                URL webhook da incollare nel pannello Meta (una sola volta per tutta la piattaforma):<br />
                <code style={{ fontSize: 10.5 }}>{`${window.location.origin}/api/whatsapp-webhook`}</code>
              </div>
            )}
          </>
        )}
      </Crd>
      </>
      )}

      {area === 'personale' && personaleOk && (
        <React.Suspense fallback={<Crd><div style={{ fontSize: 12.5, color: C.txm }}>Carico…</div></Crd>}>
          <ImpostazioniPersonali setToast={setToast} />
        </React.Suspense>
      )}

      {area === 'studio' && sezione === 'team' && (
      <>
      <ProfiloUtente onNomeChange={onNomeChange} vertical={si.vertical} />
      <GestioneUtenti studioId={studioInfo?.studio_id} currentUserId={currentUserId} features={features} isStudioAdmin={isStudioAdmin} vertical={studioInfo?.vertical} />
      <GestioneRisorseAgenda tipo="operatori" studioId={studioInfo?.studio_id || '00000000-0000-0000-0000-000000000001'} currentUserId={currentUserId} titolareNome={si.nome} features={features} isStudioAdmin={isStudioAdmin} />
      {/* POL-UI-005: Esci moved here from the (now-removed) mobile top header —
          reuses the same handleLogout passed down from App.jsx, no new auth
          logic. Bottom of the account/profile screen, styled as a secondary
          account action rather than a primary CTA. */}
      {onLogout && (
        <button
          onClick={onLogout}
          className="pol-btn"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, width: '100%', marginTop: 18, padding: '13px 0', background: 'none', border: `1.5px solid ${C.brd}`, borderRadius: 12, color: C.dan, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
        >
          <Ic n="x" s={14} c={C.dan} />
          Esci
        </button>
      )}
      </>
      )}

      {voceModal && (
        <Modal title={voceModal === 'new' ? 'Nuova voce' : 'Modifica voce'} icon="clip" onClose={() => setVoceModal(null)}>
          <Fld label="Testo della domanda">
            <Inp value={voceForm.titolo} onChange={(e) => setVoceForm({ titolo: e.target.value })} placeholder="es. Allergie note, Terapie in corso..." />
          </Fld>
          <div style={{ display: 'flex', gap: 7 }}>
            {voceModal !== 'new' && <Btn ch="Elimina" v="dan" sz="sm" onClick={() => eliminaVoce(voceModal)} />}
            <Btn ch="Annulla" v="sec" onClick={() => setVoceModal(null)} full />
            <Btn ch="Salva" onClick={salvaVoce} full />
          </div>
        </Modal>
      )}

      {modelloModal && (
        <Modal title={modelloModal === 'new' ? 'Nuovo modello' : 'Modifica modello'} icon="clip" onClose={() => setModelloModal(null)}>
          <Fld label="Titolo">
            <Inp value={modelloForm.titolo} onChange={(e) => setModelloForm((f) => ({ ...f, titolo: e.target.value }))} placeholder={(!si?.vertical || si.vertical === 'dentistico') ? 'es. Consenso trattamento dati, Consenso impianto...' : 'es. Consenso trattamento dati, Consenso specifico...'} />
          </Fld>
          <Fld label="Tipo">
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setModelloForm((f) => ({ ...f, tipo: 'generico' }))} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: 1, padding: '10px 0', borderRadius: 9, border: `1.5px solid ${modelloForm.tipo === 'generico' ? C.pri : C.brd}`, background: modelloForm.tipo === 'generico' ? C.priL : C.sur, color: modelloForm.tipo === 'generico' ? C.pri : C.txm, fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}><Ic n="file" s={13} c={modelloForm.tipo === 'generico' ? C.pri : C.txm} />Generico</button>
              <button onClick={() => setModelloForm((f) => ({ ...f, tipo: 'trattamento_specifico' }))} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: 1, padding: '10px 0', borderRadius: 9, border: `1.5px solid ${modelloForm.tipo === 'trattamento_specifico' ? C.pri : C.brd}`, background: modelloForm.tipo === 'trattamento_specifico' ? C.priL : C.sur, color: modelloForm.tipo === 'trattamento_specifico' ? C.pri : C.txm, fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}><Ic n="clip" s={13} c={modelloForm.tipo === 'trattamento_specifico' ? C.pri : C.txm} />Per trattamento</button>
            </div>
          </Fld>
          <Fld label="Testo del consenso">
            <Txt value={modelloForm.testo} onChange={(e) => setModelloForm((f) => ({ ...f, testo: e.target.value }))} rows={10} placeholder="Scrivi qui il testo completo che il paziente leggerà prima di firmare..." />
          </Fld>
          <div style={{ display: 'flex', gap: 7 }}>
            {modelloModal !== 'new' && <Btn ch="Elimina" v="dan" sz="sm" onClick={() => eliminaModello(modelloModal)} />}
            <Btn ch="Annulla" v="sec" onClick={() => setModelloModal(null)} full />
            <Btn ch="Salva" onClick={salvaModello} full />
          </div>
        </Modal>
      )}

      {tipoModal && (
        <Modal title={tipoModal === 'new' ? 'Nuovo tipo appuntamento' : 'Modifica tipo'} icon="tag" onClose={() => setTipoModal(null)}>
          <Fld label="Nome"><Inp value={tipoForm.nome} onChange={(e) => setTipoForm((f) => ({ ...f, nome: e.target.value }))} placeholder="es. Igiene, Urgenza, Controllo…" /></Fld>
          <Fld label="Colore">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 8, marginBottom: 10 }}>
              {COLORI_DISPONIBILI.map((c) => (
                <button key={c} onClick={() => setTipoForm((f) => ({ ...f, colore: c }))} style={{ width: '100%', aspectRatio: '1', borderRadius: 9, background: c, border: tipoForm.colore === c ? `3px solid ${C.txt}` : '1px solid rgba(0,0,0,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
                  {tipoForm.colore === c && <Ic n="ok" s={14} c="#fff" />}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: C.txm }}>Colore personalizzato:</div>
              <div style={{ position: 'relative' }}>
                <input type="color" value={tipoForm.colore} onChange={e => setTipoForm(f => ({ ...f, colore: e.target.value }))} style={{ width: 40, height: 32, border: `1.5px solid ${C.brd}`, borderRadius: 8, cursor: 'pointer', padding: 2, background: 'none' }} />
              </div>
              <div style={{ background: tipoForm.colore, borderRadius: 7, padding: '4px 10px' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#fff' }}>{tipoForm.colore}</span>
              </div>
            </div>
          </Fld>
          <div style={{ background: C.bg, borderRadius: 9, padding: 10, marginTop: 6, marginBottom: 11, display: 'flex', alignItems: 'center', gap: 9 }}>
            <div style={{ width: 14, height: 14, borderRadius: 4, background: tipoForm.colore, flexShrink: 0 }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: C.txt }}>{tipoForm.nome || 'Anteprima tipo'}</span>
          </div>

          <Fld label="Durata (minuti)">
            <Inp
              type="number" min="5" step="5"
              value={tipoForm.durata || ''}
              onChange={(e) => setTipoForm((f) => ({ ...f, durata: e.target.value ? Number(e.target.value) : '' }))}
              placeholder={`Predefinita studio (${agSet.durataDefault} min)`}
            />
          </Fld>

          <div style={{ marginTop: 14, marginBottom: 4 }}>
            <button
              onClick={() => setTipoForm((f) => ({ ...f, online_abilitato: !f.online_abilitato }))}
              style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', textAlign: 'left', padding: '9px 11px', borderRadius: 9, border: `1.5px solid ${tipoForm.online_abilitato ? C.pri : C.brd}`, background: tipoForm.online_abilitato ? C.priL : C.sur, cursor: 'pointer' }}
            >
              <div style={{ flexShrink: 0, width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${tipoForm.online_abilitato ? C.pri : C.brd}`, background: tipoForm.online_abilitato ? C.pri : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {tipoForm.online_abilitato && <Ic n="ok" s={11} c="#fff" />}
              </div>
              <span style={{ fontSize: 12.5, color: tipoForm.online_abilitato ? C.pri : C.txt, fontWeight: 600 }}>Prenotabile online (modalità diretta)</span>
            </button>
          </div>

          {tipoForm.online_abilitato && (
            <div style={{ background: C.bg, borderRadius: 9, padding: 12, marginBottom: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: C.txm, marginBottom: 8, textTransform: 'uppercase' }}>Giorni disponibili</div>
              <div style={{ display: 'flex', gap: 5, marginBottom: 12 }}>
                {GIORNI_SETTIMANA.map((lbl, wd) => {
                  const attivo = (tipoForm.online_giorni || []).includes(wd);
                  return (
                    <button
                      key={wd}
                      onClick={() => setTipoForm((f) => ({ ...f, online_giorni: attivo ? f.online_giorni.filter(g => g !== wd) : [...f.online_giorni, wd] }))}
                      style={{ flex: 1, padding: '7px 0', borderRadius: 7, border: `1.5px solid ${attivo ? C.pri : C.brd}`, background: attivo ? C.pri : C.sur, color: attivo ? '#fff' : C.txm, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Fld label="Dalle">
                  <Inp type="time" value={tipoForm.online_ora_inizio} onChange={(e) => setTipoForm((f) => ({ ...f, online_ora_inizio: e.target.value }))} />
                </Fld>
                <Fld label="Alle">
                  <Inp type="time" value={tipoForm.online_ora_fine} onChange={(e) => setTipoForm((f) => ({ ...f, online_ora_fine: e.target.value }))} />
                </Fld>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 7 }}>
            {tipoModal !== 'new' && <Btn ch="Elimina" v="dan" sz="sm" onClick={() => delTipo(tipoModal)} />}
            <Btn ch="Annulla" v="sec" onClick={() => setTipoModal(null)} full />
            <Btn ch="Salva" onClick={saveTipo} full />
          </div>
        </Modal>
      )}
      {/* Mobile: #app-scroll only reserves the bare safe-area inset for
          normal pages (see App.jsx) — Impostazioni's own content can run
          long (e.g. the "Azioni rapide" list above), so it needs the same
          explicit floating-dock clearance Home already gives itself. */}
      <div className="page-dock-clearance" style={{ height: `calc(${MOBILE_DOCK_BOTTOM + MOBILE_DOCK_HEIGHT + MOBILE_DOCK_PROTECTED_GAP}px + env(safe-area-inset-bottom, 0px))` }} aria-hidden="true" />
    </div>
  );
}



// AGENDA-ETICHETTE: un'etichetta si aggiunge, si ricolora o si toglie e viene salvata subito
// (studio_info.agenda_settings.etichette); Personal legge e scrive la stessa lista.
function EtichetteAgenda({ studioInfo, setStudioInfo, onSaved, setToast }) {
  const etichette = etichetteDaImpostazioni(studioInfo?.agenda_settings);
  const [nome, setNome] = useState('');
  const [colore, setColore] = useState('#8460CC');
  const salva = async (nuove, messaggio) => {
    const ok = await setStudioInfo((p) => ({ ...p, agenda_settings: { ...DEF_AGENDA_SETTINGS, ...(p?.agenda_settings || {}), etichette: nuove } }));
    if (ok === false) { setToast('Non salvato — riprova'); return; }
    onSaved(nuove);
    setToast(messaggio);
  };
  const aggiungi = () => {
    try {
      const et = nuovaEtichetta(etichette, nome, colore);
      salva([...etichette, et], `Etichetta «${et.nome}» aggiunta ✓`);
      setNome('');
    } catch (e) { setToast(e.message); }
  };
  return (
    <>
      <div style={{ marginTop: 26, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Etichette degli impegni</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Comuni a Studio e Personal: compaiono quando crei un impegno. «Compleanni» c'è sempre.</div>
      </div>
      <Crd style={{ marginBottom: 14, padding: 0, overflow: 'hidden' }}>
        {etichette.map((e, i) => (
          <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 13px', borderBottom: i < etichette.length - 1 ? `1px solid ${C.brd}` : 'none' }}>
            <div style={{ width: 14, height: 14, borderRadius: '50%', background: e.colore, flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 13 }}>{e.nome}</span>
            <input type="color" aria-label={`Colore di ${e.nome}`} value={e.colore} onChange={(ev) => salva(etichette.map((x) => (x.id === e.id ? { ...x, colore: ev.target.value } : x)), 'Colore salvato ✓')} style={{ width: 28, height: 28, border: 'none', padding: 0, background: 'none', cursor: 'pointer' }} />
            <button type="button" aria-label={`Togli ${e.nome}`} disabled={e.id === 'compleanni' || etichette.length < 2} onClick={() => { if (confirm(`Togliere l'etichetta «${e.nome}»? Gli impegni restano.`)) salva(etichette.filter((x) => x.id !== e.id), 'Etichetta tolta ✓'); }} style={{ minWidth: 36, minHeight: 36, border: 0, borderRadius: 8, background: 'none', cursor: e.id === 'compleanni' ? 'default' : 'pointer', opacity: e.id === 'compleanni' ? 0.3 : 1 }}><Ic n="x" s={13} c={C.txm} /></button>
          </div>
        ))}
      </Crd>
      <Crd style={{ marginBottom: 14 }}>
        <Fld label="Nuova etichetta">
          <Inp value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Es. Palestra, Scuola, Medico" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (nome.trim()) aggiungi(); } }} />
        </Fld>
        <div style={{ marginBottom: 12 }}><LabelSwatches value={colore} onChange={setColore} size={24} /></div>
        <Btn ch="+ Aggiungi etichetta" v="sec" onClick={aggiungi} dis={!nome.trim()} full />
      </Crd>
    </>
  );
}

// LINEA-ESTETICA (PO 2026-12-13): quali appuntamenti, nell'agenda generale, sono solo una linea sottile
// (es. Amira sulla poltrona estetica). Salvato subito in studio_info.agenda_settings.lineeRisorse.
function LineeAgenda({ studioId, studioInfo, setStudioInfo, onSaved, setToast, labelPoltrona }) {
  const regole = regoleLinee(studioInfo?.agenda_settings);
  const [operatori, setOperatori] = useState([]);
  const [poltrone, setPoltrone] = useState([]);
  const [op, setOp] = useState('');
  const [po, setPo] = useState('');
  useEffect(() => {
    if (!studioId) return;
    supabase.from('operatori').select('id, nome, colore').eq('studio_id', studioId).eq('attivo', true).order('created_at').then(({ data }) => setOperatori(data || []));
    supabase.from('poltrone').select('id, nome').eq('studio_id', studioId).eq('attivo', true).order('created_at').then(({ data }) => setPoltrone(data || []));
  }, [studioId]);
  const nomeOp = (id) => operatori.find((o) => String(o.id) === id);
  const nomePo = (id) => (id === null ? `qualsiasi ${labelPoltrona}` : poltrone.find((p) => String(p.id) === id)?.nome || `${labelPoltrona} tolta`);
  const salva = async (nuove, messaggio) => {
    const ok = await setStudioInfo((p) => ({ ...p, agenda_settings: { ...DEF_AGENDA_SETTINGS, ...(p?.agenda_settings || {}), lineeRisorse: nuove } }));
    if (ok === false) { setToast('Non salvato — riprova'); return; }
    onSaved(nuove);
    setToast(messaggio);
  };
  const aggiungi = () => {
    const nuova = { operatoreId: op, poltronaId: po || null };
    if (regole.some((r) => r.operatoreId === nuova.operatoreId && r.poltronaId === nuova.poltronaId)) { setToast('C\'è già'); return; }
    salva([...regole, nuova], 'Linea aggiunta ✓');
    setOp(''); setPo('');
  };
  return (
    <>
      <div style={{ marginTop: 26, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Appuntamenti beauty</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Per tutto lo studio: quali appuntamenti sono «beauty» (operatore e {labelPoltrona}). Ognuno sceglie poi in «La mia vista» se vederli come linea sottile; il tasto «Beauty» nei filtri li mostra o li nasconde.</div>
      </div>
      {regole.length > 0 && (
        <Crd style={{ marginBottom: 14, padding: 0, overflow: 'hidden' }}>
          {regole.map((r, i) => {
            const o = nomeOp(r.operatoreId);
            return (
              <div key={r.operatoreId + '-' + r.poltronaId} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 13px', borderBottom: i < regole.length - 1 ? `1px solid ${C.brd}` : 'none' }}>
                <div aria-hidden="true" style={{ width: 4, height: 22, borderRadius: 3, background: o?.colore || COLORE_LINEA_PREDEFINITO, flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 13 }}>{o?.nome || 'Operatore tolto'} · {nomePo(r.poltronaId)}</span>
                <button type="button" aria-label={`Togli la linea di ${o?.nome || 'operatore'}`} onClick={() => salva(regole.filter((_, j) => j !== i), 'Linea tolta ✓')} style={{ minWidth: 36, minHeight: 36, border: 0, borderRadius: 8, background: 'none', cursor: 'pointer' }}><Ic n="x" s={13} c={C.txm} /></button>
              </div>
            );
          })}
        </Crd>
      )}
      <Crd style={{ marginBottom: 14 }}>
        <Fld label="Operatore">
          <Sel value={op} onChange={(e) => setOp(e.target.value)}>
            <option value="">Scegli…</option>
            {operatori.map((o) => <option key={o.id} value={String(o.id)}>{o.nome}</option>)}
          </Sel>
        </Fld>
        <Fld label={labelPoltrona.charAt(0).toUpperCase() + labelPoltrona.slice(1)}>
          <Sel value={po} onChange={(e) => setPo(e.target.value)}>
            <option value="">Qualsiasi</option>
            {poltrone.map((p) => <option key={p.id} value={String(p.id)}>{p.nome}</option>)}
          </Sel>
        </Fld>
        <Btn ch="+ Aggiungi linea" v="sec" onClick={aggiungi} dis={!op} full />
      </Crd>
    </>
  );
}

// LA-MIA-VISTA (PO 2026-12-13): come ognuno guarda l'agenda, solo per il proprio account (telefono e
// computer). Si salva subito in public.agenda_viste_utente.
function MiaVistaAgenda({ studioId, studioInfo, setToast, labelPoltrona }) {
  const regole = regoleLinee(studioInfo?.agenda_settings);
  const [operatori, setOperatori] = useState([]);
  const [poltrone, setPoltrone] = useState([]);
  const [vista, setVista] = useState(null);
  useEffect(() => { leggiVista(supabase).then(setVista); }, []);
  useEffect(() => {
    if (!studioId) return;
    supabase.from('operatori').select('id, nome, colore').eq('studio_id', studioId).eq('attivo', true).order('created_at').then(({ data }) => setOperatori(data || []));
    supabase.from('poltrone').select('id, nome').eq('studio_id', studioId).eq('attivo', true).order('created_at').then(({ data }) => setPoltrone(data || []));
  }, [studioId]);
  if (!vista) return null;
  const salva = async (patch, messaggio) => {
    const v = { ...vista, ...patch };
    setVista(v);
    const ok = await salvaVista(supabase, v);
    setToast(ok ? messaggio : 'Non salvato — riprova');
  };
  const nomeRegola = (r) => `${operatori.find((o) => String(o.id) === r.operatoreId)?.nome || 'Operatore tolto'} · ${r.poltronaId === null ? `qualsiasi ${labelPoltrona}` : poltrone.find((p) => String(p.id) === r.poltronaId)?.nome || `${labelPoltrona} tolta`}`;
  const rapido = (id) => !Array.isArray(vista.operatoriRapidi) || vista.operatoriRapidi.includes(String(id));
  const cambiaRapido = (id) => {
    const attuali = operatori.map((o) => String(o.id)).filter(rapido);
    const nuovi = attuali.includes(String(id)) ? attuali.filter((x) => x !== String(id)) : [...attuali, String(id)];
    salva({ operatoriRapidi: nuovi.length === operatori.length ? null : nuovi }, 'Viste rapide salvate ✓');
  };
  const riga = { display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 13.5, cursor: 'pointer' };
  const casella = { width: 20, height: 20, accentColor: C.pri, flexShrink: 0 };
  return (
    <>
      <div style={{ marginTop: 26, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>La mia vista</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Vale solo per il tuo account, su telefono e computer. Gli altri hanno la loro: appuntamenti, impegni, orari ed etichette restano condivisi.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>Appuntamenti beauty</div>
        <label style={riga}>
          <input type="checkbox" checked={vista.lineaSottile} disabled={!regole.length} onChange={(e) => salva({ lineaSottile: e.target.checked }, e.target.checked ? 'Linea sottile attiva ✓' : 'Ora li vedi come blocchi normali ✓')} style={casella} />
          <span>Mostrali come linea sottile nell'agenda generale{regole.length ? <span style={{ color: C.txl }}> ({regole.map(nomeRegola).join(', ')})</span> : <span style={{ color: C.txl }}> (nessuno impostato: vedi «Appuntamenti beauty» qui sopra)</span>}</span>
        </label>
        <label style={riga}>
          <input type="checkbox" checked={vista.beautyNascosto} disabled={!regole.length} onChange={(e) => salva({ beautyNascosto: e.target.checked }, e.target.checked ? 'Beauty nascosti ✓' : 'Beauty visibili ✓')} style={casella} />
          <span>Nascondili dall'agenda generale (come il tasto «Beauty»)</span>
        </label>
      </Crd>
      {operatori.length > 0 && (
        <Crd style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>Viste rapide in cima all'agenda</div>
          <div style={{ fontSize: 12, color: C.txl, marginBottom: 4 }}>«Tutti» c'è sempre. Scegli quali agende vuoi a un tocco.</div>
          {operatori.map((o) => (
            <label key={o.id} style={riga}>
              <input type="checkbox" checked={rapido(o.id)} onChange={() => cambiaRapido(o.id)} style={casella} />
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: o.colore || C.pri, flexShrink: 0 }} />
              <span>{o.nome}</span>
            </label>
          ))}
        </Crd>
      )}
      <Crd style={{ marginBottom: 14 }}>
        <div role="radiogroup" aria-label="All'apertura dell'agenda">
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>All'apertura</div>
          <label style={riga}>
            <input type="radio" name="vista-apertura" checked={vista.apertura === 'ultimi'} onChange={() => salva({ apertura: 'ultimi' }, 'Riapre con i tuoi ultimi filtri ✓')} style={casella} />
            <span>Riapri con gli ultimi filtri che ho usato</span>
          </label>
          <label style={riga}>
            <input type="radio" name="vista-apertura" checked={vista.apertura === 'tutti'} onChange={() => salva({ apertura: 'tutti' }, 'Parte sempre da tutto lo studio ✓')} style={casella} />
            <span>Parti sempre da tutto lo studio</span>
          </label>
        </div>
      </Crd>
    </>
  );
}

/* AGENDA-COLORI (PO 2026-12-09: «dammi la possibilità di scelta… così li teniamo tutti e due»): colori classici
   o pastello per l'Agenda, salvati su questo dispositivo; cambiano subito. */
function AgendaColoriScelta() {
  const modo = useAgendaColori();
  const opzioni = [
    { id: 'classici', titolo: 'Classici', testo: 'Oggi nel cerchio rosso, linea dell’ora rossa, casa e dente colorati.', oggi: '#FF3B30', linea: '#D93A2B' },
    { id: 'pastello', titolo: 'Pastello', testo: 'Gli stessi elementi nei toni lilla e rosa di Poliedra.', oggi: 'linear-gradient(135deg, #8b7cf0, #d77fb4)', linea: '#d77fb4' },
  ];
  return (
    <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Colori dell’Agenda</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Vale per questo dispositivo. Puoi cambiarli quando vuoi.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        <div role="radiogroup" aria-label="Colori dell’Agenda" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {opzioni.map((o) => {
            const attivo = modo === o.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={attivo}
                className="agenda-colori-scelta"
                data-modo={o.id}
                onClick={() => scriviAgendaColori(o.id)}
                style={{ textAlign: 'left', minHeight: 44, padding: '12px', borderRadius: 12, border: `1.5px solid ${attivo ? C.pri : C.brd}`, background: attivo ? C.priL : C.sur, color: C.txt, cursor: 'pointer', font: 'inherit' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: '50%', background: o.oggi, color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}>9</span>
                  <span aria-hidden="true" style={{ width: 22, height: 2, borderRadius: 1, background: o.linea, flex: '0 0 auto' }} />
                  <span style={{ fontSize: 14, fontWeight: 800 }}>{o.titolo}</span>
                </div>
                <div style={{ fontSize: 12, color: C.txm, marginTop: 4, lineHeight: 1.35 }}>{o.testo}</div>
              </button>
            );
          })}
        </div>
      </Crd>
    </>
  );
}

/* NAV-TELEFONO (PO 2026-12-08: "dammi opzione di passare da b a d, così io provo nel tempo"): scelta salvata su
   questo dispositivo; cambia subito, senza ricaricare. */
function NavTelefonoScelta() {
  const modo = useNavTelefono();
  const opzioni = [
    { id: 'barra', titolo: 'Barra in fondo', testo: 'Agenda, Pazienti, Studio e Personale sempre in basso, la gemma al centro.' },
    { id: 'gemma', titolo: 'Solo Poliedron', testo: 'Solo la gemma; toccandola trovi tutte le sezioni e puoi chiedere.' },
  ];
  return (
    <>
      <div style={{ marginTop: 0, marginBottom: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Navigazione sul telefono</div>
        <div style={{ fontSize: 12, color: C.txl, marginTop: 2 }}>Vale per questo dispositivo. Puoi cambiarla quando vuoi.</div>
      </div>
      <Crd style={{ marginBottom: 14 }}>
        <div role="radiogroup" aria-label="Navigazione sul telefono" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {opzioni.map((o) => {
            const attivo = modo === o.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={attivo}
                className="nav-telefono-scelta"
                data-modo={o.id}
                onClick={() => scriviNavTelefono(o.id)}
                style={{ textAlign: 'left', minHeight: 44, padding: '12px', borderRadius: 12, border: `1.5px solid ${attivo ? C.pri : C.brd}`, background: attivo ? C.priL : C.sur, color: C.txt, cursor: 'pointer', font: 'inherit' }}
              >
                <div style={{ fontSize: 14, fontWeight: 800 }}>{o.titolo}</div>
                <div style={{ fontSize: 12, color: C.txm, marginTop: 4, lineHeight: 1.35 }}>{o.testo}</div>
              </button>
            );
          })}
        </div>
      </Crd>
    </>
  );
}
