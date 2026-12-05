// Millisecondi che mancano alla prossima mezzanotte locale.
export function msAllaMezzanotte(ora = new Date()) {
  const domani = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate() + 1);
  return domani.getTime() - ora.getTime();
}
