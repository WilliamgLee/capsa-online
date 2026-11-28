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

  window.Snd = {
    tone: play, speak, unlock, status,
    get muted() { return muted; },
    setMuted(m) { muted = !!m; try { localStorage.setItem('bj-mute', muted ? '1' : '0'); } catch (e) {} if (!muted) unlock(); emit(); },
    onStatus(f) { subs.push(f); f(status()); }
  };
})();
