import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizzaNavTelefono } from '../src/lib/navTelefono.js';
import { getPoliedronMobileDockLayout } from '../src/lib/poliedron/poliedronMobileDock.js';

const leggi = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('NAV-TELEFONO: solo «barra» e «gemma», default gemma (NAV-GEMMA-DEFAULT); chi ha scelto barra la tiene', () => {
  assert.equal(normalizzaNavTelefono('gemma'), 'gemma');
  assert.equal(normalizzaNavTelefono('barra'), 'barra');
  assert.equal(normalizzaNavTelefono(null), 'gemma');
  assert.equal(normalizzaNavTelefono('altro'), 'gemma');
});

test('NAV-TELEFONO: in «gemma» la gemma riposa in basso a destra e non protegge il fondo', () => {
  const l = getPoliedronMobileDockLayout({ viewportWidth: 412, viewportHeight: 915, orbSize: 64, modo: 'gemma', safeAreaInsets: { top: 0, right: 0, bottom: 20, left: 0 } });
  assert.equal(l.dockedPosition.x, 412 - 14 - 64);
  assert.equal(l.dockedPosition.y, 915 - 20 - 14 - 64);
  assert.equal(l.protectedBottomZone.top, 915);
});

test('NAV-TELEFONO: in «barra» la gemma è al centro della barra a tutta larghezza', () => {
  const l = getPoliedronMobileDockLayout({ viewportWidth: 412, viewportHeight: 915, orbSize: 64, modo: 'barra' });
  assert.equal(l.dockRect.width, 412);
  assert.equal(l.dockRect.bottom, 915);
  assert.equal(l.dockedPosition.x, 412 / 2 - 32);
  assert.ok(l.dockedPosition.y < l.dockRect.top + 32);
});

test('NAV-TELEFONO: senza modo il dock flottante storico non cambia', () => {
  const l = getPoliedronMobileDockLayout({ viewportWidth: 412, viewportHeight: 915, orbSize: 64 });
  assert.ok(l.dockRect.width < 412);
});

test('NAV-TELEFONO: Poliedron non sparisce più nella scheda paziente; nel visore resta la gemma', async () => {
  const css = await leggi('src/components/TelefonoPastello.css');
  assert.doesNotMatch(css, /pol-scheda-aperta/);
  assert.match(css, /body\.pol-rx-aperto \.poliedron-orb \{[^}]*visibility: visible !important/);
});

test('NAV-TELEFONO: scelta in Impostazioni › Aspetto e sezioni nel pannello solo in «gemma»', async () => {
  const imp = await leggi('src/components/Impostazioni.jsx');
  assert.match(imp, /<NavTelefonoScelta \/>/);
  const pol = await leggi('src/components/poliedron/Poliedron.jsx');
  assert.match(pol, /if \(modoTelefono !== 'gemma'\) return null;/);
  assert.match(pol, /sezioni=\{sezioniGemma\}/);
});

test('NAV-TELEFONO: sull\'Agenda il dock resta quello di prima (niente barra a tutta larghezza)', async () => {
  const dock = await leggi('src/components/poliedron/PoliedronMobileDock.jsx');
  assert.match(dock, /page === 'agenda' \? ' poliedron-mobile-dock--agenda' : ' poliedron-mobile-dock--barra'/);
  assert.match(dock, /page === 'agenda' \? null : 'barra'/);
});
