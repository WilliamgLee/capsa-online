// POST /api/game  {a: aksi, ...}   Header: Authorization: Bearer <Firebase ID token>
// Server dompet & progres. Tidak menyimpan kunci rahasia: tiap panggilan, Vercel memberi "KTP" sementara (OIDC),
// KTP itu ditukar ke Google jadi izin ±1 jam sebagai akun layanan vercel-capsa (hanya boleh ke Realtime Database).
const crypto = require('crypto');
const Game = require('../capsa/game.js');
const DB = 'https://capsa-online-default-rtdb.asia-southeast1.firebasedatabase.app/', PROJECT = 'capsa-online';
const POOL = '//iam.googleapis.com/projects/748038075960/locations/global/workloadIdentityPools/vercel-capsa/providers/vercel';
const SA = 'vercel-capsa@capsa-online.iam.gserviceaccount.com';
let gtok = null, jwks = null;

async function jpost(url, body, hdr) { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...hdr }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('google ' + r.status + ' ' + String((j.error && (j.error.message || j.error_description)) || j.error_description || j.error || '').slice(0, 200)); return j; }
async function googleToken(oidc) {
  if (gtok && gtok.exp > Date.now() + 120000) return gtok.t; if (!oidc) throw new Error('oidc kosong');
  const s = await jpost('https://sts.googleapis.com/v1/token', { grantType: 'urn:ietf:params:oauth:grant-type:token-exchange', audience: POOL, scope: 'https://www.googleapis.com/auth/cloud-platform', requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token', subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt', subjectToken: oidc });
  const a = await jpost('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' + SA + ':generateAccessToken', { scope: ['https://www.googleapis.com/auth/firebase.database', 'https://www.googleapis.com/auth/userinfo.email'], lifetime: '3600s' }, { Authorization: 'Bearer ' + s.access_token });
  gtok = { t: a.accessToken, exp: Date.parse(a.expireTime) }; return gtok.t;
}
// Periksa token login pemain: tanda tangan Google asli, untuk project ini, belum kedaluwarsa.
async function verify(tok) {
  const p = String(tok).split('.'); if (p.length !== 3) return null; let h, c; try { h = JSON.parse(Buffer.from(p[0], 'base64url')); c = JSON.parse(Buffer.from(p[1], 'base64url')); } catch (e) { return null; }
  if (h.alg !== 'RS256') return null;
  if (!jwks || jwks.exp < Date.now() || !jwks.k[h.kid]) { if (jwks && jwks.exp > Date.now() && Date.now() - jwks.at < 60000) return null; const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'); if (!r.ok) throw new Error('jwk'); const j = await r.json(); jwks = { k: Object.fromEntries(j.keys.map(x => [x.kid, x])), at: Date.now(), exp: Date.now() + 36e5 }; }
  const key = jwks.k[h.kid]; if (!key) return null;
  if (!crypto.verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), crypto.createPublicKey({ key, format: 'jwk' }), Buffer.from(p[2], 'base64url'))) return null;
  const n = Date.now() / 1000; if (c.aud !== PROJECT || c.iss !== 'https://securetoken.google.com/' + PROJECT || !(c.exp > n) || !(c.iat < n + 300) || typeof c.sub !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(c.sub)) return null;
  const m = /^([a-z0-9_]{3,16})@pemain\.capsa-online\.app$/.exec(c.email || ''); if (!m) return null;
  return { uid: c.sub, name: typeof c.name === 'string' && c.name.toLowerCase() === m[1] ? c.name : m[1] };
}
function rtdb(tok, base = DB) {
  const H = { Authorization: 'Bearer ' + tok }, J = { ...H, 'Content-Type': 'application/json' }, bad = async (r, w) => { throw new Error('db ' + w + ' ' + r.status + ' ' + (await r.text()).slice(0, 160)); };
  return {
    async get(p) { const r = await fetch(base + p + '.json', { headers: H }); if (!r.ok) await bad(r, 'get'); return r.json(); },
    async old(p, t) { const r = await fetch(base + p + '.json?orderBy=%22t%22&endAt=' + t + '&limitToFirst=100', { headers: H }); if (!r.ok) await bad(r, 'old'); return r.json(); },
    async patch(o) { const r = await fetch(base + '.json?print=silent', { method: 'PATCH', headers: J, body: JSON.stringify(o) }); if (!r.ok) await bad(r, 'patch'); },
    // baca → hitung → tulis HANYA kalau data belum berubah (ETag). Bentrok = ulang dengan data terbaru.
    async tx(p, fn) {
      let r = await fetch(base + p + '.json', { headers: { ...H, 'X-Firebase-ETag': 'true' } }); if (!r.ok) await bad(r, 'tx');
      let cur = await r.json(), tag = r.headers.get('etag');
      for (let i = 0; i < 12; i++) {
        const nv = fn(cur); if (nv === undefined) return { ok: false, val: cur };
        r = await fetch(base + p + '.json', { method: 'PUT', headers: { ...J, 'if-match': tag }, body: JSON.stringify(nv) });
        if (r.ok) return { ok: true, val: nv }; if (r.status !== 412) await bad(r, 'put');
        cur = await r.json(); tag = r.headers.get('etag'); await new Promise(x => setTimeout(x, 20 + Math.random() * 60));
      } throw new Error('db sibuk');
    }
  };
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, e: 'method' });
  const m = /^Bearer ([A-Za-z0-9_\-.]+)$/.exec(req.headers.authorization || ''); if (!m) return res.status(401).json({ ok: false, e: 'auth' });
  let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  try {
    const me = await verify(m[1]); if (!me) return res.status(401).json({ ok: false, e: 'auth' });
    return res.json(await Game.handle(rtdb(await googleToken(req.headers['x-vercel-oidc-token'])), me, Date.now(), b));
  } catch (e) { console.error('game', b && b.a, e && e.message); return res.status(500).json({ ok: false, e: 'server' }); }
};
module.exports.rtdb = rtdb; module.exports.verify = verify;
