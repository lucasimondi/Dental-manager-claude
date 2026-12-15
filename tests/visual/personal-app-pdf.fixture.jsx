// Synthetic-only fixture (PDF-APP): the «Poliedron PDF» app shell. Network is blocked by the runner.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../personal/src/personal.css';
import '../../personal/src/pro.css';
import '../../personal/src/icone-base.css';
import { AppPdf } from '../../personal/src/pdf/AppPdf.jsx';
createRoot(document.getElementById('root')).render(<AppPdf email="test@example.invalid" />);
