// audio.js — semua suara game.
// Cara kerja:
// 1. Bunyi dibuat dari angka (gelombang sinus/kotak/dll), bukan file mp3.
// 2. Diputar lewat Web Audio API (AudioContext). Ini jalan di Android, iPhone, laptop.
// 3. Browser HP mengunci audio sampai ada sentuhan. Jadi di sentuhan/klik/tombol
//    pertama kita "buka" AudioContext (resume + putar 1 sampel hening).
// 4. Kalau Web Audio tidak ada, cadangan: file WAV kecil (blob URL) lewat elemen <audio>.
// 5. Status dikirim ke UI: 'ok' | 'locked' (belum disentuh) | 'blocked' (ditolak browser) | 'muted'.
(function () {
  const RATE = 22050;
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, blocked = false, htmlOK = false, speechWarm = false;
  let muted = false;
  try { muted = localStorage.getItem('bj-mute') === '1'; } catch (e) {}
  const subs = [];
  const cache = {};

  // --- bikin sampel suara (angka -1..1) ---
  function samples(f, d, t, vol) {
    const n = Math.ceil(RATE * (d + 0.02)), a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i / RATE, ph = (x * f) % 1;
      const y = t === 'sine' ? Math.sin(2 * Math.PI * ph) : t === 'square' ? (ph < 0.5 ? 1 : -1)
        : t === 'sawtooth' ? ph * 2 - 1 : t === 'noise' ? Math.random() * 2 - 1 : 1 - 4 * Math.abs(ph - 0.5);
      const env = Math.min(1, i / (RATE * 0.003)) * Math.exp(-5 * x / d); // serang cepat, lalu meluruh
      a[i] = y * env * Math.min(1, vol * 6);
    }
    return a;
  }
  function wavURL(a) { // Float32 -> file WAV 16-bit
    const n = a.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i])) * 32767, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function get(f, d, t, vol) {
    const k = [f, d, t, vol].join();
    if (!cache[k]) cache[k] = { a: samples(f, d, t, vol) };
    return cache[k];
  }

  function status() {
    if (muted) return 'muted';
    if (AC) {
      if (!ctx) return 'locked';
      if (ctx.state === 'running') return 'ok';
      return blocked ? 'blocked' : 'locked';
    }
    return htmlOK ? 'ok' : blocked ? 'blocked' : 'locked';
  }
  let last = '';
  function emit() { const s = status(); if (s !== last) { last = s; subs.forEach(f => { try { f(s); } catch (e) {} }); } }

  function play(f, d = 0.08, t = 'triangle', vol = 0.08) {
    if (muted) return;
    const c = get(f, d, t, vol);
    if (ctx && ctx.state === 'running') {
      try {
        if (!c.b) { c.b = ctx.createBuffer(1, c.a.length, RATE); c.b.getChannelData(0).set(c.a); }
        const s = ctx.createBufferSource(); s.buffer = c.b; s.connect(master); s.start();
      } catch (e) {}
      return;
    }
    if (AC && ctx) return; // context ada tapi tertahan: tunggu sentuhan berikutnya
    try { // cadangan untuk browser tanpa Web Audio
      if (!c.u) c.u = wavURL(c.a);
      const el = new Audio(c.u), p = el.play();
      if (p && p.then) p.then(() => { htmlOK = true; blocked = false; emit(); }, () => { blocked = true; emit(); });
    } catch (e) {}
  }

  let silentURL = null;
  // Dipanggil di setiap sentuhan/klik/tombol (fase capture). Murah kalau sudah terbuka.
  function unlock() {
    if (muted) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} // iOS 17+: bunyi walau tombol senyap
    if (AC) {
      if (!ctx) {
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { ctx = null; } }
        if (ctx) {
          master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
          setTimeout(decodeAll, 0);
          ctx.onstatechange = emit;
        }
      }
      if (ctx && ctx.state !== 'running') {
        try {
          const p = ctx.resume();
          if (p && p.then) p.then(() => { blocked = false; emit(); }, () => { blocked = true; emit(); });
          // putar 1 sampel hening: wajib untuk membuka audio di iOS lama
          const b = ctx.createBuffer(1, 1, RATE), s = ctx.createBufferSource();
          s.buffer = b; s.connect(ctx.destination); s.start(0);
        } catch (e) {}
        setTimeout(() => { if (ctx && ctx.state !== 'running') blocked = true; emit(); }, 400);
      }
    } else if (!htmlOK) {
      try {
        if (!silentURL) silentURL = wavURL(new Float32Array(64));
        const p = new Audio(silentURL).play();
        if (p && p.then) p.then(() => { htmlOK = true; blocked = false; emit(); }, () => { blocked = true; emit(); });
      } catch (e) {}
    }
    if (!speechWarm && 'speechSynthesis' in window) { // suara "Congratulations" butuh dibuka juga (iOS)
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); speechWarm = true; } catch (e) {}
    }
    emit();
  }
  ['pointerdown', 'touchend', 'mousedown', 'keydown', 'click'].forEach(ev =>
    document.addEventListener(ev, unlock, { capture: true, passive: true }));
  // iOS menghentikan audio saat app dipindah; minta dibuka lagi saat kembali
  document.addEventListener('visibilitychange', () => setTimeout(emit, 300));

  function speak(text) {
    if (muted || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 1.05; u.pitch = 1.3;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }

  // --- suara noise yang difilter: gesekan kartu, kocok, chip beradu ---
  let nbuf = null;
  function noise(d = 0.06, f = 3000, q = 1, vol = 0.15, type = 'bandpass') {
    if (muted || !ctx || ctx.state !== 'running') return;
    try {
      if (!nbuf) { nbuf = ctx.createBuffer(1, RATE * 2, RATE); const a = nbuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
      s.buffer = nbuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + d + 0.05);
    } catch (e) {}
  }
  const heart = () => { play(58, 0.16, 'sine', 0.6); setTimeout(() => play(52, 0.14, 'sine', 0.45), 190); };
  // --- ambience kasino: gumam orang (noise low-pass yang naik-turun) + akord lounge pelan ---
  let ambOn = false, amb = null;
  try { ambOn = localStorage.getItem('bj-amb') === '1'; } catch (e) {}
  function startAmb() {
    if (amb || !ambOn || muted || !ctx || ctx.state !== 'running') return;
    try {
      const out = ctx.createGain(); out.gain.value = 0; out.connect(master); out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
      if (!nbuf) noise(0.001, 1000, 1, 0.0001);
      const mur = ctx.createBufferSource(); mur.buffer = nbuf || ctx.createBuffer(1, RATE, RATE); mur.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 450; lp.Q.value = 0.6;
      const mg = ctx.createGain(); mg.gain.value = 0.035; const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 0.13; lg.gain.value = 0.015; lfo.connect(lg); lg.connect(mg.gain); lfo.start();
      mur.connect(lp); lp.connect(mg); mg.connect(out); mur.start();
      const CH = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [293.7, 349.2, 440, 523.3], [196, 246.9, 293.7, 349.2]];
      let i = 0;
      const chord = () => {
        const t = ctx.currentTime, notes = CH[i++ % CH.length];
        notes.forEach((f, j) => {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = j ? 'sine' : 'triangle'; o.frequency.value = f / (j ? 1 : 2);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.012, t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.9);
          o.connect(g); g.connect(out); o.start(t + j * 0.06); o.stop(t + 4.1);
        });
      };
      chord(); const iv = setInterval(chord, 4000);
      amb = { stop() { clearInterval(iv); try { out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6); setTimeout(() => { mur.stop(); lfo.stop(); out.disconnect(); }, 800); } catch (e) {} } };
    } catch (e) { amb = null; }
  }
  function stopAmb() { if (amb) { amb.stop(); amb = null; } }
  function setAmb(on) { ambOn = !!on; try { localStorage.setItem('bj-amb', ambOn ? '1' : '0'); } catch (e) {} if (ambOn) { unlock(); startAmb(); } else stopAmb(); }
  subs.push(st => { if (st === 'ok') startAmb(); else if (st === 'muted') stopAmb(); });

  // --- suara rekaman (ElevenLabs): file mp3 kecil di /capsa/snd, diunduh sekali lalu dipakai berulang ---
  const SND = ['chip', 'pot', 'win', 'bigwin', 'lose', 'vo_win', 'vo_congrats', 'vo_bigwin', 'vo_lose', 'qc0', 'qc1', 'qc2', 'qc3', 'qc4', 'qc5', 'qc6', 'qc7', 'a_fold', 'a_check', 'a_call', 'a_raise', 'a_allin', 'a_hit', 'a_stand', 'a_double', 'a_split', 'a_pass', 'a_tutup', 'fx_spark', 'fx_fire', 'fx_ice', 'fx_bolt', 'fx_confetti', 'fx_goldrain', 'fx_dragon', 'fx_blackhole', 'fx_tsunami', 'fx_meteor', 'buy'];
  const RAW = {}, BUF = {};
  SND.forEach(n => { RAW[n] = fetch('/capsa/snd/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); });
  function decode(n) { // ubah mp3 jadi AudioBuffer (perlu AudioContext yang sudah dibuka)
    if (!BUF[n]) BUF[n] = RAW[n].then(ab => ab && ctx ? new Promise((res) => ctx.decodeAudioData(ab.slice(0), res, () => res(null))) : null);
    return BUF[n];
  }
  let decoded = false;
  function decodeAll() { if (decoded || !ctx) return; decoded = true; SND.forEach(decode); }
  // putar satu suara; kembalikan fungsi untuk menghentikannya
  function sample(n, vol = 1) {
    if (muted || !RAW[n]) return () => {};
    if (ctx && ctx.state === 'running') {
      decodeAll(); let src = null, stop = false; const t0 = performance.now();
      decode(n).then(b => {
        if (!b || stop || performance.now() - t0 > 600) return; // telat dimuat: lewati daripada bunyi terlambat
        const g = ctx.createGain(); g.gain.value = vol; g.connect(master);
        src = ctx.createBufferSource(); src.buffer = b; src.connect(g); src.start();
      });
      return () => { stop = true; try { src && src.stop(); } catch (e) {} };
    }
    try { const el = new Audio('/capsa/snd/' + n + '.mp3'); el.volume = Math.min(1, vol); el.play().catch(() => {}); return () => el.pause(); }
    catch (e) { return () => {}; }
  }
  // suara penyiar: satu kalimat sekaligus; yang lebih penting (BIG WIN) memotong yang biasa
  let vo = { stop: () => {}, prio: 0, until: 0 };
  function voice(n, prio = 1) {
    const now = performance.now();
    if (now < vo.until && prio < vo.prio) return;
    vo.stop(); vo = { stop: sample(n, 1), prio, until: now + 2200 };
  }

  window.Snd = {
    tone: play, speak, unlock, status, noise, heart, setAmb, sample, voice,
    get ambOn() { return ambOn; },
    get muted() { return muted; },
    setMuted(m) { muted = !!m; try { localStorage.setItem('bj-mute', muted ? '1' : '0'); } catch (e) {} if (!muted) { unlock(); startAmb(); } else stopAmb(); emit(); },
    onStatus(f) { subs.push(f); f(status()); }
  };
})();
