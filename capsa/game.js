// game.js — "otak" dompet & progres akun. Dipakai di DUA tempat:
//  - server (api/game.js di Vercel): satu-satunya yang boleh menulis acct/<uid> di database.
//  - tes lokal (net.js mesin lokal), supaya yang dites sama persis dengan yang jalan di server.
// Browser hanya MEMINTA ("ronde X selesai", "klaim harian"). Fungsi di sini yang menghitung hadiahnya.
(function (root) {
  const DAY = 864e5, CAPC = 300000, CAPN = 500, CAPX = 1500; // batas naik per 24 jam: chip, Nocta; XP solo per hari
  const CODE = /^(CAPSA|BJACK|REME|REMI|BANT|POKR)-[A-Z2-9]{4}$/;
  const QPOOL = { win3: ['bjwin', 3, 300], play10: ['bjhand', 10, 250], bj1: ['bjbj', 1, 400], dbl1: ['dblwin', 1, 300], streak3: ['streak3', 1, 400], cp2: ['cpplay', 2, 250], cpwin1: ['cpwin', 1, 350], online1: ['online', 1, 400] };
  const ACHS = ['first', 'bj', 's5', 's10', 'dbl', 'spl', 'five', 'k10', 'k100', 'l5', 'l10', 'h100', 'cwin', 'sweep', 'grand'];
  const SHOP = { // id: [level, harga lama]; Nocta = harga lama / 500
    'fr:fire': [5, 5000], 'fr:neon': [8, 15000], 'fr:bolt': [12, 40000], 'fr:shine': [15, 100000], 'fr:crown': [20, 250000],
    'tbl:royal': [6, 8000], 'tbl:velvet': [10, 20000], 'tbl:midnight': [14, 50000], 'tbl:jade': [18, 120000], 'tbl:sunset': [5, 75000], 'tbl:abyss': [9, 150000],
    'cb:dragon': [7, 10000], 'cb:neon': [11, 25000], 'cb:galaxy': [16, 75000], 'cb:royal': [22, 200000], 'cb:batik': [6, 90000], 'cb:aurora': [12, 175000],
    'fx:spark': [4, 5000], 'fx:fire': [9, 20000], 'fx:ice': [13, 40000], 'fx:confetti': [15, 60000], 'fx:bolt': [17, 80000], 'fx:goldrain': [18, 120000], 'fx:dragon': [22, 250000], 'fx:blackhole': [24, 350000], 'fx:meteor': [26, 500000] };
  ["hex","oct","shield","diamond","neonbox","sheriff","flower","gear","laurel","wings","throne","heart","flame","crystal","pixel","dragon","acecard","chip","dice","cat","ticket","thunder","orbit","leaf","penta","gapura","batik","gunungan","cloud","shuriken"].forEach((k, i) => { SHOP['fr:' + k] = [2 + Math.floor(i * 0.8), Math.round(3000 * Math.pow(1.17, i) / 500) * 500]; });
  const price = id => Math.max(5, Math.round(SHOP[id][1] / 500));
  const xpNeed = l => Math.round(120 * Math.pow(l, 1.45));
  const num = (x, d = 0) => typeof x === 'number' && isFinite(x) ? x : d;
  const int = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(num(x))));
  const dayStr = t => { const d = new Date(t + 7 * 36e5); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()] + ' ' + String(d.getUTCDate()).padStart(2, '0') + ' ' + d.getUTCFullYear(); };
  function weekId(now) { const d = new Date(now + 7 * 36e5), t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, '0'); }
  function questsOf(day) { let h = 0; for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0; return Object.keys(QPOOL).map(k => [k, (h = (h * 1103515245 + 12345) >>> 0)]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => ({ id: x[0], p: 0, done: 0, got: 0 })); }
  const tot = a => Object.values(a.ow).reduce((x, y) => x + y, 0);

  // ---- bentuk akun: acct/<uid>. Firebase membuang objek kosong, jadi selalu dilengkapi dulu.
  function norm(a, now) {
    a = JSON.parse(JSON.stringify(a || {}));
    a.c = Math.max(0, Math.floor(num(a.c, 1000))); a.n = Math.max(0, Math.floor(num(a.n, 100)));
    a.xp = num(a.xp); a.level = Math.max(1, num(a.level, 1)); a.ach = a.ach || {}; a.own = a.own || {}; a.ow = a.ow || {};
    a.dk = Array.isArray(a.dk) ? a.dk.filter(Boolean) : Object.values(a.dk || {}); a.ds = num(a.ds); a.day = a.day || '';
    a.oBest = num(a.oBest); a.oStreak = num(a.oStreak); a.oPeak = Math.max(num(a.oPeak), a.c); a.hands = num(a.hands);
    if (!a.ws || now - a.ws >= DAY) { a.ws = now; a.inc = 0; a.b = a.c; } a.inc = num(a.inc); a.b = num(a.b);
    if (!a.nw || now - a.nw >= DAY) { a.nw = now; a.ni = 0; } a.ni = num(a.ni);
    const d = dayStr(now); if (!a.q || a.q.day !== d || !a.q.list) a.q = { day: d, list: questsOf(d) }; a.q.list = Object.values(a.q.list);
    if (!a.so || a.so.d !== d) a.so = { d, x: 0, t: num(a.so && a.so.t) };
    const w = weekId(now); if (a.wk !== w) { a.wk = w; a.wkB = tot(a); } a.wkB = num(a.wkB);
    a.ca = a.ca || now; return a;
  }
  // akun lama: bawa saldo & progres dari tempat lama (users/<uid>/save, wallet, noc) apa adanya
  function migrate(u, w, n, now) {
    const s = (u && u.save) || {}, a = { nm: (u && u.name) || '', av: s.av || '🙂' };
    a.c = w ? num(w.c, 1000) : Math.min(1e6, num(s.on, num(s.bank, 1000)));
    a.xp = num(s.xp); a.level = int(num(s.level, 1), 1, 200); a.ach = {}; ACHS.forEach(k => { if (s.ach && s.ach[k]) a.ach[k] = 1; });
    a.own = {}; Object.keys(s.own || {}).forEach(k => { if (SHOP[k]) a.own[k] = 1; else if (k === 'fx:tsunami') a.c += 180000; });
    a.n = n ? num(n.n, 100) : Math.min(2000, 100 + 20 * Object.keys(a.ach).length + 10 * (a.level - 1));
    a.day = typeof s.day === 'string' ? s.day.slice(0, 20) : ''; a.ds = int(s.dayStreak, 0, 9999);
    a.ow = {}; const o = s.ow || { bj: s.wins, cp: s.cpWins, re: s.reWins, rm: s.rmWins, cb: s.cbWins, pk: s.pkWins }; ['bj', 'cp', 're', 'rm', 'cb', 'pk'].forEach(k => { a.ow[k] = int(o[k], 0, 1e7); });
    a.oBest = int(s.oBest, 0, 1e6); a.oStreak = int(s.oStreak, 0, 1e6); a.oPeak = int(s.oPeak, 0, 1e13); a.hands = int(s.hands, 0, 1e7);
    if (s.wk) { a.wk = String(s.wk).slice(0, 10); a.wkB = int(s.wkBaseO, 0, 1e8); }
    if (s.q && s.q.day && s.q.list) a.q = { day: String(s.q.day), list: Object.values(s.q.list).filter(x => x && QPOOL[x.id]).slice(0, 3).map(x => ({ id: x.id, p: num(x.p), done: x.done ? 1 : 0, got: x.got ? 1 : 0 })) };
    a.dk = Array.isArray(s.dk) ? s.dk.filter(x => typeof x === 'string').slice(-30) : [];
    a.mg = now; return norm(a, now);
  }

  // ---- pemberian hadiah (semua lewat sini, semua ada batasnya). ev = daftar kejadian untuk ditampilkan browser.
  function chip(a, d, ev) { d = Math.round(d); if (d > 0) { const g = Math.min(d, Math.max(0, CAPC + a.b - a.inc)); if (g < d) ev.push({ t: 'cap' }); a.inc += g; a.c += g; d = g; } else { d = -Math.min(-d, a.c); a.c += d; } a.oPeak = Math.max(a.oPeak, a.c); return d; }
  function noc(a, d, ev, why) { const g = Math.min(Math.floor(d), Math.max(0, CAPN - a.ni)); if (g < d) ev.push({ t: 'ncap' }); if (g > 0) { a.n += g; a.ni += g; ev.push({ t: 'noc', n: g, why }); } }
  function bonus(a, n, ev, solo) { return solo ? n : chip(a, n, ev); } // solo: chip hadiah masuk saldo solo (di perangkat)
  function ach(a, k, ev, solo) { if (a.ach[k] || !ACHS.includes(k)) return; a.ach[k] = 1; ev.push({ t: 'ach', k, c: bonus(a, 250, ev, solo) }); noc(a, 20, ev, 'pencapaian'); }
  function xp(a, n, ev, solo) {
    a.xp += Math.max(0, Math.round(n));
    while (a.xp >= xpNeed(a.level)) { a.xp -= xpNeed(a.level); a.level++; ev.push({ t: 'lvl', l: a.level, c: bonus(a, 300 * a.level, ev, solo) }); noc(a, 5 * a.level, ev, 'naik level'); }
    if (a.level >= 5) ach(a, 'l5', ev, solo); if (a.level >= 10) ach(a, 'l10', ev, solo);
  }
  function qev(a, e, n, ev) { if (!(n > 0)) return; for (const q of a.q.list) { const P = QPOOL[q.id]; if (!P || P[0] !== e || q.done) continue; q.p = Math.min(P[1], q.p + n); if (q.p >= P[1]) { q.done = 1; ev.push({ t: 'qdone', id: q.id }); } } }
  function wins(a, g, w, n) { a.ow[g] = num(a.ow[g]) + w; if (n > 0) { a.oStreak++; a.oBest = Math.max(a.oBest, a.oStreak); } else if (n < 0) a.oStreak = 0; }

  // ---- hasil ronde: diambil dari database meja, bukan dari kiriman browser
  function resultOf(st, pid, rd) {
    if (!st) return null; const over = st.phase === (st.game === 'cp' ? 'show' : 'done'), stake = [10, 25, 50, 100, 250, 1000].includes(st.stake) ? st.stake : 10;
    let r = null, net = null, seat = '';
    if (st.round === rd && over && st.res) for (const k in st.seats || {}) { const s = st.seats[k]; if (s && s.k === 'h' && s.u === pid && st.res[k]) { r = st.res[k]; seat = k; net = st.game === 'cp' ? num(r.p) * stake : num(r.net); } }
    if (!r) { const d = st.due && st.due[pid]; if (!d || d.r !== rd) return null; net = num(d.n); }
    const lim = st.game === 'bj' ? 1e8 : stake * 700; net = Math.max(-lim, Math.min(lim, Math.round(net)));
    return { g: st.game, net, r, seat };
  }
  function applyRound(a, R, key, now) {
    if (a.dk.includes(key)) return 'dup'; if (now - num(a.lr) < 1500) return 'slow';
    const ev = [], r = R.r || {}, g = R.g, net = chip(a, R.net, ev); a.dk = [...a.dk, key].slice(-40); a.lr = now;
    ev.push({ t: 'net', n: net }); qev(a, 'online', 1, ev);
    if (g === 'cp') { const p = R.r ? int(r.p, -500, 500) : 0; wins(a, 'cp', net > 0 ? 1 : 0, net); if (net > 0) { ach(a, 'cwin', ev); qev(a, 'cpwin', 1, ev); } qev(a, 'cpplay', 1, ev); if (r.sw) ach(a, 'sweep', ev); if (r.sw === 3) ach(a, 'grand', ev); xp(a, 15 + Math.max(0, p) * 4, ev); }
    else if (g === 'bj' && R.r && !r.bandar) {
      const w = int(r.w, 0, 4), l = int(r.l, 0, 4), p = int(r.p, 0, 4), bj = r.bj ? 1 : 0; a.hands += w + l + p; wins(a, 'bj', w, net);
      qev(a, 'bjhand', w + l + p, ev); qev(a, 'bjwin', w, ev); qev(a, 'bjbj', bj, ev); qev(a, 'dblwin', r.dw ? 1 : 0, ev);
      if (bj) ach(a, 'bj', ev); if (w) { ach(a, 'first', ev); if (r.dw) ach(a, 'dbl', ev); if (r.sw) ach(a, 'spl', ev); if (r.five) ach(a, 'five', ev); } if (a.hands >= 100) ach(a, 'h100', ev);
      xp(a, 10 + w * 15 + bj * 25 + Math.min(100, Math.round(Math.sqrt(Math.max(0, num(r.tb))))), ev);
    } else { const w = (g === 're' || g === 'rm') && R.r ? (r.win ? 1 : 0) : net > 0 ? 1 : 0; wins(a, g, w, w ? 1 : net < 0 ? -1 : 0); if (w) ach(a, 'first', ev); xp(a, { bj: 10, re: 10, rm: 12, cb: 12, pk: 12 }[g] + (w ? { bj: 15, re: 20, rm: 25, cb: 25, pk: 25 }[g] : 0), ev); }
    if (a.oPeak >= 1e4) ach(a, 'k10', ev); if (a.oPeak >= 1e5) ach(a, 'k100', ev);
    return ev;
  }

  const board = (a, now) => ({ name: a.nm, av: a.av || '🙂', wins: tot(a), wk: a.wk, ww: Math.max(0, tot(a) - a.wkB), best: a.oBest, cur: a.oStreak, bj: num(a.ow.bj), cp: num(a.ow.cp), re: num(a.ow.re), rm: num(a.ow.rm), cb: num(a.ow.cb), pk: num(a.ow.pk), chips: a.c, ts: now });

  // ---- pintu masuk. db = { get(path), tx(path, fn), patch(obj) }; me = { uid, name } dari token yang sudah diverifikasi.
  async function handle(db, me, now, b) {
    const uid = me.uid, P = 'acct/' + uid, fail = (e, x) => ({ ok: false, e, ...x });
    // ubah akun sendiri dengan aman (diulang otomatis kalau bentrok). fn mengembalikan string = batal dengan alasan itu.
    const mine = async fn => { let ev, why = null; const r = await db.tx(P, cur => { if (!cur) { why = 'load'; return undefined; } const a = norm(cur, now); ev = []; if (typeof b.av === 'string' && b.av && b.av.length <= 12) a.av = b.av; why = fn(a, ev) || null; return why ? undefined : a; }); return why ? { why, a: r.val ? norm(r.val, now) : null, ev: [] } : { a: r.val, ev }; };
    const out = async (x, patch) => { if (x.why) return fail(x.why, { a: x.a }); await db.patch({ ['leaderboard/' + uid]: board(x.a, now), ...patch }); return { ok: true, a: x.a, ev: x.ev }; };
    switch (b.a) {
      case 'load': {
        let a = await db.get(P);
        if (!a) {
          if (!await db.get('sys/mig')) { // sekali seumur hidup: pindahkan SEMUA akun lama sekaligus
            const [us, ws, ns] = await Promise.all([db.get('users'), db.get('wallet'), db.get('noc')]);
            for (const u of Object.keys(us || {})) if (us[u] && us[u].save) await db.tx('acct/' + u, cur => cur ? undefined : migrate(us[u], (ws || {})[u], (ns || {})[u], now));
            await db.patch({ 'sys/mig': now });
          }
          await db.tx(P, cur => cur ? undefined : norm({ nm: me.name, c: 1000, n: 100 }, now));
        }
        const x = await mine(a => { a.nm = me.name; }); const old = await db.old('hist/' + uid, now - 30 * DAY), del = {}; Object.keys(old || {}).slice(0, 100).forEach(k => { del['hist/' + uid + '/' + k] = null; });
        return out(x, del);
      }
      case 'round': {
        const c = String(b.c || ''), rd = b.r, id = String(b.id || ''); if (!CODE.test(c) || !Number.isInteger(rd) || rd < 1 || !/^[a-z0-9]{6,20}$/.test(id)) return fail('input');
        const [meta, pl, st] = await Promise.all([db.get('rooms/' + c + '/meta'), db.get('rooms/' + c + '/players'), db.get('rooms/' + c + '/state')]);
        if (!meta || !st || !pl || !pl[id] || pl[id].uid !== uid) return fail('gone');
        const R = resultOf(st, id, rd); if (!R) return fail(st.round > rd || (st.round === rd && ['show', 'done', 'idle'].includes(st.phase)) ? 'gone' : 'wait');
        const key = c + ':' + rd + ':' + num(meta.created) + ':', patch = {}, seen = new Set();
        const one = async (u, pid, res, name) => { let ev, why; const r = await db.tx('acct/' + u, cur => { if (!cur) { why = 'load'; return undefined; } const a = norm(cur, now), e = applyRound(a, res, key + pid, now); if (typeof e === 'string') { why = e; return undefined; } why = null; ev = e; return a; });
          if (!why) { const a = r.val, hid = c + '-' + rd + '-' + (res.seat || pid.slice(0, 4)); patch['hist/' + u + '/' + hid] = { t: now, g: res.g, n: ev.find(x => x.t === 'net').n, c: a.c, r: c, rd, v: true, ...(res.r && res.r.bandar ? { d: 'Jadi bandar' } : res.r ? {} : { d: 'Keluar sebelum ronde selesai' }) }; patch['leaderboard/' + u] = board(a, now); patch['rooms/' + c + '/players/' + pid + '/bank'] = a.c; }
          return { why, a: r.val ? norm(r.val, now) : null, ev: ev || [] }; };
        const x = await one(uid, id, R); seen.add(uid);
        // sekalian hitung pemain lain di meja yang sama, supaya yang kalah tidak bisa menghindar dengan diam
        for (const k in st.seats || {}) { const s = st.seats[k], p = s && s.k === 'h' && pl[s.u]; if (!p || !p.uid || seen.has(p.uid) || now - num(p.seen) > 90000) continue; seen.add(p.uid); const q = resultOf(st, s.u, rd); if (q) await one(p.uid, s.u, q).catch(() => {}); }
        if (Object.keys(patch).length) await db.patch(patch);
        return x.why && x.why !== 'dup' ? fail(x.why, { a: x.a }) : { ok: true, dup: x.why === 'dup', a: x.a, ev: x.ev };
      }
      case 'daily': return out(await mine((a, ev) => { const d = dayStr(now); if (a.day === d) return 'sudah'; a.ds = a.day === dayStr(now - DAY) ? a.ds + 1 : 1; a.day = d; ev.push({ t: 'daily', c: chip(a, 500 + 150 * Math.min(a.ds, 10) + 50 * a.level, ev) }); noc(a, 10 + 2 * Math.min(a.ds, 10), ev, 'bonus harian'); }));
      case 'quest': return out(await mine((a, ev) => { const q = a.q.list.find(x => x.id === b.id); if (!q || !q.done || q.got) return 'sudah'; q.got = 1; const r = QPOOL[q.id][2]; ev.push({ t: 'quest', c: chip(a, r, ev) }); noc(a, Math.round(r / 50), ev, 'quest'); }));
      case 'buy': return out(await mine((a, ev) => { const it = Object.prototype.hasOwnProperty.call(SHOP, b.id) && SHOP[b.id]; if (!it) return 'input'; if (a.own[b.id]) return 'sudah'; if (a.level < it[0]) return 'level'; const p = price(b.id); if (a.n < p) return 'kurang'; a.n -= p; a.own[b.id] = 1; ev.push({ t: 'buy', id: b.id }); }));
      case 'solo': return out(await mine((a, ev) => { // main sendiri tidak bisa diperiksa server, jadi hadiahnya dibatasi per hari
        if (now - num(a.so.t) < 1200) return 'slow'; a.so.t = now; const cp = b.g === 'cp', w = int(b.w, 0, 4), h = int(b.h, 0, 4);
        let x = cp ? 15 + int(b.pts, 0, 60) * 4 : 10 + w * 15 + (b.bj ? 25 : 0) + Math.round(Math.sqrt(int(b.bet, 0, 1e4))); x = Math.min(x, Math.max(0, CAPX - a.so.x)); a.so.x += x;
        if (cp) { qev(a, 'cpplay', 1, ev); qev(a, 'cpwin', b.pts > 0 ? 1 : 0, ev); } else { qev(a, 'bjhand', h, ev); qev(a, 'bjwin', w, ev); qev(a, 'bjbj', b.bj ? 1 : 0, ev); qev(a, 'dblwin', b.dw ? 1 : 0, ev); qev(a, 'streak3', b.s3 ? 1 : 0, ev); }
        (Array.isArray(b.ach) ? b.ach.slice(0, 13) : []).forEach(k => { if (k !== 'l5' && k !== 'l10') ach(a, k, ev, true); }); xp(a, x, ev, true); }));
      case 'gift': {
        const to = String(b.to || ''), amt = Math.floor(num(b.amt)); if (!/^[A-Za-z0-9]{10,40}$/.test(to) || to === uid || !(amt >= 1 && amt <= 1e7)) return fail('input');
        if (!await db.get('acct/' + to + '/c').then(v => typeof v === 'number')) return fail('penerima');
        const x = await mine(a => { if (a.level < 2) return 'level'; if (a.c < amt) return 'kurang'; a.c -= amt; }); if (x.why) return fail(x.why, { a: x.a });
        const r = await db.tx('acct/' + to, cur => { if (!cur) return undefined; const t = norm(cur, now); t.c += amt; t.b += amt; t.oPeak = Math.max(t.oPeak, t.c); return t; }).catch(() => ({ ok: false }));
        if (!r.ok) { await db.tx(P, cur => { const a = norm(cur, now); a.c += amt; return a; }); return fail('coba'); }
        return out(x, { ['gifts/' + to + '/g' + now.toString(36) + Math.random().toString(36).slice(2, 8)]: { from: me.name, fromUid: uid, amt, ts: now, p: true }, ['leaderboard/' + to]: board(r.val, now) });
      }
      case 'claim': { // hadiah yang dikirim dari web versi lama
        const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return fail('input'); const g = await db.get('gifts/' + uid + '/' + id); if (!g) return fail('gone');
        const x = g.p ? await mine(() => 'sudah') : await mine((a, ev) => { const k = 'gift:' + id; if (a.dk.includes(k)) return 'sudah'; a.dk = [...a.dk, k].slice(-40); const n = int(g.amt, 0, 1e7); a.c += n; a.b += n; ev.push({ t: 'gift', n, from: String(g.from || '') }); });
        if (x.why && x.why !== 'sudah') return fail(x.why); await db.patch({ ['gifts/' + uid + '/' + id]: null }); return x.why ? fail(x.why, { a: x.a }) : out(x);
      }
      case 'reset': return out(await mine(a => { a.c = Math.min(a.c, 1000); a.b = a.c; a.level = 1; a.xp = 0; a.ow = {}; a.oBest = a.oStreak = a.hands = 0; a.wkB = 0; }));
    }
    return fail('input');
  }
  const G = { handle, norm, migrate, SHOP, price, resultOf, dayStr };
  if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.Game = G;
})(typeof window !== 'undefined' ? window : globalThis);
