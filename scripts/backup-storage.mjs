// BACKUP-CIFRATO: copies every Supabase Storage object of one project into a
// local folder, for the nightly encrypted backup (.github/workflows/backup-cifrato.yml).
// Usage: node scripts/backup-storage.mjs <destination-folder>
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server-only secret, never logged).
// Prints only counts and sizes, never file names or contents (the repository is public).
import { createClient } from '@supabase/supabase-js';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';

const dest = process.argv[2];
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!dest || !url || !key) { console.error('Uso: SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY richiesti, più la cartella di destinazione.'); process.exit(2); }

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function listAll(bucket, prefix = '') {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`Elenco non riuscito in un bucket: ${error.message}`);
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...await listAll(bucket, path)); // folder
      else files.push(path);
    }
    if (data.length < 1000) return files;
  }
}

function safeJoin(root, ...parts) {
  const out = normalize(join(root, ...parts));
  if (!out.startsWith(normalize(root) + '/') && out !== normalize(root)) throw new Error('Percorso non valido');
  return out;
}

const { data: buckets, error } = await db.storage.listBuckets();
if (error) { console.error(`Bucket non leggibili: ${error.message}`); process.exit(1); }
let count = 0, bytes = 0, failed = 0;
for (const bucket of buckets) {
  const paths = await listAll(bucket.name);
  for (const path of paths) {
    const { data: blob, error: e } = await db.storage.from(bucket.name).download(path);
    if (e || !blob) { failed++; continue; }
    const buf = Buffer.from(await blob.arrayBuffer());
    const target = safeJoin(dest, bucket.name, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, buf);
    count++; bytes += buf.length;
  }
}
console.log(`Storage: ${buckets.length} bucket, ${count} file, ${(bytes / 1048576).toFixed(1)} MB, ${failed} non scaricati`);
if (failed) process.exit(1);
