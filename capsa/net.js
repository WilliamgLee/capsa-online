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
  const pushId = () => Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 8);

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
    return {
      kind: 'local',
      now: () => Date.now(),
      get: p => ready.then(() => fromFb(getAt(p))),
      set: (p, v) => { write([[p, v]]); return Promise.resolve(); },
      update: (p, o) => { write(Object.entries(o).map(([k, v]) => [p + '/' + k, v])); return Promise.resolve(); },
      remove: p => { write([[p, null]]); return Promise.resolve(); },
      push: (p, v) => { const k = pushId(); write([[p + '/' + k, v]]); return k; },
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
    const [A, D] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-database.js')]);
    const app = A.initializeApp(cfg);
    const db = D.getDatabase(app);
    const R = p => D.ref(db, p);
    let off = 0;
    D.onValue(R('.info/serverTimeOffset'), s => { off = s.val() || 0; });
    const clean = v => { const c = toFb(v); return c === undefined ? null : c; };
    const dis = [];
    return {
      kind: 'firebase',
      now: () => Date.now() + off, // jam server, supaya batas waktu sama di semua HP
      get: p => D.get(R(p)).then(s => s.val()),
      set: (p, v) => D.set(R(p), clean(v)),
      update: (p, o) => { const c = {}; for (const k in o) c[k] = clean(o[k]); return D.update(R(p), c); },
      remove: p => D.remove(R(p)),
      push: (p, v) => { const r = D.push(R(p)); D.set(r, clean(v)); return r.key; },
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
        .catch(e => { console.warn('Firebase gagal dimuat, pakai mode lokal', e); const l = Local(); l.failed = String(e && e.message || e); return l; });
      return inst;
    }
  };
})();
