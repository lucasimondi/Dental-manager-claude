import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// LOGOUT-LOCALE (PO 2026-12-13): in supabase-js v2 signOut() defaults to
// scope 'global', which revokes EVERY session of the user in auth.sessions,
// OAuth connector sessions included (Claude, ChatGPT): the MCP connector then
// stops working. App logout must close only the current session; an assistant
// is disconnected from /connector/setup (grant revocation).
const root = fileURLToPath(new URL('..', import.meta.url));
const DIRS = ['src', 'personal/src', 'poliedron', 'server', 'api', 'supabase/functions', 'shared'];
const EXT = /\.(m?js|jsx|ts|tsx|html)$/;

function files(dir) {
  let out = [];
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (name === 'node_modules' || name === 'dist') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out = out.concat(files(p));
    else if (EXT.test(name)) out.push(p);
  }
  return out;
}

const calls = DIRS.flatMap((d) => files(join(root, d))).flatMap((f) => {
  const src = readFileSync(f, 'utf8');
  return [...src.matchAll(/\.signOut\(([^)]*)\)/g)].map((m) => ({ file: relative(root, f), args: m[1].trim() }));
});

test('there are signOut calls to check (the scan is not empty)', () => {
  assert.ok(calls.length >= 7, `found only ${calls.length} signOut calls`);
});

test('every signOut uses scope local (no implicit or explicit global)', () => {
  const wrong = calls.filter((c) => !/^\{\s*scope:\s*'local'\s*\}$/.test(c.args));
  assert.deepEqual(wrong, [], 'signOut without { scope: \'local\' } would revoke the assistant connectors');
});

test('the studio logout in src/App.jsx uses scope local', () => {
  const app = readFileSync(join(root, 'src/App.jsx'), 'utf8');
  const start = app.indexOf('const handleLogout = async () => {');
  const body = app.slice(start, app.indexOf('\n  };', start));
  assert.match(body, /await supabase\.auth\.signOut\(\{ scope: 'local' \}\);/);
});
