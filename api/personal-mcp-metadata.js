import { personalConfig, personalMetadata } from '../server/personalMcp.js';
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).end();
  try { return res.status(200).json(personalMetadata(personalConfig(process.env))); }
  catch { return res.status(503).json({ error: 'Connettore Personal non ancora configurato.' }); }
}
