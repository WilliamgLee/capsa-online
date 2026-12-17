# Blackjack Malam · Capsa Online

Game kartu santai (Capsa susun + Blackjack) dengan mode **solo** dan **online bareng teman**.
Situs statis tanpa server (tanpa build). Sinkronisasi online lewat **Firebase Realtime Database (paket gratis Spark)**.
Chip virtual, bukan uang sungguhan.

**Live:** https://capsa-online.vercel.app/capsa · Firebase project: `capsa-online` (Realtime Database, Singapore, rules dari `database.rules.json` sudah di-publish).

- `/capsa` → game (`capsa/index.html`)
- `/` → langsung diarahkan ke `/capsa`

## Struktur

```
index.html              redirect ke /capsa
vercel.json             cleanUrls (/capsa tanpa .html)
database.rules.json     Security Rules Firebase (tempel di console)
capsa/
  index.html            markup halaman
  style.css             tampilan (felt hijau, kayu, emas)
  firebase-config.js    <-- isi config Firebase-mu di sini
  audio.js              semua suara (Web Audio + buka kunci di sentuhan pertama)
  net.js                lapisan data: Firebase, atau "mode uji lokal" antar-tab
  app.js                logika game: solo blackjack, solo capsa, dan mode online
```

## Akun (username + password)

- Mode **Online wajib login**. Mode solo boleh tanpa akun (chip hanya di perangkat itu).
- Pakai **Firebase Authentication** (Email/Password, gratis). Username diubah jadi email palsu `username@pemain.capsa-online.app` karena Firebase butuh format email. Tidak ada email yang dikirim, jadi **lupa password = akun tidak bisa dipulihkan**.
- Progres (chip, level, XP, statistik, pencapaian) disimpan di `users/<uid>/save`. Login di HP mana pun, progres ikut. Akun baru membawa progres yang sudah ada di perangkat itu.
- Sesi login disimpan browser, jadi tetap masuk walau web ditutup. Satu browser = satu akun yang sedang login.
- Rules: `users/<uid>` hanya bisa dibaca/ditulis pemiliknya; semua `rooms` butuh login.

## Efek kasino

- **Chip terbang** (`flyChips`): chip kecil dianimasikan dengan `element.animate()` dari saldo ke meja saat taruhan, ke pot saat taruhan poker naik, dan ke saldo saat menang.
- **Kartu dibalik 3D** (`flipHTML`): hole card dealer, showdown poker, kartu lawan capsa/remi/banting. Waktu mulai dicatat per kartu, lalu `animation-delay` negatif dipakai supaya render ulang tidak mengulang animasi. River poker dibalik pelan + detak jantung; roda reme berdetak di 1,3 detik terakhir.
- **BIG WIN**: menang ≥1.000 chip atau ≥10× taruhan → overlay, angka naik, hujan koin, layar bergetar.
- **Meja hidup**: cahaya lampu bergeser pelan di felt, kursi yang sedang giliran berdenyut.
- **Suara**: kartu & chip pakai noise yang difilter (lebih mirip kertas/plastik). Tombol **Musik** menyalakan ambience sintetis (gumam ramai + akord lounge) lewat Web Audio.
- **Riwayat ronde** (20 terakhir) di menu Statistik, **avatar** (terbuka per level) & **bingkai** (dari jumlah pencapaian) di menu Akun, tampil di meja dan papan peringkat.
- **Musim mingguan**: papan peringkat "Minggu ini" (menang sejak Senin 00:00, `leaderboard/<uid>/ww`).
- Semua animasi mati otomatis kalau perangkat memakai *reduce motion*.

## Capsa Banting (Big Two)

- Kode `BANT-XXXX`, 2–4 kursi, 13 kartu per pemain. Urutan 3 < … < A < 2, jenis ♦ < ♣ < ♥ < ♠ (nilai kartu = angka×4 + jenis).
- Lempar satu / pair / triple / 5 kartu (straight < flush < full house < four+1 < straight flush; straight tanpa angka 2). Harus jumlah sama dan lebih kuat, atau Pass. Semua pass → pelempar terakhir bebas buka.
- Pemegang kartu terkecil (3♦ kalau dibagikan) jalan duluan dan kartu itu wajib ikut. Tombol **Saran** memilihkan lemparan terkecil yang sah.
- Habis duluan menang; tiap lawan bayar taruhan × sisa kartu (×2 kalau masih 13).

## Poker No-Limit Texas Hold'em

- Kode `POKR-XXXX`, 2–6 kursi. Taruhan meja = big blind, small blind = ½. Tombol dealer berputar; heads-up: dealer = small blind.
- Stok per ronde = chip pemain (dikirim ke `players/<id>/bank`), maksimal 100× big blind; bot 100× big blind.
- Fold / check / call / raise (minimal sebesar raise terakhir) / all-in. Kalau tinggal ≤1 pemain yang bisa bertaruh, kartu meja dibuka semua.
- Showdown: 5 kartu terbaik dari 7 (21 kombinasi). Pot dibagi per level kontribusi (side pot); seri dibagi rata.

## Remi (kartu, 7 kartu)

- Buat meja **Remi** (kode `REMI-XXXX`), 2–4 kursi, bot nyala/mati, taruhan per lawan.
- Tiap pemain dapat 7 kartu. Giliran: ambil 1 (dek / buangan teratas) lalu buang 1. Kartu yang baru diambil dari buangan tidak boleh langsung dibuang lagi.
- Susunan: **seri** 3+ kartu berurutan jenis sama (A-2-3 atau Q-K-A, tidak memutar K-A-2) dan **kembar** 3–4 angka sama. Game mencari susunan terbaik otomatis (cari semua kombinasi susunan, pilih yang menutup kartu terbanyak / sisa nilai terkecil) dan memberi garis emas.
- **Tutup**: 7 kartu tersusun semua + 1 dibuang → menang, tiap lawan bayar taruhan. Dek habis → buangan dikocok jadi dek baru. Batas 160 giliran → seri (dari simulasi 300 ronde bot: median selesai 55 giliran).

## Reme (ala Growtopia, antar pemain)

- Buat meja **Reme** di tab Online (kode `REME-XXXX`). Tanpa bandar: semua pemain adu reme.
- Host atur kursi 2–6, bot nyala/mati, dan taruhan per orang. Sendirian + bot nyala = lawan bot.
- Tiap pemain menekan **Putar roda**. Angka 0–36 diacak oleh host (`crypto.getRandomValues`), bukan oleh pemain, lalu disimpan di `state.spins` beserta jamnya, jadi animasi roda sinkron di semua layar.
- Reme = jumlah digit % 10 (28 → 2+8=10 → 0). **0, 19, 28 = REME!** (terkuat), lalu 9 … 1. Pot = taruhan semua kursi; reme tertinggi ambil pot, seri dibagi rata. Tidak menekan Putar dalam 20 detik = diputar otomatis.

## Teman & undangan

- Menu **Teman**: tambah teman pakai username → teman menekan **Terima**. Daftar teman menampilkan online / offline / sedang di meja mana.
- Saat kamu di meja: tombol **Undang** di samping teman yang online → di layarnya muncul kartu **Gabung / Nanti** (undangan berlaku 2 menit). Kalau teman sedang di meja lain, ada tombol **Gabung** untuk menyusul.
- Data: `unames/<username>` → uid, `freq/<uid>/<pengirim>` permintaan, `friends/<uid>/<teman>`, `status/<uid>` (online + kode meja, detak 60 detik + onDisconnect), `invites/<uid>/<pengirim>`.
- Rules: daftar teman & undangan hanya bisa dibaca pemiliknya; menambah diri ke daftar teman orang lain hanya boleh kalau orang itu yang mengirim permintaan.

## Kirim chip & emoji

- Di meja online, **ketuk nama teman** → isi jumlah → Kirim. Chip pengirim berkurang dan ditulis ke `gifts/<uid penerima>/<id>`.
- Penerima mendengarkan `gifts/<uid>` miliknya (di mana pun ia login). Tiap hadiah di-"claim" pakai transaksi Firebase (ambil + hapus sekaligus), jadi tidak bisa masuk dobel walau akun terbuka di 2 perangkat. Hadiah tetap menunggu kalau penerima sedang offline.
- Rules: hanya pengirim asli yang boleh membuat hadiah (`fromUid === auth.uid`), hanya penerima yang boleh membaca/menghapus, jumlah 1–10 juta.
- **Emoji reaksi** (😂🔥😭👏😡🤑🙏): ditulis ke `rooms/<kode>/fx`, semua pemain memunculkan emoji melayang di atas nama pengirim.

## Papan peringkat (live)

- Tab **Peringkat**: Menang terbanyak (blackjack + capsa), Streak terbaik, Chip terbanyak. Top 20, namamu disorot.
- Tiap akun menulis ringkasan ke `leaderboard/<uid>` setiap progres tersimpan. Panel berlangganan node itu (`onValue`) selama terbuka, jadi angka berubah langsung.
- Hanya pemain berakun yang masuk papan. Papan bisa dilihat siapa pun; tiap orang hanya bisa menulis datanya sendiri.

## Cara kerja mode online (singkat)

Data satu meja ada di `rooms/<KODE>` di database:

| Path | Siapa yang menulis | Isi |
|---|---|---|
| `meta` | pembuat meja / host baru | jenis game, siapa host, kapan kedaluwarsa |
| `players/<id>` | tiap pemain (dirinya sendiri) | nama akun, uid akun, online, detak "masih hidup" tiap 8 detik |
| `act/<id>` | tiap pemain | aksi terakhir: susunan capsa, taruhan, ambil/berhenti/… |
| `state` | **hanya host** | kursi, kartu, giliran, batas waktu, hasil |
| `chat` | semua | pesan (maks 140 huruf, ditampilkan sebagai teks biasa) |

1. **Host** membaca `act`, memvalidasi, lalu menulis `state` baru. Pemain lain cuma membaca `state` dan menggambar ulang layar. Karena semua menggambar dari data yang sama, animasi bagi kartu juga sinkron (waktu mulai animasi disimpan di `state.dealAt`, pakai jam server).
2. **Bot** dijalankan host: mengisi kursi kosong, menyusun capsa, main blackjack, dan ikut ngobrol.
3. **Putus koneksi**: Firebase `onDisconnect` menandai pemain offline. Host langsung menyuruh bot memainkan kursinya; setelah ±20 detik di antara ronde kursinya diserahkan ke bot. Kalau kembali (buka link yang sama di tab yang sama), dia duduk lagi.
4. **Host keluar**: pemain yang paling lama di meja otomatis jadi host dan melanjutkan `state` yang sama.
5. **Chip** tiap pemain tersimpan di akunnya (`users/<uid>/save`). Hasil ronde dari host diterapkan sekali per ronde.
6. **Meja blackjack bisa diatur host** (di antara ronde): jumlah kursi 2–6 dan **Isi bot** nyala/mati. Bot mati = kursi tanpa orang dibiarkan kosong; pemain yang keluar juga meninggalkan kursi kosong. Pengaturan disimpan di `state.cfg`.
7. **Batas waktu**: capsa 90 detik menyusun (habis → Susun otomatis), blackjack 20 detik taruhan dan 30 detik per giliran (habis → Berhenti).

> Catatan curang: ini untuk main santai. Semua kartu tersimpan di database tanpa enkripsi, jadi orang yang paham teknis bisa mengintip lewat DevTools. Tidak ada anti-curang.

## Mode uji lokal (tanpa Firebase)

Selama `capsa/firebase-config.js` masih berisi `ISI_...`, mode Online memakai **mode uji lokal**: data dikirim antar-tab lewat `BroadcastChannel`. Buka 2 tab di browser yang sama untuk mencoba. Chip di mode ini terbagi antar tab (sama-sama satu localStorage).

Jalankan lokal:

```bash
python3 -m http.server 8080
# buka http://localhost:8080/capsa/#online di dua tab
```

## Setup Firebase (gratis, tanpa kartu kredit)

1. Buka https://console.firebase.google.com → **Add project** (Google Analytics boleh dimatikan). Paket otomatis **Spark** (gratis).
2. Menu **Build → Realtime Database → Create Database**. Pilih lokasi **Singapore (asia-southeast1)**, mulai dalam **locked mode**.
3. Tab **Rules** → hapus isinya → tempel isi `database.rules.json` → **Publish**.
4. **Project settings (⚙️) → General → Your apps → ikon Web `</>`** → beri nama → Register. Salin objek `firebaseConfig`.
   Pastikan ada baris `databaseURL` (muncul kalau database dibuat sebelum mendaftarkan app; kalau tidak ada, salin URL dari halaman Realtime Database, contoh `https://nama-project-default-rtdb.asia-southeast1.firebasedatabase.app`).
5. Tempel ke `capsa/firebase-config.js`, commit, push. Vercel otomatis deploy ulang.

Aturan (rules) yang dipakai:
- Hanya path `rooms/<KODE>` yang bisa dibaca/ditulis, kode harus format `CAPSA-XXXX` / `BJACK-XXXX`.
- Meja hanya bisa ditulis selama belum kedaluwarsa (12 jam, host memperpanjang otomatis selama masih dipakai).
- Meja kedaluwarsa boleh dihapus; setiap kali ada yang membuka mode Online, game menghapus sampai 10 meja kedaluwarsa (paket gratis tidak punya TTL otomatis).
- Nama maks 16 huruf, pesan chat maks 140 huruf, field lain ditolak.

## Deploy ke Vercel (langkah demi langkah)

1. Login https://vercel.com pakai akun GitHub.
2. **Add New… → Project** → pilih repo `capsa-online` → **Import**.
   (Kalau repo tidak muncul: **Adjust GitHub App Permissions** → beri akses ke repo ini.)
3. **Framework Preset: Other**. Build Command & Output Directory **kosongkan** (situs statis). Root Directory: `./`.
4. Klik **Deploy**. Tunggu ±30 detik → dapat URL, misal `https://capsa-online.vercel.app`.
5. Buka `https://<url>/capsa`. Undang teman: tab **Online → Buat meja → Salin link** atau **Bagikan**.
6. (Opsional) Domain sendiri: Project → **Settings → Domains** → tambah `capsa.william-lee.dev` lalu ikuti instruksi DNS.

Setiap `git push` ke branch `main` = deploy ulang otomatis.

### Uji setelah Firebase diisi (2 menit)

1. Buka `/capsa#online` di laptop → isi nama → **Buat meja**.
2. Buka link undangan di HP (data seluler, bukan Wi-Fi yang sama, biar benar-benar online) → isi nama → masuk.
3. Laptop: **Bagikan capsa**. Cek animasi bagi kartu muncul di dua layar, timer berjalan, dua-duanya **Siap**, kartu terbuka bersamaan.
4. Kirim chat dari HP, muncul di laptop.
5. Tutup tab laptop (host). Dalam ±5 detik HP menampilkan "Host meja sekarang: kamu" dan bisa lanjut membagikan kartu.
6. Kalau muncul error `PERMISSION_DENIED` di console: rules belum di-Publish atau `databaseURL` salah.

## Suara di HP

- Browser HP mengunci audio sampai ada sentuhan. `audio.js` membuka kunci di sentuhan/klik/tombol pertama (Web Audio `resume()` + 1 sampel hening, plus `navigator.audioSession = 'playback'` di iOS 17+ supaya tetap bunyi walau tombol senyap aktif).
- Sebelum disentuh, muncul pil "Ketuk di mana saja untuk menyalakan suara". Kalau browser tetap menolak, pil berubah merah dengan petunjuk.
- Kalau game dipasang di dalam iframe situs lain, iframe-nya perlu izin: `<iframe src="https://<url>/capsa" allow="autoplay"></iframe>`.
