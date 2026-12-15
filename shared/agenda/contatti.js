// AGENDA-GRUPPO-ELENCO: link Chiama e WhatsApp per un numero di telefono (stesse regole di Studio:
// tel come normalizePhoneForTel, WhatsApp come whatsappLink della chat pazienti). null se inutilizzabile.
export function linkTelefono(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const n = raw.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  return /^\+?\d{5,}$/.test(n) ? `tel:${n}` : null;
}

export function linkWhatsApp(value, testo = '') {
  let d = String(value || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length < 6) return null;
  if (!d.startsWith('39') || d.length <= 10) d = `39${d}`;
  return `https://wa.me/${d}${testo ? `?text=${encodeURIComponent(testo)}` : ''}`;
}
