import { quoteJpgFiles } from './quoteFiles.js';
// Le pagine del PDF diventano immagini a tutta pagina e si stampa la finestra dell'app: funziona anche
// su iPhone e Android, dove un PDF in un riquadro nascosto non si stampa.
// L'app Android (WebView) non ha la stampa: si passa dal menu Condividi, che ha la voce Stampa.
export const puoStampare = (nav = navigator) => typeof window.print === 'function' && !/; wv\)/.test(nav.userAgent || '');
export async function stampaPdf(pdf) {
  const pagine = await quoteJpgFiles(pdf), indirizzi = pagine.map((f) => URL.createObjectURL(f));
  const foglio = document.createElement('div'); foglio.className = 'stampa-pdf';
  const stile = document.createElement('style');
  stile.textContent = '.stampa-pdf{display:none}@media print{@page{size:A4;margin:0}html,body{height:auto!important;overflow:visible!important;margin:0!important;background:#fff!important}body>*:not(.stampa-pdf){display:none!important}.stampa-pdf{display:block!important}.stampa-pdf img{display:block;width:100%;height:auto;break-after:page}.stampa-pdf img:last-child{break-after:auto}}';
  for (const src of indirizzi) { const img = new Image(); img.alt = ''; img.src = src; foglio.append(img); }
  document.body.append(stile, foglio);
  await Promise.all([...foglio.children].map((img) => img.decode().catch(() => {})));
  let tolto = false;
  const togli = () => { if (tolto) return; tolto = true; foglio.remove(); stile.remove(); indirizzi.forEach((u) => URL.revokeObjectURL(u)); };
  window.addEventListener('afterprint', () => setTimeout(togli, 500), { once: true });
  setTimeout(togli, 180000);
  window.print();
}
