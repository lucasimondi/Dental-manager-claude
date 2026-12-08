# Telefono · inventario funzioni (oggi → nuova grafica)

Regola PO 2026-12-08: nella nuova grafica **non si toglie nulla**; si riorganizza. Agenda esclusa per ora («per adesso lasciamo stare agenda»).
Fonte: codice su master 83443c9 (StudioHome, Pazienti, SchedaPaz, PatientDentalOverview, PatientWorkspaceV2, Incassi, utils NAV/dock). Ogni riga diventa un controllo nel test automatico della pagina rifatta.

## Navigazione
| Oggi | Nuova grafica |
|---|---|
| Dock a 5 posizioni personalizzabile in Impostazioni (slot + voci del menu, stile icone), Home sempre presente | Stessa personalizzazione, stessi slot; solo grafica nuova (barra pastello). Niente voce fissa imposta da noi |
| Menu: Pazienti, Piani, Incassi, Listino, Richiami, Attività, Spese, Archivio documenti, Poliedron, Agente AI, Impostazioni (+ Preventivi, Note, Password, WhatsApp, Chat, Controllo, Agenda) | Tutte le voci, raggruppate: Cura (Piani, Preventivi, Richiami, Listino) · Cassa (Incassi, Spese, Controllo) · Comunicazione (WhatsApp, Chat, Agente AI) · Studio (Attività, Note, Password, Archivio documenti, Poliedron, Impostazioni). Ricerca nel menu |
| Poliedro flottante (bottone menu) | Resta se lo studio usa lo slot centrale «menu»; nascosto sui visori a tutto schermo |

## Home
| Oggi | Nuova grafica |
|---|---|
| Data, titolo, pulsante Impostazioni | Uguale |
| Ricerca pazienti e sezioni con risultati (paziente con telefono, sezione) | Uguale |
| Pulsante + Crea (foglio) | Uguale |
| Azioni rapide: Appuntamento, Paziente, Ricetta, Preventivo, Incasso, Spesa (se attiva), Documento/Acquisisci | Riga di azioni rapide mantenuta (scorre orizzontale) |
| Oggi in studio: conteggio, da confermare, lista con Prossimo/Da confermare, «e N più tardi», link Agenda | Uguale |
| Da seguire: richiami scaduti, richiami oggi, da confermare 7 gg, pagamenti scaduti; «Tutto sotto controllo» | Uguale |
| Carte Pazienti e Incassi (incassato oggi) | Uguale |
| Griglia «Il tuo studio» con le altre sezioni | Uguale |

## Pazienti
| Oggi | Nuova grafica |
|---|---|
| Ricerca nome/CF/telefono con cancella | Uguale |
| Nuovo paziente (o «Limite raggiunto») | Pulsante + in testata, stesso blocco limite |
| Panoramiche (importazione in blocco, solo dentistico) | Voce in «⋯ Altro» della testata |
| Numeri: nuovi mese, nuovi anno, preventivi accettati / in attesa / rifiutati | Riga di riquadri compatti scorrevole sopra l'elenco |
| Elenco pazienti → scheda | Uguale, con iniziali e stato |

## Scheda paziente (classica)
| Oggi | Nuova grafica |
|---|---|
| Indietro, Nuova ricetta, Anamnesi (mancante/allarme/ok), Modifica paziente | Testata: indietro, Modifica; chip Anamnesi colorato; Ricetta nelle azioni |
| Chiama, WhatsApp (se abilitato) | Uguale |
| Riepilogo: Piani, Pagato, Da pagare, Visite (cliccabili) | 4 riquadri nella carta in alto, cliccabili |
| Fissa prossimo nell'agenda | Pulsante nella carta in alto |
| Sezioni: Scheda/Info, Ricetta, Anamnesi, Piani, Preventivi, Impianti*, Panoramiche*, Fisioterapia**, Pagamenti, Foto, Agenda, Documenti, Privacy*** | Griglia di riquadri con TUTTE le sezioni (fino a 13) |
| Info dentistico: odontogramma, selezione rapida denti, aggiungi prestazione, filtri prestazioni, preventivo e fattura dalle prestazioni | Sezione «Denti e cure», invariata nel contenuto |
| Piani: + Nuovo piano, Preventivo | Uguale |
| Pagamenti: + Registra pagamento, collega pagamento a un piano | Uguale |
| Documenti: Nuova ricetta, Documento medico, Fattura/rimborso, Nuovo consenso | Uguale |
\* solo dentistico · ** se abilitata · *** solo amministratore

Scheda 2.0 (se attiva): stesse regole; schede Info, Piani, Preventivi, Timeline, Foto, Panoramiche, Documenti, Agenda + barra «Crea rapidamente», copia CF.

## Incassi
| Oggi | Nuova grafica |
|---|---|
| Periodo: Questo mese / Quest'anno | Selettore in alto |
| Ordina: importo più alto / attesa più lunga | Tendina sopra «Saldi aperti» |
| Allega foto o PDF (estratto conto → seleziona righe → registra) | Azione in «⋯» della testata e nel + |
| Registra da incassare, Registra incasso | + Incasso in testata; «Da incassare» nel foglio Crea |
| Riquadri totali | Carta gradiente + 2 riquadri |
| Pagamenti da assegnare (scegli piano → Assegna) | Sezione in evidenza, appare solo se ce ne sono |
| Saldi aperti con Incassa | Sezione con Incassa per riga |
| Incassi registrati con Elimina | Elenco, Elimina con conferma |
| Pagamenti studio / esterni (collaborazioni), dove attivi | Selettore Studio / Esterni |
