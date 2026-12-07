import { registraIngresso } from './pdf/ingresso.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
import './personal.css';
import './pro.css';
import './icone-base.css';
import './personale.css'; // PERSONALE-HOME: Home Personale e stile coordinato di Conti
import { AspettoProvider } from './Aspetto.jsx';
import { applicaAspetto, leggiAspetto, storageAspetto } from './lib/aspetto.js';
import App from './App.jsx';
import { isPersonalConsentPath } from './lib/oauthConsent.js';
import OAuthConsent from './OAuthConsent.jsx';
import { eScan, identitaScan } from './lib/scan.js';
import { ePdfApp, identitaPdf } from './lib/appPdf.js';
import { appCosaDaIndirizzo, identitaAppCosa } from './lib/appCose.js';

const consenso = isPersonalConsentPath(window.location.pathname);
if (eScan()) identitaScan(); // SCAN-HOME: nome, icona e manifest propri per l'installazione sulla Home
if (ePdfApp()) identitaPdf(); // PDF-APP: nome, icona e manifest di «Poliedron PDF»
if (appCosaDaIndirizzo()) identitaAppCosa(appCosaDaIndirizzo()); // APP-AUTO-CASA-SALUTE: idem per Auto, Casa, Salute
if (!consenso) void registraIngresso().catch(() => { /* File picker remains available without service workers. */ });
if (!consenso) applicaAspetto(document.documentElement, leggiAspetto(storageAspetto()));
createRoot(document.getElementById('root')).render(<React.StrictMode>{consenso ? <OAuthConsent /> : <AspettoProvider><App /></AspettoProvider>}</React.StrictMode>);
