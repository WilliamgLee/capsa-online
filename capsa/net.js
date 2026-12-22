// net.js — lapisan sinkronisasi data.
// Game tidak bicara langsung ke Firebase. Game memanggil Net: get/set/update/push/on.
// Ada 2 "mesin" dengan perilaku sama:
//  - firebase : Firebase Realtime Database (kalau firebase-config.js sudah diisi).
//  - local    : uji coba tanpa internet. Data disimpan di memori + localStorage, dan
//               dikirim antar-tab lewat BroadcastChannel. Hanya bisa main antar-tab
//               di browser yang sama. Berguna untuk tes sebelum Firebase siap.
// Mesin lokal sengaja meniru "keanehan" Firebase: null dihapus, objek kosong hilang,
// objek berkunci 0,1,2 dibaca sebagai array. Jadi bug yang muncul di Firebase juga
// muncul saat tes lokal.
(function () {
  const isIdx = k => /^(0|[1-9]\d*)$/.test(k);
  // Ubah nilai seperti cara Firebase menyimpannya. undefined = "tidak ada".
  function toFb(v) {
    if (v === null || v === undefined) return undefined;
    if (typeof v === 'number') return isFinite(v) ? v : undefined;
    if (typeof v !== 'object') return v;
    const o = {}; let n = 0;
    for (const k of Object.keys(v)) { const c = toFb(v[k]); if (c !== undefined) { o[k] = c; n++; } }
    return n ? o : undefined;
  }
  // Ubah nilai seperti cara Firebase mengembalikannya (val()).
  function fromFb(v) {
    if (v === undefined || v === null) return null;
    if (typeof v !== 'object') return v;
    const ks = Object.keys(v); let max = -1, all = ks.length > 0;
    for (const k of ks) { if (isIdx(k)) max = Math.max(max, +k); else { all = false; break; } }
    if (all && ks.length * 2 > max + 1) {
      const a = new Array(max + 1).fill(null);
      for (const k of ks) a[+k] = fromFb(v[k]);
      return a;
    }
    const o = {}; for (const k of ks) o[k] = fromFb(v[k]); return o;
  }
  const norm = v => fromFb(toFb(v));
  const parts = p => p.split('/').filter(Boolean);
  // Firebase Auth butuh format email; username diubah jadi email palsu (tidak pernah dikirimi email).
  const emailOf = n => n.toLowerCase() + '@pemain.capsa-online.app';
  const pushId = () => Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 8);

  const nap = ms => new Promise(r => setTimeout(r, ms));
  // ---------- mesin lokal ----------
  function Local() {
    const KEY = 'capsa-localdb';
    let T = {};
    try { T = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    const ch = 'BroadcastChannel' in window ? new BroadcastChannel(KEY) : null;
    const subs = new Set(), dis = [];
    let gotSnap = false, queued = false, saveT = 0, readyFn;
    // tunggu sebentar snapshot dari tab lain (localStorage bisa sedikit tertinggal)
    const ready = new Promise(r => { readyFn = r; setTimeout(r, ch ? 400 : 0); });

    const getAt = p => { let n = T; for (const k of parts(p)) { if (!n || typeof n !== 'object') return undefined; n = n[k]; } return n; };
    function setAt(p, v) {
      const ks = parts(p); v = toFb(v);
      if (!ks.length) { T = v && typeof v === 'object' ? v : {}; return; }
      const stack = []; let n = T;
      for (let i = 0; i < ks.length - 1; i++) {
        const k = ks[i];
        if (!n[k] || typeof n[k] !== 'object') { if (v === undefined) return; n[k] = {}; }
        stack.push([n, k]); n = n[k];
      }
      const last = ks[ks.length - 1];
      if (v === undefined) delete n[last]; else n[last] = v;
      for (let i = stack.length - 1; i >= 0; i--) { const [par, k] = stack[i]; if (!Object.keys(par[k]).length) delete par[k]; else break; }
    }
    function fireAll() {
      queued = false;
      for (const s of subs) {
        const j = JSON.stringify(fromFb(getAt(s.path)));
        if (j !== s.last) { s.last = j; try { s.cb(JSON.parse(j)); } catch (e) { console.error(e); } }
      }
    }
    const fire = () => { if (!queued) { queued = true; setTimeout(fireAll, 0); } };
    function persist() { if (saveT) return; saveT = setTimeout(() => { saveT = 0; try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) {} }, 150); }
    function apply(ops) { for (const [p, v] of ops) setAt(p, v); persist(); fire(); }
    function write(ops) { apply(ops); if (ch) ch.postMessage({ t: 'ops', ops: JSON.parse(JSON.stringify(ops.map(([p, v]) => [p, v === undefined ? null : v]))) }); }
    if (ch) {
      ch.onmessage = e => {
        const m = e.data;
        if (m.t === 'ops') apply(m.ops);
        else if (m.t === 'hello') ch.postMessage({ t: 'snap', tree: T });
        else if (m.t === 'snap' && !gotSnap) { gotSnap = true; T = m.tree || {}; persist(); fire(); readyFn(); }
      };
      ch.postMessage({ t: 'hello' });
    }
    addEventListener('pagehide', () => { if (dis.length) write(dis.splice(0)); });
    // Akun versi lokal (hanya untuk uji): username + hash password di localStorage.
    const AK = 'capsa-localauth', authSubs = [];
    let me = null;
    try { me = JSON.parse(localStorage.getItem(AK + ':me')); } catch (e) {}
    const accts = () => { try { return JSON.parse(localStorage.getItem(AK)) || {}; } catch (e) { return {}; } };
    const hash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
    const setMe = u => { me = u; try { localStorage.setItem(AK + ':me', JSON.stringify(u)); } catch (e) {} authSubs.forEach(f => f(me)); };
    const err = code => { const e = new Error(code); e.code = code; return e; };
    const auth = {
      user: () => me,
      onChange: cb => { authSubs.push(cb); setTimeout(() => cb(me), 0); },
      async signUp(name, pw) {
        const a = accts(), k = name.toLowerCase();
        if (a[k]) throw err('auth/email-already-in-use');
        if (pw.length < 6) throw err('auth/weak-password');
        a[k] = { uid: 'L' + pushId(), name, h: await hash(k + ':' + pw) };
        localStorage.setItem(AK, JSON.stringify(a)); setMe({ uid: a[k].uid, name });
      },
      async signIn(name, pw) {
        const a = accts()[name.toLowerCase()];
        if (!a || a.h !== await hash(name.toLowerCase() + ':' + pw)) throw err('auth/invalid-credential');
        setMe({ uid: a.uid, name: a.name });
      },
      async changePw(o, n) {
        const a = accts(), k = me.name.toLowerCase();
        if (!a[k] || a[k].h !== await hash(k + ':' + o)) throw err('auth/invalid-credential');
        a[k].h = await hash(k + ':' + n); localStorage.setItem(AK, JSON.stringify(a));
      },
      async signOut() { setMe(null); }
    };
    return {
      kind: 'local', auth,
      // tiruan server /api/game: logika yang sama (game.js), satu per satu antar-tab
      api: b => navigator.locks.request('capsa-api', async () => {
        await ready; await nap(60); const srv = f => { window.__srv = true; try { return f(); } finally { window.__srv = false; } };
        const db = {
          get: async p => fromFb(getAt(p)),
          old: async (p, t) => Object.fromEntries(Object.entries(fromFb(getAt(p)) || {}).filter(e => e[1].t <= t)),
          tx: async (p, fn) => { const cur = fromFb(getAt(p)), v = fn(cur); if (v === undefined) return { ok: false, val: cur }; srv(() => write([[p, v]])); return { ok: true, val: v }; },
          patch: async o => { srv(() => write(Object.entries(o))); }
        };
        const r = await Game.handle(db, { uid: me.uid, name: me.name }, Date.now(), JSON.parse(JSON.stringify(b))); await nap(40); return r;
      }),
      now: () => Date.now(),
      get: p => ready.then(() => fromFb(getAt(p))),
      last: (p, n) => ready.then(() => Object.fromEntries(Object.entries(fromFb(getAt(p)) || {}).sort((a, b) => a[1].t - b[1].t).slice(-n))),
      before: (p, c, v, n) => ready.then(() => Object.fromEntries(Object.entries(fromFb(getAt(p)) || {}).filter(e => e[1][c] <= v).slice(0, n))),
      set: (p, v) => { write([[p, v]]); return Promise.resolve(); },
      update: (p, o) => { write(Object.entries(o).map(([k, v]) => [p ? p + '/' + k : k, v])); return Promise.resolve(); },
      remove: p => { write([[p, null]]); return Promise.resolve(); },
      push: (p, v) => { const k = pushId(); write([[p + '/' + k, v]]); return k; },
      add: async (p, v) => { const k = pushId(); write([[p + '/' + k, v]]); return k; },
      claim: async p => { const v = getAt(p); if (v === undefined) return null; write([[p, null]]); return fromFb(v); },
      on: (p, cb) => { const s = { path: p, cb, last: undefined }; subs.add(s); fire(); return () => subs.delete(s); },
      onConnected: cb => { setTimeout(() => cb(true), 0); },
      onDisconnect: (p, v) => { dis.push([p, v]); },
      cancelDisconnect: () => { dis.length = 0; },
      cleanup: () => {
        const rooms = T.rooms || {}, now = Date.now();
        const old = Object.keys(rooms).filter(k => !rooms[k].meta || rooms[k].meta.expires < now);
        if (old.length) write(old.map(k => ['rooms/' + k, null]));
      }
    };
  }

  // ---------- mesin Firebase ----------
  async function Fire(cfg) {
    const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
    const [A, D, U] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-database.js'), import(base + 'firebase-auth.js')]);
    const app = A.initializeApp(cfg);
    // App Check: reCAPTCHA Enterprise menilai pengunjung diam-diam, lalu Firebase memberi token.
    // Kalau enforcement dinyalakan, permintaan daftar/login/database tanpa token ditolak (script bot langsung ke API mentok).
    // Hanya di domain asli: key reCAPTCHA cuma terdaftar untuk capsa-online.vercel.app.
    if (window.APPCHECK_SITE_KEY && location.hostname === 'capsa-online.vercel.app') {
      try {
        // Firebase menyimpan token + "tahan dulu" (backoff) App Check di IndexedDB browser. Yang sempat gagal saat peluncuran
        // (mis. CSP lama) bisa tertahan sampai 1 hari -> login gagal di browser biasa tapi bisa di incognito. Bersihkan sekali.
        try {
          if (!localStorage.getItem('ac-wipe1')) {
            await new Promise(r => { const q = indexedDB.deleteDatabase('firebase-app-check-database'); q.onsuccess = q.onerror = q.onblocked = () => r(); setTimeout(r, 1500); });
            localStorage.setItem('ac-wipe1', '1');
          }
        } catch (e) {}
        const C = await import(base + 'firebase-app-check.js');
        const ac = C.initializeAppCheck(app, { provider: new C.ReCaptchaEnterpriseProvider(window.APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
        // simpan hasil pengambilan token, supaya kalau login gagal, penyebabnya bisa ditampilkan
        window.__acCheck = () => C.getToken(ac, false).then(() => 'ok', e => (e && (e.code || e.message)) || String(e));
      } catch (e) { console.warn('App Check gagal dimuat', e); }
    }
    const db = D.getDatabase(app);
    const fa = U.getAuth(app); // sesi login disimpan browser (IndexedDB), tetap masuk walau web ditutup
    const toUser = u => u && { uid: u.uid, name: u.displayName || (u.email || '').split('@')[0] };
    const authSubs = []; let ready = false, cur = null, signingUp = false;
    // saat daftar, tahan kabar login sampai username (displayName) tersimpan
    U.onAuthStateChanged(fa, u => { ready = true; cur = toUser(u); if (!signingUp) authSubs.forEach(f => f(cur)); });
    const auth = {
      user: () => cur,
      onChange: cb => { authSubs.push(cb); if (ready) setTimeout(() => cb(cur), 0); },
      async signUp(name, pw) {
        signingUp = true;
        try {
          const c = await U.createUserWithEmailAndPassword(fa, emailOf(name), pw);
          await U.updateProfile(c.user, { displayName: name });
          cur = toUser(c.user);
        } finally { signingUp = false; }
        authSubs.forEach(f => f(cur));
      },
      async signIn(name, pw) { await U.signInWithEmailAndPassword(fa, emailOf(name), pw); },
      async changePw(o, n) { // Firebase minta password lama dulu (bukti ini benar pemiliknya)
        const u = fa.currentUser;
        await U.reauthenticateWithCredential(u, U.EmailAuthProvider.credential(u.email, o));
        await U.updatePassword(u, n);
      },
      signOut: () => U.signOut(fa),
      token: () => fa.currentUser ? fa.currentUser.getIdToken() : Promise.resolve(null)
    };
    const R = p => p ? D.ref(db, p) : D.ref(db); // '' = akar database (untuk update banyak lokasi sekaligus)
    let off = 0;
    D.onValue(R('.info/serverTimeOffset'), s => { off = s.val() || 0; });
    const clean = v => { const c = toFb(v); return c === undefined ? null : c; };
    const dis = [];
    return {
      kind: 'firebase', auth,
      // server Vercel: token login dikirim di header, server yang memeriksa dan menghitung
      async api(b) {
        const t = fa.currentUser && await fa.currentUser.getIdToken(); if (!t) throw new Error('belum login');
        const r = await fetch('/api/game', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(b) });
        const j = await r.json().catch(() => null); if (!j) throw new Error('server ' + r.status); return j;
      },
      now: () => Date.now() + off, // jam server, supaya batas waktu sama di semua HP
      get: p => D.get(R(p)).then(s => s.val()),
      last: (p, n) => D.get(D.query(R(p), D.orderByChild('t'), D.limitToLast(n))).then(s => s.val()), // n data terakhir menurut waktu
      before: (p, c, v, n) => D.get(D.query(R(p), D.orderByChild(c), D.endAt(v), D.limitToFirst(n))).then(s => s.val()),
      set: (p, v) => D.set(R(p), clean(v)),
      update: (p, o) => { const c = {}; for (const k in o) c[k] = clean(o[k]); return D.update(R(p), c); },
      remove: p => D.remove(R(p)),
      push: (p, v) => { const r = D.push(R(p)); D.set(r, clean(v)); return r.key; },
      add: async (p, v) => { const r = D.push(R(p)); await D.set(r, clean(v)); return r.key; },
      // ambil nilai lalu hapus dalam satu transaksi: hanya satu perangkat yang "dapat"
      claim: async p => { let got = null; const r = await D.runTransaction(R(p), cur => { got = cur; return null; }); return r.committed ? got : null; },
      on: (p, cb) => D.onValue(R(p), s => cb(s.val()), err => console.warn('Firebase', p, err.message)),
      onConnected: cb => D.onValue(R('.info/connected'), s => cb(!!s.val())),
      onDisconnect: (p, v) => { const od = D.onDisconnect(R(p)); dis.push(od); return v === null ? od.remove() : od.set(clean(v)); },
      cancelDisconnect: () => { dis.splice(0).forEach(o => { try { o.cancel(); } catch (e) {} }); },
      cleanup: async () => { // hapus meja kedaluwarsa (paket gratis tidak punya TTL otomatis)
        try {
          const q = D.query(R('rooms'), D.orderByChild('meta/expires'), D.endAt(Date.now() + off), D.limitToFirst(10));
          const s = await D.get(q);
          s.forEach(c => { D.remove(c.ref).catch(() => {}); });
        } catch (e) {}
      }
    };
  }

  let inst = null;
  window.Net = {
    norm,
    configured() {
      const c = window.FIREBASE_CONFIG;
      return !!(c && c.apiKey && c.databaseURL && !/ISI|TEMPEL/i.test(c.apiKey + c.databaseURL));
    },
    init() {
      if (!inst) inst = (this.configured() ? Fire(window.FIREBASE_CONFIG) : Promise.resolve(Local()))
        .catch(e => { console.warn('Firebase gagal dimuat, pakai mode lokal', e); const l = Local(); l.failed = String(e && e.message || e);
          // di web asli jangan pura-pura jadi "server lokal": login ditolak dengan pesan jelas
          if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
            const no = async () => { const x = new Error('net/down'); x.code = 'net/down'; throw x; };
            Object.assign(l.auth, { user: () => null, onChange: cb => { setTimeout(() => cb(null), 0); }, signUp: no, signIn: no, changePw: no });
          }
          return l; });
      return inst;
    }
  };
})();
