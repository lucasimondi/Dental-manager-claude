// CALL-DA-EMAIL (2026-11-30, Luca: "Puoi fare un modo che prenda le call in automatico dalle mail conferme?"):
// gli inviti .ics con un link di videochiamata diventano impegni in agenda con il link nelle note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { console, JSON, Date, Math, String, Number, Array, Object, RegExp, Error, Intl, encodeURIComponent };
vm.createContext(ctx);
vm.runInContext(readFileSync('poliedron/archivio/Code.gs', 'utf8'), ctx);
const ADESSO = new Date('2026-11-30T21:00:00Z');
const daIcs = (t) => ctx.leggiIcs_(t).map((ev) => ctx.impegnoDaIcs_(ev, ADESSO));

const IMPRESS = `BEGIN:VCALENDAR\r
VERSION:2.0\r
PRODID:icalendar-ruby\r
BEGIN:VEVENT\r
UID:acbaa003-4c55-4f55-9c48-de13e9f43841\r
DTSTART:20261201T110000Z\r
DTEND:20261201T113000Z\r
DESCRIPTION:Sede: Google Meet\\n\\nPartecipa alla riunione video: https://car\r
 eers.smile2impress.com/it/video_meetings/729a1f2d-3e46-43cc-a0f8-b4ee6dad5\r
 43b\\n\\nDettagli riunione: https://careers.smile2impress.com/it/schedule/51\r
 97ca8b-90b0-46e3-9f0e-e3a9eb27d95b\r
LOCATION:https://careers.smile2impress.com/it/video_meetings/729a1f2d-3e46-\r
 43cc-a0f8-b4ee6dad543b\r
ORGANIZER;CN=Nicoló Adamo:mailto:nicolo.adamo@smile2impress.com\r
SEQUENCE:1796069109\r
SUMMARY:Screening call | Impress\r
BEGIN:VALARM\r
ACTION:AUDIO\r
TRIGGER:-PT30M\r
DESCRIPTION:Promemoria https://zoom.us/j/999\r
END:VALARM\r
END:VEVENT\r
END:VCALENDAR\r
`;

test('conferma Impress: domani 12:00–12:30 (ora di Roma) con il link della videochiamata', () => {
  const [r] = daIcs(IMPRESS);
  assert.equal(r.titolo, 'Screening call | Impress');
  assert.equal(r.data_inizio, '2026-12-01');
  assert.equal(r.data_fine, '2026-12-01');
  assert.equal(r.ora_inizio, '12:00');
  assert.equal(r.ora_fine, '12:30');
  assert.equal(r.tutto_il_giorno, false);
  assert.equal(r._link, 'https://careers.smile2impress.com/it/video_meetings/729a1f2d-3e46-43cc-a0f8-b4ee6dad543b');
  assert.match(r.note, /^Link call: https:\/\/careers\.smile2impress\.com\/it\/video_meetings\/729a1f2d/);
  assert.equal(r._uid, 'acbaa003-4c55-4f55-9c48-de13e9f43841');
  assert.equal(r.visibile_studio, true);
});

test('Google Meet con TZID, ora legale e X-GOOGLE-CONFERENCE', () => {
  const [r] = daIcs(`BEGIN:VCALENDAR
METHOD:REQUEST
BEGIN:VEVENT
DTSTART;TZID=Europe/Rome:20270615T093000
DTEND;TZID=Europe/Rome:20270615T101500
UID:abc@google.com
SUMMARY:Riunione fornitore
LOCATION:Sala riunioni
X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij
END:VEVENT
END:VCALENDAR`);
  assert.equal(r.ora_inizio, '09:30');
  assert.equal(r.ora_fine, '10:15');
  assert.equal(r._link, 'https://meet.google.com/abc-defg-hij');
});

test('Teams con fuso di New York convertito in ora di Roma', () => {
  const [r] = daIcs(`BEGIN:VEVENT
DTSTART;TZID=America/New_York:20270110T090000
DTEND;TZID=America/New_York:20270110T100000
UID:teams-1
SUMMARY:Call USA
DESCRIPTION:Join: https://teams.microsoft.com/l/meetup-join/19%3ameeting_X/0?context=1.
END:VEVENT`);
  assert.equal(r.data_inizio, '2027-01-10');
  assert.equal(r.ora_inizio, '15:00');
  assert.equal(r._link, 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_X/0?context=1');
});

test('annullata, passata o senza link', () => {
  const [annullata] = daIcs(IMPRESS.replace('BEGIN:VEVENT', 'METHOD:CANCEL\r\nBEGIN:VEVENT').replace('VERSION:2.0', 'VERSION:2.0\r\nMETHOD:CANCEL'));
  assert.equal(annullata._annullata, true);
  assert.match(annullata.titolo, /^Annullata – /);
  assert.equal(daIcs(IMPRESS.replace(/20261201T11/g, '20261101T11'))[0], null);
  assert.equal(daIcs(`BEGIN:VEVENT
DTSTART:20261210T080000Z
UID:x
SUMMARY:Sopralluogo
LOCATION:Via Roma 1, Cuneo
END:VEVENT`)[0], null);
});

test('evento di un giorno intero: la fine del .ics è il giorno dopo', () => {
  const [r] = daIcs(`BEGIN:VEVENT
DTSTART;VALUE=DATE:20261205
DTEND;VALUE=DATE:20261206
UID:g
SUMMARY:Webinar
URL:https://zoom.us/j/123456
END:VEVENT`);
  assert.equal(r.tutto_il_giorno, true);
  assert.equal(r.data_inizio, '2026-12-05');
  assert.equal(r.data_fine, '2026-12-05');
  assert.equal(r.ora_inizio, null);
});

test('script: nessuna chiave nel repo, parte da elabora, notifica una volta sola', () => {
  const code = readFileSync('poliedron/archivio/Code.gs', 'utf8');
  assert.match(code, /callDaEmail_\(Date\.now\(\) \+ CALL_STUDIO\.MS\)/);
  assert.match(code, /getProperty\('STUDIO_CALL_TOKEN'\)/);
  assert.match(code, /rpc\/call_da_email/);
  const sql = readFileSync('supabase/migrations/20261130210000_call_da_email.sql', 'utf8');
  assert.match(sql, /security definer/);
  assert.match(sql, /revoke all on public\.call_email_gettone from anon, authenticated/);
  assert.match(sql, /like 'Link call: http%'/);
  assert.doesNotMatch(code, /sb_secret_|service_role"?\s*[:=]\s*['"]ey/);
  const fn = readFileSync('supabase/archivio/functions/notifiche-personal/index.ts', 'utf8');
  assert.match(fn, /push_messaggi/);
  assert.match(fn, /inviato_il/);
});
