// BIMBE-COMPLETA: il pallino di una bimba: colore suo, iniziale e simbolo scelti da lei.
import { coloreBimba, inizialeBimba } from '../lib/bimbeScuola.js';
import { segnoSimbolo, simboloDi } from '../lib/bimbeCasa.js';

export function Bimba({ s, piccolo = false, grande = false }) {
  const segno = segnoSimbolo(simboloDi(s));
  return <span className={`pp-bc-bimba${piccolo ? ' piccolo' : ''}${grande ? ' grande' : ''}`} style={{ '--c': coloreBimba(s) }} aria-hidden="true">
    {inizialeBimba(s)}{segno && <i>{segno}</i>}
  </span>;
}
