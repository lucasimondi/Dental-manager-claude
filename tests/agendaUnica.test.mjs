// AGENDA-UNICA (PO 2026-11-08): "una sola agenda e da lì fare tutto"; base = l'agenda di Studio;
// le scadenze dell'archivio personale compaiono nell'agenda. Computer e app Android invariati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agendaUnica } from '../shared/agenda/navigation.js';
import { scadenzeDelGiorno } from '../src/lib/scadenzePersonali.js';
const read = (p) => readFileSync(p, 'utf8');
const mm = (matches) => () => ({ matches });

test('solo sul telefono, mai nell\'app Android con i widget né sul computer', () => {
  assert.equal(agendaUnica({ matchMedia: mm(true) }), true);
  assert.equal(agendaUnica({ matchMedia: mm(false) }), false, 'computer');
  assert.equal(agendaUnica({ matchMedia: mm(true), PoliedraWidget: {} }), false, 'APK Poliedra Agenda');
  assert.equal(agendaUnica({}), false);
  assert.equal(agendaUnica({ matchMedia() { throw new Error('x'); } }), false);
});

test('Personal porta all\'agenda di Studio nello stesso indirizzo, conservando giorno e vista', () => {
  const src = read('personal/src/sezioni/agenda/Agenda.jsx');
  assert.match(src, /const \[unica\] = useState\(\(\) => agendaUnica\(\)\);/);
  assert.match(src, /location\.replace\(agendaDestination\('studio', l\.day \|\| oggi\(\), l\.view \|\| 'settimana', globalThis\.location\)\)/);
  assert.match(src, /return <VistaAgendaPersonal ctx=\{ctx\} \/>;/, 'computer e Android: l\'agenda di Personal resta');
  const m = JSON.parse(read('public/personal-dominio.webmanifest'));
  assert.equal(m.scope, '/', 'dal dominio di Personal l\'app installata comprende /studio');
});

test('scadenze personali come impegni del giorno flottanti', () => {
  const aperte = [];
  const items = scadenzeDelGiorno([{ id: 1, data: '2026-11-15', descrizione: 'Bolletta luce' }, { id: 2, data: '2026-11-16', descrizione: 'Affitto' }], '2026-11-15', (s) => aperte.push(s.id));
  assert.deepEqual(items.map(({ id, title, color }) => ({ id, title, color })), [{ id: 'scadenza-1', title: '€ Bolletta luce', color: '#b45309' }]);
  items[0].onOpen();
  assert.deepEqual(aperte, [1]);
});

test('lettura delle scadenze: archivio separato, nessun nuovo accesso, nessun token preso dall\'indirizzo, solo telefono', () => {
  const lib = read('src/lib/scadenzePersonali.js');
  assert.match(lib, /detectSessionInUrl: false/);
  assert.match(lib, /if \(!data\?\.session\) return \{ collegato: false, scadenze: \[\], bimbe: \[\] \};/); // BIMBE-SCUOLA
  assert.doesNotMatch(lib, /signIn|insert\(|update\(|delete\(|\.upsert\(/, 'sola lettura, nessun accesso');
  assert.match(read('personal/src/lib/archivioConfig.js'), /ARCHIVIO_STORAGE_KEY = 'poliedron-personal-auth'/);
  const agenda = read('src/components/Agenda.jsx');
  assert.match(agenda, /\.\.\.\(isMobile \? scadenzeDelGiorno\(scadenzePersonali, date, apriScadenza\) : \[\]\)/);
  assert.match(agenda, /if \(!isMobile \|\| !personale\) \{ setScadenzePersonali\(\[\]\); setImpegniBimbe\(\[\]\); return undefined; \}\n\s+let vivo = true;\n\s+const carica = \(\) => leggiScadenzePersonali\(\)/);
});

test('finestre a comparsa sul telefono: niente icona Poliedron o dock sopra, campi mai più larghi della finestra', () => {
  const modal = read('src/components/ui/Modal.jsx');
  assert.match(modal, /document\.body\.classList\?\.add\('pol-modale-aperto'\)/);
  assert.match(modal, /if \(openModals === 0\) \{ document\.body\.style\.overflow = overflowBeforeLock; document\.body\.classList\?\.remove\('pol-modale-aperto'\); \}/);
  assert.match(read('src/styles.css'), /body\.pol-modale-aperto \.poliedron-orb, body\.pol-modale-aperto \.poliedron-mobile-dock \{ visibility:hidden !important; pointer-events:none !important; \}/);
  assert.match(read('src/components/PremiumVisualSystem.css'), /\.pol-modal-sheet :is\(input, select, textarea\) \{ min-width: 0; max-width: 100%; box-sizing: border-box; \}/);
  const agenda = read('src/components/Agenda.jsx');
  assert.match(agenda, /useEffect\(\(\) => \(sceltaSlot \? lockPageScroll\(\) : undefined\), \[sceltaSlot\]\);/);
  assert.match(agenda, /title=\{editImp \? 'Modifica impegno' : 'Nuovo impegno personale'\}[^\n]*mobileVariant="sheet"\n[^\n]*\n\s+backdropClassName="agenda-appointment-form-backdrop" sheetClassName="agenda-appointment-form-sheet"/);
  assert.match(read('shared/ricerca/RicercaAgenda.jsx'), /document\.body\.classList\.add\('pol-modale-aperto'\)/);
});

test('etichetta con durata propria imposta la durata del nuovo appuntamento', () => {
  const src = readFileSync(new URL('../src/components/Agenda.jsx', import.meta.url), 'utf8');
  assert.match(src, /F\(\{ tipo: tipo\.nome, colore: tipo\.colore, \.\.\.\(!form\._editId && Number\(tipo\.durata\) > 0 \? \{ durata: Number\(tipo\.durata\) \} : \{\}\) \}\)/);
});
