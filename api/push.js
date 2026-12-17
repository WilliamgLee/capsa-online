// POST /api/push  {to: uid teman, room: kode meja}   Header: Authorization: Bearer <Firebase ID token>
// Kirim notifikasi undangan ke HP teman. Kunci rahasia VAPID hanya ada di environment Vercel, tidak di kode web.
// Keamanan tanpa Firebase Admin: server membaca database MEMAKAI token si pengirim, jadi rules Firebase yang memutuskan:
//  - users/<uid>/name cuma bisa dibaca pemilik token -> membuktikan token asli dan milik uid itu
//  - push/<to> cuma bisa dibaca kalau penerima sudah menambahkan pengirim sebagai teman
const webpush = require('web-push');
const DB = 'https://capsa-online-default-rtdb.asia-southeast1.firebasedatabase.app';
const last = new Map(); // anti-spam per instance: 1 notifikasi per pasangan pengirim->penerima tiap 20 detik

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ e: 'method' });
  const m = /^Bearer ([A-Za-z0-9_\-.]+)$/.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ e: 'auth' });
  const tok = m[1];
  let uid; try { uid = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()).user_id; } catch (e) { return res.status(401).json({ e: 'auth' }); }
  let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  const to = String(b.to || ''), room = String(b.room || '');
  if (!/^[A-Za-z0-9]{10,40}$/.test(uid || '') || !/^[A-Za-z0-9]{10,40}$/.test(to) || to === uid || !/^(CAPSA|BJACK|REME|REMI|BANT|POKR)-[A-Z2-9]{4}$/.test(room)) return res.status(400).json({ e: 'input' });
  const key = uid + '>' + to, now = Date.now();
  if (now - (last.get(key) || 0) < 20000) return res.status(429).json({ e: 'slow' });
  last.set(key, now); if (last.size > 5000) last.clear();
  const get = async p => { const r = await fetch(DB + '/' + p + '.json?auth=' + encodeURIComponent(tok)); if (!r.ok) throw r.status; return r.json(); };
  let name, subs;
  try { name = await get('users/' + uid + '/name'); } catch (e) { return res.status(401).json({ e: 'token' }); }
  if (typeof name !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(name)) return res.status(401).json({ e: 'token' });
  try { subs = await get('push/' + to); } catch (e) { return res.status(403).json({ e: 'friend' }); }
  if (!subs || typeof subs !== 'object') return res.json({ sent: 0 });
  if (!process.env.VAPID_PRIVATE || !process.env.VAPID_PUBLIC) return res.status(500).json({ e: 'config' });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://capsa-online.vercel.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  const payload = JSON.stringify({ title: 'Undangan main', body: name + ' ngajak kamu main di meja ' + room, url: '/capsa?room=' + room, tag: 'inv-' + room });
  let sent = 0;
  await Promise.all(Object.values(subs).slice(0, 5).map(async s => {
    if (!s || typeof s.endpoint !== 'string' || !s.endpoint.startsWith('https://')) return;
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 120, urgency: 'high' }); sent++; } catch (e) {}
  }));
  res.json({ sent });
};
