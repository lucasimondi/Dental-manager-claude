// TASTIERA-FINESTRE: la finestra condivisa (Modal) con un modulo lungo, per simulare la tastiera.
import React from 'react';
import { createRoot } from 'react-dom/client';
await import('../../src/styles.css'); await import('../../src/styles/designTokens.css'); await import('../../src/components/PremiumVisualSystem.css');
const { default: Modal } = await import('../../src/components/ui/Modal.jsx');
const variant = new URLSearchParams(location.search).get('variant') || 'standard';
const campi = Array.from({ length: 12 }, (_, i) => `Campo ${i + 1}`);
createRoot(document.getElementById('root')).render(
  <Modal title="Nuovo paziente" onClose={() => {}} mobileVariant={variant}>
    {campi.map(c => <label key={c} style={{ display: 'block', marginBottom: 12 }}>{c}<input data-campo={c} style={{ display: 'block', width: '100%', minHeight: 44, fontSize: 16 }} /></label>)}
    <button type="button" data-ultimo>Salva</button>
  </Modal>
);
