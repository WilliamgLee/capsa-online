{
const $=id=>document.getElementById(id);
const fmt=n=>Math.floor(n).toLocaleString('id-ID');
const CHIPS=[{v:5,c:'#5b6b78',l:1},{v:25,c:'#1f8a4c',l:1},{v:100,c:'#1d1d1d',l:1},{v:500,c:'#7a2bbf',l:3},{v:1000,c:'#c9861a',l:6},{v:5000,c:'#c0263a',l:10},{v:25000,c:'#1a5fb4',l:12},{v:100000,c:'#0f8f8f',l:15},{v:500000,c:'#b8155f',l:18},{v:1000000,c:'#8a6a12',l:21},{v:10000000,c:'#2b2b2b',l:25}];
const chipLbl=v=>v>=1e6?v/1e6+'M':v>=1000?v/1000+'K':v;
const ACH=[
 ['first','Kemenangan pertama','Menangkan satu tangan'],
 ['bj','Natural','Dapat blackjack'],
 ['s5','Lagi panas','Menang 5 kali berturut-turut'],
 ['s10','Tak terbendung','Menang 10 kali berturut-turut'],
 ['dbl','Berani gandakan','Menang setelah Gandakan'],
 ['spl','Dua dunia','Menang di tangan hasil Pisah'],
 ['five','Lima kartu','Menang dengan 5 kartu tanpa bust'],
 ['k10','Sepuluh ribu','Punya 10.000 chip'],
 ['k100','Paus meja','Punya 100.000 chip'],
 ['l5','Langganan','Capai level 5'],
 ['l10','Legenda','Capai level 10'],
 ['h100','Seratus tangan','Mainkan 100 tangan'],
 ['cwin','Juragan capsa','Menang satu ronde capsa'],
 ['sweep','Sapu bersih','Menang 3 baris atas satu lawan'],
 ['grand','Tiga sekaligus','Sapu bersih ketiga lawan']];
const def={bank:1000,lastBet:0,xp:0,level:1,streak:0,best:0,hands:0,wins:0,losses:0,pushes:0,bjs:0,peak:1000,ach:{},day:'',dayStreak:0,cpStake:10,cpPlayed:0,cpWins:0};
let S=Object.assign({},def);
try{const raw=localStorage.getItem('bj-malam');if(raw)S=Object.assign({},def,JSON.parse(raw))}catch(e){}
// Dua dompet: S.on (online, dipakai di meja & leaderboard) dan S.off (solo). S.bank = dompet mode yang sedang dibuka.
// Data lama (cuma punya bank) dipindah: bank lama -> online, solo mulai 1.000. Leaderboard online diisi dari total lama.
// ---------- DOMPET CHIP ONLINE (wallet/<uid>) ----------
// Saldo chip online yang dianggap benar ada di database, bukan di browser. Aturan database (rules) mengecek tiap perubahan:
// turun selalu boleh; naik dihitung per 24 jam (inc) dan maksimal 1.000.000 + saldo di AWAL periode 24 jam (b). Akun lama: saldo dipindah maks 1.000.000.
const W={c:null,inc:0,ws:0,b:0,busy:false};
async function walletLoad(){if(!ACC)return;const n=await getNet();let w,rf=false;try{w=await n.get('wallet/'+ACC.uid)}catch(e){rf=true}
  if(rf){ACC.ro=true;gate('Dompet gagal dimuat','Koneksi ke server bermasalah. Chipmu aman, tidak ada yang diubah.','Coba lagi');return}
  if(!w||typeof w.c!=='number'){const t=n.now(),c=Math.min(Math.max(0,Math.floor(S.on||0)),1e6);w={c,inc:0,ws:t,ts:t,b:c};
    try{await n.set('wallet/'+ACC.uid,w)}catch(e){console.warn('wallet',e);return}}
  Object.assign(W,{c:w.c,inc:w.inc||0,ws:w.ws||0,b:w.b!=null?w.b:w.c});S.on=w.c;render()}
async function walletSync(){if(!ACC||ACC.ro||W.c==null||W.busy)return;const want=Math.max(0,Math.floor(S.on||0));if(want===W.c)return;W.busy=true;
  const n=await getNet(),t=n.now(),fresh=t-W.ws<864e5;let w;
  if(want<W.c)w={c:want,inc:W.inc,ws:W.ws,ts:t,b:W.b};
  else{const base=fresh?W.inc:0,b=fresh?W.b:W.c,d=Math.min(want-W.c,Math.max(0,1e6+b-base));
    if(d<want-W.c){S.on=W.c+d;toast('Batas kenaikan chip harian tercapai. Sisa kemenangan tidak masuk ke saldo hari ini.')}
    w={c:W.c+d,inc:base+d,ws:fresh?W.ws:t,ts:t,b}}
  try{if(w.c!==W.c)await n.set('wallet/'+ACC.uid,w);Object.assign(W,{c:w.c,inc:w.inc,ws:w.ws,b:w.b})}
  catch(e){// ditolak database (mis. data di perangkat lain lebih baru): ambil saldo yang benar dari database
    const s2=await n.get('wallet/'+ACC.uid).catch(()=>null);if(s2&&typeof s2.c==='number'){Object.assign(W,{c:s2.c,inc:s2.inc||0,ws:s2.ws||0,b:s2.b!=null?s2.b:s2.c});S.on=s2.c;render()}}
  W.busy=false;if(Math.floor(S.on||0)!==W.c)setTimeout(walletSync,400)}
// Ubah saldo sebesar d bersamaan dengan tulisan lain (hadiah chip) dalam SATU paket: berhasil semua atau gagal semua.
async function walletTx(d,mark,extra){const uid=ACC&&ACC.uid;if(!uid||ACC.ro||W.c==null)throw new Error('dompet belum siap');
  for(let i=0;i<30&&(W.busy||Math.floor(S.on||0)!==W.c);i++){walletSync();await new Promise(r=>setTimeout(r,200))}
  if(W.busy||!ACC||ACC.uid!==uid||ACC.ro)throw new Error('dompet sibuk, coba lagi');if(W.c+d<0)throw new Error('chip tidak cukup');
  W.busy=true;try{const n=await getNet(),w={c:W.c+d,inc:W.inc,ws:W.ws,ts:n.now(),b:W.b};
    await n.update('',{['wallet/'+uid]:{...w,...mark},...extra});W.c=w.c;S.on+=d}finally{W.busy=false}
  save();render()}
// ---------- 🔮 NOCTA: mata uang Toko (noc/<uid>) ----------
// Didapat gratis (bonus harian, quest, naik level, pencapaian), hanya untuk beli kosmetik di Toko. Tidak bisa dibeli
// pakai uang, tidak bisa ditukar ke chip atau sebaliknya. Rules: turun selalu boleh, naik maks 500 Nocta per 24 jam.
const NCAP=500,N={n:null,inc:0,ws:0,busy:false,add:0};
const nocPrice=p=>Math.max(5,Math.round(p/500));// harga lama (chip) -> Nocta
async function nocLoad(){N.n=null;N.add=0;if(!ACC||ACC.ro)return;const n=await getNet();let w;
  try{w=await n.get('noc/'+ACC.uid)}catch(e){return}
  if(!w||typeof w.n!=='number'){// akun baru di sistem Nocta: modal awal + penghargaan progres lama
    const t=n.now(),g=Math.min(2000,100+20*Object.keys(S.ach||{}).length+10*Math.max(0,(S.level||1)-1));w={n:g,inc:0,ws:t,ts:t};
    try{await n.set('noc/'+ACC.uid,w);setTimeout(()=>toast(`Kamu dapat <b>${fmt(g)} 🔮 Nocta</b> untuk belanja di Toko!`),1800)}catch(e){console.warn('noc',e);return}}
  Object.assign(N,{n:w.n,inc:w.inc||0,ws:w.ws||0});renderNoc()}
function nocGive(k,why){k=Math.floor(k);if(!ACC||!(k>0))return;N.add+=k;setTimeout(()=>toast(`+${fmt(k)} 🔮 Nocta${why?' · '+why:''}`),600);nocFlush()}
async function nocFlush(){if(!ACC||ACC.ro||N.n==null||N.busy||!N.add)return;N.busy=true;
  const n=await getNet(),t=n.now(),fresh=t-N.ws<864e5,base=fresh?N.inc:0,d=Math.min(N.add,Math.max(0,NCAP-base));
  if(d<N.add)toast('Batas Nocta harian (500) tercapai. Sisanya tidak masuk hari ini.');N.add=0;
  if(d>0){const w={n:N.n+d,inc:base+d,ws:fresh?N.ws:t,ts:t};try{await n.set('noc/'+ACC.uid,w);Object.assign(N,w)}catch(e){await nocReload()}}
  N.busy=false;renderNoc();if(N.add)nocFlush()}
async function nocSpend(k,extra){if(!ACC||N.n==null||N.busy||N.n<k)return false;N.busy=true;const n=await getNet(),w={n:N.n-k,inc:N.inc,ws:N.ws,ts:n.now()};
  let ok=true;try{if(extra)await n.update('',{['noc/'+ACC.uid]:w,...extra});else await n.set('noc/'+ACC.uid,w);Object.assign(N,w)}catch(e){ok=false;await nocReload()}N.busy=false;renderNoc();if(N.add)nocFlush();return ok}
async function nocReload(){try{const w=await(await getNet()).get('noc/'+ACC.uid);if(w&&typeof w.n==='number')Object.assign(N,{n:w.n,inc:w.inc||0,ws:w.ws||0})}catch(e){}}
function renderNoc(){const v=N.n==null?'–':fmt(N.n);if($('shopNoc'))$('shopNoc').textContent=v;if(openP==='shop')renderShop()}
function fixS(){
  // Tsunami dihapus dari game (terlalu berat): yang sudah membeli dapat chip online-nya kembali
  if(S.own&&S.own['fx:tsunami']){delete S.own['fx:tsunami'];S.on=(S.on||0)+180000;if(S.fx==='tsunami')S.fx='';setTimeout(()=>{try{toast('Efek <b>Tsunami</b> dihapus. 180.000 chip online dikembalikan.')}catch(e){}},1500)}
  if(S.on==null){S.on=typeof S.bank==='number'?S.bank:1000;S.off=1000}
  if(!S.ow){S.ow={bj:S.wins||0,cp:S.cpWins||0,re:S.reWins||0,rm:S.rmWins||0,cb:S.cbWins||0,pk:S.pkWins||0};S.oBest=Math.max(S.gBest||0,S.best||0);S.oStreak=S.gStreak||0;S.wkBaseO=S.wkBase||0}
  delete S.bank;Object.defineProperty(S,'bank',{get(){return S[wal()]},set(v){S[wal()]=v},enumerable:false,configurable:true})}
function wal(){try{return mode==='on'?'on':'off'}catch(e){return 'off'}}// mode dideklarasi lebih bawah
fixS();
// Simpan progres. Belum login: localStorage perangkat ini ('bj-malam').
// Sudah login: database users/<uid>/save (ikut ke perangkat mana pun) + salinan lokal.
let ACC=null,cloudT=0,cloudFn=null;const SID=Math.random().toString(36).slice(2,10)+Date.now().toString(36);// id sesi web ini (1 akun aktif di 1 tempat)
const save=()=>{
  if(ACC&&ACC.ro)return;// baca database gagal: jangan timpa data akun dengan data lokal
  weekSync();if(typeof S.on==='number')S.oPeak=Math.max(S.oPeak||0,S.on);
  try{if(O.code&&O.net)O.net.update(O.rp+'/players/'+myId,{bank:Math.floor(W.c==null?S.on:Math.min(S.on,W.c)),av:S.av||'🙂',fr:myFr(),cb:myCb(),fx:myFx()}).catch(()=>{})}catch(e){}// stok poker dibaca host dari sini
  if(!ACC){try{localStorage.setItem('bj-malam',JSON.stringify(S))}catch(e){}return}
  try{localStorage.setItem('bj-malam:'+ACC.uid,JSON.stringify(S))}catch(e){}
  walletSync();
  clearTimeout(cloudT);S.sid=SID;const acc=ACC,snap=JSON.parse(JSON.stringify(S));snap.bank=Math.floor(S.on);
  cloudFn=()=>{clearTimeout(cloudT);cloudFn=null;if(ACC!==acc||!ACC.net||ACC.ro)return;
    ACC.net.set('users/'+acc.uid+'/save',snap).catch(e=>console.warn('simpan akun gagal',e));
    // ringkasan publik untuk papan peringkat (siapa pun yang login bisa baca)
    ACC.net.set('leaderboard/'+acc.uid,{name:acc.name,wins:oTot(snap),av:snap.av||'🙂',wk:snap.wk||'',ww:Math.max(0,oTot(snap)-(snap.wkBaseO||0)),best:snap.oBest||0,cur:snap.oStreak||0,bj:snap.ow.bj||0,cp:snap.ow.cp||0,re:snap.ow.re||0,rm:snap.ow.rm||0,cb:snap.ow.cb||0,pk:snap.ow.pk||0,chips:Math.floor(W.c==null?0:Math.min(snap.on||0,W.c)),ts:ACC.net.now()}).catch(e=>console.warn('peringkat gagal',e))};cloudT=setTimeout(cloudFn,700)};
// Web ditutup / pindah aplikasi: kirim simpanan yang masih tertunda sekarang juga
const cloudFlush=()=>{if(cloudFn)cloudFn()};addEventListener('pagehide',cloudFlush);document.addEventListener('visibilitychange',()=>{if(document.hidden)cloudFlush()});

// ===== QUEST HARIAN =====
// Tiap hari 3 misi diambil dari QPOOL (urutan acak tapi sama untuk tanggal yang sama).
// Event dikirim dari game lewat qEv('jenis', jumlah). Progres disimpan di S.q (ikut akun).
const QPOOL={
  win3:{t:'Menang 3 tangan blackjack',ev:'bjwin',n:3,r:300},
  play10:{t:'Mainkan 10 tangan blackjack',ev:'bjhand',n:10,r:250},
  bj1:{t:'Dapat 1 blackjack',ev:'bjbj',n:1,r:400},
  dbl1:{t:'Menang setelah Gandakan',ev:'dblwin',n:1,r:300},
  streak3:{t:'Capai streak menang 3 (solo)',ev:'streak3',n:1,r:400},
  cp2:{t:'Mainkan 2 ronde capsa',ev:'cpplay',n:2,r:250},
  cpwin1:{t:'Menang 1 ronde capsa',ev:'cpwin',n:1,r:350},
  online1:{t:'Main 1 ronde online bareng teman',ev:'online',n:1,r:400}};
// Hari dihitung dari JAM SERVER (WIB) kalau login, bukan jam HP: ganti tanggal HP tidak membuka bonus/quest lagi.
const srv=()=>{try{return ACC&&O.net?O.net.now():Date.now()}catch(e){return Date.now()}};
const dayStr=t=>{const d=new Date(t+7*36e5);return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()]+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()]+' '+String(d.getUTCDate()).padStart(2,'0')+' '+d.getUTCFullYear()};
const today=()=>dayStr(srv());
function ensureQ(){
  const d=today();if(S.q&&S.q.day===d&&Array.isArray(S.q.list))return S.q;
  let h=0;for(const c of d)h=(h*31+c.charCodeAt(0))>>>0;
  const ids=Object.keys(QPOOL).map(k=>[k,(h=(h*1103515245+12345)>>>0)]).sort((a,b)=>a[1]-b[1]).slice(0,3).map(x=>x[0]);
  S.q={day:d,list:ids.map(id=>({id,p:0,done:0,got:0}))};return S.q}
function qEv(ev,n=1){if(!n)return;const Q=ensureQ();
  for(const q of Q.list){const P=QPOOL[q.id];if(!P||P.ev!==ev||q.done)continue;q.p=Math.min(P.n,q.p+n);
    if(q.p>=P.n){q.done=1;setTimeout(()=>toast(`Quest selesai: <b>${P.t}</b>. Klaim hadiahnya di menu Quest`),900)}}}
function claimQ(id){const q=ensureQ().list.find(x=>x.id===id);if(!q||!q.done||q.got)return;q.got=1;const r=QPOOL[id].r;S.bank+=r;S.peak=Math.max(S.peak,S.bank);sfx.win();toast(`Hadiah quest <b>+${fmt(r)}</b> chip`);nocGive(Math.round(r/50),'quest');save();render()}
function renderQuests(){const Q=ensureQ();
  $('quests').innerHTML=Q.list.map(q=>{const P=QPOOL[q.id];return `<div class="quest${q.got?' claimed':''}"><div><b>${P.t}</b><br><small>${q.p}/${P.n} · hadiah ${fmt(P.r)} chip${ACC?' + '+Math.round(P.r/50)+' 🔮':''}</small></div>${q.got?'<small>✓︎ diklaim</small>':`<button class="btn ${q.done?'gold':'ghost'}" data-q="${q.id}" ${q.done?'':'disabled'}>Klaim</button>`}<div class="bar"><i style="width:${q.p/P.n*100}%"></i></div></div>`}).join('');
  const left=Q.list.filter(q=>!q.got).length;$('questNote').textContent=left?`${left} quest tersisa hari ini. Misi baru tiap tengah malam.`:'Semua quest hari ini beres. Datang lagi besok!';
  $('dotQuest').hidden=!Q.list.some(q=>q.done&&!q.got)}

// Suara: lihat audio.js (Web Audio + buka kunci di sentuhan pertama)
const tone=(f,d=.08,t='triangle',v=.08)=>Snd.tone(f,d,t,v);
const sfx={click:()=>tone(660,.06,'triangle',.12),card:()=>{Snd.noise(.07,3400,.7,.22);Snd.noise(.03,6500,1,.06)},chip:()=>Snd.sample('chip',.8),win:(vo=true)=>{Snd.sample('win',.9);if(vo)setTimeout(()=>Snd.voice(Math.random()<.5?'vo_win':'vo_congrats',1),250)},lose:()=>[300,220].forEach((f,i)=>setTimeout(()=>tone(f,.2,'sawtooth',.04),i*140)),lvl:()=>[523,784,1047,1319,1568].forEach((f,i)=>setTimeout(()=>tone(f,.2,'sine',.09),i*80))};
// ===== EFEK KASINO =====
// chip terbang, kartu dibalik 3D, BIG WIN, riwayat ronde, avatar & bingkai, musim mingguan.
const noMotion=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};
const CHIPCOL=['#1f8a4c','#1d1d1d','#7a2bbf','#c9861a','#c0263a','#5b6b78'];
// Terbangkan n chip dari elemen a ke elemen b (posisi dihitung dari getBoundingClientRect, digambar fixed di body).
function flyChips(a,b,n=6){let landed=false;if(noMotion()||!a||!b){if(a&&b)Snd.sample('pot',.8);return}const A=a.getBoundingClientRect(),B=b.getBoundingClientRect();if(!A.width||!B.width)return;
  for(let i=0;i<n;i++){const d=document.createElement('div');d.className='flychip';d.style.background=CHIPCOL[(Math.random()*CHIPCOL.length)|0];document.body.appendChild(d);
    const r=()=>(Math.random()-.5)*24,sx=A.left+A.width/2-11+r(),sy=A.top+A.height/2-11+r(),ex=B.left+B.width/2-11+r()*.6,ey=B.top+B.height/2-11+r()*.6;
    d.animate([{transform:`translate(${sx}px,${sy}px) scale(.6)`,opacity:0},{opacity:1,offset:.12},{transform:`translate(${(sx+ex)/2}px,${Math.min(sy,ey)-40}px) scale(1.1)`,offset:.5},{transform:`translate(${ex}px,${ey}px) scale(.9)`,opacity:1}],{duration:560,delay:i*55,easing:'cubic-bezier(.3,.6,.3,1)',fill:'both'}).onfinish=()=>{d.remove();if(!landed){landed=true;Snd.sample('pot',.8)}}}}
// Kartu dibalik: catat jam pertama kali tampil, lalu pakai animation-delay negatif supaya
// render ulang tidak mengulang animasi dari awal.
const FLIPT={};
function flipHTML(html,key,slow){const t=Date.now(),dur=slow?1500:650;if(FLIPT[key]===undefined)FLIPT[key]=t;const el=t-FLIPT[key];if(el>=dur)return html;
  return html.replace('<div class="card',`<div style="animation-delay:-${el}ms" class="card ${slow?'flipslow':'flip'}`)}
// BIG WIN: overlay + angka naik + hujan koin + layar bergetar.
function bigWin(amt){
  const o=document.createElement('div');o.className='bigwin';o.innerHTML='<div class="bwbox"><div class="bwt">BIG WIN</div><div class="bwn">+0</div><small>ketuk untuk tutup</small></div>';document.body.appendChild(o);
  const n=o.querySelector('.bwn'),t0=performance.now(),D=noMotion()?1:1700;
  const step=t=>{const k=Math.min(1,(t-t0)/D),e=1-Math.pow(1-k,3);n.textContent='+'+fmt(amt*e);if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step);
  Snd.sample('bigwin',1);Snd.voice('vo_bigwin',2);
  if(!noMotion()){document.body.classList.add('shake');setTimeout(()=>document.body.classList.remove('shake'),600);
    for(let i=0;i<46;i++){const c=document.createElement('div');c.className='coin';c.style.left=Math.random()*100+'vw';c.style.setProperty('--d',(1.4+Math.random()*1.4)+'s');c.style.animationDelay=Math.random()*.7+'s';c.style.fontSize=(18+Math.random()*16)+'px';document.body.appendChild(c);setTimeout(()=>c.remove(),3600);if(i%6===0)setTimeout(()=>tone(2600+Math.random()*900,.05,'sine',.05),i*45)}}
  const close=()=>o.remove();o.onclick=close;setTimeout(close,3400)}
const isBig=(net,unit)=>net>=1000||(unit>0&&net>=unit*10);
// Riwayat ronde (20 terakhir, ikut akun)
function logHist(g,net,d){S.hist=(S.hist||[]).slice(-19);S.hist.push({g,n:Math.round(net),d:String(d||'').slice(0,60),t:Date.now()})}
// Avatar terbuka per level, bingkai per jumlah pencapaian
const AVS=[['🙂',1],['😎',1],['🐱',1],['🐶',2],['🦊',3],['🐼',4],['🐯',5],['🦁',6],['🐸',7],['🐲',8],['🦄',9],['👑',10],['💎',12],['🔥',15]];
// ---- avatar foto: disimpan di avatars/<uid> sebagai data URL kecil (96x96) ----
const PIC={};// uid -> data URL | null (tidak ada) | 0 (sedang dimuat)
const okPic=v=>typeof v==='string'&&v.length<16000&&/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(v);
function picOf(uid){if(!uid)return null;if(PIC[uid]===undefined){PIC[uid]=0;getNet().then(n=>n.get('avatars/'+uid)).then(v=>{PIC[uid]=okPic(v)?v:null},()=>{PIC[uid]=null}).then(picRedraw)}return PIC[uid]}
let picT=0;function picRedraw(){clearTimeout(picT);picT=setTimeout(()=>{render();try{if(O.code)renderRoom()}catch(e){}try{if(openP==='rank')renderRank()}catch(e){}},60)}
// ---- blokir: daftar uid yang diblokir disimpan di progres akun (S.blk). Avatar, chat, reaksi, chat cepat,
// undangan & permintaan teman dari mereka disembunyikan di layar kita saja.
const isBlk=uid=>!!(uid&&S.blk&&S.blk[uid]);
const pidBlk=pid=>{const p=O.players&&O.players[pid];return!!(p&&isBlk(p.uid))};
// isi lingkaran avatar: foto (kalau av==='pic' dan fotonya ada) atau emoji dari daftar resmi
function avInner(av,uid){if(isBlk(uid))return'🙂';if(av==='pic'){const p=picOf(uid);return okPic(p)?`<img src="${p}" alt="">`:'🙂'}return AVS.some(a=>a[0]===av)?av:'🙂'}
// ---- tema: warna meja & belakang kartu, terbuka per level, hanya tampilan di HP sendiri ----
const TBL=[['green','Hijau',1,'#0f5a3a','#0a3d28','#177a50'],['red','Marun',3,'#6a1420','#450c15','#8a1e2c'],['blue','Biru',6,'#123a6b','#0b2547','#1b5294'],['purple','Ungu',9,'#3d1a63','#260f40','#55248a'],['black','Hitam',12,'#1d1d22','#0f0f12','#2e2e36'],['royal','Royal',0,'#12306a','#0a1d45','#1f4a9a'],['velvet','Beludru',0,'#74102c','#470818','#9a1c40'],['midnight','Tengah Malam',0,'#161b3d','#0a0d22','#2a3370'],['jade','Giok',0,'#0c6a5c','#06433a','#16917e'],['sunset','Senja',0,'#8a3a1c','#4a1630','#d0662a'],['abyss','Samudra',0,'#0d3f5a','#06202f','#1a6f8f']];
const CBK=[['red','Merah',1],['blue','Biru',2],['gold','Emas',5],['black','Hitam',8],['diamond','Wajik',11],['dragon','Naga',0],['neon','Neon',0],['galaxy','Galaksi',0],['royal','Kerajaan',0],['batik','Batik',0],['aurora','Aurora',0]];
// ---------- TOKO ----------
// Item kosmetik dibeli pakai chip ONLINE + syarat level. Tidak ada yang bisa dibeli pakai uang sungguhan.
// [jenis, id, nama, level minimal, harga chip]
const SHOP=[['fr','fire','Api',5,5000],['fr','neon','Neon',8,15000],['fr','bolt','Petir',12,40000],['fr','shine','Emas Berkilau',15,100000],['fr','crown','Mahkota',20,250000],
  ['tbl','royal','Royal',6,8000],['tbl','velvet','Beludru',10,20000],['tbl','midnight','Tengah Malam',14,50000],['tbl','jade','Giok',18,120000],['tbl','sunset','Senja',5,75000],['tbl','abyss','Samudra',9,150000],
  ['cb','dragon','Naga',7,10000],['cb','neon','Neon',11,25000],['cb','galaxy','Galaksi',16,75000],['cb','royal','Kerajaan',22,200000],['cb','batik','Batik',6,90000],['cb','aurora','Aurora',12,175000],
  ['fx','spark','Kilau',4,5000],['fx','fire','Api',9,20000],['fx','ice','Es',13,40000],['fx','confetti','Konfeti',15,60000],['fx','bolt','Petir',17,80000],
  ['fx','goldrain','Hujan Emas',18,120000],['fx','dragon','Naga',22,250000],['fx','blackhole','Lubang Hitam',24,350000],['fx','meteor','Meteor',26,500000]];
// bingkai pencapaian chip online (tidak dijual) + bingkai Supporter (dipasang manual oleh developer lewat supporters/<uid>)
// 30 bingkai bentuk (frames.js). Level & harga naik bertahap: Lv 2 · 3.000 chip sampai Lv 25 · ±290.000 chip.
const SVGFR=window.SVGFR||{};
Object.keys(SVGFR).forEach((k,i)=>SHOP.push(['fr',k,SVGFR[k].n,2+Math.floor(i*0.8),Math.round(3000*Math.pow(1.17,i)/500)*500,'bt']));
const MS=[['jutawan','Jutawan',1e6],['sultan','Sultan',1e8],['miliarder','Miliarder',1e9]];
const DON_URL='';// isi link donasi di sini nanti (mis. Saweria/Trakteer)
const FXE=(window.FX3D&&FX3D.ICON)||{spark:'✨',fire:'🔥',ice:'❄️',bolt:'⚡',confetti:'🎉'};
const isShop=(t,k)=>SHOP.some(x=>x[0]===t&&x[1]===k),own=(t,k)=>!!(S.own&&S.own[t+':'+k]);
const tblOK=x=>isShop('tbl',x[0])?own('tbl',x[0]):S.level>=x[2],cbOK=x=>isShop('cb',x[0])?own('cb',x[0]):S.level>=x[2];
const SUP={};// cache supporters/<uid>
const msOK=k=>{const m=MS.find(x=>x[0]===k);return !!m&&(S.oPeak||0)>=m[2]};
function frOK(f){if(!f)return true;if(f==='sup')return !!(ACC&&SUP[ACC.uid]);if(isShop('fr',f))return own('fr',f);if(MS.some(m=>m[0]===f))return msOK(f);const x=FRS.find(q=>q[0]===f);return !!x&&Object.keys(S.ach).length>=x[2]}
let FRALL_=null;const FRALL={has:f=>(FRALL_=FRALL_||new Set([...FRS.map(f=>f[0]),...SHOP.filter(x=>x[0]==='fr').map(x=>x[1]),...MS.map(m=>m[0]),'sup'])).has(f)};
const myCb=()=>{const c=CBK.find(x=>x[0]===S.cbk&&cbOK(x));return c?c[0]:''},myFx=()=>S.fx&&own('fx',S.fx)?S.fx:'',myFr=()=>frOK(S.fr)?S.fr||'':'';
let shopTab='fr',shopAsk='';
// Avatar dengan bingkai: bingkai bentuk (SVG) membungkus avatar lewat clipPath; bingkai lama pakai kelas CSS fr-*.
function avSpan(fr,inner,cls){const d=fr&&SVGFR[fr];cls=cls?' '+cls:'';
  if(!d)return `<span class="av${fr?' fr-'+fr:''}${cls}">${inner}</span>`;const [x,y,w,h]=d.ab;
  // Avatar TIDAK pakai <foreignObject>: Safari (iPhone) tidak mengecilkan isinya sesuai SVG -> emoji jadi raksasa.
  // Jadi: SVG cuma gambar bingkai; avatar = lapisan HTML seukuran kotak SVG, dipotong clipPath versi 0..1 (objectBoundingBox).
  const fs=(Math.min(w,h)*.31).toFixed(1);
  return `<span class="av svgfr${cls}"><svg viewBox="0 0 200 200" aria-hidden="true"><defs>${d.defs}<clipPath id="clh-${fr}" clipPathUnits="objectBoundingBox" transform="scale(.005)">${d.clip}</clipPath></defs>${d.deco}</svg><span class="svgclip" style="clip-path:url(#clh-${fr});-webkit-clip-path:url(#clh-${fr})"><span class="svgav" style="left:${x/2}%;top:${y/2}%;width:${w/2}%;height:${h/2}%;font-size:${fs}cqw">${inner}</span></span></span>`}
function renderShop(){if(!$('shopGrid'))return;$('shopBank').textContent=fmt(S.on);$('shopLvl').textContent=S.level;
  document.querySelectorAll('#shopTabs [data-st]').forEach(b=>b.classList.toggle('on',b.dataset.st===shopTab));
  $('shopNoc').textContent=N.n==null?'–':fmt(N.n);
  $('shopNote').textContent=ACC?'Beli pakai 🔮 Nocta: dapat dari bonus harian, quest, naik level, dan pencapaian. Tidak bisa dibeli pakai uang atau ditukar chip. Semua cuma tampilan, tidak bikin menang lebih sering.':'Login dulu supaya dapat 🔮 Nocta dan bisa belanja.';
  const av=avInner(S.av||'🙂',ACC&&ACC.uid);
  if(shopTab==='ms'){
    $('shopGrid').innerHTML=MS.map(([k,n,need])=>{const ok=msOK(k);return `<div class="sitem${ok?' owned':''}"><span class="sprev"><span class="av big fr-${k}">${av}</span></span><b>${n}</b><small>${ok?'Terbuka':'Puncak chip online '+fmt(need)}</small>${ok?`<button type="button" class="btn ghost" data-use="fr:${k}">${S.fr===k?'Dipakai':'Pakai'}</button>`:`<div class="sbar"><i style="width:${Math.min(100,(S.oPeak||0)/need*100)}%"></i></div>`}</div>`}).join('')
      +`<div class="sitem${frOK('sup')?' owned':''}"><span class="sprev"><span class="av big fr-sup">${av}</span></span><b>Supporter ❤️</b><small>${frOK('sup')?'Terima kasih sudah mendukung!':'Untuk donatur sukarela'}</small>${frOK('sup')?`<button type="button" class="btn ghost" data-use="fr:sup">${S.fr==='sup'?'Dipakai':'Pakai'}</button>`:'<button type="button" class="btn ghost" data-sup="1">Dukung</button>'}</div>`;
    return}
  $('shopGrid').innerHTML=SHOP.filter(x=>shopTab==='bt'?x[5]==='bt':x[0]===shopTab&&!x[5]).map(([t,k,n,lv,p])=>{const id=t+':'+k,has=own(t,k),cur=t==='fr'?S.fr===k:t==='tbl'?S.tbl===k:t==='cb'?S.cbk===k:S.fx===k;
    const prev=t==='fr'?avSpan(k,av,'big'):t==='tbl'?`<span class="sw big tbl-${k}"></span>`:t==='cb'?`<span class="cbprev cb-${k}"><span class="card back"></span></span>`:`<span class="fxprev">${FXE[k]}</span>`;
    let btn;if(has)btn=`<button type="button" class="btn ${cur?'gold':'ghost'}" data-use="${id}">${cur?(t==='fx'?'Lepas':'Dipakai'):'Pakai'}</button>`;
    else if(S.level<lv)btn=`<button type="button" class="btn ghost" disabled>Level ${lv}</button>`;
    else btn=`<button type="button" class="btn ${shopAsk===id?'gold':'ghost'}" data-buy="${id}" ${!ACC||N.n==null||N.n<nocPrice(p)?'disabled':''}>${shopAsk===id?'Yakin? '+fmt(nocPrice(p))+' 🔮':fmt(nocPrice(p))+' 🔮'}</button>`;
    const tl=t==='fx'&&window.FX3D?`<span class="tierlbl t${FX3D.TIER[k]}">${FX3D.TIERNAME[FX3D.TIER[k]]}</span>`:'';
    return `<div class="sitem${has?' owned':''}"><span class="sprev"${t==='fx'?` data-try="${k}"`:''}>${prev}</span>${tl}<b>${n}</b><small>${has?'Milikmu':'Lv '+lv+' · '+fmt(nocPrice(p))+' 🔮'}${t==='fx'?' · ketuk untuk coba':''}</small>${btn}</div>`}).join('')}
function shopUse(id){const [t,k]=id.split(':');
  if(t==='fr'){if(!frOK(k))return;S.fr=k}else if(t==='tbl')S.tbl=k;else if(t==='cb')S.cbk=k;else if(t==='fx')S.fx=S.fx===k?'':k;
  sfx.chip();save();render();if(O.code)renderRoom()}
async function shopBuy(id){const it=SHOP.find(x=>x[0]+':'+x[1]===id);if(!it||!ACC)return;const [t,k,n,lv,p0]=it,p=nocPrice(p0);
  if(own(t,k)||S.level<lv)return;if(N.n==null||N.n<p)return toast('🔮 Nocta kurang untuk beli '+esc(n)+'.');
  if(shopAsk!==id){shopAsk=id;renderShop();clearTimeout(shopBuy.t);shopBuy.t=setTimeout(()=>{shopAsk='';renderShop()},4000);return}
  shopAsk='';if(!await nocSpend(p,{['users/'+ACC.uid+'/save/own/'+id]:1}))return toast('Gagal membayar. Coba lagi.');S.own=S.own||{};S.own[id]=1;Snd.sample('buy',.9);toast('<b>'+esc(n)+'</b> sudah jadi milikmu!');shopUse(id)}
function fxBurst(k,x,y){const e=FXE[k];if(!e)return;const d=document.createElement('div');d.className='fxb fx-'+k;d.style.left=x+'px';d.style.top=y+'px';
  let h='<i class="ring"></i>';for(let i=0;i<10;i++){const a=i*36+Math.random()*20,r=40+Math.random()*30;h+=`<span style="--dx:${(Math.cos(a*Math.PI/180)*r).toFixed(0)}px;--dy:${(Math.sin(a*Math.PI/180)*r).toFixed(0)}px;animation-delay:${(Math.random()*.08).toFixed(2)}s">${k==='confetti'?'':e}</span>`}
  d.innerHTML=h;document.body.appendChild(d);setTimeout(()=>d.remove(),1100)}
async function fxTry(k,el){if(window.FX3D&&FX3D.isLegend(k))await Promise.race([FX3D.preload(),new Promise(r=>setTimeout(r,2500))]);setTimeout(()=>Snd.sample('fx_'+k,.85),260);if(window.FX3D)FX3D.play(k,{big:true,from:el,name:'Kamu',cb:myCb()});else{const r=el.getBoundingClientRect();fxBurst(k,r.left+r.width/2,r.top+r.height/2)}}
// kursi lawan memakai belakang kartu miliknya sendiri (terlihat semua orang)
function seatDeco(){if(!O.code||!O.st)return;const st=O.st;
  document.querySelectorAll('#room [data-k],#room [data-sk]').forEach(el=>{const k=el.dataset.k||el.dataset.sk,s=st.seats&&st.seats[k];let cb='red';
    if(s&&s.k==='h'){const p=O.players[s.u]||{};if(CBK.some(x=>x[0]===p.cb))cb=p.cb;supCheck(p.uid)}
    CBK.forEach(x=>el.classList.toggle('cb-'+x[0],x[0]===cb));
    const fx=s&&s.k==='h'?(O.players[s.u]||{}).fx:'',leg=!!(window.FX3D&&FX3D.isLegend(fx));el.classList.toggle('aura',leg);
    Object.keys(FXE).forEach(f=>el.classList.toggle('aura-'+f,leg&&f===fx));if(leg&&!S.fxSmall)FX3D.preload()})}
function supCheck(uid){if(!uid||uid in SUP||!O.net)return;SUP[uid]=false;O.net.get('supporters/'+uid).then(v=>{if(v===true){SUP[uid]=true;renderRoom()}}).catch(()=>{})}
function applyTheme(){const t=TBL.find(x=>x[0]===S.tbl&&tblOK(x))||TBL[0],r=document.documentElement.style;
  r.setProperty('--felt',t[3]);r.setProperty('--felt2',t[4]);r.setProperty('--felt3',t[5]);
  const c=CBK.find(x=>x[0]===S.cbk&&cbOK(x))||CBK[0];CBK.forEach(x=>document.body.classList.toggle('cb-'+x[0],x===c&&x[0]!=='red'));
  try{document.querySelector('meta[name=theme-color]').content=t[4]}catch(e){}}
const FRS=[['','Tanpa bingkai',0],['bronze','Perunggu',3],['silver','Perak',7],['gold','Emas',11],['legend','Legenda',15]];
const BOTAV=['🧔','👩','🧑','👱‍♀️','👴','🧑‍🦱'];
// Musim mingguan: id minggu ISO (Senin–Minggu). Menang minggu ini = total menang − total di awal minggu.
function weekId(){const d=new Date(srv()+7*36e5),t=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));const day=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-day);const y=new Date(Date.UTC(t.getUTCFullYear(),0,1));return t.getUTCFullYear()+'-W'+String(Math.ceil(((t-y)/864e5+1)/7)).padStart(2,'0')}
// streak menang lintas semua game: menang +1, kalah reset, seri tidak mengubah
function gRes(n){if(n>0){S.gStreak=(S.gStreak||0)+1;S.gBest=Math.max(S.gBest||0,S.gStreak,S.best||0)}else if(n<0)S.gStreak=0}
// leaderboard cuma hitung main online
function oRes(g,w,n){S.ow=S.ow||{};S.ow[g]=(S.ow[g]||0)+w;if(n>0){S.oStreak=(S.oStreak||0)+1;S.oBest=Math.max(S.oBest||0,S.oStreak)}else if(n<0)S.oStreak=0}
const oTot=x=>Object.values(x.ow||{}).reduce((a,b)=>a+b,0);
const totWins=x=>(x.wins||0)+(x.cpWins||0)+(x.reWins||0)+(x.rmWins||0)+(x.cbWins||0)+(x.pkWins||0);
function weekSync(){const w=weekId();if(S.wk!==w){S.wk=w;S.wkBase=totWins(S);S.wkBaseO=oTot(S)}return totWins(S)-(S.wkBase||0)}

let shoe=[],dealer=[],hands=[],active=0,phase='bet',bet=0;
const SUITS=['♠','♥','♦','♣'],RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
function newShoe(){shoe=[];for(let d=0;d<6;d++)for(const s of SUITS)for(const r of RANKS)shoe.push({r,s});for(let i=shoe.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[shoe[i],shoe[j]]=[shoe[j],shoe[i]]}}
const draw=()=>{if(shoe.length<60)newShoe();sfx.card();return shoe.pop()};
const cv=c=>c.r==='A'?11:['J','Q','K'].includes(c.r)?10:+c.r;
function val(cs){let t=0,a=0;for(const c of cs){t+=cv(c);if(c.r==='A')a++}while(t>21&&a){t-=10;a--}return{t,soft:a>0}}
const isBJ=h=>h.cards.length===2&&val(h.cards).t===21&&!h.split;
newShoe();

const cardHTML=(c,hide)=>hide?'<div class="card back"></div>':`<div class="card${'♥♦'.includes(c.s)?' r':''}"><div class="c1">${c.r}<br>${c.s}︎</div><div class="mid">${c.s}︎</div><div class="c2">${c.r}<br>${c.s}︎</div></div>`;
let shownD=0,shownH=[];
function renderCards(){
  const hide=phase==='play';
  const dEl=$('dealer');
  if(dealer.length<shownD||!dealer.length){dEl.innerHTML='';shownD=0}
  // re-render dealer fully when hole is revealed
  if(!hide&&dEl.querySelector('.back')){dEl.innerHTML=dealer.map((c,i)=>i===1?cardHTML(c).replace('class="card','class="card flip'):cardHTML(c)).join('');shownD=dealer.length}
  const init=shownD===0&&dealer.length===2&&hands.length===1&&hands[0].cards.length===2&&!hands[0].res;
  while(shownD<dealer.length){dEl.insertAdjacentHTML('beforeend',cardHTML(dealer[shownD],hide&&shownD===1));if(init)dEl.lastElementChild.style.animationDelay=(shownD*2+1)*.2+'s';shownD++}
  $('dVal').textContent=dealer.length?(hide?cv(dealer[0]):val(dealer).t):'';
  const hEl=$('hands');
  if(hEl.children.length!==hands.length||shownH.length!==hands.length){hEl.innerHTML=hands.map((h,i)=>`<div class="hand" id="h${i}"><div class="cards"></div><div class="label">Kamu <b></b></div><span class="tag" hidden></span></div>`).join('');shownH=hands.map(()=>0)}
  hands.forEach((h,i)=>{
    const el=$('h'+i),cs=el.querySelector('.cards');
    if(h.cards.length<shownH[i]){cs.innerHTML='';shownH[i]=0}
    while(shownH[i]<h.cards.length){cs.insertAdjacentHTML('beforeend',cardHTML(h.cards[shownH[i]]));if(init)cs.lastElementChild.style.animationDelay=shownH[i]*2*.2+'s';shownH[i]++}
    const v=val(h.cards);
    el.querySelector('b').textContent=(v.soft&&v.t<21?v.t-10+'/':'')+v.t+'  ·  '+fmt(h.bet);
    el.classList.toggle('on',phase==='play'&&i===active&&hands.length>1);
    const tg=el.querySelector('.tag');
    if(h.res){tg.hidden=false;tg.className='tag '+h.res[0];tg.textContent=h.res[1]}else tg.hidden=true;
  });
}
function render(){
  $('bank').textContent=fmt(S.bank);$('bankLbl').textContent=wal()==='on'?'Chip online':'Chip solo';$('hOn').textContent=fmt(S.on);$('hOff').textContent=fmt(S.off);
  $('streak').innerHTML=S.streak>=3?`<span class="fire">${S.streak}×</span>`:S.streak;
  $('bet').textContent=fmt(bet);if(document.activeElement!==$('sBetIn'))$('sBetIn').value=bet||'';
  const need=xpNeed(S.level);$('lvlTxt').textContent=`Level ${S.level} · ${fmt(S.xp)}/${fmt(need)} XP`;$('xpBar').style.width=Math.min(100,S.xp/need*100)+'%';
  const betting=phase!=='play';
  $('play').style.display=betting?'none':'flex';$('betting').style.display=betting?'flex':'none';
  $('chips').innerHTML=CHIPS.map(c=>{const lock=S.level<c.l;return `<button class="chip${lock?' locked':''}" style="background:${c.c}" data-v="${c.v}" ${lock||c.v>S.bank-bet?'disabled':''} title="${lock?'Terbuka di level '+c.l:'Tambah '+c.v}">${chipLbl(c.v)}</button>`}).join('');
  $('deal').disabled=bet<=0;$('allin').disabled=S.bank<1||bet>=S.bank;$('clear').disabled=bet<=0;
  $('rebet').disabled=!S.lastBet||S.lastBet>S.bank;
  if(phase==='play'){const h=hands[active];
    $('dbl').disabled=!(h.cards.length===2&&S.bank>=h.bet);
    $('split').disabled=!(h.cards.length===2&&hands.length<4&&cv(h.cards[0])===cv(h.cards[1])&&S.bank>=h.bet)}
  const can=S.day!==today();
  $('daily').disabled=!can;if(can){const k=S.dayStreak;S.dayStreak=nextStreak();$('daily').textContent=`Klaim ${fmt(dailyAmt())} chip`+(ACC?` + ${nocDaily()} 🔮`:'');S.dayStreak=k}else $('daily').textContent='Sudah diklaim hari ini';
  $('dotBonus').hidden=!can;renderQuests();
  const nAch=Object.keys(S.ach).length;
  applyTheme();
  $('tblGrid').innerHTML=TBL.filter(x=>!isShop('tbl',x[0])||own('tbl',x[0])).map(([k,n,l,a,b,c])=>`<button type="button" data-tbl="${k}" class="${(S.tbl||'green')===k?'on':''}" ${S.level<l?'disabled':''}><span class="sw" style="background:radial-gradient(ellipse at 50% 30%,${c},${a} 50%,${b})"></span>${S.level<l?'Lv'+l:n}</button>`).join('');
  $('cbGrid').innerHTML=CBK.filter(x=>!isShop('cb',x[0])||own('cb',x[0])).map(([k,n,l])=>`<button type="button" data-cbk="${k}" class="${(S.cbk||'red')===k?'on':''}" ${S.level<l?'disabled':''}><span class="cbprev cb-${k}"><span class="card back"></span></span>${S.level<l?'Lv'+l:n}</button>`).join('');
  $('fxSmallBtn').textContent='Efek besar: '+(S.fxSmall?'mati':'nyala');
  renderBlk();const myPic=ACC?picOf(ACC.uid):null;$('picDel').hidden=!okPic(myPic);
  $('avGrid').innerHTML=`<button data-av="pic" class="${S.av==='pic'?'on':''}" aria-label="${okPic(myPic)?'Pakai foto':'Upload foto'}">${okPic(myPic)?`<span class="av big"><img src="${myPic}" alt=""></span>`:'<b class="plus">+</b><small>Foto</small>'}</button>`+AVS.map(([a,l])=>`<button data-av="${a}" class="${(S.av||'🙂')===a?'on':''}" ${S.level<l?'disabled':''} aria-label="Avatar ${a}${S.level<l?', terbuka level '+l:''}">${S.level<l?`<svg class="lock"><use href="#i-lock"/></svg><small>Lv${l}</small>`:a}</button>`).join('');
  $('frGrid').innerHTML=[...FRS.map(f=>[f[0],f[1],f[2]]),...SHOP.filter(x=>x[0]==='fr'&&own('fr',x[1])).map(x=>[x[1],x[2],0]),...MS.filter(m=>msOK(m[0])).map(m=>[m[0],m[1],0]),...(frOK('sup')?[['sup','Supporter',0]]:[])].map(([f,nm,n])=>`<button data-fr="${f}" class="${(S.fr||'')===f?'on':''}" ${nAch<n?'disabled':''}>${avSpan(f,avInner(S.av||'🙂',ACC&&ACC.uid))}${nAch<n?n+' capaian':nm}</button>`).join('');renderShop();
  $('hist').innerHTML=(S.hist||[]).slice().reverse().map(h=>{const d=new Date(h.t);return `<div><small>${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}</small><span>${esc(h.g)}${h.d?` <small>${esc(h.d)}</small>`:''}</span><b class="${h.n>0?'up':h.n<0?'dn':''}">${h.n>0?'+':''}${fmt(h.n)}</b></div>`}).join('')||'<small>Belum ada ronde. Main dulu!</small>';
  $('dailyNote').textContent=`Beruntun ${S.dayStreak} hari. Datang tiap hari, bonusnya naik.`;
  const wr=S.hands?Math.round(S.wins/S.hands*100):0;
  $('stats').innerHTML=[['Tangan dimainkan',S.hands],['Menang',S.wins],['Kalah',S.losses],['Seri',S.pushes],['Blackjack',S.bjs],['Rasio menang',wr+'%'],['Streak terbaik (semua game)',Math.max(S.gBest||0,S.best||0)],['Streak sekarang',S.gStreak||0],['Chip online',fmt(S.on)],['Chip solo',fmt(S.off)],['Chip tertinggi',fmt(S.peak)],['Capsa dimainkan',S.cpPlayed],['Capsa menang',S.cpWins],['Reme dimainkan',S.rePlayed||0],['Reme menang',S.reWins||0],['Remi dimainkan',S.rmPlayed||0],['Remi menang',S.rmWins||0],['Capsa banting menang',S.cbWins||0],['Poker menang',S.pkWins||0]].map(r=>`<span>${r[0]}</span><b>${typeof r[1]==='number'?fmt(r[1]):r[1]}</b>`).join('');
  $('ach').innerHTML=ACH.map(a=>`<div class="a${S.ach[a[0]]?' got':''}"><i>${S.ach[a[0]]?'✓':'?'}</i><div>${a[1]}<small>${a[2]}</small></div></div>`).join('');
  $('achCount').textContent=Object.keys(S.ach).length+'/'+ACH.length;
  if(phase==='bet'&&S.bank<5&&bet===0)msg('Chip habis. Tekan Bagikan untuk isi ulang 1.000');
  if(phase==='bet'&&S.bank<5&&bet===0)$('deal').disabled=false;
  renderCards();
}
const xpNeed=l=>Math.round(120*Math.pow(l,1.45));
const dailyAmt=()=>500+150*Math.min(S.dayStreak,10)+50*S.level;
const nocDaily=()=>10+2*Math.min(S.dayStreak||0,10);
const nextStreak=()=>S.day===dayStr(srv()-864e5)?(S.dayStreak||0)+1:1;// streak setelah klaim hari ini
function loseParty(){
  Snd.sample('lose',.9);setTimeout(()=>Snd.voice('vo_lose',1),300);
  try{if(matchMedia('(prefers-reduced-motion: reduce)').matches)return}catch(e){}
  const cols=['#e8b931','#d23b3b','#1f8a4c','#7a2bbf','#f3efe2','#2e9be0'];
  for(let i=0;i<90;i++){const c=document.createElement('div');c.className='conf';c.style.left=Math.random()*100+'vw';c.style.background=cols[i%cols.length];
    c.style.setProperty('--d',(1.8+Math.random()*1.6)+'s');c.style.setProperty('--x',(Math.random()*200-100)+'px');c.style.setProperty('--r',(Math.random()*900)+'deg');
    c.style.animationDelay=Math.random()*.4+'s';document.body.appendChild(c);setTimeout(()=>c.remove(),4200)}
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.classList.contains('chip'))sfx.click()},true);
function msg(t,big){const m=$('msg');m.textContent=t;m.className=big?'big':'';void m.offsetWidth}
function toast(h){const t=document.createElement('div');t.className='toast';t.innerHTML=h;$('toasts').appendChild(t);setTimeout(()=>t.remove(),3200)}
function floatTxt(t){const f=document.createElement('div');f.className='float';f.textContent=t;const r=$('msg').getBoundingClientRect();f.style.left=(r.left+r.width/2-40)+'px';f.style.top=(r.top-10)+'px';document.body.appendChild(f);setTimeout(()=>f.remove(),1300)}
function unlock(k){if(S.ach[k])return;S.ach[k]=1;const a=ACH.find(x=>x[0]===k);toast(`Pencapaian terbuka: <b>${a[1]}</b> · +250 chip`);S.bank+=250;sfx.lvl();nocGive(20,'pencapaian')}
function addXP(n){S.xp+=n;while(S.xp>=xpNeed(S.level)){S.xp-=xpNeed(S.level);S.level++;const r=300*S.level;S.bank+=r;sfx.lvl();nocGive(5*S.level,'naik level');
  const u=CHIPS.find(c=>c.l===S.level);toast(`<b>Naik ke level ${S.level}!</b> Hadiah ${fmt(r)} chip${u?` · chip ${fmt(u.v)} terbuka`:''}`)}
  if(S.level>=5)unlock('l5');if(S.level>=10)unlock('l10')}

function addBet(v){if(phase!=='bet'&&phase!=='done')return;if(phase==='done')reset();if(v>S.bank-bet)return;bet+=v;sfx.chip();render()}
function reset(){phase='bet';dealer=[];hands=[];shownD=0;shownH=[];$('dealer').innerHTML='';$('hands').innerHTML=''}
function deal(){if($('sBetIn').value!==''&&(phase==='bet'))setBetSolo($('sBetIn').value);
  if(phase==='play'||phase==='reveal')return;
  if(phase==='done'){reset();if(S.lastBet&&S.lastBet<=S.bank)bet=S.lastBet}
  if(S.bank<5&&bet===0){S.bank+=1000;S.streak=0;toast('Isi ulang <b>1.000 chip</b>. Coba lagi!');save();render();return}
  if(bet<=0||bet>S.bank)return;
  S.bank-=bet;S.lastBet=bet;phase='play';active=0;flyChips($('bank'),$('msg'),Math.min(8,3+Math.round(Math.log10(bet+1)*2)));
  hands=[{cards:[draw()],bet}];dealer=[draw()];hands[0].cards.push(draw());dealer.push(draw());bet=0;
  msg('');render();
  const pBJ=isBJ(hands[0]),dBJ=val(dealer).t===21;
  if(pBJ||dBJ){setTimeout(finish,500);return}
  if(val(hands[0].cards).t===21)next();
}
function hit(){if(phase!=='play')return;const h=hands[active];h.cards.push(draw());const t=val(h.cards).t;render();if(t>=21)setTimeout(next,t>21?350:150)}
function stand(){if(phase!=='play')return;next()}
function dbl(){if(phase!=='play'||$('dbl').disabled)return;const h=hands[active];S.bank-=h.bet;h.bet*=2;h.dbl=1;h.cards.push(draw());render();setTimeout(next,350)}
function split(){if(phase!=='play'||$('split').disabled)return;const h=hands[active];S.bank-=h.bet;const n={cards:[h.cards.pop()],bet:h.bet,split:1};h.split=1;hands.splice(active+1,0,n);h.cards.push(draw());n.cards.push(draw());
  const aces=h.cards[0].r==='A';if(aces){h.done=n.done=1}render();if(aces){active=hands.length;setTimeout(finish,400)}else if(val(h.cards).t===21)next()}
function next(){active++;while(active<hands.length&&hands[active].done)active++;if(active>=hands.length)finish();else{const h=hands[active];render();if(val(h.cards).t===21)setTimeout(next,200)}}
function finish(){
  phase='reveal';render();
  const live=hands.some(h=>val(h.cards).t<=21)&&!(hands.length===1&&isBJ(hands[0]));
  const step=()=>{if(live&&val(dealer).t<17){dealer.push(draw());render();setTimeout(step,450)}else settle()};
  setTimeout(step,450);
}
function settle(){
  const d=val(dealer).t,dBJ=dealer.length===2&&d===21;let net=0,won=0,lost=0,bj=0;
  for(const h of hands){const p=val(h.cards).t;let pay=0,res;
    if(p>21)res=['lose','Bust'];
    else if(isBJ(h)&&!dBJ){pay=h.bet+Math.ceil(h.bet*1.5);res=['win','Blackjack!'];bj=1}
    else if(dBJ&&!isBJ(h))res=['lose','Kalah'];
    else if(d>21||p>d){pay=h.bet*2;res=['win','Menang']}
    else if(p===d){pay=h.bet;res=['push','Seri']}
    else res=['lose','Kalah'];
    h.res=res;S.bank+=pay;net+=pay-h.bet;S.hands++;
    if(res[0]==='win'){won++;S.wins++;if(h.dbl)unlock('dbl');if(h.split)unlock('spl');if(h.cards.length>=5)unlock('five')}else if(res[0]==='lose'){lost++;S.losses++}else S.pushes++}
  if(bj){S.bjs++;unlock('bj')}
  qEv('bjhand',hands.length);qEv('bjwin',won);if(bj)qEv('bjbj');if(hands.some(h=>h.dbl&&h.res&&h.res[0]==='win'))qEv('dblwin');
  let bonus=0;
  gRes(won&&!lost?1:lost&&!won?-1:0);
  if(won&&!lost){S.streak++;if(S.streak>=3){bonus=Math.round(net*Math.min(.1*(S.streak-2),.5));if(bonus>0){S.bank+=bonus;net+=bonus}}}
  else if(lost&&!won)S.streak=0;
  if(S.streak>=3)qEv('streak3');
  S.best=Math.max(S.best,S.streak);S.peak=Math.max(S.peak,S.bank);
  if(won)unlock('first');if(S.streak>=5)unlock('s5');if(S.streak>=10)unlock('s10');if(S.peak>=10000)unlock('k10');if(S.peak>=100000)unlock('k100');if(S.hands>=100)unlock('h100');
  addXP(10+won*15+bj*25+Math.round(Math.sqrt(hands.reduce((a,h)=>a+h.bet,0))));
  phase='done';
  const tb=hands.reduce((a,h)=>a+h.bet,0);logHist('Blackjack',net,bj?'Blackjack!':hands.map(h=>h.res[1]).join(', '));
  if(net>0){sfx.win();msg((bj?'Blackjack! ':'Menang ')+'+'+fmt(net)+(bonus?` (bonus streak +${fmt(bonus)})`:''),true);floatTxt('+'+fmt(net));flyChips($('dealer'),$('bank'),8);if(isBig(net,tb))setTimeout(()=>bigWin(net),450)}
  else if(net<0){loseParty();msg('Selamat, kamu kalah '+fmt(-net)+'!',true);flyChips($('hands'),$('dealer'),5)}
  else msg('Seri. Taruhan kembali');
  if(S.streak===2&&won)setTimeout(()=>toast('Satu kemenangan lagi untuk <b>bonus streak</b> +10%'),600);
  save();render();
}
$('chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(b&&!b.disabled)addBet(+b.dataset.v)});
$('allin').onclick=()=>{if(phase==='done')reset();if(phase!=='bet'||S.bank<1)return;bet=Math.floor(S.bank);sfx.chip();setTimeout(sfx.chip,70);setTimeout(sfx.chip,140);msg('ALL IN: '+fmt(bet)+' chip',true);render()};
$('clear').onclick=()=>{bet=0;render()};
$('deal').onclick=deal;$('hit').onclick=hit;$('stand').onclick=stand;$('dbl').onclick=dbl;$('split').onclick=split;
$('rebet').onclick=()=>{if(phase==='done')reset();bet=S.lastBet;deal()};
$('daily').onclick=()=>{if(ACC&&ACC.ro)return;const td=today();if(S.day===td)return;S.dayStreak=nextStreak();S.day=td;const a=dailyAmt();S.bank+=a;sfx.win();toast(`Bonus harian <b>+${fmt(a)}</b> chip`);nocGive(nocDaily(),'bonus harian');save();render()};
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'||mode!=='bj'||openP)return;const k=e.key.toLowerCase();
  if(k===' '){e.preventDefault();if(phase!=='play')deal()}
  else if(phase==='play'){if(k==='h')hit();else if(k==='s')stand();else if(k==='d')dbl();else if(k==='p')split()}
  else if(k==='r'&&!$('rebet').disabled)$('rebet').click();else if(k==='a'&&!$('allin').disabled)$('allin').click()});

// ===== CAPSA SUSUN =====
const BOTN=['Koh Ahong','Tante Lina','Bang Udin'];
const STAKES=[{v:10,l:1},{v:25,l:1},{v:50,l:2},{v:100,l:4},{v:250,l:6},{v:1000,l:9}];
const NM=['Kartu tinggi','Pair','Two pair','Trips','Straight','Flush','Full house','Four of a kind','Straight flush'];
const ROWN={top:'Depan',mid:'Tengah',back:'Belakang'},CAP={top:3,mid:5,back:5},FILL=['back','mid','top'],SHOW=['top','mid','back'];
const SO={'♣':0,'♦':1,'♥':2,'♠':3};
const rv=c=>c.r==='A'?14:c.r==='K'?13:c.r==='Q'?12:c.r==='J'?11:+c.r;
function ev(cs){
  const v=cs.map(rv).sort((a,b)=>b-a),cnt={};v.forEach(x=>cnt[x]=(cnt[x]||0)+1);
  const g=Object.keys(cnt).map(k=>[cnt[k],+k]).sort((a,b)=>b[0]-a[0]||b[1]-a[1]),o=g.map(x=>x[1]);
  if(cs.length===3)return g[0][0]===3?[3,...o]:g[0][0]===2?[1,...o]:[0,...v];
  const fl=cs.every(c=>c.s===cs[0].s);let st=0;
  if(g.length===5){if(v[0]-v[4]===4)st=v[0];else if(v[0]===14&&v[1]===5)st=5}
  if(st&&fl)return[8,st];if(g[0][0]===4)return[7,...o];if(g[0][0]===3&&g[1][0]===2)return[6,...o];
  if(fl)return[5,...v];if(st)return[4,st];if(g[0][0]===3)return[3,...o];if(g[0][0]===2&&g[1][0]===2)return[2,...o];if(g[0][0]===2)return[1,...o];return[0,...v];
}
const cmpE=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){const x=a[i]||0,y=b[i]||0;if(x!==y)return x-y}return 0};
function combos(n,k){const out=[],cur=[];const rec=s=>{if(cur.length===k){out.push(cur.slice());return}for(let i=s;i<=n-(k-cur.length);i++){cur.push(i);rec(i+1);cur.pop()}};rec(0);return out}
const C13=combos(13,5),C8=combos(8,5);
const hs=(e,top)=>top?(e[0]===3?3.6:e[0]===1?1:0)+e[1]/15:e[0]+e[1]/15;
function bestArr(h,noise){
  let best=null,bv=-1e9;
  for(const bi of C13){const back=bi.map(i=>h[i]),eb=ev(back),rest=h.filter((_,i)=>!bi.includes(i));
    for(const mi of C8){const mid=mi.map(i=>rest[i]),em=ev(mid);if(cmpE(eb,em)<0)continue;
      const top=rest.filter((_,i)=>!mi.includes(i)),et=ev(top);if(cmpE(em,et)<0)continue;
      const v=hs(eb)+1.25*hs(em)+1.5*hs(et,1)+(noise?Math.random()*noise:0);
      if(v>bv){bv=v;best={top,mid,back}}}}
  return best;
}
const rowVal=(e,r)=>r==='top'?(e[0]===3?3:1):r==='mid'?(e[0]===8?10:e[0]===7?8:e[0]===6?2:1):(e[0]===8?5:e[0]===7?4:1);
function vs(a,b){let p=0,wa=0,wb=0;const rows={};
  for(const r of SHOW){const ea=ev(a[r]),eb=ev(b[r]),c=cmpE(ea,eb);let x=0;if(c>0){x=rowVal(ea,r);wa++}else if(c<0){x=-rowVal(eb,r);wb++}rows[r]=x;p+=x}
  const sweep=wa===3?1:wb===3?-1:0;if(sweep)p*=2;return{rows,p,sweep}}
const foul=a=>cmpE(ev(a.back),ev(a.mid))<0||cmpE(ev(a.mid),ev(a.top))<0;
const sortH=h=>h.sort((x,y)=>rv(x)-rv(y)||SO[x.s]-SO[y.s]);
const sg=x=>x>0?'+'+x:''+x;
const cpCard=(c,cls)=>cardHTML(c).replace('class="card','data-id="'+c.id+'" class="card '+cls);
let cp={phase:'idle',hand:[],rows:{top:[],mid:[],back:[]},target:'back',bots:[],stake:S.cpStake||10,res:null};
function cpMsg(t,big){const m=$('cpMsg');m.textContent=t;m.className=big?'big':'';void m.offsetWidth}
function cpRender(){
  const ph=cp.phase;
  $('cpPlay').hidden=ph!=='arrange';$('cpBet').hidden=ph==='arrange'||ph==='dealing';$('deck').hidden=ph!=='dealing';
  $('cpChips').innerHTML=STAKES.map(c=>{const lock=S.level<c.l;return `<button class="chip${lock?' locked':''}${c.v===cp.stake?' sel':''}" style="background:${CHIPS.find(x=>x.v>=c.v)?.c||'#c0263a'}" data-s="${c.v}" ${lock?'disabled':''} title="${lock?'Terbuka di level '+c.l:c.v+' chip per poin'}">${c.v>=1000?c.v/1000+'K':c.v}</button>`}).join('');
  $('cpStake').textContent=fmt(cp.stake);
  $('bots').innerHTML=BOTN.map((n,i)=>{const b=cp.bots[i],r=cp.res&&cp.res[i];
    let st='<small>menunggu</small>';if(r)st=`<span class="tag ${r.p>0?'win':r.p<0?'lose':'push'}">${r.p>0?'Kamu '+sg(r.p):r.p<0?'Kamu '+r.p:'Seri'}${Math.abs(r.sweep)?' · sapu':''}</span>`;else if(b)st=ph==='dealing'?`<small>${b.n} kartu</small>`:b.arr?'<small>siap</small>':'<small>menyusun…</small>';
    const body=ph==='show'&&b?SHOW.map(k=>`<div class="mini">${b.arr[k].map((c,j)=>flipHTML(cpCard(c,'xs'),'cps'+cp.showId+i+k+j)).join('')}<small>${NM[ev(b.arr[k])[0]]}${r?' · '+sg(-r.rows[k]):''}</small></div>`).join(''):`<div class="mini stack">${b?'<div class="card xs back"></div>'.repeat(b.n??13):''}</div>`;
    return `<div class="bot"><div class="bn">${n} ${st}</div>${body}</div>`}).join('');
  $('prows').innerHTML=SHOW.map(r=>{const cs=cp.rows[r],nm=cs.length===CAP[r]?NM[ev(cs)[0]]:'',res=cp.res?cp.res.reduce((a,x)=>a+x.rows[r],0):null;
    return `<div class="prow-r${cp.target===r&&ph==='arrange'?' tgt':''}" data-r="${r}"><div class="rl">${ROWN[r]}<small>${nm}${res!==null?' · '+sg(res):''}</small></div><div class="slots">${cs.map(c=>cpCard(c,'sm')).join('')}${'<div class="slot"></div>'.repeat(CAP[r]-cs.length)}</div></div>`}).join('');
  $('phand').innerHTML=cp.hand.map(c=>cpCard(c,'sm')).join('');
  if(ph==='arrange'){const done=!cp.hand.length,bad=done&&foul(cp.rows),wait=cp.bots.some(b=>!b.arr);
    $('cpOpen').disabled=!done||bad||wait;
    if(bad)cpMsg('Busuk: belakang harus ≥ tengah ≥ depan');else if(done)cpMsg(wait?'Bot masih menyusun…':'Siap. Buka kartu!');}
}
function cpDeal(){
  if(S.bank<100){S.bank+=1000;toast('Isi ulang <b>1.000 chip</b>. Coba lagi!');save();render()}
  if(S.bank<cp.stake*10){cpMsg(`Butuh minimal ${fmt(cp.stake*10)} chip untuk ${fmt(cp.stake)}/poin`);return}
  const d=[];let id=0;for(const s of SUITS)for(const r of RANKS)d.push({r,s,id:id++});
  for(let i=d.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[d[i],d[j]]=[d[j],d[i]]}
  const mine=d.slice(0,13);cp.hand=[];cp.rows={top:[],mid:[],back:[]};cp.target='back';cp.res=null;
  cp.bots=BOTN.map((n,i)=>({hand:d.slice(13*(i+1),13*(i+2)),arr:null,n:0}));cp.phase='dealing';
  cpMsg('Dealer membagikan kartu…');cpRender();
  const done=()=>{cp.hand=sortH(mine);cp.bots.forEach(b=>b.n=13);cp.phase='arrange';cpMsg('Klik kartu untuk menaruhnya di baris yang menyala');cpRender();
    setTimeout(()=>{cp.bots.forEach((b,i)=>b.arr=bestArr(b.hand,[.05,.3,.6][i]));cpRender()},60)};
  let reduce=false;try{reduce=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  if(reduce||!Element.prototype.animate){done();return}
  const seats=[0,1,2,3];let i=0;
  const tick=()=>{if(cp.phase!=='dealing')return;if(i>=52){setTimeout(done,320);return}
    const seat=seats[i%4],round=i/4|0;i++;
    const from=$('deck').getBoundingClientRect();
    const tgtEl=seat<3?document.querySelectorAll('#bots .mini')[seat]:$('phand');
    const to=(tgtEl||$('prows')).getBoundingClientRect();
    const f=document.createElement('div');f.className='fly';document.body.appendChild(f);
    const fx=from.left+from.width/2-20,fy=from.top+from.height/2-28;
    const tx=seat<3?to.left+to.width/2-20:to.left+Math.min(to.width-40,round*44+(to.width-13*44)/2),ty=seat<3?to.top+to.height/2-28:to.top+Math.max(0,to.height/2-28);
    const rot=(Math.random()*30-15)+'deg';
    sfx.card();
    f.animate([{transform:`translate(${fx}px,${fy}px) rotate(0)`},{transform:`translate(${tx}px,${ty}px) rotate(${rot})`}],{duration:300,easing:'cubic-bezier(.2,.7,.3,1)'}).onfinish=()=>{
      f.remove();if(cp.phase!=='dealing')return;
      if(seat<3)cp.bots[seat].n++;else cp.hand.push(mine[round]);
      cpRender()};
    setTimeout(tick,55)};
  tick();
  if(Math.random()<.6)botSay(Math.random()*3|0,'deal',900);
}
function cpOpen(){
  if(cp.phase!=='arrange'||cp.hand.length||foul(cp.rows)||cp.bots.some(b=>!b.arr))return;
  cp.res=cp.bots.map(b=>vs(cp.rows,b.arr));const pts=cp.res.reduce((a,r)=>a+r.p,0);
  let chips=pts*cp.stake;if(chips<0)chips=-Math.min(-chips,S.bank);S.bank+=chips;
  S.cpPlayed++;gRes(pts);if(pts>0){S.cpWins++;unlock('cwin')}qEv('cpplay');if(pts>0)qEv('cpwin');
  const sw=cp.res.filter(r=>r.sweep===1).length;if(sw)unlock('sweep');if(sw===3)unlock('grand');
  S.peak=Math.max(S.peak,S.bank);if(S.peak>=10000)unlock('k10');if(S.peak>=100000)unlock('k100');
  addXP(15+Math.max(0,pts)*4);cp.phase='show';cp.showId=Date.now();logHist('Capsa susun',chips,(pts>0?'+':'')+pts+' poin');
  if(pts>0){sfx.win();cpMsg(`Menang ${sg(pts)} poin · +${fmt(chips)} chip`,true);floatTxt('+'+fmt(chips));flyChips($('bots'),$('bank'),8);if(isBig(chips,cp.stake))setTimeout(()=>bigWin(chips),450)}
  else if(pts<0){flyChips($('bank'),$('bots'),5);loseParty();cpMsg(`Selamat, kamu kalah ${-pts} poin (${fmt(chips)} chip)!`,true)}
  else cpMsg('Imbang, chip tetap');
  save();render();cpRender();botReact(pts);
}
$('cpView').addEventListener('click',e=>{
  const st=e.target.closest('[data-s]');if(st&&!st.disabled&&(cp.phase==='idle'||cp.phase==='show')){cp.stake=+st.dataset.s;S.cpStake=cp.stake;save();sfx.chip();cpRender();return}
  if(cp.phase!=='arrange')return;
  const card=e.target.closest('[data-id]'),row=e.target.closest('[data-r]');
  if(card){const id=+card.dataset.id;
    if(row){const r=row.dataset.r,i=cp.rows[r].findIndex(c=>c.id===id);cp.hand.push(cp.rows[r].splice(i,1)[0]);sortH(cp.hand);cp.target=r}
    else if(card.closest('#phand')){let r=cp.target;if(cp.rows[r].length>=CAP[r])r=FILL.find(x=>cp.rows[x].length<CAP[x]);if(!r)return;
      const i=cp.hand.findIndex(c=>c.id===id);cp.rows[r].push(cp.hand.splice(i,1)[0]);sortH(cp.rows[r]);
      if(cp.rows[r].length>=CAP[r]){const nx=FILL.find(x=>cp.rows[x].length<CAP[x]);if(nx)cp.target=nx}}
    sfx.card();if(cp.hand.length)cpMsg('Klik kartu untuk menaruhnya di baris yang menyala');cpRender();return}
  if(row){cp.target=row.dataset.r;cpRender()}
});
$('cpDeal').onclick=cpDeal;$('cpOpen').onclick=cpOpen;
$('cpBack').onclick=()=>{cp.hand=sortH([...cp.hand,...cp.rows.top,...cp.rows.mid,...cp.rows.back]);cp.rows={top:[],mid:[],back:[]};cp.target='back';cpMsg('Klik kartu untuk menaruhnya di baris yang menyala');cpRender()};
$('cpAuto').onclick=()=>{const all=[...cp.hand,...cp.rows.top,...cp.rows.mid,...cp.rows.back];const a=bestArr(all);cp.rows={top:sortH(a.top),mid:sortH(a.mid),back:sortH(a.back)};cp.hand=[];sfx.chip();cpRender()};
$('resetBtn').onclick=()=>{$('resetBtn').hidden=true;$('resetAsk').hidden=false;$('resetNo').focus()};
$('resetNo').onclick=()=>{$('resetBtn').hidden=false;$('resetAsk').hidden=true};
$('resetYes').onclick=()=>{const {day,q,own,dk,onKey,pend}=S;S=JSON.parse(JSON.stringify(def));Object.assign(S,{day});if(q)S.q=q;if(own)S.own=own;if(dk)S.dk=dk;if(onKey)S.onKey=onKey;if(pend)S.pend=pend;fixS();
  reset();bet=0;cp={phase:'idle',hand:[],rows:{top:[],mid:[],back:[]},target:'back',bots:[],stake:10,res:null};
  msg('Pasang taruhan, lalu Bagikan');cpMsg('Pilih nilai per poin, lalu Bagikan');
  $('resetBtn').hidden=false;$('resetAsk').hidden=true;save();render();cpRender();toast('Progres direset. Chip kembali <b>1.000</b>')};

// ===== CHAT =====
const BCOL=['#ffcf5a','#ff9fb8','#8fd6ff'];
const LINES={
 deal:[['Kartu bagus atau jelek, yang penting susunnya.','Pelan-pelan saja, tidak usah buru-buru.','Hmm… menarik.'],['Semoga hoki ya semuanya!','Aduh kartuku ajaib banget nih.','Yuk semangat!'],['Siap-siap kalah, bos!','Kartu gue dewa nih.','Udah, nyerah aja dari sekarang.']],
 win:[['Sabar, ronde depan pasti giliranmu.','Itu namanya pengalaman.','Jangan taruh kartu kuat di depan semua.'],['Hihi maaf yaa, lagi beruntung aja.','Yah kasian… mau tante ajarin?','Jangan sedih, nanti tante traktir.'],['HAHAHA mampus!','Bayar, bayar, bayar!','Ez. Next.']],
 lose:[['Bagus. Kamu belajar cepat.','Ah, saya kurang teliti.','Hm, kartumu memang lebih baik.'],['Wah hebat banget kamu!','Aduh tante kalah lagi…','Curang nih kayaknya, hihi.'],['Hoki doang itu.','Ulang! Gak terima gue.','Kartu gue dikutuk.']],
 hi:[['Halo. Selamat datang di meja.','Salam.'],['Haii sayang! Udah makan?','Halo halo!'],['Woi, siapa nih?','Yo.']],
 cheat:[['Tidak ada yang curang di meja saya.'],['Ih fitnah!'],['Lu kali yang curang.']],
 gg:[['Permainan yang bagus.'],['GG yaa!'],['GG apaan, gue belom puas.']],
 any:[['Hmm.','Fokus ke kartumu.','Begitu ya.','Menarik.'],['Iya iya.','Ahaha bisa aja.','Oh gitu ya?','Seru ya main gini.'],['Banyak omong lu.','Main aja, jangan ngobrol.','Terserah lu dah.','Sok asik.']]};
function addChat(who,text,col){const l=$('log'),p=document.createElement('p');
  if(who===null){p.className='sys';p.textContent=text}else{const b=document.createElement('b');b.textContent=who+': ';b.style.color=col||'#fff';p.appendChild(b);p.appendChild(document.createTextNode(text))}
  l.appendChild(p);while(l.children.length>80)l.firstChild.remove();l.scrollTop=l.scrollHeight}
const pick=a=>a[Math.random()*a.length|0];
function botSay(i,kind,delay){setTimeout(()=>{addChat(BOTN[i],pick(LINES[kind][i]),BCOL[i]);tone(880,.05,'sine',.03)},delay||600)}
function botReact(pts){if(!cp.res)return;const order=[0,1,2].sort(()=>Math.random()-.5).slice(0,2);
  order.forEach((i,k)=>botSay(i,cp.res[i].p<0?'win':cp.res[i].p>0?'lose':'any',900+k*1100))}
$('chatf').addEventListener('submit',e=>{e.preventDefault();const v=$('chatIn').value.trim();if(!v)return;$('chatIn').value='';addChat('Kamu',v,'var(--gold)');
  const t=v.toLowerCase();const kind=/curang|cheat|licik/.test(t)?'cheat':/\bgg\b|good game/.test(t)?'gg':/halo|hai|\bhi\b|hello|pagi|malam|siang|sore/.test(t)?'hi':'any';
  const who=[0,1,2].sort(()=>Math.random()-.5).slice(0,kind==='any'?1:2);who.forEach((i,k)=>botSay(i,kind,700+k*900+Math.random()*600))});
addChat(null,'Kamu duduk di meja capsa. Sapa para pemain!');
function soundUI(st){st=st||Snd.status();$('sound').textContent='Suara: '+(Snd.muted?'mati':'nyala');$('sound').setAttribute('aria-pressed',String(!Snd.muted));
  const p=$('sndPill');
  if(st==='locked'){p.hidden=false;p.className='sndpill';p.textContent='Ketuk di mana saja untuk menyalakan suara'}
  else if(st==='blocked'){p.hidden=false;p.className='sndpill bad';p.textContent='Suara diblokir browser. Ketuk di sini untuk coba lagi. iPhone: matikan mode senyap. Di dalam iframe: halaman induk perlu allow="autoplay".'}
  else p.hidden=true}
Snd.onStatus(soundUI);
$('sound').onclick=()=>{Snd.setMuted(!Snd.muted);soundUI();if(!Snd.muted)setTimeout(sfx.win,60)};
$('sndPill').onclick=()=>{Snd.unlock();setTimeout(sfx.chip,120)};
const ambUI=()=>{$('ambBtn').textContent='Musik: '+(Snd.ambOn?'nyala':'mati');$('ambBtn').setAttribute('aria-pressed',String(Snd.ambOn))};ambUI();
$('ambBtn').onclick=()=>{Snd.setAmb(!Snd.ambOn);ambUI();if(Snd.ambOn&&Snd.muted)toast('Suara sedang mati. Nyalakan <b>Suara</b> untuk mendengar musik')};
$('avGrid').addEventListener('click',e=>{const b=e.target.closest('[data-av]');if(!b||b.disabled)return;
  if(b.dataset.av==='pic'){if(!ACC)return toast('Login dulu untuk pakai foto sendiri');if(!okPic(PIC[ACC.uid])||S.av==='pic')return $('picIn').click()}
  S.av=b.dataset.av;sfx.chip();save();render();if(O.code)renderRoom()});
$('shopTabs').addEventListener('click',e=>{const b=e.target.closest('[data-st]');if(!b)return;shopTab=b.dataset.st;shopAsk='';renderShop()});
$('shopGrid').addEventListener('click',e=>{const b=e.target.closest('[data-buy],[data-use],[data-sup],[data-try]');if(!b||b.disabled)return;
  if(b.dataset.buy)shopBuy(b.dataset.buy);else if(b.dataset.use)shopUse(b.dataset.use);else if(b.dataset.sup)openPanel('support');else if(b.dataset.try)fxTry(b.dataset.try,b)});
$('supBtn').onclick=()=>openPanel('support');
// ---------- LAPOR BUG ----------
// Laporan disimpan di bugs/<uid>/<id> sebagai teks biasa (field txt) + jam kirim. Hanya admin (admins/<uid>=true) yang bisa membaca.
// Batas: 1 laporan per menit per akun (dijaga aturan database lewat bugrl/<uid>).
const APP_VER='2026-12-23';
const ERRS=[];const errPush=m=>{ERRS.push(new Date().toTimeString().slice(0,8)+' '+String(m).slice(0,300));if(ERRS.length>15)ERRS.shift()};
addEventListener('error',e=>errPush((e.message||'error')+(e.filename?' @'+e.filename.split('/').pop()+':'+e.lineno:'')));
addEventListener('unhandledrejection',e=>errPush('promise: '+((e.reason&&e.reason.message)||e.reason)));
function bugCtx(){const st=O.st,L2=[];const add=(k,v)=>L2.push(k+': '+v);
  add('Versi',APP_VER);add('Waktu',new Date().toLocaleString('id-ID'));add('Akun',ACC?ACC.name+' ('+ACC.uid+')':'tidak login');
  add('Mode',typeof mode!=='undefined'?mode:'?');add('Chip online/offline',fmt(S.on||0)+' / '+fmt(S.off||0));
  if(O.code&&st){add('Meja',O.code);add('Game',st.game);add('Fase',st.phase);add('Ronde',st.round);add('Kursiku',myKey()||'menonton');add('Host',O.isHost?'saya':'orang lain');
    add('Kursi',KEYS(st).map(k=>{const x=st.seats[k];return k+'='+(!x?'-':x.k==='h'?'pemain'+(x.away?'(away)':''):x.k==='b'?'bot':'kosong')}).join(', '));
    if(st.game==='bj')add('Bandar',st.bk||'komputer');if(st.game==='pk')add('Street/pot',st.street+' / '+(typeof pkPot==='function'?pkPot(st):'?'));
    add('Aksi tertunda',L.pend?(acked(L.pend)?'sudah dibalas':'BELUM dibalas host'):'tidak ada')}
  else add('Meja','tidak di meja');
  add('Layar',innerWidth+'x'+innerHeight+(matchMedia('(display-mode: standalone)').matches?' (dipasang di layar utama)':''));add('Browser',navigator.userAgent);
  add('Error terakhir',ERRS.length?'\n  '+ERRS.join('\n  '):'tidak ada');return L2.join('\n')}
async function bugOpen(){$('bugNote').textContent=ACC?'':'Login dulu untuk mengirim laporan.';$('bugSend').disabled=!ACC;$('bugAdmin').hidden=true;
  if(!ACC)return;try{const n=await getNet();const adm=await n.get('admins/'+ACC.uid);if(adm===true){$('bugAdmin').hidden=false;const all=await n.get('bugs')||{};
    $('bugCount').textContent=Object.values(all).reduce((a,u)=>a+Object.keys(u||{}).length,0)+' laporan tersimpan.'}}catch(e){}}
$('fxSmallBtn').onclick=()=>{S.fxSmall=!S.fxSmall;save();render()};
// landscape: meja selebar layar; tombol lain jadi tombol melayang (⋯ 👥 😀 💬) yang membuka panel kecil
function roomPop(p){const r=$('room'),cur=['rb','pl','emo','chat'].find(x=>r.classList.contains('pop-'+x));['rb','pl','emo','chat'].forEach(x=>r.classList.remove('pop-'+x));
  if(p&&p!==cur){r.classList.add('pop-'+p);if(p==='chat'){const b=r.querySelector('.chat .chatbody');if(b&&b.hidden)r.querySelector('.chat .chathead').click()}}
  document.querySelectorAll('#roomFab [data-pop]').forEach(b=>b.classList.toggle('on',r.classList.contains('pop-'+b.dataset.pop)))}
$('roomFab').addEventListener('click',e=>{const b=e.target.closest('[data-pop]');if(!b)return;e.stopPropagation();roomPop(b.dataset.pop)});
document.addEventListener('click',e=>{if(!e.target.closest('#roomFab,.roombar,#seatList,#emoBar,#qcBar,#room>.chat'))roomPop(null)});
$('hdrBtn').onclick=()=>{document.body.classList.toggle('showhdr');roomPop(null)};
{const u=document.querySelector('#room>.chat .unread');if(u)new MutationObserver(()=>{$('fabDot').hidden=u.hidden}).observe(u,{attributes:true,attributeFilter:['hidden']})}

$('plToggle').onclick=e=>{e.stopPropagation();const o=$('room').classList.toggle('plopen');$('plToggle').setAttribute('aria-expanded',String(o))};
document.addEventListener('click',e=>{if($('room').classList.contains('plopen')&&!e.target.closest('#seatList,#plToggle')){$('room').classList.remove('plopen');$('plToggle').setAttribute('aria-expanded','false')}});
$('bugBtn').onclick=()=>openPanel('bug');$('bugBtn2').onclick=()=>openPanel('bug');
$('bugSend').onclick=async()=>{const t=$('bugTxt').value.trim();if(!ACC)return;if(t.length<5){$('bugNote').textContent='Tulis sedikit apa yang terjadi ya.';return}
  $('bugSend').disabled=true;$('bugNote').textContent='Mengirim…';
  try{const n=await getNet(),ts=n.now(),id=ts.toString(36)+rid(4),txt=('LAPORAN BUG\n'+'='.repeat(30)+'\nCerita pemain:\n'+t+'\n\nInfo otomatis:\n'+bugCtx()).slice(0,6000);
    await n.update('',{['bugs/'+ACC.uid+'/'+id]:{ts,txt},['bugrl/'+ACC.uid]:ts});
    $('bugTxt').value='';$('bugNote').textContent='Terkirim, makasih! Laporanmu akan dicek.';sfx.chip()}
  catch(e){$('bugNote').textContent='Belum bisa kirim. Tunggu 1 menit sejak laporan terakhir, lalu coba lagi.'}
  $('bugSend').disabled=false};
$('bugDl').onclick=async()=>{try{const n=await getNet(),all=await n.get('bugs')||{},rows=[];
    for(const[u,list]of Object.entries(all))for(const[id,b]of Object.entries(list||{}))rows.push(b);
    rows.sort((a,b)=>a.ts-b.ts);const out=rows.map((b,i)=>'#'+(i+1)+'  '+new Date(b.ts).toLocaleString('id-ID')+'\n'+b.txt).join('\n\n'+'-'.repeat(40)+'\n\n')||'Belum ada laporan.';
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/plain;charset=utf-8'}));a.download='laporan-bug-'+new Date().toISOString().slice(0,10)+'.txt';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
  catch(e){toast('Gagal mengunduh laporan')}};
$('donLink').addEventListener('click',e=>{if(!DON_URL){e.preventDefault();toast('Link donasi belum tersedia. Nanti diumumkan di sini.')}});
if(DON_URL){$('donLink').href=DON_URL;$('donLink').target='_blank';$('donLink').rel='noopener';$('donLink').textContent='Donasi sukarela';$('donLink').removeAttribute('aria-disabled')}
$('tblGrid').addEventListener('click',e=>{const b=e.target.closest('[data-tbl]');if(!b||b.disabled)return;S.tbl=b.dataset.tbl;sfx.chip();save();render()});
$('cbGrid').addEventListener('click',e=>{const b=e.target.closest('[data-cbk]');if(!b||b.disabled)return;S.cbk=b.dataset.cbk;sfx.chip();save();render()});
$('frGrid').addEventListener('click',e=>{const b=e.target.closest('[data-fr]');if(!b||b.disabled||!frOK(b.dataset.fr))return;S.fr=b.dataset.fr;sfx.chip();save();render();if(O.code)renderRoom()});
let mode='bj';
const HASH={bj:'blackjack',cp:'capsa',on:'online',home:''};
function setMode(m){mode=m;$('homeView').hidden=m!=='home';$('homeBtn').hidden=m==='home';document.querySelector('.chipstat').hidden=m==='home';if(m==='home'){homeStep('hMain');$('hOn').textContent=fmt(S.on);$('hOff').textContent=fmt(S.off)}$('bjView').hidden=m!=='bj';$('cpView').hidden=m!=='cp';$('onView').hidden=m!=='on';$('streakBox').hidden=m!=='bj';
  document.querySelectorAll('.modes button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));cpRender();render();if(m==='on')onEnter()}
function goMode(m){try{history.replaceState(null,'',location.pathname+(m==='on'?location.search:'')+(HASH[m]?'#'+HASH[m]:''))}catch(x){}setMode(m)}
$('homeBtn').onclick=()=>goMode('home');
$('homeView').addEventListener('click',e=>{const b=e.target.closest('[data-h]');if(!b)return;const h=b.dataset.h;sfx.chip&&sfx.chip();
  if(h==='off')homeStep('hOffline');else if(h==='tut')homeStep('hTut');else if(h==='back')homeStep('hMain');else goMode(h)});
function homeStep(id){['hMain','hOffline','hTut','hTutStep'].forEach(x=>$(x).hidden=x!==id);try{$('homeView').scrollIntoView({block:'start'})}catch(e){}}
const modeFromURL=()=>new URLSearchParams(location.search).get('room')||location.hash==='#online'?'on':location.hash==='#capsa'?'cp':location.hash==='#blackjack'?'bj':'home';
addEventListener('hashchange',()=>setMode(modeFromURL()));
// =====================================================================
// ===== ONLINE (multiplayer) =====
// Model: HOST yang pegang kendali. Host menulis rooms/<kode>/state (kartu, giliran,
// hasil). Pemain lain hanya menulis rooms/<kode>/act/<uid> (aksi terakhir mereka)
// dan rooms/<kode>/players/<uid> (nama + "masih online"). Semua orang membaca state
// yang sama, jadi tampilan & animasi sinkron. Kalau host hilang, pemain yang paling
// lama di meja otomatis jadi host baru dan meneruskan state yang sama.
// =====================================================================
const SL={'♠':'S','♥':'H','♦':'D','♣':'C'},LS={S:'♠',H:'♥',D:'♦',C:'♣'};
const enc=c=>c.r+SL[c.s];
const dec=x=>({r:x.slice(0,-1),s:LS[x.slice(-1)],id:x});
const decL=s=>s?String(s).split(',').filter(Boolean).map(dec):[];
const encL=a=>a.map(enc).join(',');
const SEATS=['s0','s1','s2','s3'];// capsa selalu 4 kursi
// Blackjack: jumlah kursi diatur host (st.cfg.n, 2–6). KEYS(st) = daftar kursi meja ini.
const ALLK=['s0','s1','s2','s3','s4','s5'];
const KEYS=st=>st&&['bj','re','rm','cb','pk'].includes(st.game)?ALLK.slice(0,(st.cfg&&st.cfg.n)||4):SEATS;
const botsOn=st=>!(st&&st.cfg&&st.cfg.bots===false);
const BOTX=['Mbak Sari','Pak Joko','Om Rudi'];
const DEAL_MS=3600,ARR_MS=90000,BET_MS=20000,TURN_MS=30000,AWAY_MS=25000;
const rid=(n,abc='ABCDEFGHJKLMNPQRSTUVWXYZ23456789')=>{let s='';const a=new Uint32Array(n);crypto.getRandomValues(a);for(const x of a)s+=abc[x%abc.length];return s};
const clone=o=>JSON.parse(JSON.stringify(o??null));
const arr=x=>Array.isArray(x)?x.filter(v=>v!=null):x&&typeof x==='object'?Object.keys(x).sort((a,b)=>a-b).map(k=>x[k]).filter(v=>v!=null):[];
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Meja terakhir disimpan di perangkat supaya bisa balik ke kursi yang sama walau tab/app ditutup.
const LASTK='bj-last',getLast=()=>{try{const v=JSON.parse(localStorage.getItem(LASTK)||'null');return v&&Date.now()-v.ts<30*60e3?v:null}catch(e){return null}};
const setLast=v=>{try{v?localStorage.setItem(LASTK,JSON.stringify(v)):localStorage.removeItem(LASTK)}catch(e){}};
let myId;try{myId=sessionStorage.getItem('bj-uid')}catch(e){}
if(!myId){const l=getLast();myId=l&&Date.now()-l.ts>12000&&l.id||rid(12,'abcdefghijkmnpqrstuvwxyz23456789');try{sessionStorage.setItem('bj-uid',myId)}catch(e){}}
const O={net:null,code:null,rp:'',meta:null,players:{},plLoaded:false,st:null,acts:{},chat:{},unsub:[],timer:0,hb:0,isHost:false,seq:0,seen:new Set(),botSeen:new Set(),pres:{},hostName:'',auto:false};
const L={round:-1,hand:[],rows:{top:[],mid:[],back:[]},target:'back',sent:0,anim:-1,cnt:{},bjSeen:{},bjRound:-1,bet:0,lastBet:0};
const now=()=>O.net?O.net.now():Date.now();
const alive=p=>!!p&&p.online!==false&&now()-(p.seen||0)<AWAY_MS;
const seatOf=(st,u)=>{if(!st||!st.seats)return null;for(const k of KEYS(st)){const s=st.seats[k];if(s&&s.k==='h'&&s.u===u)return k}return null};
const myKey=()=>seatOf(O.st,myId);
function newMyId(){myId=rid(12,'abcdefghijkmnpqrstuvwxyz23456789');try{sessionStorage.setItem('bj-uid',myId)}catch(e){}}

// ---------- lobby ----------
let pickG='cp';
$('gamePick').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;pickG=b.dataset.g;[...$('gamePick').children].forEach(x=>x.classList.toggle('on',x===b))});
const lobbyErr=t=>{$('lobbyErr').textContent=t||''};
function nickOK(){if(!ACC){lobbyErr('Masuk ke akunmu dulu ya.');renderAcc();return null}return ACC.name}
async function getNet(){
  if(O.net)return O.net;
  O.net=await Net.init();
  if(O.net.kind==='local'){const n=$('netNote');n.hidden=false;if(O.net.failed&&!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)){n.innerHTML='<b>Server game tidak bisa dihubungi.</b> Cek internet, atau matikan adblock/VPN untuk web ini. Mode solo tetap bisa dimainkan. <button type="button" class="linkbtn" id="netRe">Muat ulang</button>';$('netRe').onclick=()=>location.reload()}else n.textContent=(O.net.failed?'Firebase gagal dimuat ('+O.net.failed+'). ':'Firebase belum diatur. ')+'Sekarang MODE UJI LOKAL: hanya bisa main antar-tab di browser ini. Isi capsa/firebase-config.js untuk main online sungguhan.'}
  try{O.net.cleanup()}catch(e){}
  return O.net}
async function onEnter(){
  await getNet();
  if(O.code||O.auto)return;O.auto=true;
  const q=new URLSearchParams(location.search).get('room');
  if(q){$('joinCode').value=q.toUpperCase();if(ACC)joinRoom(q);else{O.auto=false;$('authHint').textContent='Masuk atau daftar akun dulu, nanti langsung masuk ke meja '+q.toUpperCase()+'.'}}
}
$('mkRoom').onclick=()=>createRoom(false);
async function createRoom(pub){
  const nick=nickOK();if(!nick)return;lobbyErr('');const net=await getNet();
  const pre={cp:'CAPSA-',bj:'BJACK-',re:'REME-',rm:'REMI-',cb:'BANT-',pk:'POKR-'}[pickG];let code=null;
  try{for(let i=0;i<6&&!code;i++){const c=pre+rid(4);if(!await net.get('rooms/'+c+'/meta'))code=c}}catch(e){return lobbyErr('Gagal terhubung ke server: '+e.message)}
  if(!code)return lobbyErr('Gagal membuat kode, coba lagi.');
  const t=net.now(),seats={s0:{k:'h',u:myId,name:nick}};
  [1,2,3].forEach(i=>seats['s'+i]={k:'b',bi:i-1,name:BOTN[i-1]});
  const room={meta:{game:pickG,host:myId,created:t,expires:t+12*3600e3},state:{game:pickG,phase:'idle',round:0,stake:10,seats,...(pub?{pub:true}:{})}};
  // batas laju: roomrl/<uid> ikut ditulis dalam satu update; aturan database menolak kalau < 6 dtk dari meja terakhir
  try{if(ACC)await net.update('',{['rooms/'+code]:room,['roomrl/'+ACC.uid]:t});else await net.set('rooms/'+code,room)}
  catch(e){return lobbyErr(/permission|denied/i.test(e.message||'')?'Pelan-pelan, tunggu beberapa detik sebelum membuat meja lagi.':'Gagal membuat meja: '+e.message)}
  await enterRoom(code,nick);if(pub){O.lobbyAt=0;lobbySync(true)}}

// ---------- MAIN CEPAT (matchmaking) ----------
// Tanpa server: meja publik mendaftarkan diri di lobby/<game>/<kode> (diperbarui host tiap 15 dtk).
// Pemain yang menekan Main cepat membaca daftar itu dan masuk ke meja paling ramai yang masih ada kursi.
// Data yang tidak diperbarui > 45 dtk dianggap mati dan diabaikan.
const LOBBY_FRESH=45000,PUB_WAIT=10000;
// Meja publik: ronde berikutnya mulai otomatis 10 dtk setelah ronde selesai (atau setelah meja dibuat),
// supaya pemain tidak tergantung host yang diam. Host tetap bisa menekan Mulai lebih cepat.
function pubWaitFrom(st){const t=now();
  if(st.phase==='idle'){if(O.idleKey!==O.code+':'+st.round){O.idleKey=O.code+':'+st.round;O.idleAt=t}return O.idleAt}
  if(st.game==='cp')return st.phase==='show'?st.showAt||t:null;
  if(st.game==='bj')return null;// blackjack sudah lanjut sendiri dari 'done'
  return st.phase==='done'?st.doneAt||t:null}
function pubAuto(){const st=O.st;const el=$('autoCd');if(!st||!st.pub){el.hidden=true;return}
  const from=pubWaitFrom(st);if(from==null){el.hidden=true;return}
  const left=Math.max(0,Math.ceil((from+PUB_WAIT-now())/1000));el.hidden=false;el.textContent='Ronde baru otomatis dalam '+left+' dtk';
  if(left>0||!O.isHost)return;if(now()-(O.autoTry||0)<PUB_WAIT)return;O.autoTry=now();
  try{({cp:cpStart,bj:bjStart,re:reStart,rm:rmStart,cb:cbStart,pk:pkStart})[st.game]()}catch(e){console.error(e)}}
function lobbyInfo(st){const ks=KEYS(st),hum=ks.filter(k=>st.seats[k]&&st.seats[k].k==='h'&&!st.seats[k].away).length;
  const wait=Object.entries(O.players||{}).filter(([u,p])=>alive(p)&&!ks.some(k=>st.seats[k]&&st.seats[k].u===u)).length;
  return {n:Math.min(hum+wait,ks.length),cap:ks.length,ph:String(st.phase||'').slice(0,10),stake:st.stake||10}}
function lobbySync(force){if(!O.isHost||!O.st||!O.st.pub||!ACC||!O.net)return;const t=now(),inf=lobbyInfo(O.st),sig=inf.n+'/'+inf.cap+'/'+inf.stake;
  if(!force&&t-(O.lobbyAt||0)<15000&&sig===O.lobbySig)return;O.lobbyAt=t;O.lobbySig=sig;
  O.net.set('lobby/'+O.st.game+'/'+O.code,{...inf,ts:t,u:ACC.uid}).catch(()=>{})}
async function quickPlay(){const nick=nickOK();if(!nick)return;lobbyErr('');const btn=$('quickPlay');btn.disabled=true;btn.textContent='Mencari meja…';
  try{const net=await getNet();
    const find=async()=>{const list=await net.get('lobby/'+pickG).catch(()=>null)||{},t=net.now(),minC=pickG==='bj'?5:0;
      const c=Object.entries(list).filter(([code,x])=>x&&t-x.ts<LOBBY_FRESH&&x.n>=1&&x.n<x.cap&&S.on>=Math.max(minC,pickG==='bj'?5:(x.stake||10)))
        .sort((a,b)=>b[1].n-a[1].n||b[1].ts-a[1].ts);
      for(const[code]of c){const meta=await net.get('rooms/'+code+'/meta').catch(()=>null);if(meta&&meta.expires>t&&meta.game===pickG)return code}
      return null};
    let code=await find();
    if(!code){await new Promise(r=>setTimeout(r,400+Math.random()*1200));code=await find()}// cegah 2 orang bikin meja bersamaan
    if(code){toast('Ketemu meja <b>'+esc(code)+'</b>, bergabung…');await enterRoom(code,nick)}
    else{toast('Belum ada meja publik. Kamu dibuatkan meja, <b>pemain lain akan masuk otomatis</b> (bot dulu sementara).');await createRoom(true)}}
  catch(e){lobbyErr('Gagal mencari meja: '+e.message)}
  btn.disabled=false;btn.textContent='⚡ Main cepat'}
$('quickPlay').onclick=quickPlay;
$('joinF').addEventListener('submit',e=>{e.preventDefault();joinRoom($('joinCode').value)});
async function joinRoom(raw){
  const nick=nickOK();if(!nick)return;lobbyErr('');
  let code=String(raw||'').trim().toUpperCase().replace(/\s/g,'');
  const net=await getNet();
  const tries=/^[A-Z2-9]{4}$/.test(code)?['CAPSA-'+code,'BJACK-'+code,'REME-'+code,'REMI-'+code,'BANT-'+code,'POKR-'+code]:[code];
  if(!tries.every(c=>/^(CAPSA|BJACK|REME|REMI|BANT|POKR)-[A-Z2-9]{4}$/.test(c)))return lobbyErr('Kode tidak valid. Contoh: CAPSA-7K2Q');
  for(const c of tries){let meta;try{meta=await net.get('rooms/'+c+'/meta')}catch(e){return lobbyErr('Gagal terhubung: '+e.message)}
    if(meta){if(meta.expires<net.now())return lobbyErr('Meja '+c+' sudah kedaluwarsa. Buat meja baru ya.');return enterRoom(c,nick)}}
  lobbyErr('Meja '+tries[0]+' tidak ditemukan. Cek lagi kodenya.')}

async function enterRoom(code,nick){
  const net=O.net;Object.assign(O,{code,nick,rp:'rooms/'+code,meta:null,players:{},plLoaded:false,st:null,acts:{},chat:{},seen:new Set(),botSeen:new Set(),pres:{},enteredAt:net.now()});
  Object.assign(L,{round:-1,hand:[],rows:{top:[],mid:[],back:[]},sent:0,anim:-1,bjSeen:{},bjRound:-1,bet:0});
  try{history.replaceState(null,'',location.pathname+'?room='+code+'#online')}catch(e){}
  L.pend=0;L.pendAt=0;L.bet=0;// aksi tertunda dari meja sebelumnya tidak boleh mengunci tombol di meja ini
  let me=O.rp+'/players/'+myId,prev=await net.get(me).catch(()=>null);
  // id kursi ini pernah dipakai akun lain di perangkat yang sama: buat id baru (aturan database mengunci kursi per akun)
  if(prev&&prev.uid&&ACC&&prev.uid!==ACC.uid){newMyId();me=O.rp+'/players/'+myId;prev=null}
  O.joined=prev&&prev.joined||net.now();
  const hello=()=>{if(O.code!==code)return;net.update(me,{name:nick,uid:ACC?ACC.uid:'',bank:Math.floor(S.bank),av:S.av||'🙂',fr:myFr(),cb:myCb(),fx:myFx(),online:true,seen:net.now(),joined:O.joined}).catch(e=>console.warn('masuk meja',e));net.onDisconnect(me+'/online',false)};
  hello();
  O.unsub.push(net.on(O.rp+'/meta',v=>{v=safe(v);if(O.meta&&v&&v.host!==O.meta.host){const p=O.players[v.host];addSys('Host meja sekarang: '+(v.host===myId?'kamu':(p&&p.name||'pemain lain'))+'.')}O.meta=v;if(!v){addSys('Meja sudah dihapus.');}changed()}));
  O.unsub.push(net.on(O.rp+'/players',v=>{O.players=safe(v)||{};O.plLoaded=true;presence();changed()}));
  O.lxN=null;O.unsub.push(net.on(O.rp+'/state',v=>{v=safe(v);if(v&&v.lx)actFx(v);O.st=v;if(v&&v.kick&&v.kick[myId]>net.now()&&O.code===code){toast('Kamu dikeluarkan dari meja '+esc(code)+' oleh host');leaveRoom();return}changed()}));
  O.unsub.push(net.on(O.rp+'/act',v=>{O.acts=v||{};if(O.isHost)hostStep()}));
  O.unsub.push(net.on(O.rp+'/chat',v=>{O.chat=v||{};renderChat();if(O.isHost)hostChat()}));
  O.unsub.push(net.on(O.rp+'/fx',v=>showFx(v||{})));
  qcState.prev=null;qcState.shown={};O.unsub.push(net.on(O.rp+'/qc',showQc));
  O.unsub.push(net.onConnected(c=>{if(c)hello()}));
  setLast({code,id:myId,ts:Date.now()});
  O.hb=setInterval(()=>{net.update(me,{seen:net.now(),online:true}).catch(()=>{});setLast({code,id:myId,ts:Date.now()})},8000);
  O.timer=setInterval(tick,500);
  $('lobby').hidden=true;$('room').hidden=false;$('roomCode').textContent=code;
  $('oLog').innerHTML='';addSys('Kamu masuk ke meja '+code+'. Bagikan link supaya teman bisa gabung.');setStatus();renderFriends();
}
async function leaveRoom(){
  if(!O.code)return;const net=O.net,me=O.rp+'/players/'+myId;
  if(O.isHost&&O.st&&O.st.pub&&ACC){const others=Object.entries(O.players||{}).some(([u,p])=>u!==myId&&alive(p));if(!others)net.set('lobby/'+O.st.game+'/'+O.code,null).catch(()=>{})}
  O.unsub.forEach(f=>{try{typeof f==='function'&&f()}catch(e){}});O.unsub=[];clearInterval(O.timer);clearInterval(O.hb);
  net.cancelDisconnect();await net.update(me,{online:false,seen:0}).catch(()=>{});
  O.code=null;O.st=null;O.meta=null;O.isHost=false;setLast(null);
  try{history.replaceState(null,'',location.pathname+'#online')}catch(e){}
  $('room').hidden=true;$('lobby').hidden=false;setStatus();renderFriends();
}
$('leave').onclick=leaveRoom;
const roomLink=()=>location.origin+location.pathname+'?room='+O.code;
async function copyLink(){const u=roomLink();try{await navigator.clipboard.writeText(u);toast('Link disalin: <b>'+esc(O.code)+'</b>')}catch(e){prompt('Salin link undangan ini:',u)}}
$('copyLink').onclick=copyLink;
$('shareLink').onclick=async()=>{const u=roomLink();if(navigator.share){try{await navigator.share({title:'Gabung meja '+O.code,text:'Ayo main di mejaku: '+O.code,url:u});return}catch(e){if(e&&e.name==='AbortError')return}}copyLink()};

// ---------- siklus ----------
function changed(){elect();hostStep();renderRoom()}
function tick(){if(!O.code)return;presence();elect();hostStep();onlineTimers();cpAutoSubmit();lobbySync();pubAuto();
  const m=O.meta;if(O.isHost&&m&&m.expires-now()<6*3600e3&&!O.ext){O.ext=1;O.net.set(O.rp+'/meta/expires',now()+12*3600e3).catch(()=>{}).finally(()=>O.ext=0)}}
function presence(){if(!O.plLoaded)return;
  for(const[u,p]of Object.entries(O.players)){const a=alive(p),was=O.pres[u];
    if(was===undefined){O.pres[u]=a;if(a&&u!==myId&&now()-O.enteredAt>1500)addSys(p.name+' bergabung ke meja.');continue}
    if(was!==a){O.pres[u]=a;if(u!==myId)addSys(p.name+(a?' kembali ke meja.':' keluar atau terputus. Kursinya dimainkan bot.'))}}}
function elect(){
  const m=O.meta;if(!m||!O.code){O.isHost=false;return}
  const was=O.isHost;O.isHost=m.host===myId;
  if(O.isHost&&!was)O.hostSince=now();
  if(O.isHost||!O.plLoaded||now()-O.enteredAt<4000||alive(O.players[m.host]))return;
  const c=Object.entries(O.players).filter(([u,p])=>alive(p)).sort((a,b)=>(a[1].joined||0)-(b[1].joined||0)||(a[0]<b[0]?-1:1));
  if(c.length&&c[0][0]===myId&&!O.claiming){O.claiming=1;O.net.set(O.rp+'/meta/host',myId).then(()=>toast('<b>Kamu sekarang host meja.</b> Kamu yang membagikan kartu.')).catch(()=>{}).finally(()=>setTimeout(()=>O.claiming=0,1500))}}
function send(t,v){if(!O.code||!O.st||ACC&&ACC.ro)return 0;L.pendAt=now();clearTimeout(O.pendTm);O.pendTm=setTimeout(()=>renderRoom(),4100);O.seq=Math.max(O.seq+1,Math.floor(now()));O.net.set(O.rp+'/act/'+myId,{n:O.seq,t,v:v??null,r:O.st.round||0}).catch(e=>console.warn('aksi',e));return O.seq}
// Data meja ditulis HP pemain lain: buang < > dari semua teks sebelum dipakai, supaya tidak pernah jadi HTML.
function safe(v){if(typeof v==='string')return /[<>]/.test(v)?v.replace(/[<>]/g,''):v;if(v&&typeof v==='object')for(const k in v)v[k]=safe(v[k]);return v}
// aksi dianggap selesai kalau host sudah mengonfirmasi, atau sudah 4 detik tanpa jawaban (supaya tombol tidak terkunci selamanya)
const acked=n=>!n||(O.st&&O.st.ack&&O.st.ack[myId]>=n)||(L.pendAt&&now()-L.pendAt>4000);

// ---------- HOST ----------
// Hasil ronde terakhir tiap pemain disimpan di st.due[idPemain]={r:ronde,n:chip}: yang keluar di tengah ronde
// tetap dipotong/dibayar saat ia membuka web lagi (lihat settleAll).
const isRes=st=>st.phase===(st.game==='cp'?'show':'done');
const netOf=(st,k)=>{const r=st.res&&st.res[k];return r?(st.game==='cp'?r.p*(st.stake||10):r.net):null};
function markDue(st){if(!st.res||!isRes(st)||st.dueR===st.round)return;st.dueR=st.round;st.due=st.due||{};
  for(const k of KEYS(st)){const s=st.seats&&st.seats[k],n=netOf(st,k);if(s&&s.k==='h'&&typeof n==='number')st.due[s.u]={r:st.round,n}}
  const e=Object.entries(st.due);if(e.length>30)st.due=Object.fromEntries(e.sort((a,b)=>b[1].r-a[1].r).slice(0,30))}
function commit(st){markDue(st);st=Net.norm(st);O.st=st;O.net.set(O.rp+'/state',st).catch(e=>console.warn('state',e));renderRoom()}
function hostStep(){
  if(!O.isHost||!O.st||!O.plLoaded)return;
  const t=now(),st=clone(O.st);st.ack=st.ack||{};st.seats=st.seats||{};
  let d=syncSeats(st,t);
  for(const[u,a]of Object.entries(O.acts||{})){if(!a||!(a.n>(st.ack[u]||0)))continue;st.ack[u]=a.n;d=true;
    try{({cp:cpAct,bj:bjAct,re:reAct,rm:rmAct,cb:cbAct,pk:pkAct})[st.game](st,u,a,t)}catch(e){console.error(e)}}
  d=({cp:cpTick,bj:bjTick,re:reTick,rm:rmTick,cb:cbTick,pk:pkTick})[st.game](st,t)||d;
  if(d){commit(st);if(O.react){O.react=false;botReact2(O.st)}}}
const between=st=>['re','rm','cb','pk'].includes(st.game)?(st.phase==='idle'||st.phase==='done'):st.game==='cp'?(st.phase==='idle'||st.phase==='show'):(st.phase==='idle'||st.phase==='done'||st.phase==='bet');
function mkBot(st){const used=new Set(KEYS(st).map(k=>st.seats[k]&&st.seats[k].k==='b'?st.seats[k].name:''));
  const names=[...BOTN,...BOTX],i=names.findIndex(n=>!used.has(n));
  return i<0?{k:'b',bi:Math.random()*3|0,name:'Bot '+rid(2)}:{k:'b',bi:i%3,name:names[i]}}
// kursi yang ditinggal / kosong: bot kalau "Isi bot" nyala, kalau tidak kursi kosong
const freeSeat=st=>botsOn(st)?mkBot(st):{k:'e'};
// Chip minimal untuk duduk: kurang dari ini = jadi penonton (tidak bisa main gratis tanpa risiko kalah).
const minBank=st=>st.game==='bj'?5:Math.max(1,st.stake||10);
const bankOf=u=>{const p=O.players[u];return p&&typeof p.bank==='number'?p.bank:Infinity};// pemain versi lama tanpa data chip: anggap cukup
function syncSeats(st,t){
  let d=false;const btw=between(st);
  for(const k of KEYS(st)){const s=st.seats[k];if(!s||s.k!=='h')continue;const p=O.players[s.u];
    if(alive(p)&&!((st.kick||{})[s.u]>t)){if(s.away){delete s.away;delete s.awayAt;d=true}if(p.name&&p.name!==s.name){s.name=p.name;d=true}}
    else{if(!s.away){s.away=1;s.awayAt=t;d=true}
      if(btw&&(t-(s.awayAt||t)>60000||(p&&p.seen===0)||(st.kick||{})[s.u]>t)){st.seats[k]=freeSeat(st);if(st.bets)delete st.bets[k];d=true}}}
  if(btw)for(const k of KEYS(st)){const s=st.seats[k];if(s&&s.k==='h'&&bankOf(s.u)<minBank(st)){st.seats[k]=freeSeat(st);if(st.bets)delete st.bets[k];d=true}}
  if(btw){const seated=new Set(KEYS(st).map(k=>st.seats[k]&&st.seats[k].k==='h'?st.seats[k].u:null).filter(Boolean));
    const wait=Object.entries(O.players).filter(([u,p])=>alive(p)&&!seated.has(u)&&!((st.kick||{})[u]>t)&&bankOf(u)>=minBank(st)).sort((a,b)=>(a[1].joined||0)-(b[1].joined||0));
    for(const[u,p]of wait){const k=KEYS(st).find(k=>!st.seats[k]||st.seats[k].k!=='h');if(!k)break;st.seats[k]={k:'h',u,name:p.name||'Pemain'};if(st.bets)delete st.bets[k];d=true}}
  return d}

// -- capsa host --
function cpStart(){
  if(!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='show'))return;const t=now();
  syncSeats(st,t);const d=[];for(const s of SUITS)for(const r of RANKS)d.push(r+SL[s]);shuffle(d);
  st.round=(st.round||0)+1;st.phase='dealing';st.dealAt=t;st.hands={};SEATS.forEach((k,i)=>st.hands[k]=d.filter((_,j)=>j%4===i).join(','));
  st.ready=null;st.sub=null;st.res=null;st.arrs=null;st.auto=null;st.deadline=t+DEAL_MS+ARR_MS;
  st.botAt={};SEATS.forEach(k=>st.botAt[k]=t+DEAL_MS+2500+Math.random()*7000);
  commit(st);botSay2('deal')}
function cpTick(st,t){
  let d=false;
  if(st.phase==='dealing'&&t>=st.dealAt+DEAL_MS){st.phase='arrange';d=true}
  if(st.phase==='arrange'){st.ready=st.ready||{};
    for(const k of SEATS){const s=st.seats[k];if(!s||st.ready[k])continue;if(s.k==='b'?t>=((st.botAt||{})[k]||0):s.away){st.ready[k]=1;d=true}}
    if(SEATS.every(k=>st.ready[k])||t>=st.deadline+1500){cpShow(st,t);d=true}}
  return d}
function cpShow(st,t){
  const A={};st.auto={};
  for(const k of SEATS){const sub=st.sub&&st.sub[k],s=st.seats[k];
    if(sub)A[k]={top:decL(sub.top),mid:decL(sub.mid),back:decL(sub.back)};
    else{A[k]=bestArr(decL(st.hands[k]),s&&s.k==='b'?([.05,.3,.6][s.bi]??.3):0);if(!(s&&s.k==='b'))st.auto[k]=1}}
  st.arrs={};st.res={};
  for(const k of SEATS){st.arrs[k]={top:encL(A[k].top),mid:encL(A[k].mid),back:encL(A[k].back)};let tot=0,sw=0;const v={};
    for(const j of SEATS){if(j===k)continue;const r=vs(A[k],A[j]);tot+=r.p;if(r.sweep===1)sw++;v[j]={p:r.p,sw:r.sweep,t:r.rows.top,m:r.rows.mid,b:r.rows.back}}
    st.res[k]={p:tot,sw,vs:v}}
  st.phase='show';st.showAt=t;O.react=true}
function cpAct(st,u,a){
  if(a.t!=='arr'||st.phase!=='arrange'||a.r!==st.round)return;const k=seatOf(st,u);if(!k||(st.ready&&st.ready[k]))return;
  const v=a.v||{},T=decL(v.top),M=decL(v.mid),B=decL(v.back);if(T.length!==3||M.length!==5||B.length!==5)return;
  const mine=new Set(String(st.hands[k]).split(',')),all=[...T,...M,...B].map(c=>c.id);
  if(new Set(all).size!==13||!all.every(x=>mine.has(x))||foul({top:T,mid:M,back:B}))return;
  st.sub=st.sub||{};st.sub[k]={top:v.top,mid:v.mid,back:v.back};st.ready=st.ready||{};st.ready[k]=1}

// -- blackjack host --
const addC=(s,c)=>s?s+','+c:c;
function bjDraw(st){let a=st.shoe?st.shoe.split(','):[];if(a.length<60){a=[];for(let d=0;d<6;d++)for(const s of SUITS)for(const r of RANKS)a.push(r+SL[s]);shuffle(a)}const c=a.pop();st.shoe=a.join(',');return c}
const order=st=>(st.order||'').split(',').filter(Boolean);
// ---- Bandar Blackjack online:
// · cuma 1 pemain asli + bot → bot jadi bandar (modal tak terbatas, seperti rumah)
// · 2+ pemain asli → host memilih bandar (cfg.bkk = kursi pemain) atau bot. Bandar pemain butuh minimal BK_MIN chip online.
// Kartu dealer tetap dijalankan otomatis sesuai aturan, bandar cuma menanggung untung/ruginya.
const BK_MIN=500;
const bkBank=(st,k)=>{const s=st.seats&&st.seats[k];if(!s)return 0;if(s.k==='b')return Infinity;return s.k==='h'?Math.max(0,Math.floor((O.players[s.u]||{}).bank||0)):0};
const bkHuman=st=>!!(st&&st.bk&&st.seats[st.bk]&&st.seats[st.bk].k==='h');
// batas taruhan per pemain supaya bandar pemain sanggup bayar (sisa risiko double/split ditangani pembayaran proporsional)
function bkCap(st){if(!bkHuman(st))return Infinity;const n=KEYS(st).filter(k=>k!==st.bk&&st.seats[k]&&st.seats[k].k!=='e').length||1;return Math.max(5,Math.floor(bkBank(st,st.bk)/(3*n)))}
function bkPick(st){const ks=KEYS(st),hum=ks.filter(k=>{const s=st.seats[k];return s&&s.k==='h'&&!s.away}),bot=ks.find(k=>st.seats[k]&&st.seats[k].k==='b');
  const want=st.cfg&&st.cfg.bkk;st.bk=null;
  if(hum.length>=2&&want&&hum.includes(want)){if(bkBank(st,want)>=BK_MIN){st.bk=want;return}
    st.note=`${st.seats[want].name} butuh minimal ${fmt(BK_MIN)} chip untuk jadi bandar.`}
  if(bot)st.bk=bot}
function bjStartBet(st,t){st.round=(st.round||0)+1;st.phase='bet';st.bets={};st.hands=null;st.dealer='';st.res=null;st.turn=null;st.order='';st.deadline=t+BET_MS;st.note=null;
  bkPick(st);const cap=bkCap(st);
  KEYS(st).forEach(k=>{const s=st.seats[k];if(s&&s.k==='b'&&k!==st.bk)st.bets[k]=Math.min(cap,[25,50,100][Math.random()*3|0])})}
function bjStart(){if(!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;const t=now();syncSeats(st,t);bjStartBet(st,t);commit(st)}
const dealAnimMs=n=>((n+1)*2*180)+400;
function bjDeal(st,t){
  const act=KEYS(st).filter(k=>st.seats[k]&&st.bets&&st.bets[k]>0);st.hands={};act.forEach(k=>st.hands[k]=[{c:'',b:st.bets[k]}]);st.dealer='';
  for(let r=0;r<2;r++){act.forEach(k=>{st.hands[k][0].c=addC(st.hands[k][0].c,bjDraw(st))});st.dealer=addC(st.dealer,bjDraw(st))}
  st.order=act.join(',');st.dealAt=t;const t0=t+dealAnimMs(act.length);
  if(val(decL(st.dealer)).t===21){st.phase='dealer';st.turnAt=t0;return}
  st.phase='play';st.turn={k:act[0],h:-1};bjNext(st,t0);botSay2('deal')}
function bjNext(st,t){
  const ord=order(st);let si=Math.max(0,ord.indexOf(st.turn&&st.turn.k)),hi=(st.turn?st.turn.h:-1)+1;
  while(si<ord.length){const hs=st.hands[ord[si]]||[];
    while(hi<hs.length){const H=hs[hi];if(!H.dn&&val(decL(H.c)).t<21){st.turn={k:ord[si],h:hi};st.turnAt=t;st.deadline=t+TURN_MS;return}H.dn=1;hi++}
    si++;hi=0}
  st.turn=null;st.phase='dealer';st.turnAt=Math.max(t,now())}
function bjAdvance(st,t){const T=st.turn;if(T){const H=st.hands[T.k][T.h];if(H)H.dn=1}bjNext(st,t)}
// aksi terakhir di meja (pemain & bot) untuk suara + label di kursi: st.lx={k,t,n}
const lxSet=(st,k,t)=>{st.lx={k,t,n:((st.lx&&st.lx.n)||0)+1}};
function bjMove(st,mv,t){
  const T=st.turn;if(!T)return;if({hit:1,stand:1,dbl:1,split:1}[mv])lxSet(st,T.k,mv);const hs=st.hands[T.k],H=hs[T.h],cs=decL(H.c);
  if(mv==='hit'){H.c=addC(H.c,bjDraw(st));if(val(decL(H.c)).t>=21)bjAdvance(st,t+350);else{st.turnAt=t;st.deadline=t+TURN_MS}}
  else if(mv==='stand')bjAdvance(st,t);
  else if(mv==='dbl'){if(cs.length!==2)return;H.b*=2;H.d=1;H.c=addC(H.c,bjDraw(st));bjAdvance(st,t+350)}
  else if(mv==='split'){if(cs.length!==2||hs.length>=4||cv(cs[0])!==cv(cs[1]))return;const[a,b]=H.c.split(',');
    H.c=a+','+bjDraw(st);H.sp=1;const N={c:b+','+bjDraw(st),b:H.b,sp:1};hs.splice(T.h+1,0,N);
    if(cs[0].r==='A'){H.dn=1;N.dn=1;bjNext(st,t+350)}else if(val(decL(H.c)).t===21)bjAdvance(st,t+350);else{st.turnAt=t;st.deadline=t+TURN_MS}}}
function bjAct(st,u,a,t){
  const k=seatOf(st,u);if(!k||a.r!==st.round)return;
  if(a.t==='bet'){if(st.phase!=='bet'||k===st.bk)return;const v=Math.min(bkCap(st),Math.floor(+a.v));if(!(v>0&&v<=1e9))return;st.bets=st.bets||{};st.bets[k]=v;return}
  if(st.phase!=='play'||!st.turn||st.turn.k!==k||t<st.turnAt-50)return;bjMove(st,a.t,t)}
function bjBot(st,t,human){
  const T=st.turn,H=st.hands[T.k][T.h],cs=decL(H.c),v=val(cs),up=cv(decL(st.dealer)[0]);
  let mv=v.t<12?'hit':v.t>=17?'stand':up>=7?'hit':'stand';
  if(!human&&cs.length===2&&(v.t===10||v.t===11)&&up<10)mv='dbl';
  if(v.soft&&v.t<=17)mv='hit';
  bjMove(st,mv,t)}
function bjTick(st,t){
  let d=false;
  if(st.phase==='bet'){const hum=KEYS(st).filter(k=>{const s=st.seats[k];return k!==st.bk&&s&&s.k==='h'&&!s.away});
    const all=hum.length&&hum.every(k=>st.bets&&st.bets[k]>0);
    if(all||t>=st.deadline){if(hum.some(k=>st.bets&&st.bets[k]>0))bjDeal(st,t);else{st.phase='idle';st.bets=null;st.note='Tidak ada yang bertaruh. Host bisa mulai ronde lagi.'}d=true}}
  else if(st.phase==='play'&&st.turn){const s=st.seats[st.turn.k];
    if(!s||s.k==='b'||s.away){if(t>=st.turnAt+botWait(st)){bjBot(st,t,s&&s.k==='h');d=true}}
    else if(t>=st.deadline){bjAdvance(st,t);d=true}}
  else if(st.phase==='dealer'){if(t>=st.turnAt){const dc=decL(st.dealer);
      const live=order(st).some(k=>(st.hands[k]||[]).some(H=>{const cs=decL(H.c),v=val(cs).t;return v<=21&&!(cs.length===2&&v===21&&!H.sp)}));
      if(live&&val(dc).t<17){st.dealer=addC(st.dealer,bjDraw(st));st.turnAt=t+600}else bjSettle(st,t);d=true}}
  else if(st.phase==='done'&&t>=st.doneAt+8000){bjStartBet(st,t);d=true}
  return d}
function bjSettle(st,t){
  const dc=decL(st.dealer),dv=val(dc).t,dBJ=dc.length===2&&dv===21;st.res={};
  for(const k of order(st)){let net=0,w=0,l=0,p=0,bj=0,five=0,dw=0,sw=0,tb=0;
    for(const H of st.hands[k]){const cs=decL(H.c),pv=val(cs).t,nat=cs.length===2&&pv===21&&!H.sp;let pay=0,r;tb+=H.b;
      if(pv>21)r='lose:Bust';else if(nat&&!dBJ){pay=H.b+Math.ceil(H.b*1.5);r='win:Blackjack!';bj=1}else if(dBJ&&!nat)r='lose:Kalah';
      else if(dv>21||pv>dv){pay=H.b*2;r='win:Menang'}else if(pv===dv){pay=H.b;r='push:Seri'}else r='lose:Kalah';
      H.r=r;H.dn=1;net+=pay-H.b;if(r[0]==='w'){w++;if(H.d)dw=1;if(H.sp)sw=1;if(cs.length>=5)five=1}else if(r[0]==='l')l++;else p++}
    st.res[k]={net,w,l,p,bj,dw,sw,five,tb}}
  if(st.bk&&st.seats[st.bk]){// bandar: yang kalah bayar ke bandar, yang menang dibayar bandar.
    // Kalau saldo bandar tidak cukup, kemenangan dibayar proporsional dari saldo bandar + chip yang masuk dari pemain kalah.
    const ks=order(st).filter(k=>st.res[k]),L=ks.reduce((a,k)=>a+Math.max(0,-st.res[k].net),0),W=ks.reduce((a,k)=>a+Math.max(0,st.res[k].net),0),bank=bkBank(st,st.bk);
    const f=W>0?Math.min(1,(bank+L)/W):1;let paid=0;
    ks.forEach(k=>{const r=st.res[k];if(r.net>0&&f<1){r.net=Math.floor(r.net*f);r.cut=1}if(r.net>0)paid+=r.net});
    st.res[st.bk]={net:L-paid,bandar:1,w:0,l:0,p:0,tb:0,cut:f<1?1:0}}
  st.phase='done';st.doneAt=t;st.turn=null;O.react=true}

// -- bot ngobrol (hanya host yang mengirim, supaya tidak dobel) --
function botLine(k,kind){const s=O.st&&O.st.seats&&O.st.seats[k];if(!O.isHost||!s||s.k!=='b')return;const bi=s.bi%3;
  O.net.push(O.rp+'/chat',{u:'bot',n:s.name,c:bi,t:pick(LINES[kind][bi]),ts:now()})}
const botSeats=()=>KEYS(O.st).filter(k=>O.st&&O.st.seats[k]&&O.st.seats[k].k==='b');
function botSay2(kind){const b=botSeats();if(b.length&&Math.random()<.6)setTimeout(()=>botLine(pick(b),kind),900)}
function botReact2(st){const b=shuffle(botSeats()).slice(0,2);
  b.forEach((k,i)=>{const r=st.res&&st.res[k],x=r?(st.game==='cp'?r.p:r.net):0;setTimeout(()=>botLine(k,x>0?'win':x<0?'lose':'any'),900+i*1100)})}
function hostChat(){
  if(!O.isHost)return;const ent=Object.entries(O.chat);
  if(ent.length>80){const old=ent.sort((a,b)=>a[1].ts-b[1].ts).slice(0,ent.length-60),u={};old.forEach(([k])=>u[k]=null);O.net.update(O.rp+'/chat',u)}
  for(const[k,m]of ent){if(O.botSeen.has(k))continue;O.botSeen.add(k);if(!m||m.u==='bot'||m.u==='sys'||m.ts<(O.hostSince||0))continue;
    const b=botSeats();if(!b.length)continue;const t=String(m.t).toLowerCase();
    const kind=/curang|cheat|licik/.test(t)?'cheat':/\bgg\b|good game/.test(t)?'gg':/halo|hai|\bhi\b|hello|pagi|malam|siang|sore/.test(t)?'hi':'any';
    if(kind==='any'&&Math.random()<.5)continue;
    shuffle(b.slice()).slice(0,kind==='any'?1:2).forEach((s,i)=>setTimeout(()=>botLine(s,kind),800+i*900+Math.random()*600))}}

// ---------- CHAT (teks biasa, bukan HTML) ----------
const PCOL=['#ffcf5a','#ff9fb8','#8fd6ff','#b4f08c','#ffb27a','#d1b3ff'];
const colOf=u=>{let h=0;for(const c of String(u))h=(h*31+c.charCodeAt(0))|0;return PCOL[Math.abs(h)%PCOL.length]};
function addSys(t){const l=$('oLog'),p=document.createElement('p');p.className='sys';p.textContent=t;l.appendChild(p);trimLog(l)}
function trimLog(l){while(l.children.length>80)l.firstChild.remove();l.scrollTop=l.scrollHeight}
function renderChat(){
  const msgs=Object.entries(O.chat).filter(([k,m])=>m&&m.t).sort((a,b)=>(a[1].ts-b[1].ts)||(a[0]<b[0]?-1:1)).slice(-60);
  for(const[k,m]of msgs){if(O.seen.has(k))continue;O.seen.add(k);
    if(m.u==='sys'){addSys(String(m.t).slice(0,140));continue}
    if(pidBlk(m.u))continue;
    const l=$('oLog'),p=document.createElement('p'),b=document.createElement('b');
    b.textContent=(m.u===myId?'Kamu':String(m.n||'?').slice(0,24))+': ';
    b.style.color=m.u==='bot'?BCOL[m.c%3]:m.u===myId?'var(--gold)':colOf(m.u);
    p.appendChild(b);p.appendChild(document.createTextNode(String(m.t).slice(0,140)));l.appendChild(p);trimLog(l);
    if(m.u!==myId&&m.ts>O.enteredAt)tone(880,.05,'sine',.03)}}
$('oChatF').addEventListener('submit',e=>{e.preventDefault();if(!O.code)return;const v=$('oChatIn').value.trim().replace(/\s+/g,' ').slice(0,140);if(!v)return;
  if(now()-(O.lastChat||0)<700){toast('Pelan-pelan, satu pesan per detik ya');return}O.lastChat=now();
  $('oChatIn').value='';O.net.push(O.rp+'/chat',{u:myId,n:O.nick,t:v,ts:now()})});

// ---------- EMOJI REAKSI ----------
// Klik emoji → tulis rooms/<kode>/fx/<id>. Semua pemain mendengarkan fx dan memunculkan
// emoji melayang di atas nama pengirim. Host membuang fx lama supaya node tidak membengkak.
const EMOS=['😂','🔥','😭','👏','😡','🤑','🙏'];
$('emoBar').addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(!b||!O.code)return;
  if(now()-(O.lastFx||0)<600)return;O.lastFx=now();O.net.push(O.rp+'/fx',{u:myId,e:b.dataset.e,ts:now()})});
function showFx(v){
  const ent=Object.entries(v);
  for(const[k,f]of ent){if(O.seen.has('fx'+k))continue;O.seen.add('fx'+k);
    if(!f||!EMOS.includes(f.e)||f.ts<O.enteredAt-2000||pidBlk(f.u))continue;
    const el=document.querySelector(`#seatList [data-pid="${CSS.escape(String(f.u))}"]`)||$('roomCode'),r=el.getBoundingClientRect();
    const d=document.createElement('div');d.className='emo';d.textContent=f.e;d.style.left=(r.left+r.width/2+(Math.random()*30-15))+'px';d.style.top=(r.top-6)+'px';
    document.body.appendChild(d);setTimeout(()=>d.remove(),1900);tone(1200,.05,'sine',.04)}
  if(O.isHost&&ent.length>20){const u={};ent.sort((a,b)=>(a[1].ts||0)-(b[1].ts||0)).slice(0,ent.length-10).forEach(([k])=>u[k]=null);O.net.update(O.rp+'/fx',u)}}

{const _rr=renderRoom;renderRoom=function(){_rr();seatDeco()}}
// ---------- MEJA KASINO: kursi melingkar ----------
// Anak-anak elemen .ring diposisikan di sepanjang elips meja (dalam persen), jadi renderer tiap game tidak perlu diubah.
// data-ring: all = semua kursi termasuk kamu (kamu di bawah) · top = lawan di busur atas · arc = busur bawah (meja blackjack)
function ringLay(el){const kids=[...el.children].filter(c=>c.nodeType===1);const n=kids.length;if(!n)return;const mode=el.dataset.ring,wide=el.offsetWidth>el.offsetHeight*1.25;
  let ang;
  if(mode==='all'){const mi=kids.findIndex(k=>k.classList.contains('me')),b=mi<0?0:mi,m=n-1;
    // HP tegak: lawan di busur atas supaya bagian tengah (papan/pot) tetap kosong
    ang=kids.map((k,i)=>{const r=(i-b+n)%n;if(!r)return 90;return !wide&&n<=6?(m===1?270:195+(r-1)*150/(m-1)):90+r*360/n})}
  else if(mode==='top')ang=kids.map((k,i)=>n===1?270:wide?195+i*150/(n-1):(n===2?[220,320][i]:200+i*140/(n-1)))
  else ang=kids.map((k,i)=>n===1?90:wide?155-i*130/(n-1):[170,120,60,10,90][i]??(170-i*160/(n-1)));
  const rx=mode==='top'?(wide?40:36):mode==='arc'?(wide?40:34):(wide?44:36),ry=mode==='top'?(wide?36:36):mode==='arc'?(wide?30:34):(wide?40:43),cy=mode==='arc'?(wide?45:42):50;
  kids.forEach((k,i)=>{const a=ang[i]*Math.PI/180;k.style.left=(50+rx*Math.cos(a)).toFixed(2)+'%';k.style.top=(cy+ry*Math.sin(a)).toFixed(2)+'%'})}
const ringObs=new MutationObserver(ms=>{const set=new Set(ms.map(m=>m.target.closest('.ring')).filter(Boolean));set.forEach(ringLay)});
document.querySelectorAll('.ring').forEach(el=>{ringObs.observe(el,{childList:true});ringLay(el)});
addEventListener('resize',()=>document.querySelectorAll('.ring').forEach(ringLay));

// ---------- SUARA AKSI ----------
// Suara + label singkat di atas kursi setiap ada aksi baru (dari kamu, pemain lain, maupun bot).
const ACTS={fold:['Fold','a_fold'],check:['Check','a_check'],call:['Call','a_call'],raise:['Raise','a_raise'],allin:['All in!','a_allin'],
  hit:['Ambil','a_hit'],stand:['Berhenti','a_stand'],dbl:['Gandakan','a_double'],split:['Pisah','a_split'],pass:['Pass','a_pass'],tutup:['Tutup!','a_tutup']};
// Efek besar (ambil alih meja) hanya di momen besar (all-in, tutup) atau maks sekali tiap 8 dtk per pemain,
// supaya tidak mengganggu. Bisa dimatikan di Akun (S.fxSmall) → selalu versi kecil.
function fxBig(x){if(S.fxSmall)return false;const t=Date.now(),big=x.t==='allin'||x.t==='tutup'||t-((O.fxLast||{})[x.k]||0)>8000;if(big){O.fxLast=O.fxLast||{};O.fxLast[x.k]=t}return big}
function actFx(st){const x=st.lx;if(!x||!(ACTS[x.t]||x.t==='play'||x.t==='buang'))return;if(O.lxN===null){O.lxN=x.n;return}if(!(x.n>O.lxN))return;O.lxN=x.n;
  const s=st.seats&&st.seats[x.k];if(s&&s.k==='h'&&isBlk((O.players[s.u]||{}).uid))return;
  const pl=s&&s.k==='h'?O.players[s.u]||{}:{},fx=FXE[pl.fx]?pl.fx:'';
  if(ACTS[x.t])Snd.sample(ACTS[x.t][1],.9);if(fx)setTimeout(()=>Snd.sample('fx_'+fx,ACTS[x.t]?.6:.85),260);// suara pas kartu menghantam meja
  requestAnimationFrame(()=>{const q=CSS.escape(x.k),el=document.querySelector(`#room [data-k="${q}"],#room [data-sk="${q}"]`)||(x.k===myKey()&&(document.querySelector('#room .rmhand:not(:empty)')||$('roomCode')));if(!el)return;const r=el.getBoundingClientRect();
    if(fx&&window.FX3D){const tbl=document.querySelector('#room section:not([hidden]) .ptable');FX3D.play(fx,{big:fxBig(x),from:el,table:tbl,name:x.k===myKey()?'Kamu':(pl.name||s.name||''),cb:CBK.some(c=>c[0]===pl.cb)?pl.cb:'red'})}
    else if(fx)fxBurst(fx,r.left+r.width/2,r.top+r.height/2);
    if(!ACTS[x.t])return;const d=document.createElement('div');d.className='actb a-'+x.t;d.textContent=ACTS[x.t][0];d.style.left=(r.left+r.width/2)+'px';d.style.top=(r.top+4)+'px';
    document.body.appendChild(d);setTimeout(()=>d.remove(),1600)})}

// ---------- CHAT CEPAT ----------
// Tombol kalimat siap pakai + suara. Anti-spam: maks 2 kirim per 5 detik, dijaga juga oleh rules Firebase:
// qcl/<uid> = {ts, p}: p wajib = ts kirim sebelumnya, dan kiriman ke-3 baru boleh 5 detik setelah kiriman ke-1.
// Pesan ditulis bersamaan (satu update) ke rooms/<kode>/qc/<uid>; ts-nya wajib sama dengan qcl.
const QC=['Ayo cepetan!','Hoki banget!','GG, mantap!','Yah... sial.','Santai dulu, bro.','All in nih!','Hahaha!','Waduh!'];
const qcState={prev:null,sent:[],shown:{},lastVoice:0};
async function qcPrev(){if(qcState.prev!==null)return qcState.prev;const v=await O.net.get('qcl/'+ACC.uid).catch(()=>null);qcState.prev=v&&v.ts||0;return qcState.prev}
function qcCool(){const t=Date.now();qcState.sent=qcState.sent.filter(x=>t-x<5000);const left=qcState.sent.length>=2?5000-(t-qcState.sent[0]):0;
  $('qcBar').classList.toggle('cool',left>0);if(left>0){clearTimeout(qcState.ct);qcState.ct=setTimeout(qcCool,left+50)}return left}
$('qcBar').addEventListener('click',async e=>{const b=e.target.closest('[data-q]');if(!b||!O.code||!ACC)return;
  const left=qcCool();if(left>0)return toast('Tunggu '+Math.ceil(left/1000)+' detik dulu ya (maks 2 pesan per 5 detik)');
  const i=+b.dataset.q,prev=await qcPrev(),ts=O.net.now()-300;qcState.sent.push(Date.now());qcCool();
  try{await O.net.update('',{['qcl/'+ACC.uid]:{ts,p:prev},[O.rp+'/qc/'+ACC.uid]:{i,n:O.nick,ts,pid:myId}});qcState.prev=ts}
  catch(x){qcState.prev=null;qcState.sent.pop();qcCool();toast('Pesan belum terkirim, coba lagi sebentar')}});
function showQc(v){for(const[u,m]of Object.entries(v||{})){if(!m||typeof m.i!=='number'||!QC[m.i]||!(m.ts>(qcState.shown[u]||0)))continue;qcState.shown[u]=m.ts;
  if(m.ts<O.enteredAt-3000||isBlk(u))continue;const txt=QC[m.i],nm=String(m.n||'Pemain').slice(0,16);
  addSys(nm+': '+txt);
  const el=document.querySelector(`#seatList [data-pid="${CSS.escape(String(m.pid||''))}"]`)||$('roomCode'),r=el.getBoundingClientRect();
  const d=document.createElement('div');d.className='qcb';d.textContent=txt;d.style.left=Math.max(70,Math.min(innerWidth-70,r.left+r.width/2))+'px';d.style.top=(r.top-4)+'px';
  document.body.appendChild(d);setTimeout(()=>d.remove(),2700);
  if(Date.now()-qcState.lastVoice>1200){qcState.lastVoice=Date.now();Snd.sample('qc'+m.i,1)}}}

// ---------- KIRIM CHIP ----------
// Pengirim: kurangi chip sendiri, tulis gifts/<uid penerima>/<id>. Penerima (di mana pun ia
// login) mendengarkan gifts/<uid>-nya, "claim" tiap hadiah (ambil+hapus dalam satu transaksi)
// lalu menambah chip. Jadi hadiah tidak hilang walau penerima sedang offline.
let giftPid=null;
// Ketuk pemain lain: panel pemain (kirim chip, blokir, laporkan, keluarkan kalau kamu host)
let plPid=null;
$('seatList').addEventListener('click',e=>{const b=e.target.closest('button[data-pid]');if(!b)return;
  const p=O.players[b.dataset.pid];if(!p)return;plPid=b.dataset.pid;renderPl();PTITLE.pl=String(p.name||'Pemain').slice(0,16);openPanel('pl')});
function renderPl(){const p=O.players[plPid]||{},blk=isBlk(p.uid);
  $('plAv').innerHTML=avInner(p.av,p.uid);$('plName').textContent=p.name||'Pemain';
  $('plBlock').textContent=blk?'Buka blokir':'Blokir';$('plBlock').disabled=!p.uid||!ACC;
  $('plReport').disabled=!p.uid||!ACC;$('plGift').disabled=!p.uid||!ACC;
  $('plKick').hidden=!O.isHost;$('plNote').textContent=!ACC?'Login dulu untuk blokir, laporkan, atau kirim chip.':!p.uid?'Pemain ini belum memakai versi terbaru.':blk?'Avatar, chat, dan reaksinya disembunyikan dari layarmu.':'';
  $('plWhy').hidden=true}
$('plGift').onclick=()=>{const p=O.players[plPid];if(!p||!p.uid)return;if((S.level||1)<2)return toast('Kirim chip terbuka di <b>Level 2</b>. Main dulu sebentar ya.');giftPid=plPid;$('giftTo').textContent=p.name;$('giftAmt').value='';$('giftErr').textContent='';openPanel('gift')};
$('plBlock').onclick=()=>{const p=O.players[plPid];if(!p||!p.uid||!ACC)return;S.blk=S.blk||{};
  if(S.blk[p.uid]){delete S.blk[p.uid];toast('Blokir '+esc(p.name)+' dibuka')}else{S.blk[p.uid]=String(p.name||'?').slice(0,16);toast(esc(p.name)+' diblokir')}
  save();renderPl();renderRoom();renderBlk()};
$('plReport').onclick=()=>{$('plWhy').hidden=!$('plWhy').hidden};
$('plWhy').addEventListener('click',async e=>{const b=e.target.closest('[data-why]');if(!b)return;const p=O.players[plPid];if(!p||!p.uid||!ACC)return;
  try{await ACC.net.set('reports/'+ACC.uid+'/'+p.uid,{name:String(p.name||'?').slice(0,16),why:b.dataset.why,room:O.code||'',ts:ACC.net.now()});
    toast('Laporan terkirim. Terima kasih');$('plWhy').hidden=true}catch(x){toast('Laporan gagal terkirim, coba lagi')}});
$('plKick').onclick=()=>{if(!O.isHost||!O.st||!plPid)return;const st=clone(O.st),t=now();st.kick=st.kick||{};
  for(const[k,v]of Object.entries(st.kick))if(v<t)delete st.kick[k];st.kick[plPid]=t+10*60e3;
  for(const k of KEYS(st)){const s2=st.seats[k];if(s2&&s2.k==='h'&&s2.u===plPid){if(between(st)){st.seats[k]=freeSeat(st);if(st.bets)delete st.bets[k]}else{s2.away=1;s2.awayAt=-1e15}}}
  commit(st);addSys((O.players[plPid]||{}).name+' dikeluarkan dari meja.');closePanel()};
// daftar blokir di menu Akun
function renderBlk(){const e=Object.entries(S.blk||{});$('blkList').innerHTML=e.length?e.map(([u,n])=>`<div class="fr"><div><b>${esc(n)}</b></div><button type="button" class="btn ghost" data-unblk="${esc(u)}">Buka blokir</button></div>`).join(''):'<p class="note" style="text-align:left;margin:0">Belum ada yang diblokir.</p>'}
$('blkList').addEventListener('click',e=>{const b=e.target.closest('[data-unblk]');if(!b||!S.blk)return;delete S.blk[b.dataset.unblk];save();renderBlk();toast('Blokir dibuka');if(O.code)renderRoom()});
$('giftQ').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(b)$('giftAmt').value=b.dataset.g});
$('giftSend').onclick=async()=>{
  const p=giftPid&&O.players[giftPid],amt=Math.floor(+$('giftAmt').value),er=$('giftErr');er.textContent='';
  if((S.level||1)<2)return er.textContent='Kirim chip terbuka di Level 2.';
  if(!p||!p.uid)return er.textContent='Pemain sudah tidak ada di meja.';
  if(!(amt>=1))return er.textContent='Isi jumlah chip dulu.';
  if(amt>Math.floor(S.on))return er.textContent='Chipmu tidak cukup.';
  if(amt>10000000)return er.textContent='Maksimal 10 juta sekali kirim.';
  if(p.uid===ACC.uid)return er.textContent='Itu akunmu sendiri.';
  $('giftSend').disabled=true;
  const gid='g'+Date.now().toString(36)+rid(8);
  try{await walletTx(-amt,{gf:p.uid+'/'+gid},{['gifts/'+p.uid+'/'+gid]:{from:ACC.name,fromUid:ACC.uid,amt,ts:now()}})}
  catch(x){$('giftSend').disabled=false;return er.textContent='Gagal mengirim: '+(x.message||x)}
  $('giftSend').disabled=false;sfx.chip();closePanel();
  toast(`<b>${fmt(amt)}</b> chip terkirim ke <b>${esc(p.name)}</b>`);
  if(O.code)O.net.push(O.rp+'/chat',{u:'sys',n:'',t:`${ACC.name} mengirim ${fmt(amt)} chip ke ${p.name}`,ts:now()})};
let giftOff=null;const giftBusy=new Set();
function watchGifts(net,uid){if(giftOff){try{giftOff()}catch(e){}giftOff=null}if(!uid)return;
  giftOff=net.on('gifts/'+uid,async v=>{for(const id of Object.keys(v||{})){if(giftBusy.has(id))continue;giftBusy.add(id);
    const g=v[id];let ok=false;// hadiah dihapus + saldo naik dalam satu paket; tidak memakan batas kenaikan harian
    if(g&&g.amt>0&&ACC&&ACC.uid===uid){try{await walletTx(g.amt,{g:id},{['gifts/'+uid+'/'+id]:null});ok=true}catch(e){console.warn('hadiah',e);setTimeout(()=>giftBusy.delete(id),15000)}}
    if(ok){S.peak=Math.max(S.peak,S.on);save();render();sfx.win(false);toast(`<b>${esc(g.from||'Teman')}</b> mengirim <b>${fmt(g.amt)}</b> chip`)}}})}

// ---------- tampilan ----------
const sName=s=>s?(s.k==='b'?s.name:s.name):'—';
// avatar + bingkai di samping nama kursi (bot punya avatar tetap)
function avHTML(st,k){const s=st&&st.seats&&st.seats[k];if(!s||s.k==='e')return'';let av,fr='';
  if(s.k==='b')av=BOTAV[(s.bi||0)%BOTAV.length];else{const p=O.players[s.u]||{};av=avInner(p.av,p.uid);fr=FRALL.has(p.fr)?p.fr:'';if(p.uid&&SUP[p.uid])return avSpan(fr,av)+'<i class="supb" title="Supporter">❤️</i>'}
  return avSpan(fr,av)}
function renderRoom(){
  if(O.st&&O.code){const mb=minBank(O.st),low=S.on<mb;if(low&&!O.lowWarn){O.lowWarn=1;toast('Chip online-mu kurang dari '+fmt(mb)+', jadi kamu menonton dulu. Ambil bonus harian, selesaikan quest, atau minta teman kirim chip')}if(!low)O.lowWarn=0}
  if(!O.code||!O.st)return;const st=O.st,game=st.game,me=myKey();$('roomCode').classList.toggle('pub',!!st.pub);
  $('ocp').hidden=game!=='cp';$('obj').hidden=game!=='bj';$('ore').hidden=game!=='re';$('orm').hidden=game!=='rm';$('ocb').hidden=game!=='cb';$('opk').hidden=game!=='pk';
  const host=O.meta&&O.meta.host;
  const seatHTML=KEYS(st).map(k=>{const s=st.seats&&st.seats[k];if(!s)return'';if(s.k==='e')return'';const isMe=s.k==='h'&&s.u===myId;
    const cls=s.k==='b'?'pbot':s.away?'away':'';const tag=s.k==='b'?' (bot)':s.away?' (bot sementara)':'';
    const inner=`<i></i>${avHTML(st,k)}${esc(isMe?'Kamu':s.name)}${tag}${s.k==='h'&&s.u===host?'<svg class="crown" aria-label="host"><use href="#i-crown"/></svg>':''}`;
    return s.k==='h'&&!isMe?`<button type="button" class="pl ${cls}" data-pid="${esc(s.u)}" title="Kirim chip ke ${esc(s.name)}">${inner}</button>`:`<span class="pl ${cls}${isMe?' me':''}" ${s.k==='h'?`data-pid="${esc(s.u)}"`:''}>${inner}</span>`}).join('');
  const seated=new Set(KEYS(st).map(k=>st.seats[k]&&st.seats[k].u));
  const spec=Object.entries(O.players).filter(([u,p])=>alive(p)&&!seated.has(u)&&!((st.kick||{})[u]>now())).map(([u,p])=>u===myId?`<span class="pl spec me" data-pid="${esc(u)}"><i></i>Kamu (menonton)${u===host?'<svg class="crown" aria-label="host"><use href="#i-crown"/></svg>':''}</span>`:`<button type="button" class="pl spec" data-pid="${esc(u)}"><i></i>${esc(p.name)} (menonton)${u===host?'<svg class="crown" aria-label="host"><use href="#i-crown"/></svg>':''}</button>`).join('');
  const nE=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k==='e').length;
  $('plCount2').textContent=Object.values(O.players||{}).filter(p=>alive(p)).length;
  $('plCount').textContent='('+Object.values(O.players||{}).filter(p=>alive(p)).length+')';
  $('seatList').innerHTML=seatHTML+spec+(nE?`<span class="pl empty"><i></i>${nE} kursi kosong</span>`:'');
  if(game==='cp')renderOCP();else if(game==='re')renderORE();else if(game==='rm')renderORM();else if(game==='cb')renderOCB();else if(game==='pk')renderOPK();else renderOBJ();
  applyResult();onlineTimers()}
function oMsg(id,t,big){const m=$(id);if(m.textContent!==t||m.classList.contains('big')!==!!big){m.textContent=t;m.className='omsg'+(big?' big':'')}}
function onlineTimers(){
  const st=O.st;if(!st||!O.code)return;let el,dl=0,show=false;
  if(st.game==='cb'||st.game==='pk'){el=$(st.game+'Timer');show=st.phase==='play'&&st.turn===myKey()&&now()>=st.turnAt;dl=st.deadline}
  else if(st.game==='rm'){el=$('rmTimer');show=st.phase==='play'&&st.turn===myKey()&&now()>=st.turnAt;dl=st.deadline}
  else if(st.game==='re'){el=$('reTimer');show=st.phase==='spin'&&!(st.spins&&st.spins[myKey()]);dl=st.deadline}
  else if(st.game==='cp'){el=$('oTimer');show=st.phase==='arrange';dl=st.deadline}
  else{el=$('obTimer');show=st.phase==='bet'||(st.phase==='play'&&!!st.turn);dl=st.deadline}
  const s=Math.max(0,Math.ceil((dl-now())/1000));el.hidden=!show;if(show){el.textContent=s+' dtk';el.classList.toggle('low',s<=10)}}

// -- capsa client --
function cpLocalSync(){
  const st=O.st,me=myKey();if(!me)return;
  if(st.round!==L.round&&(st.phase==='dealing'||st.phase==='arrange')){L.round=st.round;L.rows={top:[],mid:[],back:[]};L.target='back';L.sent=0;L.hand=[];
    if(st.phase==='dealing')dealAnim(st);else L.hand=sortH(decL(st.hands[me]))}
  if(st.phase==='arrange'&&L.round===st.round){
    if(L.anim===st.round){L.anim=st.round+.5;SEATS.forEach(k=>L.cnt[k]=13);L.hand=[];L.rows={top:[],mid:[],back:[]}}// animasi dipotong kalau host sudah lanjut
    const n=L.hand.length+L.rows.top.length+L.rows.mid.length+L.rows.back.length;if(n!==13){L.hand=sortH(decL(st.hands[me]));L.rows={top:[],mid:[],back:[]}}}}
function dealAnim(st){
  const me=myKey(),all={};SEATS.forEach(k=>all[k]=decL(st.hands[k]));L.anim=st.round;L.cnt={s0:0,s1:0,s2:0,s3:0};
  let reduce=false;try{reduce=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  const finish=()=>{if(L.anim!==st.round)return;L.anim=st.round+.5;SEATS.forEach(k=>L.cnt[k]=13);if(me&&L.round===st.round&&!L.rows.top.length&&!L.rows.mid.length&&!L.rows.back.length)L.hand=sortH(all[me].slice());renderRoom()};
  if(reduce||!Element.prototype.animate){finish();return}
  const STEP=55;let i=Math.max(0,Math.min(52,Math.floor((now()-st.dealAt)/STEP)));// sinkron: lompati kartu yang "sudah lewat"
  for(let j=0;j<i;j++){const k=SEATS[j%4];L.cnt[k]++;if(k===me)L.hand.push(all[k][j/4|0])}
  const step=()=>{if(L.anim!==st.round||!O.st||O.st.round!==st.round)return;if(i>=52){setTimeout(finish,320);return}
    const j=i++,k=SEATS[j%4],c=all[k][j/4|0];
    const from=$('oDeck').getBoundingClientRect(),tg=k===me?$('oHand'):document.querySelector('#oBots [data-k="'+k+'"] .mini');
    if(!tg||!from.width){L.cnt[k]++;if(k===me)L.hand.push(c);setTimeout(step,STEP);return}
    const to=tg.getBoundingClientRect(),f=document.createElement('div');f.className='fly';document.body.appendChild(f);
    const fx=from.left+from.width/2-20,fy=from.top+from.height/2-28,tx=to.left+to.width/2-20,ty=to.top+Math.max(0,to.height/2-28);
    sfx.card();
    f.animate([{transform:`translate(${fx}px,${fy}px)`},{transform:`translate(${tx}px,${ty}px) rotate(${Math.random()*30-15}deg)`}],{duration:300,easing:'cubic-bezier(.2,.7,.3,1)'}).onfinish=()=>{
      f.remove();if(L.anim!==st.round)return;L.cnt[k]++;if(k===me)L.hand.push(c);renderOCP()};
    setTimeout(step,STEP)};
  step()}
function renderOCP(){
  const st=O.st;if(!st)return;const me=myKey(),ph=st.phase,ready=st.ready||{},res=st.res||{};cpLocalSync();
  const others=me?[1,2,3].map(i=>SEATS[(SEATS.indexOf(me)+i)%4]):SEATS.slice();
  $('oBots').classList.toggle('four',others.length===4);$('oDeck').hidden=ph!=='dealing';
  const myRes=me&&res[me];
  $('oBots').innerHTML=others.map(k=>{const s=st.seats[k]||{},r=myRes&&myRes.vs&&myRes.vs[k];
    let stt='<small>menunggu</small>';
    if(ph==='show'&&res[k]){const x=r?r.p:res[k].p;stt=r?`<span class="tag ${x>0?'win':x<0?'lose':'push'}">${x>0?'Kamu '+sg(x):x<0?'Kamu '+x:'Seri'}${Math.abs(r.sw)?' · sapu':''}</span>`:`<span class="tag">${sg(res[k].p)} poin</span>`;if(st.auto&&st.auto[k])stt+='<small>otomatis</small>'}
    else if(ph==='dealing')stt=`<small>${L.anim===st.round?L.cnt[k]:13} kartu</small>`;
    else if(ph==='arrange')stt=ready[k]?'<small style="color:#5bd68a">siap ✓︎</small>':'<small>menyusun…</small>';
    const n=ph==='dealing'?(L.anim===st.round?L.cnt[k]:13):(ph==='arrange'?13:0);
    const body=ph==='show'&&st.arrs&&st.arrs[k]?SHOW.map(row=>{const cs=decL(st.arrs[k][row]),x=r?r[row[0]]:null;return `<div class="mini">${cs.map((c,j)=>flipHTML(cpCard(c,'xs'),O.code+st.round+k+row+j)).join('')}<small>${NM[ev(cs)[0]]}${x!=null?' · '+sg(-x):''}</small></div>`}).join('')
      :`<div class="mini stack">${'<div class="card xs back"></div>'.repeat(n)}</div>`;
    return `<div class="bot${ph==='arrange'&&ready[k]?' ready':''}" data-k="${k}"><div class="bn">${avHTML(st,k)}${esc(sName(s))}${s.away?' <small>(bot)</small>':''} ${stt}</div>${body}</div>`}).join('');
  const rowsShow=me&&ph!=='idle';
  if(rowsShow){
    const rows=ph==='show'&&st.arrs&&st.arrs[me]?{top:decL(st.arrs[me].top),mid:decL(st.arrs[me].mid),back:decL(st.arrs[me].back)}:L.rows;
    const lock=ph!=='arrange'||ready[me]||L.sent;
    $('oRows').innerHTML=SHOW.map(r=>{const cs=rows[r],nm=cs.length===CAP[r]?NM[ev(cs)[0]]:'';let tot=null;
      if(ph==='show'&&myRes)tot=Object.values(myRes.vs||{}).reduce((a,x)=>a+(x[r[0]]||0),0);
      return `<div class="prow-r${L.target===r&&!lock?' tgt':''}" data-r="${r}"><div class="rl">${ROWN[r]}<small>${nm}${tot!==null?' · '+sg(tot):''}</small></div><div class="slots">${cs.map(c=>cpCard(c,'sm')).join('')}${'<div class="slot"></div>'.repeat(CAP[r]-cs.length)}</div></div>`}).join('');
    $('oHand').innerHTML=ph==='show'?'':L.hand.map(c=>cpCard(c,'sm')).join('');
  }else{$('oRows').innerHTML='';$('oHand').innerHTML=''}
  const canArr=me&&ph==='arrange'&&!ready[me]&&!L.sent;
  $('oPlay').hidden=!canArr;
  const done=canArr&&!L.hand.length,bad=done&&foul(L.rows);$('oReady').disabled=!done||bad;
  const hostCan=O.isHost&&(ph==='idle'||ph==='show');$('oHost').hidden=!hostCan;
  $('oStakes').innerHTML=STAKES.map(c=>{const lock=S.level<c.l;return `<button class="chip${lock?' locked':''}${c.v===st.stake?' sel':''}" style="background:${CHIPS.find(x=>x.v>=c.v)?.c||'#c0263a'}" data-os="${c.v}" ${lock?'disabled':''} title="${lock?'Terbuka di level '+c.l:c.v+' chip per poin'}">${c.v>=1000?c.v/1000+'K':c.v}</button>`}).join('');
  $('oStake').textContent=fmt(st.stake||10);$('oDeal').textContent=ph==='show'?'Bagikan ronde berikutnya':'Bagikan capsa';
  const hn=hostName();
  if(ph==='idle')oMsg('oMsg',O.isHost?'Kamu host. Pilih nilai per poin, lalu Bagikan.':`Menunggu ${hn} membagikan kartu… (${fmt(st.stake||10)}/poin)`);
  else if(ph==='dealing')oMsg('oMsg','Dealer membagikan kartu…');
  else if(ph==='arrange'){if(!me)oMsg('oMsg','Kamu menonton. Ikut main di ronde berikutnya.');else if(ready[me]||L.sent)oMsg('oMsg','Siap ✓︎ Menunggu pemain lain…');else if(bad)oMsg('oMsg','Busuk: belakang harus ≥ tengah ≥ depan');else if(done)oMsg('oMsg','Susunan lengkap. Tekan Siap!');else oMsg('oMsg','Klik kartu untuk menaruhnya di baris yang menyala')}
  else if(ph==='show'){if(myRes){const c=O.lastChips;const p=myRes.p;oMsg('oMsg',p>0?`Menang ${sg(p)} poin${c!=null?' · +'+fmt(c)+' chip':''}`:p<0?`Selamat, kamu kalah ${-p} poin${c!=null?' ('+fmt(c)+' chip)':''}!`:'Imbang, chip tetap',p!==0)}else oMsg('oMsg','Kartu dibuka!')}
  if(L.sent&&ph==='arrange'&&acked(L.sent)&&!ready[me]){L.sent=0;toast('Susunan ditolak host. Cek lagi ya.')}
}
const hostName=()=>{const h=O.meta&&O.meta.host;if(h===myId)return'kamu';const p=O.players[h];return p?p.name:'host'};
function cpSubmit(){const me=myKey();if(!me||L.hand.length||foul(L.rows))return;L.sent=send('arr',{top:encL(L.rows.top),mid:encL(L.rows.mid),back:encL(L.rows.back)});renderOCP()}
function cpAutoSubmit(){const st=O.st,me=myKey();if(!st||st.game!=='cp'||st.phase!=='arrange'||!me||L.sent||(st.ready&&st.ready[me])||L.round!==st.round)return;
  if(now()>=st.deadline-400){const all=[...L.hand,...L.rows.top,...L.rows.mid,...L.rows.back];if(all.length!==13)return;const a=bestArr(all);L.rows={top:sortH(a.top),mid:sortH(a.mid),back:sortH(a.back)};L.hand=[];toast('Waktu habis, kartumu disusun otomatis');cpSubmit()}}
$('ocp').addEventListener('click',e=>{
  const st=O.st;if(!st)return;
  const sc=e.target.closest('[data-os]');if(sc){if(O.isHost&&!sc.disabled&&(st.phase==='idle'||st.phase==='show')){const s2=clone(st);s2.stake=+sc.dataset.os;commit(s2);sfx.chip()}return}
  const me=myKey();if(st.phase!=='arrange'||!me||L.sent||(st.ready&&st.ready[me]))return;
  const card=e.target.closest('[data-id]'),row=e.target.closest('[data-r]');
  if(card){const id=card.dataset.id;
    if(row){const r=row.dataset.r,i=L.rows[r].findIndex(c=>c.id===id);if(i<0)return;L.hand.push(L.rows[r].splice(i,1)[0]);sortH(L.hand);L.target=r}
    else if(card.closest('#oHand')){let r=L.target;if(L.rows[r].length>=CAP[r])r=FILL.find(x=>L.rows[x].length<CAP[x]);if(!r)return;const i=L.hand.findIndex(c=>c.id===id);if(i<0)return;
      L.rows[r].push(L.hand.splice(i,1)[0]);sortH(L.rows[r]);if(L.rows[r].length>=CAP[r]){const nx=FILL.find(x=>L.rows[x].length<CAP[x]);if(nx)L.target=nx}}
    sfx.card();renderOCP();return}
  if(row&&row.closest('#oRows')){L.target=row.dataset.r;renderOCP()}});
$('oAuto').onclick=()=>{const all=[...L.hand,...L.rows.top,...L.rows.mid,...L.rows.back];if(all.length!==13)return;const a=bestArr(all);L.rows={top:sortH(a.top),mid:sortH(a.mid),back:sortH(a.back)};L.hand=[];sfx.chip();renderOCP()};
$('oBack').onclick=()=>{L.hand=sortH([...L.hand,...L.rows.top,...L.rows.mid,...L.rows.back]);L.rows={top:[],mid:[],back:[]};L.target='back';renderOCP()};
$('oReady').onclick=cpSubmit;
$('oDeal').onclick=cpStart;

// -- blackjack client --
function myBjHands(){const st=O.st,me=myKey();return me&&st.hands&&st.hands[me]?arr(st.hands[me]):[]}
const committed=()=>{const st=O.st,me=myKey();if(!st||!me)return 0;if(st.phase==='bet')return(st.bets&&st.bets[me])||0;return myBjHands().reduce((a,h)=>a+h.b,0)};
function renderOBJ(){
  if(!O.st||!O.code)return;// sudah keluar meja: timer/tombol yang telat tidak boleh error
  const st=O.st,me=myKey(),ph=st.phase,t=now();
  if(L.bjRound!==st.round){L.bjRound=st.round;L.bjSeen={}}
  const ord=order(st),nA=ord.length,inDeal=st.dealAt&&t<st.dealAt+dealAnimMs(nA)&&(ph==='play'||ph==='dealer');
  // kartu baru diberi animasi; 2 kartu awal memakai jeda bergiliran yang dihitung dari dealAt,
  // jadi semua pemain melihat urutan bagi kartu yang sama pada waktu yang sama.
  const cardsHTML=(key,cs,hideFrom,seatIdx)=>{const shown=L.bjSeen[key]||0;L.bjSeen[key]=Math.max(shown,cs.length);
    return cs.map((c,i)=>{let h=cardHTML(c,hideFrom!=null&&i>=hideFrom);if(key==='d'&&i===1&&hideFrom==null&&!inDeal)h=flipHTML(h,O.code+':'+st.round+'hole');
      if(i<2&&inDeal&&seatIdx!=null){const delay=((i*(nA+1)+seatIdx)*180-(t-st.dealAt))/1000;h=h.replace('class="card','class="card nw" style="animation-delay:'+delay.toFixed(2)+'s');}
      else if(i>=shown){h=h.replace('class="card','class="card nw');if(!inDeal)tone(900,.05,'square',.03)}
      return h}).join('')};
  const dc=decL(st.dealer),hide=ph==='play'||ph==='bet';
  $('obDealer').innerHTML=cardsHTML('d',dc,hide?1:null,nA);
  {const bs=st.bk&&st.seats[st.bk];$('obDName').textContent=bs?'Dealer · bandar '+(st.bk===me?'kamu':bs.name):'Dealer';}
  $('obDVal').textContent=dc.length?(hide?cv(dc[0]):val(dc).t):'';
  $('obSeats').innerHTML=KEYS(st).map(k=>{const s=st.seats[k];if(!s)return'';if(s.k==='e')return'<div class="oseat empty"><small>Kursi kosong</small></div>';const isMe=k===me,hs=st.hands&&st.hands[k]?arr(st.hands[k]):[],si=ord.indexOf(k);
    const turn=ph==='play'&&st.turn&&st.turn.k===k;const r=st.res&&st.res[k];
    let info='';if(ph==='bet')info=st.bets&&st.bets[k]?'Taruhan '+fmt(st.bets[k]):(s.k==='h'&&!s.away?'memilih taruhan…':'');
    else if(!hs.length)info=ph==='idle'?'':'tidak ikut ronde ini';
    if(k===st.bk&&!r)info=s.k==='b'?'🎩 Bandar':`🎩 Bandar · ${fmt(bkBank(st,k))} chip`;
    if(r)info=(r.bandar?'🎩 Bandar ':'')+`<span class="tag ${r.net>0?'win':r.net<0?'lose':'push'}">${r.net>0?'+'+fmt(r.net):r.net<0?'−'+fmt(-r.net):'Seri'}</span>`;
    const hands=hs.map((h,j)=>{const cs=decL(h.c),v=val(cs),rr=h.r?h.r.split(':'):null;
      return `<div class="hand${turn&&st.turn.h===j&&hs.length>1?' on':''}"><div class="cards">${cardsHTML(k+j,cs,null,j===0?si:null)}</div><div class="label"><b>${(v.soft&&v.t<21?v.t-10+'/':'')+v.t} · ${fmt(h.b)}</b></div>${rr?`<span class="tag ${rr[0]}">${rr[1]}</span>`:''}</div>`}).join('');
    return `<div data-k="${k}" class="oseat${turn?' turn':''}${isMe?' me':''}"><div class="bn">${avHTML(st,k)}${esc(isMe?'Kamu':s.name)}${s.k==='b'?' <small>bot</small>':s.away?' <small>(bot sementara)</small>':''}</div>${hands?`<div class="hands">${hands}</div>`:''}<small>${info}</small></div>`}).join('');
  const myTurn=ph==='play'&&st.turn&&st.turn.k===me&&t>=st.turnAt-50,wait=!acked(L.pend);
  $('obPlay').hidden=!myTurn;
  if(myTurn){const h=myBjHands()[st.turn.h],cs=h?decL(h.c):[],free=S.on-committed();
    $('obHit').disabled=$('obStand').disabled=wait;
    $('obDbl').disabled=wait||!(cs.length===2&&free>=h.b);
    $('obSplit').disabled=wait||!(cs.length===2&&myBjHands().length<4&&cv(cs[0])===cv(cs[1])&&free>=h.b)}
  const cap=bkCap(st),canBet=ph==='bet'&&me&&me!==st.bk&&!(st.bets&&st.bets[me]);
  $('obBetting').hidden=!canBet;
  if(canBet){if(L.bet>S.on)L.bet=0;$('obBet').textContent=fmt(L.bet);if(document.activeElement!==$('obBetIn'))$('obBetIn').value=L.bet||'';$('obBetIn').max=Math.min(S.on,cap);
    $('obChips').innerHTML=CHIPS.map(c=>{const lock=S.level<c.l;return `<button class="chip${lock?' locked':''}" style="background:${c.c}" data-ov="${c.v}" ${lock||c.v>S.on-L.bet||L.bet+c.v>cap?'disabled':''} title="${lock?'Terbuka di level '+c.l:'Tambah '+c.v}">${chipLbl(c.v)}</button>`}).join('');
    $('obPlace').disabled=L.bet<=0||wait;$('obClear').disabled=L.bet<=0}
  const nK=KEYS(st).length,hum=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k==='h').length,canCfg=O.isHost&&(ph==='idle'||ph==='done');
  $('obCfg').hidden=!canCfg;$('obNv').textContent=nK;$('obBots').textContent='Isi bot: '+(botsOn(st)?'nyala':'mati');$('obBots').setAttribute('aria-pressed',String(botsOn(st)));{const hk=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k==='h'&&!st.seats[k].away);$('obBkRow').hidden=hk.length<2;
    if(hk.length>=2){const want=(st.cfg&&st.cfg.bkk)||'';$('obBk').innerHTML='<option value="">Bot / komputer</option>'+hk.map(k=>{const b=bkBank(st,k);return `<option value="${k}" ${b<BK_MIN?'disabled':''}>${esc(k===me?'Kamu':st.seats[k].name)}${b<BK_MIN?' (chip kurang)':''}</option>`}).join('');$('obBk').value=hk.includes(want)?want:''}}
  $('obN').querySelector('[data-d="-1"]').disabled=nK<=Math.max(2,hum);$('obN').querySelector('[data-d="1"]').disabled=nK>=6;
  $('obInfo').textContent=`Meja ${nK} kursi · bot ${botsOn(st)?'nyala':'mati'}`+(st.bk&&cap<Infinity?` · taruhan maks ${fmt(cap)}`:'')+(canCfg?'':' · diatur host');
  $('obStart').hidden=!(O.isHost&&(ph==='idle'||ph==='done'));$('obStart').textContent=ph==='done'?'Ronde berikutnya':'Mulai ronde';
  const hn=hostName(),cur=st.turn&&st.seats[st.turn.k];
  if(ph==='idle')oMsg('obMsg',st.note||(O.isHost?'Kamu host. Tekan Mulai ronde.':`Menunggu ${hn} memulai ronde…`));
  else if(ph==='bet')oMsg('obMsg',!me?'Kamu menonton. Ikut main di ronde berikutnya.':me===st.bk?'Kamu bandar ronde ini. Pemain lain sedang pasang taruhan…':canBet?'Pasang taruhan':'Taruhan terpasang. Menunggu pemain lain…');
  else if(ph==='play')oMsg('obMsg',inDeal?'Membagikan kartu…':myTurn?'Giliranmu!':`Giliran ${cur?(cur.k==='h'&&cur.u===myId?'kamu':cur.name):'…'}`);
  else if(ph==='dealer')oMsg('obMsg','Dealer membuka kartu…');
  else if(ph==='done'){const r=me&&st.res&&st.res[me];oMsg('obMsg',r&&r.bandar?(r.net>0?'Bandar untung +'+fmt(r.net):r.net<0?'Bandar rugi '+fmt(-r.net)+(r.cut?' (saldo habis, dibayar sebagian)':''):'Bandar impas'):r?(r.cut&&r.net>0?'Menang +'+fmt(r.net)+' (bandar kehabisan chip, dibayar sebagian)':r.net>0?(r.bj?'Blackjack! ':'Menang ')+'+'+fmt(r.net):r.net<0?'Selamat, kamu kalah '+fmt(-r.net)+'!':'Seri. Taruhan kembali'):'Ronde selesai. Ronde baru sebentar lagi…',!!(r&&r.net))}
  if(ph==='play'&&st.turnAt>t&&!O.turnTimer)O.turnTimer=setTimeout(()=>{O.turnTimer=0;renderRoom()},st.turnAt-t+80);
  if(inDeal&&!O.dealTimer)O.dealTimer=setTimeout(()=>{O.dealTimer=0;renderRoom()},Math.max(50,st.dealAt+dealAnimMs(nA)-t+30))}
$('obChips').addEventListener('click',e=>{const b=e.target.closest('[data-ov]');if(!b||b.disabled)return;const v=+b.dataset.ov;if(L.bet+v>S.on)return;L.bet+=v;sfx.chip();renderOBJ()});
$('obClear').onclick=()=>{L.bet=0;renderOBJ()};
// ketik jumlah taruhan langsung (dibatasi saldo & batas bandar), plus tombol ½ dan ×2
function setBetSolo(v){if(phase==='done')reset();if(phase!=='bet')return;bet=Math.max(0,Math.min(Math.floor(+v||0),Math.floor(S.bank)));render()}
function setBetOn(v){const st=O.st;if(!st)return;L.bet=Math.max(0,Math.min(Math.floor(+v||0),Math.floor(S.on),bkCap(st)));renderOBJ()}
// dibaca setiap kali diketik (bukan cuma saat kotak ditinggal), supaya tombol Pasang/Bagikan langsung aktif
['input','change'].forEach(ev=>{$('sBetIn').addEventListener(ev,e=>setBetSolo(e.target.value));$('obBetIn').addEventListener(ev,e=>setBetOn(e.target.value))});
$('sBetIn').addEventListener('keydown',e=>{if(e.key==='Enter'){setBetSolo(e.target.value);e.target.blur()}e.stopPropagation()});
$('obBetIn').addEventListener('keydown',e=>{if(e.key==='Enter'){setBetOn(e.target.value);e.target.blur()}e.stopPropagation()});
document.querySelectorAll('.betq').forEach(b=>b.onclick=()=>{const on=b.dataset.w==='ob',cur=on?L.bet:bet,last=on?L.lastBet||0:S.lastBet||0,base=cur||last||25;
  const v=b.dataset.q==='dbl'?base*2:Math.floor(base/2);sfx.chip();on?setBetOn(v):setBetSolo(v)});
$('obPlace').onclick=()=>{if($('obBetIn').value!=='')setBetOn($('obBetIn').value);if(L.bet<=0||L.bet>S.on)return;L.lastBet=L.bet;L.pend=send('bet',L.bet);L.bet=0;renderOBJ()};
const bjMv=m=>()=>{if($('obPlay').hidden)return;const b={hit:'obHit',stand:'obStand',dbl:'obDbl',split:'obSplit'}[m];if($(b).disabled)return;L.pend=send(m);renderOBJ()};
$('obHit').onclick=bjMv('hit');$('obStand').onclick=bjMv('stand');$('obDbl').onclick=bjMv('dbl');$('obSplit').onclick=bjMv('split');
$('obStart').onclick=bjStart;
// Host mengatur meja blackjack (hanya di antara ronde): jumlah kursi 2–6 dan isi bot.
function bjSetCfg(n,bots,bk){
  if(!O.isHost||!O.st)return;const st=clone(O.st);
  if(!(st.phase==='idle'||st.phase==='done'))return toast('Atur meja di antara ronde ya');
  const humans=KEYS(st).map(k=>st.seats[k]).filter(s=>s&&s.k==='h');
  n=Math.max(2,Math.min(st.game==='rm'||st.game==='cb'?4:6,n));if(n<humans.length)return toast(`Ada ${humans.length} pemain, kursi tidak bisa kurang dari itu`);
  st.cfg={n,bots:!!bots,bkk:bk===undefined?(st.cfg&&st.cfg.bkk)||'':bk};st.seats={};
  ALLK.slice(0,n).forEach((k,i)=>{st.seats[k]=i<humans.length?humans[i]:freeSeat(st)});
  st.phase='idle';st.hands=null;st.res=null;st.bets=null;st.dealer='';st.order='';st.note=null;
  commit(st);sfx.chip()}
$('obN').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b||!O.st)return;bjSetCfg(((O.st.cfg&&O.st.cfg.n)||4)+(+b.dataset.d),botsOn(O.st))});
$('obBots').onclick=()=>{if(O.st)bjSetCfg((O.st.cfg&&O.st.cfg.n)||4,!botsOn(O.st))};
$('obBk').onchange=e=>{if(O.st)bjSetCfg((O.st.cfg&&O.st.cfg.n)||4,botsOn(O.st),e.target.value)};
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'||mode!=='on'||openP||!O.st||O.st.game!=='bj')return;const k=e.key.toLowerCase();
  if(k==='h')bjMv('hit')();else if(k==='s')bjMv('stand')();else if(k==='d')bjMv('dbl')();else if(k==='p')bjMv('split')()});

// ===== REME (ala Growtopia, antar pemain) =====
// Host mengacak angka roda 0–36 untuk tiap pemain yang menekan Putar (atau bot / waktu habis).
// reme = jumlah digit % 10; 0 (dari 0, 19, 28) = REME, terkuat. Pot = taruhan semua kursi,
// reme tertinggi ambil pot, seri dibagi rata.
const RE_SPIN_MS=20000,RE_ANIM=3200;
const WORDER=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const RED=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const remeOf=n=>(Math.floor(n/10)+n%10)%10;
const rankOf=n=>remeOf(n)===0?10:remeOf(n);
const remeTxt=n=>remeOf(n)===0?'REME!':'Reme '+remeOf(n);
const rnd37=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%37};
(function drawWheel(){const R=96,seg=2*Math.PI/37;let h='<g id="reRot">';
  WORDER.forEach((n,i)=>{const a0=i*seg-Math.PI/2-seg/2,a1=a0+seg,x0=Math.cos(a0)*R,y0=Math.sin(a0)*R,x1=Math.cos(a1)*R,y1=Math.sin(a1)*R,am=(a0+a1)/2;
    h+=`<path d="M0 0L${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z" fill="${n===0?'#1f8a4c':RED.has(n)?'#b8222b':'#151515'}" stroke="#e8b93155" stroke-width=".6"/>`;
    h+=`<text x="${(Math.cos(am)*82).toFixed(2)}" y="${(Math.sin(am)*82).toFixed(2)}" fill="#fff" font-size="8" font-weight="700" text-anchor="middle" dominant-baseline="middle" transform="rotate(${(am*180/Math.PI+90).toFixed(1)} ${(Math.cos(am)*82).toFixed(2)} ${(Math.sin(am)*82).toFixed(2)})">${n}</text>`});
  h+='</g><circle r="56" fill="#0f5a3a" stroke="#3b2414" stroke-width="6"/><circle r="98" fill="none" stroke="#3b2414" stroke-width="5"/>';$('reWheel').innerHTML=h})();
let reWheelAt=-1,reWheelDeg=0;
function spinWheelTo(n,at){ // putar roda besar ke angka n; jam mulai = waktu putar di state, jadi sinkron
  if(reWheelAt===at)return;reWheelAt=at;const g=document.getElementById('reRot'),i=WORDER.indexOf(n),seg=360/37;
  const target=-(i*seg),el=now()-at;let reduce=false;try{reduce=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  const base=Math.ceil(reWheelDeg/360)*360+360*5;reWheelDeg=base+target;
  if(reduce||el>=RE_ANIM){g.style.transition='none';g.style.transform=`rotate(${reWheelDeg}deg)`;return}
  g.style.transition=`transform ${(RE_ANIM-el)/1000}s cubic-bezier(.15,.85,.25,1)`;requestAnimationFrame(()=>{g.style.transform=`rotate(${reWheelDeg}deg)`});
  const tk=setInterval(()=>tone(700+Math.random()*500,.02,'square',.02),110);setTimeout(()=>{clearInterval(tk);tone(1400,.12,'sine',.08)},RE_ANIM-el);
  [1300,650].forEach(b=>{if(RE_ANIM-el>b)setTimeout(Snd.heart,RE_ANIM-el-b)})}
// -- host --
function reStart(){if(!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;const t=now();syncSeats(st,t);
  const act=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k!=='e');if(act.length<2)return toast('Butuh minimal 2 pemain. Nyalakan bot atau ajak teman');
  st.round=(st.round||0)+1;st.phase='spin';st.spins=null;st.res=null;st.order=act.join(',');st.deadline=t+RE_SPIN_MS;
  st.botAt={};act.forEach(k=>st.botAt[k]=t+1500+Math.random()*7000);commit(st);botSay2('deal')}
function reAct(st,u,a,t){if(a.t!=='spin'||st.phase!=='spin'||a.r!==st.round)return;const k=seatOf(st,u);if(!k||!order(st).includes(k)||(st.spins&&st.spins[k]))return;st.spins=st.spins||{};st.spins[k]={n:rnd37(),at:t}}
function reTick(st,t){if(st.phase!=='spin')return false;let d=false;const act=order(st);st.spins=st.spins||{};
  for(const k of act){const s=st.seats[k];if(st.spins[k])continue;
    if(!s||s.k==='e'||(s.k==='b'?t>=((st.botAt||{})[k]||0):(s.away||t>=st.deadline))){st.spins[k]={n:rnd37(),at:t};d=true}}
  if(act.every(k=>st.spins[k])&&t>=Math.max(...act.map(k=>st.spins[k].at))+RE_ANIM+300){reSettle(st,t);d=true}
  return d}
function reSettle(st,t){const act=order(st),best=Math.max(...act.map(k=>rankOf(st.spins[k].n))),win=act.filter(k=>rankOf(st.spins[k].n)===best);
  const stake=st.stake||10,pot=stake*act.length,share=Math.floor(pot/win.length),sisa=pot-share*win.length;st.res={};
  // pot dibagi rata tanpa pecahan; sisa bagi diberikan ke pemenang pertama supaya total tetap sama
  act.forEach(k=>{const w=win.includes(k);st.res[k]={net:(w?share+(k===win[0]?sisa:0):0)-stake,win:w?1:0}});st.pot=pot;st.phase='done';st.doneAt=t;O.react=true}
// -- tampilan --
function renderORE(){
  if(!O.st||!O.code)return;// sudah keluar meja: timer/tombol yang telat tidak boleh error
  const st=O.st,me=myKey(),ph=st.phase,t=now(),act=order(st),sp=st.spins||{},res=st.res||{};
  const mine=me&&sp[me],focus=mine?me:act.find(k=>sp[k]);
  if(focus&&(ph==='spin'||ph==='done')){spinWheelTo(sp[focus].n,sp[focus].at);const left=RE_ANIM-(t-sp[focus].at);
    $('reNum').textContent=left>0?'…':sp[focus].n;if(left>0)setTimeout(()=>{if(O.st===st)renderORE()},left+30)}else $('reNum').textContent='?';
  $('reSeats').innerHTML=KEYS(st).map(k=>{const s=st.seats[k];if(!s)return'';if(s.k==='e')return'<div class="oseat empty"><small>Kursi kosong</small></div>';
    const isMe=k===me,inR=act.includes(k)&&(ph==='spin'||ph==='done'),x=sp[k],anim=x&&t-x.at<RE_ANIM,r=res[k];
    let body='<small>'+(inR?'menunggu putar…':ph==='idle'?'siap':'tidak ikut ronde ini')+'</small>';
    if(x)body=anim?`<div class="rsp tick" data-tick="${x.at}">…</div><small>memutar…</small>`:`<div class="rsp">${x.n}</div><div class="rrm${rankOf(x.n)===10?' top':''}">${remeTxt(x.n)}</div>`;
    if(r&&ph==='done')body+=`<span class="tag ${r.win?'win':'lose'}">${r.net>0?'+'+fmt(r.net):r.net<0?'−'+fmt(-r.net):'Seri'}</span>`;
    return `<div data-k="${k}" class="oseat${isMe?' me':''}${r&&r.win&&ph==='done'?' turn':''}"><div class="bn">${avHTML(st,k)}${esc(isMe?'Kamu':s.name)}${s.k==='b'?' <small>bot</small>':s.away?' <small>(bot sementara)</small>':''}</div>${body}</div>`}).join('');
  if(document.querySelector('#reSeats [data-tick]')&&!O.reTick)O.reTick=setInterval(()=>{const els=document.querySelectorAll('#reSeats [data-tick]');if(!els.length){clearInterval(O.reTick);O.reTick=0;renderORE();return}
    els.forEach(e=>{if(now()-(+e.dataset.tick)>=RE_ANIM){clearInterval(O.reTick);O.reTick=0;renderORE()}else e.textContent=Math.random()*37|0})},70);
  const canSpin=ph==='spin'&&me&&act.includes(me)&&!sp[me];$('reSpin').hidden=!canSpin;$('reSpin').disabled=!acked(L.pend);
  const canCfg=O.isHost&&(ph==='idle'||ph==='done'),nK=KEYS(st).length,hum=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k==='h').length;
  $('reCfg').hidden=$('reHost').hidden=!canCfg;$('reNv').textContent=nK;$('reBots').textContent='Isi bot: '+(botsOn(st)?'nyala':'mati');
  $('reN').querySelector('[data-d="-1"]').disabled=nK<=Math.max(2,hum);$('reN').querySelector('[data-d="1"]').disabled=nK>=6;
  $('reStakes').innerHTML=STAKES.map(c=>{const lock=S.level<c.l;return `<button class="chip${lock?' locked':''}${c.v===st.stake?' sel':''}" style="background:${CHIPS.find(x=>x.v>=c.v)?.c||'#c0263a'}" data-rs="${c.v}" ${lock?'disabled':''}>${c.v>=1000?c.v/1000+'K':c.v}</button>`}).join('');
  $('reStake').textContent=fmt(st.stake||10);$('reStart').textContent=ph==='done'?'Ronde berikutnya':'Mulai ronde';
  $('reInfo').textContent=`Meja ${nK} kursi · bot ${botsOn(st)?'nyala':'mati'} · taruhan ${fmt(st.stake||10)}/orang`;
  const hn=hostName();
  if(ph==='idle')oMsg('reMsg',O.isHost?'Kamu host. Atur meja, lalu Mulai ronde.':`Menunggu ${hn} memulai ronde…`);
  else if(ph==='spin')oMsg('reMsg',!me||!act.includes(me)?'Kamu menonton ronde ini.':sp[me]?(t-sp[me].at<RE_ANIM?'Roda berputar…':'Menunggu pemain lain memutar…'):'Giliranmu: Putar roda!');
  else if(ph==='done'){const r=me&&res[me];const best=act.filter(k=>res[k]&&res[k].win).map(k=>k===me?'Kamu':st.seats[k].name);
    oMsg('reMsg',r?(r.net>0?`Menang! +${fmt(r.net)} (pot ${fmt(st.pot)})`:r.net<0?`Selamat, kamu kalah ${fmt(-r.net)}!`:'Seri, taruhan kembali'):`Pemenang: ${best.join(', ')}`,!!(r&&r.net))}}
$('reSpin').onclick=()=>{if($('reSpin').hidden||$('reSpin').disabled)return;L.pend=send('spin');Snd.unlock();renderORE()};
$('reStart').onclick=reStart;
$('reN').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b||!O.st||b.disabled)return;bjSetCfg(((O.st.cfg&&O.st.cfg.n)||4)+(+b.dataset.d),botsOn(O.st))});
$('reBots').onclick=()=>{if(O.st)bjSetCfg((O.st.cfg&&O.st.cfg.n)||4,!botsOn(O.st))};
$('reStakes').addEventListener('click',e=>{const b=e.target.closest('[data-rs]');if(!b||b.disabled||!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;st.stake=+b.dataset.rs;commit(st);sfx.chip()});

// ===== REMI (kartu, 7 kartu) =====
// Giliran: ambil 1 (dek / buangan teratas) lalu buang 1. Seri = 3+ berurutan satu jenis
// (A bisa A-2-3 atau Q-K-A), kembar = 3–4 angka sama. Tutup = 7 kartu tersusun semua.
// Waktu "mikir" bot: acak 2–5 detik per giliran supaya terasa natural.
// Dihitung dari waktu mulai giliran (turnAt), jadi host yang baru pun mendapat angka yang sama, tanpa perlu disimpan.
const botWait=st=>{const x=Math.sin(((st.turnAt||0)%1e7)*12.9898+(st.round||0)*78.233)*43758.5453;return 2000+Math.floor((x-Math.floor(x))*3000)};
const RM_TURN=30000,RM_DEAL=2200,RM_MAXT=160;// batas giliran → seri
const rkv=c=>c.r==='A'?1:c.r==='J'?11:c.r==='Q'?12:c.r==='K'?13:+c.r;
const pval=c=>Math.min(10,rkv(c));
function meldsOf(cs){const out=[],byR={},byS={};
  cs.forEach((c,i)=>{(byR[rkv(c)]=byR[rkv(c)]||[]).push(i);(byS[c.s]=byS[c.s]||[]).push(i)});
  for(const k in byR){const a=byR[k];if(a.length>=3){combos(a.length,3).forEach(x=>out.push(x.map(j=>a[j])));if(a.length===4)out.push(a.slice())}}
  for(const su in byS){const pos={};byS[su].forEach(i=>{pos[rkv(cs[i])]=i;if(rkv(cs[i])===1)pos[14]=i});
    for(let st=1;st<=12;st++){const run=[];for(let v=st;v<=14;v++){if(pos[v]===undefined||(v===14&&st===1))break;run.push(pos[v]);if(run.length>=3)out.push(run.slice())}}}
  return out}
function bestMelds(cs){const M=meldsOf(cs).map(m=>({m,mask:m.reduce((a,i)=>a|1<<i,0)}));let best={cov:-1,dw:1e9,sel:[]};
  const rec=(st,mask,sel,cov)=>{const dw=cs.reduce((a,c,i)=>mask&1<<i?a:a+pval(c),0);if(cov>best.cov||(cov===best.cov&&dw<best.dw))best={cov,dw,sel:sel.slice()};
    for(let j=st;j<M.length;j++){if(M[j].mask&mask)continue;sel.push(j);rec(j+1,mask|M[j].mask,sel,cov+M[j].m.length);sel.pop()}};
  rec(0,0,[],0);const used=best.sel.reduce((a,j)=>a|M[j].mask,0);
  return{cov:best.cov,dw:best.dw,melds:best.sel.map(j=>M[j].m.map(i=>cs[i])),free:cs.filter((_,i)=>!(used&1<<i))}}
function tutupCard(cs,no){let w=null;for(const c of cs){if(no&&c.id===no)continue;const rest=cs.filter(x=>x!==c);if(rest.length===7&&bestMelds(rest).cov===7&&(!w||pval(c)>pval(w)))w=c}return w}
const rmTop=st=>{const p=decL(st.pile);return p[p.length-1]||null};
// -- host --
function rmStart(){if(!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;const t=now();syncSeats(st,t);
  const act=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k!=='e');if(act.length<2)return toast('Butuh minimal 2 pemain. Nyalakan bot atau ajak teman');
  const d=[];for(const s of SUITS)for(const r of RANKS)d.push(r+SL[s]);shuffle(d);
  st.round=(st.round||0)+1;st.hands={};act.forEach(k=>st.hands[k]='');
  for(let i=0;i<7;i++)act.forEach(k=>{st.hands[k]=addC(st.hands[k],d.pop())});
  st.pile=d.pop();st.deck=d.join(',');st.order=act.join(',');st.phase='play';st.step='draw';
  st.turn=act[(st.round-1)%act.length];st.dealAt=t;st.turnAt=t+RM_DEAL;st.deadline=st.turnAt+RM_TURN;st.last=null;st.res=null;st.show=null;st.winner=null;st.took='';st.nt=0;
  commit(st);botSay2('deal')}
const rmNext=(st,t)=>{st.nt=(st.nt||0)+1;st.took='';if(st.nt>=RM_MAXT)return rmEnd(st,t,null);const o=order(st);st.turn=o[(o.indexOf(st.turn)+1)%o.length];st.step='draw';st.turnAt=t+400;st.deadline=st.turnAt+RM_TURN};
function rmDraw(st,src,t){const k=st.turn;let c;
  if(src==='pile'&&st.pile){const p=st.pile.split(',');c=p.pop();st.pile=p.join(',')}
  else{let dk=st.deck?st.deck.split(','):[];if(!dk.length){const p=st.pile?st.pile.split(','):[];const top=p.pop();dk=shuffle(p);st.pile=top||''}
    if(!dk.length)return rmEnd(st,t,null);c=dk.pop();st.deck=dk.join(',');src='deck'}
  st.hands[k]=addC(st.hands[k],c);st.step='discard';st.took=src==='pile'?c:'';st.last={k,a:src,c:src==='pile'?c:''};st.turnAt=t;st.deadline=t+RM_TURN}
function rmDiscard(st,c,t){const k=st.turn,h=st.hands[k].split(','),i=h.indexOf(c);if(i<0||c===st.took)return false;h.splice(i,1);st.hands[k]=h.join(',');st.pile=addC(st.pile,c);st.last={k,a:'discard',c};lxSet(st,k,'buang');rmNext(st,t);return true}
function rmTutup(st,c,t){const k=st.turn,h=decL(st.hands[k]),x=h.find(q=>q.id===c);if(!x||c===st.took)return false;const rest=h.filter(q=>q!==x);if(rest.length!==7||bestMelds(rest).cov!==7)return false;
  st.hands[k]=encL(rest);st.pile=addC(st.pile,c);st.last={k,a:'tutup',c};lxSet(st,k,'tutup');rmEnd(st,t,k);return true}
function rmEnd(st,t,w){const o=order(st),stake=st.stake||10;st.res={};st.show={};
  o.forEach(k=>{st.res[k]={net:w?(k===w?stake*(o.length-1):-stake):0,win:k===w?1:0};const b=bestMelds(decL(st.hands[k]));st.show[k]={m:b.melds.map(encL).join('|'),f:encL(b.free)}});
  st.winner=w||'';st.phase='done';st.doneAt=t;st.turn=null;O.react=true}
function rmBot(st,t,human){const k=st.turn,h=decL(st.hands[k]);
  if(st.step==='draw'){const top=rmTop(st);let src='deck';if(top&&bestMelds([...h,top]).cov>bestMelds(h).cov)src='pile';return rmDraw(st,src,t)}
  const w=tutupCard(h,st.took);if(w)return rmTutup(st,w.id,t);
  let best=null;for(const c of h){if(c.id===st.took)continue;const b=bestMelds(h.filter(x=>x!==c)),sc=b.cov*100-b.dw;if(!best||sc>best.s)best={c,s:sc}}rmDiscard(st,best.c.id,t)}
function rmAct(st,u,a,t){const k=seatOf(st,u);if(!k||st.phase!=='play'||st.turn!==k||a.r!==st.round||t<st.turnAt-50)return;
  if(a.t==='draw'&&st.step==='draw')rmDraw(st,a.v==='pile'?'pile':'deck',t);
  else if(a.t==='discard'&&st.step==='discard')rmDiscard(st,String(a.v),t);
  else if(a.t==='tutup'&&st.step==='discard')rmTutup(st,String(a.v),t)}
function rmTick(st,t){if(st.phase!=='play'||!st.turn)return false;const s=st.seats[st.turn];
  if(!s||s.k==='b'||s.away){if(t>=st.turnAt+botWait(st)){rmBot(st,t,s&&s.k==='h');return true}return false}
  if(t>=st.deadline){rmBot(st,t,true);return true}return false}
// -- tampilan --
let rmSel=null,rmSortBy='rank';
function rmSorted(cs){return cs.slice().sort(rmSortBy==='rank'?(a,b)=>rkv(a)-rkv(b)||SO[a.s]-SO[b.s]:(a,b)=>SO[a.s]-SO[b.s]||rkv(a)-rkv(b))}
const lastTxt=(st,k)=>{const l=st.last;if(!l||l.k!==k)return'';return l.a==='pile'?'ambil buangan '+l.c.replace(/[SHDC]$/,m=>LS[m]):l.a==='deck'?'ambil dari dek':l.a==='discard'?'buang '+l.c.replace(/[SHDC]$/,m=>LS[m]):'TUTUP!'};
function renderORM(){
  if(!O.st||!O.code)return;// sudah keluar meja: timer/tombol yang telat tidak boleh error
  const st=O.st,me=myKey(),ph=st.phase,t=now(),o=order(st),inR=ph==='play'||ph==='done';
  if(L.rmRound!==st.round){L.rmRound=st.round;L.rmSeen=new Set();rmSel=null}
  const others=me&&o.includes(me)?[...o.slice(o.indexOf(me)+1),...o.slice(0,o.indexOf(me))]:(inR?o:KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k!=='e'));
  $('rmOpp').classList.toggle('four',others.length>=4);
  $('rmOpp').innerHTML=others.map(k=>{const s=st.seats[k]||{},n=inR&&st.hands&&st.hands[k]?st.hands[k].split(',').length:0,turn=ph==='play'&&st.turn===k,r=st.res&&st.res[k];
    const stt=r&&ph==='done'?`<span class="tag ${r.win?'win':r.net<0?'lose':'push'}">${r.win?'Menang +'+fmt(r.net):r.net<0?'−'+fmt(-r.net):'Seri'}</span>`:turn?'<small style="color:var(--gold)">giliran…</small>':`<small>${esc(lastTxt(st,k))}</small>`;
    return `<div data-k="${k}" class="bot${turn?' turn':''}"><div class="bn">${avHTML(st,k)}${esc(sName(s))}${s.k==='b'?' <small>bot</small>':s.away?' <small>(bot)</small>':''} ${stt}</div><div class="mini stack">${'<div class="card xs back"></div>'.repeat(ph==='done'?0:n)}</div></div>`}).join('');
  const myTurn=ph==='play'&&st.turn===me&&t>=st.turnAt-50,wait=!acked(L.pend);
  const canDraw=myTurn&&st.step==='draw'&&!wait,top=inR?rmTop(st):null;
  $('rmDeck').hidden=$('rmPile').hidden=ph!=='play';$('rmDeckN').textContent=(st.deck?st.deck.split(',').length:0)+' kartu';
  $('rmDeck').disabled=$('rmPile').disabled=!canDraw;$('rmDeck').classList.toggle('can',canDraw);$('rmPile').classList.toggle('can',canDraw&&!!top);
  const pk='p'+(st.pile||'').length;$('rmPile').innerHTML=top?cardHTML(top).replace('class="card','class="card sm'+(L.rmPileK!==pk&&L.rmPileK?' nw':'')):'<div class="empty"></div>';L.rmPileK=pk;
  // tanganku
  const hand=me&&st.hands&&st.hands[me]&&ph==='play'?rmSorted(decL(st.hands[me])):[];
  const bm=hand.length?bestMelds(hand):{melds:[]},inM=new Set(bm.melds.flat().map(c=>c.id));
  if(rmSel&&!hand.some(c=>c.id===rmSel))rmSel=null;
  $('rmHand').innerHTML=hand.map(c=>{const nw=L.rmSeen.size&&!L.rmSeen.has(c.id);return cpCard(c,'sm'+(inM.has(c.id)?' meld':'')+(rmSel===c.id?' sel':'')+(nw?' nw':''))}).join('');
  hand.forEach(c=>L.rmSeen.add(c.id));
  const canDisc=myTurn&&st.step==='discard'&&!wait,tc=canDisc?tutupCard(hand,st.took):null;
  $('rmCtl').hidden=!hand.length;$('rmDiscard').disabled=!canDisc||!rmSel||rmSel===st.took;$('rmTutup').hidden=!tc;$('rmSort').textContent='Urut: '+(rmSortBy==='rank'?'angka':'jenis');
  // hasil
  $('rmShow').innerHTML=ph==='done'&&st.show?'<div class="rmshow">'+o.map(k=>{const sh=st.show[k],s=st.seats[k]||{},r=st.res[k];if(!sh)return'';
    const g=(sh.m?sh.m.split('|'):[]).map((m,mi)=>`<div class="grp">${decL(m).map((c,j)=>flipHTML(cpCard(c,'xs'),O.code+st.round+k+mi+j)).join('')}</div>`).join('')+(sh.f?`<div class="grp free">${decL(sh.f).map((c,j)=>flipHTML(cpCard(c,'xs'),O.code+st.round+k+'f'+j)).join('')}</div>`:'');
    return `<div class="rmrow"><b>${avHTML(st,k)}${esc(k===me?'Kamu':s.name)} <span class="tag ${r.win?'win':r.net<0?'lose':'push'}">${r.net>0?'+'+fmt(r.net):r.net<0?'−'+fmt(-r.net):'Seri'}</span></b>${g}</div>`}).join('')+'</div>':'';
  // host
  const canCfg=O.isHost&&(ph==='idle'||ph==='done'),nK=KEYS(st).length,hum=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k==='h').length;
  $('rmCfg').hidden=$('rmHost').hidden=!canCfg;$('rmNv').textContent=nK;$('rmBots').textContent='Isi bot: '+(botsOn(st)?'nyala':'mati');
  $('rmN').querySelector('[data-d="-1"]').disabled=nK<=Math.max(2,hum);$('rmN').querySelector('[data-d="1"]').disabled=nK>=4;
  $('rmStakes').innerHTML=STAKES.map(c=>{const lock=S.level<c.l;return `<button class="chip${lock?' locked':''}${c.v===st.stake?' sel':''}" style="background:${CHIPS.find(x=>x.v>=c.v)?.c||'#c0263a'}" data-ms="${c.v}" ${lock?'disabled':''}>${c.v>=1000?c.v/1000+'K':c.v}</button>`}).join('');
  $('rmStake').textContent=fmt(st.stake||10);$('rmStart').textContent=ph==='done'?'Ronde berikutnya':'Mulai ronde';
  $('rmInfo').textContent=`Meja ${nK} kursi · bot ${botsOn(st)?'nyala':'mati'} · taruhan ${fmt(st.stake||10)}/lawan`;
  const cur=st.turn&&st.seats[st.turn];
  if(ph==='idle')oMsg('rmMsg',O.isHost?'Kamu host. Atur meja, lalu Mulai ronde.':`Menunggu ${hostName()} memulai ronde…`);
  else if(ph==='play'){if(t<st.turnAt-50&&t<(st.dealAt||0)+RM_DEAL)oMsg('rmMsg','Membagikan kartu…');else if(myTurn)oMsg('rmMsg',st.step==='draw'?'Giliranmu: ambil dari dek atau buangan':tc?'Bisa TUTUP! Tekan Tutup':'Pilih 1 kartu lalu Buang');
    if(myTurn)$('rmInfo').textContent+=` · giliran ke-${(st.nt||0)+1}/${RM_MAXT}`;
    else oMsg('rmMsg',me&&o.includes(me)?`Giliran ${cur?cur.name:'…'}`:'Kamu menonton ronde ini.')}
  else if(ph==='done'){const r=me&&st.res&&st.res[me],w=st.winner&&st.seats[st.winner];
    oMsg('rmMsg',!st.winner?'Tidak ada yang tutup, seri. Taruhan kembali':r?(r.win?`TUTUP! Menang +${fmt(r.net)}`:`Selamat, kamu kalah ${fmt(-r.net)}! ${w?w.name+' tutup':''}`):`${w?w.name:'?'} tutup!`,!!(r&&r.net))}
  if(ph==='play'&&st.turnAt>t&&!O.rmT)O.rmT=setTimeout(()=>{O.rmT=0;renderRoom()},st.turnAt-t+60)}
$('rmHand').addEventListener('click',e=>{const c=e.target.closest('[data-id]');if(!c)return;if(O.st&&O.st.took===c.dataset.id&&O.st.turn===myKey()){toast('Kartu yang baru diambil dari buangan tidak boleh langsung dibuang');return}rmSel=rmSel===c.dataset.id?null:c.dataset.id;sfx.card();renderORM()});
$('rmDeck').onclick=()=>{if($('rmDeck').disabled)return;L.pend=send('draw','deck');renderORM()};
$('rmPile').onclick=()=>{if($('rmPile').disabled||!rmTop(O.st))return;L.pend=send('draw','pile');renderORM()};
$('rmDiscard').onclick=()=>{if($('rmDiscard').disabled||!rmSel)return;L.pend=send('discard',rmSel);rmSel=null;renderORM()};
$('rmTutup').onclick=()=>{const h=decL(O.st.hands[myKey()]),w=tutupCard(h,O.st.took);if(!w)return;L.pend=send('tutup',w.id);renderORM()};
$('rmSort').onclick=()=>{rmSortBy=rmSortBy==='rank'?'suit':'rank';renderORM()};
$('rmStart').onclick=rmStart;
$('rmN').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b||!O.st||b.disabled)return;bjSetCfg(((O.st.cfg&&O.st.cfg.n)||4)+(+b.dataset.d),botsOn(O.st))});
$('rmBots').onclick=()=>{if(O.st)bjSetCfg((O.st.cfg&&O.st.cfg.n)||4,!botsOn(O.st))};
$('rmStakes').addEventListener('click',e=>{const b=e.target.closest('[data-ms]');if(!b||b.disabled||!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;st.stake=+b.dataset.ms;commit(st);sfx.chip()});

// ===== CAPSA BANTING (Big Two) =====
// Urutan angka 3<4<…<K<A<2, jenis ♦<♣<♥<♠. Nilai kartu = posisi angka*4 + posisi jenis (0..51).
// Lemparan: satu / pair / triple / 5 kartu (straight<flush<full house<four<straight flush).
// Pemain berikut harus melempar jumlah sama yang lebih kuat atau Pass. Semua pass → pelempar
// terakhir bebas buka lagi. Habis duluan menang; lawan bayar taruhan × sisa kartu (×2 kalau 13).
const CB_TURN=30000,CB_BOT=1100,CB_DEAL=2200;
const CBR=['3','4','5','6','7','8','9','10','J','Q','K','A','2'],CBS={'♦':0,'♣':1,'♥':2,'♠':3};
const cbr=c=>CBR.indexOf(c.r),cbv=c=>cbr(c)*4+CBS[c.s];
const cbSort=cs=>cs.slice().sort((a,b)=>cbv(a)-cbv(b));
const CBCAT=['','Straight','Flush','Full house','Four of a kind','Straight flush'];
function cbCombo(cs){const n=cs.length;if(![1,2,3,5].includes(n))return null;const s=cbSort(cs),top=cbv(s[n-1]);
  if(n<4)return s.every(c=>cbr(c)===cbr(s[0]))?{n,cat:0,key:top,name:['','Satu','Pair','Triple'][n]}:null;
  const rs=s.map(cbr),fl=s.every(c=>c.s===s[0].s),st=rs.every((r,i)=>!i||r===rs[i-1]+1)&&rs[4]<=11;// straight tanpa angka 2
  const cnt={};rs.forEach(r=>cnt[r]=(cnt[r]||0)+1);const g=Object.entries(cnt).sort((a,b)=>b[1]-a[1]);
  const mk=(cat,key)=>({n,cat,key,name:CBCAT[cat]});
  if(st&&fl)return mk(5,top);if(g[0][1]===4)return mk(4,+g[0][0]);if(g[0][1]===3&&g[1][1]===2)return mk(3,+g[0][0]);
  if(fl)return mk(2,top);if(st)return mk(1,top);return null}
const cbBeats=(a,b)=>!b||(a.n===b.n&&(a.cat>b.cat||(a.cat===b.cat&&a.key>b.key)));
const cbPow=c=>c.cat*100+c.key;
function cbOptions(h,need){const out=[],sizes=need?[need]:[1,2,3,5],byR={};h.forEach(c=>(byR[cbr(c)]=byR[cbr(c)]||[]).push(c));
  for(const n of sizes){
    if(n===1)h.forEach(c=>out.push([c]));
    else if(n<4){for(const g of Object.values(byR))if(g.length>=n)combos(g.length,n).forEach(ix=>out.push(ix.map(i=>g[i])))}
    else if(h.length>=5)combos(h.length,5).forEach(ix=>{const cs=ix.map(i=>h[i]);if(cbCombo(cs))out.push(cs)})}
  return out}
const cbTop=st=>st.top&&st.top.cs?Object.assign(cbCombo(decL(st.top.cs))||{},{k:st.top.k}):null;
// -- host --
function cbStart(){if(!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;const t=now();syncSeats(st,t);
  const act=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k!=='e');if(act.length<2)return toast('Butuh minimal 2 pemain. Nyalakan bot atau ajak teman');
  const d=[];for(const s of SUITS)for(const r of RANKS)d.push(r+SL[s]);shuffle(d);
  st.round=(st.round||0)+1;st.hands={};act.forEach((k,i)=>st.hands[k]=encL(cbSort(decL(d.slice(i*13,i*13+13).join(',')))));
  let low=null;act.forEach(k=>{const c=cbSort(decL(st.hands[k]))[0];if(!low||cbv(c)<cbv(low.c))low={k,c}});
  st.order=act.join(',');st.turn=low.k;st.must=low.c.id;st.top=null;st.la={};st.phase='play';st.dealAt=t;st.turnAt=t+CB_DEAL;st.deadline=st.turnAt+CB_TURN;
  st.res=null;st.show=null;st.winner='';commit(st);botSay2('deal')}
function cbNext(st,t){const o=order(st);st.turn=o[(o.indexOf(st.turn)+1)%o.length];
  if(st.top&&st.top.k===st.turn){st.top=null;st.la={}}// semua pass → bebas buka
  st.turnAt=t+300;st.deadline=st.turnAt+CB_TURN}
function cbPlay(st,ids,t){const k=st.turn,h=decL(st.hands[k]),cs=ids.map(id=>h.find(c=>c.id===id));
  if(!cs.length||cs.some(c=>!c)||new Set(ids).size!==ids.length)return false;const cb=cbCombo(cs);if(!cb)return false;
  if(st.must&&!ids.includes(st.must))return false;const top=cbTop(st);if(top&&!cbBeats(cb,top))return false;
  st.hands[k]=encL(h.filter(c=>!ids.includes(c.id)));st.top={k,cs:encL(cbSort(cs))};st.must='';st.la=st.la||{};st.la[k]=st.top.cs;lxSet(st,k,'play');
  if(!st.hands[k]){cbEnd(st,t,k);return true}cbNext(st,t);return true}
function cbPass(st,t){if(!st.top)return false;st.la=st.la||{};st.la[st.turn]='PASS';lxSet(st,st.turn,'pass');cbNext(st,t);return true}
function cbEnd(st,t,w){const o=order(st),stake=st.stake||10;st.res={};st.show={};let pot=0;
  o.forEach(k=>{if(k===w)return;const n=decL(st.hands[k]).length,pay=stake*n*(n===13?2:1);pot+=pay;st.res[k]={net:-pay,win:0,left:n};st.show[k]=st.hands[k]});
  st.res[w]={net:pot,win:1,left:0};st.winner=w;st.phase='done';st.doneAt=t;st.turn=null;O.react=true}
function cbPick(st,auto){const k=st.turn,h=cbSort(decL(st.hands[k])),top=cbTop(st);
  const opts=cbOptions(h,top?top.n:null).filter(cs=>{const c=cbCombo(cs);return c&&cbBeats(c,top)&&(!st.must||cs.some(x=>x.id===st.must))});
  if(!opts.length)return null;
  if(!top){const low=h[0];if(auto)return[st.must?h.find(c=>c.id===st.must):low];
    const w=opts.filter(cs=>cs.some(c=>c.id===low.id)).sort((a,b)=>b.length-a.length||cbPow(cbCombo(a))-cbPow(cbCombo(b)));return w[0]||opts[0]}
  opts.sort((a,b)=>cbPow(cbCombo(a))-cbPow(cbCombo(b)));const p=opts[0];
  // simpan kartu kuat (2 / kombinasi besar) kalau masih banyak kartu
  if(!auto&&h.length>5&&(p.some(c=>c.r==='2')||cbCombo(p).cat>=3)&&Math.random()<.6)return null;return p}
function cbBot(st,t,auto){const p=cbPick(st,auto);if(p)cbPlay(st,p.map(c=>c.id),t);else if(!cbPass(st,t))cbPlay(st,[cbSort(decL(st.hands[st.turn]))[0].id],t)}
function cbAct(st,u,a,t){const k=seatOf(st,u);if(!k||st.phase!=='play'||st.turn!==k||a.r!==st.round||t<st.turnAt-50)return;
  if(a.t==='play')cbPlay(st,String(a.v||'').split(',').filter(Boolean),t);else if(a.t==='pass')cbPass(st,t)}
function cbTick(st,t){if(st.phase!=='play'||!st.turn)return false;const s=st.seats[st.turn];
  if(!s||s.k==='b'||s.away){if(t>=st.turnAt+botWait(st)){cbBot(st,t,s&&s.k==='h');return true}return false}
  if(t>=st.deadline){cbBot(st,t,true);return true}return false}
// -- tampilan --
let cbSel=new Set(),cbSortBy='v';
function renderOCB(){
  if(!O.st||!O.code)return;// sudah keluar meja: timer/tombol yang telat tidak boleh error
  const st=O.st,me=myKey(),ph=st.phase,t=now(),o=order(st),inR=ph==='play'||ph==='done';
  if(L.cbRound!==st.round){L.cbRound=st.round;cbSel=new Set()}
  const others=me&&o.includes(me)?[...o.slice(o.indexOf(me)+1),...o.slice(0,o.indexOf(me))]:(inR?o:KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k!=='e'));
  $('cbOpp').innerHTML=others.map(k=>{const s=st.seats[k]||{},n=inR&&st.hands&&st.hands[k]?st.hands[k].split(',').length:0,turn=ph==='play'&&st.turn===k,r=st.res&&st.res[k],la=st.la&&st.la[k];
    const stt=r&&ph==='done'?`<span class="tag ${r.win?'win':'lose'}">${r.win?'Menang +'+fmt(r.net):'−'+fmt(-r.net)}</span>`:turn?'<small style="color:var(--gold)">giliran…</small>':la==='PASS'?'<small>pass</small>':'';
    const body=ph==='done'&&st.show&&st.show[k]?`<div class="mini">${decL(st.show[k]).map((c,j)=>flipHTML(cpCard(c,'xs'),O.code+st.round+k+j)).join('')}</div>`:`<div class="mini stack">${'<div class="card xs back"></div>'.repeat(n)}</div><small>${n} kartu</small>`;
    return `<div data-k="${k}" class="bot${turn?' turn':''}"><div class="bn">${avHTML(st,k)}${esc(sName(s))}${s.k==='b'?' <small>bot</small>':s.away?' <small>(bot)</small>':''} ${stt}</div>${body}</div>`}).join('');
  const top=inR?cbTop(st):null;
  $('cbTable').innerHTML=top&&ph==='play'?`<div class="phand" style="margin:0">${decL(st.top.cs).map(c=>cpCard(c,'sm')).join('')}</div><small>${esc(top.name)} dari ${esc(st.top.k===me?'kamu':(st.seats[st.top.k]||{}).name||'?')}</small>`:ph==='play'?'<small>Meja kosong: bebas lempar apa saja</small>':ph==='done'&&me&&st.show&&st.show[me]?`<small>Sisa kartumu</small><div class="phand" style="margin:0">${decL(st.show[me]).map(c=>cpCard(c,'sm')).join('')}</div>`:'';
  const hand=me&&st.hands&&st.hands[me]&&ph==='play'?decL(st.hands[me]):[];
  const sorted=cbSortBy==='v'?cbSort(hand):hand.slice().sort((a,b)=>CBS[a.s]-CBS[b.s]||cbr(a)-cbr(b));
  [...cbSel].forEach(id=>{if(!hand.some(c=>c.id===id))cbSel.delete(id)});
  $('cbHand').innerHTML=sorted.map(c=>cpCard(c,'sm'+(cbSel.has(c.id)?' sel':'')+(c.id===st.must?' must':''))).join('');
  const myTurn=ph==='play'&&st.turn===me&&t>=st.turnAt-50,wait=!acked(L.pend);
  const selC=hand.filter(c=>cbSel.has(c.id)),cmb=selC.length?cbCombo(selC):null,ok=cmb&&cbBeats(cmb,top)&&(!st.must||cbSel.has(st.must));
  $('cbCtl').hidden=!hand.length;$('cbPlay').disabled=!myTurn||wait||!ok;$('cbPass').disabled=!myTurn||wait||!top;$('cbHint').disabled=!myTurn||wait;
  $('cbPlay').textContent=cmb?'Lempar '+cmb.name:'Lempar';$('cbSort').textContent='Urut: '+(cbSortBy==='v'?'angka':'jenis');
  hostCfgUI('cb',st,4);
  const cur=st.turn&&st.seats[st.turn];
  if(ph==='idle')oMsg('cbMsg',O.isHost?'Kamu host. Atur meja, lalu Mulai ronde.':`Menunggu ${hostName()} memulai ronde…`);
  else if(ph==='play'){if(t<(st.dealAt||0)+CB_DEAL)oMsg('cbMsg','Membagikan kartu…');else if(myTurn)oMsg('cbMsg',st.must?'Kamu pegang kartu terkecil: lempar kombinasi yang berisi kartu bergaris':top?`Kalahkan ${top.name} atau Pass`:'Meja kosong: bebas lempar');
    else oMsg('cbMsg',me&&o.includes(me)?`Giliran ${cur?cur.name:'…'}`:'Kamu menonton ronde ini.')}
  else if(ph==='done'){const r=me&&st.res&&st.res[me],w=st.winner&&st.seats[st.winner];
    oMsg('cbMsg',r?(r.win?`Kartumu habis duluan! +${fmt(r.net)}`:`Selamat, kamu kalah ${fmt(-r.net)}! (sisa ${r.left} kartu)`):`${w?w.name:'?'} menang!`,!!r)}
  if(ph==='play'&&st.turnAt>t&&!O.cbT)O.cbT=setTimeout(()=>{O.cbT=0;renderRoom()},st.turnAt-t+60)}
$('cbHand').addEventListener('click',e=>{const c=e.target.closest('[data-id]');if(!c)return;const id=c.dataset.id;cbSel.has(id)?cbSel.delete(id):cbSel.add(id);sfx.card();renderOCB()});
$('cbPlay').onclick=()=>{if($('cbPlay').disabled)return;L.pend=send('play',[...cbSel].join(','));cbSel=new Set();renderOCB()};
$('cbPass').onclick=()=>{if($('cbPass').disabled)return;L.pend=send('pass');cbSel=new Set();renderOCB()};
$('cbHint').onclick=()=>{const st=O.st;const p=cbPick(Object.assign({},st,{turn:myKey()}),false)||cbPick(Object.assign({},st,{turn:myKey()}),true);cbSel=new Set(p?p.map(c=>c.id):[]);if(!p)toast('Tidak ada yang bisa mengalahkan. Pass saja');renderOCB()};
$('cbSort').onclick=()=>{cbSortBy=cbSortBy==='v'?'s':'v';renderOCB()};

// ===== POKER: No-Limit Texas Hold'em =====
// stake = big blind, small blind = setengahnya. Stok per ronde = min(chip pemain, 100 BB); bot 100 BB.
// Per pemain p[k]: s=stok, b=taruhan di babak ini, tot=total masuk pot, f=fold, ai=all-in, a=sudah bertindak.
// Babak: 0 preflop, 1 flop, 2 turn, 3 river. Pot dibagi dengan side pot berdasarkan total masuk tiap pemain.
const PK_TURN=30000,PK_BOT=1100,PK_DEAL=2200,PK_BUY=100;
const pkBB=st=>st.stake||10,pkSB=st=>Math.max(1,Math.ceil(pkBB(st)/2));
function best7(cs){let b=null,five=null;for(const ix of combos(cs.length,5)){const h=ix.map(i=>cs[i]),e=ev(h);if(!b||cmpE(e,b)>0){b=e;five=h}}return{e:b,five}}
const pkPot=st=>Object.values(st.p||{}).reduce((a,x)=>a+(x.tot||0),0);
const live=st=>order(st).filter(k=>!st.p[k].f);
const canAct=st=>order(st).filter(k=>!st.p[k].f&&!st.p[k].ai);
function nextFrom(st,k,pred){const o=order(st);for(let i=1;i<=o.length;i++){const x=o[(o.indexOf(k)+i)%o.length];if(pred(x))return x}return null}
function pkBet(st,k,amt){const p=st.p[k];amt=Math.max(0,Math.min(amt,p.s));p.s-=amt;p.b+=amt;p.tot+=amt;if(!p.s)p.ai=1;return amt}
// -- host --
function pkStart(){if(!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;const t=now();syncSeats(st,t);
  const BB=pkBB(st),cap=BB*PK_BUY,act=[],skip=[];
  KEYS(st).forEach(k=>{const s=st.seats[k];if(!s||s.k==='e')return;const stack=s.k==='b'?cap:Math.min(cap,Math.floor((O.players[s.u]||{}).bank||0));
    if(stack>=BB)act.push([k,stack]);else if(s.k==='h')skip.push(s.name)});
  if(act.length<2)return toast(act.length?'Butuh minimal 2 pemain dengan chip cukup. Nyalakan bot atau ajak teman':'Chip tidak cukup untuk big blind');
  if(skip.length)toast(esc(skip.join(', '))+' tidak ikut: chip kurang dari big blind');
  const d=[];for(const s of SUITS)for(const r of RANKS)d.push(r+SL[s]);shuffle(d);
  st.round=(st.round||0)+1;st.order=act.map(x=>x[0]).join(',');st.p={};act.forEach(([k,s])=>st.p[k]={s,b:0,tot:0,f:0,ai:0,a:0,h:d.pop()+','+d.pop(),st0:s});
  const o=order(st);st.btn=o.includes(st.btn)?nextFrom(st,st.btn,()=>true):o[0];
  const sb=o.length===2?st.btn:nextFrom(st,st.btn,()=>true),bb=nextFrom(st,sb,()=>true);
  pkBet(st,sb,pkSB(st));pkBet(st,bb,BB);st.sb=sb;st.bb=bb;st.cur=BB;st.minr=BB;
  st.board='';st.deck=d.join(',');st.street=0;st.phase='play';st.dealAt=t;st.res=null;st.show=null;st.wins=null;st.log={};
  st.turn=nextFrom(st,bb,x=>!st.p[x].f&&!st.p[x].ai);st.turnAt=t+PK_DEAL;st.deadline=st.turnAt+PK_TURN;
  if(!st.turn||canAct(st).length<1)pkStreetEnd(st,t);
  commit(st);botSay2('deal')}
function pkDeal(st,n){const d=st.deck.split(',');for(let i=0;i<n;i++)st.board=addC(st.board,d.pop());st.deck=d.join(',')}
function pkRoundDone(st){return canAct(st).every(k=>st.p[k].a&&st.p[k].b===st.cur)}
function pkAfter(st,k,t){
  if(live(st).length===1)return pkShowdown(st,t);
  if(pkRoundDone(st))return pkStreetEnd(st,t);
  st.turn=nextFrom(st,k,x=>!st.p[x].f&&!st.p[x].ai);st.turnAt=t+300;st.deadline=st.turnAt+PK_TURN}
function pkStreetEnd(st,t){
  // babak selesai: kumpulkan taruhan, buka kartu meja. Kalau ≤1 pemain masih bisa bertaruh, buka semua lalu showdown.
  order(st).forEach(k=>{st.p[k].b=0;st.p[k].a=0});st.cur=0;st.minr=pkBB(st);
  if(live(st).length<=1)return pkShowdown(st,t);
  if(st.street>=3)return pkShowdown(st,t);// taruhan river selesai → buka kartu
  while(st.street<3){st.street++;pkDeal(st,st.street===1?3:1);if(canAct(st).length>1)break}
  if(canAct(st).length<=1){while(st.street<3){st.street++;pkDeal(st,1)}return pkShowdown(st,t)}
  st.turn=nextFrom(st,st.btn,x=>!st.p[x].f&&!st.p[x].ai);st.turnAt=t+700;st.deadline=st.turnAt+PK_TURN}
function pkShowdown(st,t){
  const L2=live(st),o=order(st),board=decL(st.board);st.show={};st.wins={};const won={};o.forEach(k=>won[k]=0);
  if(L2.length===1){won[L2[0]]=pkPot(st);st.wins[L2[0]]='semua lawan fold'}
  else{const best={};L2.forEach(k=>{best[k]=best7([...decL(st.p[k].h),...board]);st.show[k]=NM[best[k].e[0]]});
    const lv=[...new Set(o.map(k=>st.p[k].tot).filter(x=>x>0))].sort((a,b)=>a-b);let prev=0;
    for(const v of lv){// side pot: setiap level kontribusi jadi pot sendiri
      const amt=o.reduce((a,k)=>a+Math.max(0,Math.min(st.p[k].tot,v)-prev),0),el=L2.filter(k=>st.p[k].tot>=v);prev=v;if(!amt)continue;
      if(!el.length){/* semua yang menyumbang level ini sudah fold: kembalikan ke penyumbang terbesar yang masih hidup */const k=L2.sort((a,b)=>st.p[b].tot-st.p[a].tot)[0];won[k]+=amt;continue}
      let top=[];el.forEach(k=>{if(!top.length||cmpE(best[k].e,best[top[0]].e)>0)top=[k];else if(cmpE(best[k].e,best[top[0]].e)===0)top.push(k)});
      const share=Math.floor(amt/top.length);top.forEach((k,i)=>won[k]+=share+(i===0?amt-share*top.length:0));top.forEach(k=>st.wins[k]=st.show[k])}}
  st.res={};o.forEach(k=>{const net=won[k]-st.p[k].tot;st.res[k]={net,win:won[k]>0?1:0,won:won[k]}});
  st.phase='done';st.doneAt=t;st.turn=null;O.react=true}
function pkDo(st,k,mv,v,t){
  const p=st.p[k],toCall=st.cur-p.b;st.log=st.log||{};
  if(mv==='fold'){p.f=1;st.log[k]='Fold'}
  else if(mv==='check'){if(toCall>0)return false;p.a=1;st.log[k]='Check'}
  else if(mv==='call'){if(toCall<=0)return pkDo(st,k,'check',0,t);pkBet(st,k,toCall);p.a=1;st.log[k]=p.ai?'All-in':'Call '+fmt(p.b)}
  else if(mv==='raise'||mv==='allin'){
    let to=mv==='allin'?p.b+p.s:Math.floor(+v);const max=p.b+p.s;if(!(to>st.cur))return mv==='allin'?pkDo(st,k,'call',0,t):false;
    if(to>max)to=max;const inc=to-st.cur;if(inc<st.minr&&to<max)return false;// raise kurang dari minimal (kecuali all-in)
    pkBet(st,k,to-p.b);if(inc>=st.minr){st.minr=inc;order(st).forEach(x=>{if(x!==k)st.p[x].a=0})}
    st.cur=to;p.a=1;st.log[k]=p.ai?'All-in '+fmt(to):(st.street===0&&st.cur===to&&inc>=st.minr?'Raise ke ':'Raise ke ')+fmt(to)}
  else return false;
  lxSet(st,k,p.ai?'allin':mv==='raise'?'raise':mv);pkAfter(st,k,t);return true}
function pkStrength(st,k){const h=decL(st.p[k].h),b=decL(st.board);
  if(!b.length){const[r1,r2]=h.map(rv).sort((a,b)=>b-a),suited=h[0].s===h[1].s;
    if(r1===r2)return Math.min(1,.5+r1/28);return Math.min(.95,(r1+r2)/30+(suited?.06:0)+(r1-r2<=2?.05:0)-.1)}
  const e=best7([...h,...b]).e;return[.15,.38,.58,.7,.78,.83,.9,.97,1][e[0]]+Math.min(.05,(e[1]||0)/300)}
function pkBot(st,t,human){if(!pkBot0(st,t,human)){const p=st.p[st.turn];pkDo(st,st.turn,st.cur-p.b>0?'call':'check',0,t)}}
function pkBot0(st,t,human){const k=st.turn,p=st.p[k],toCall=st.cur-p.b,pot=pkPot(st),BB=pkBB(st);
  if(human)return pkDo(st,k,toCall>0?'fold':'check',0,t);
  const s=pkStrength(st,k),odds=toCall/(pot+toCall||1),r=Math.random();
  const raiseTo=Math.floor(st.street===0?Math.max(st.cur*2.5,BB*3):st.cur+Math.max(st.minr,pot*(.5+r*.3)));
  if(s>.78&&r<.75)return pkDo(st,k,raiseTo>=p.b+p.s?'allin':'raise',raiseTo,t);
  if(toCall<=0){if(s>.55&&r<.35||r<.07)return pkDo(st,k,'raise',Math.max(st.cur+st.minr,raiseTo),t);return pkDo(st,k,'check',0,t)}
  if(s>odds+.18||(s>.45&&toCall<=BB*2)||r<.05)return pkDo(st,k,'call',0,t);
  return pkDo(st,k,'fold',0,t)}
function pkAct(st,u,a,t){const k=seatOf(st,u);if(!k||st.phase!=='play'||st.turn!==k||a.r!==st.round||t<st.turnAt-50)return;
  if(['fold','check','call','raise','allin'].includes(a.t))pkDo(st,k,a.t,a.v,t)}
function pkTick(st,t){if(st.phase!=='play'||!st.turn)return false;const s=st.seats[st.turn];
  if(!s||s.k==='b'||s.away){if(t>=st.turnAt+botWait(st)){pkBot(st,t,s&&s.k==='h');return true}return false}
  if(t>=st.deadline){pkBot(st,t,true);return true}return false}
// -- tampilan --
function renderOPK(){
  if(!O.st||!O.code)return;// sudah keluar meja: timer/tombol yang telat tidak boleh error
  const st=O.st,me=myKey(),ph=st.phase,t=now(),o=order(st),inR=(ph==='play'||ph==='done')&&st.p;
  if(L.pkRound!==st.round){L.pkRound=st.round;L.pkSeen=0;$('pkAmt').value=''}
  const board=inR?decL(st.board):[];
  if(board.length===5&&L.pkRiver!==st.round&&FLIPT[O.code+st.round+'b4']===undefined){L.pkRiver=st.round;Snd.heart();setTimeout(Snd.heart,700)}
  $('pkBoard').innerHTML=board.map((c,i)=>flipHTML(cpCard(c,'sm'),O.code+st.round+'b'+i,i===4)).join('')+'<div class="slot"></div>'.repeat(5-board.length);L.pkSeen=board.length;
  $('pkPot').textContent=inR?'Pot '+fmt(pkPot(st)):'';
  $('pkSeats').innerHTML=KEYS(st).map(k=>{const s=st.seats[k];if(!s)return'';if(s.k==='e')return'<div class="oseat empty"><small>Kursi kosong</small></div>';
    const p=inR&&st.p[k],isMe=k===me,turn=ph==='play'&&st.turn===k,r=st.res&&st.res[k];
    const showC=p&&(isMe||(ph==='done'&&st.show&&st.show[k]));
    const cards=p?(showC?decL(p.h).map((c,j)=>isMe?cpCard(c,'sm'):flipHTML(cpCard(c,'sm'),O.code+st.round+k+'h'+j)).join(''):p.f?'':'<div class="card sm back"></div><div class="card sm back"></div>'):'';
    const tags=[st.btn===k&&inR?'<span class="pkb">D</span>':'',p&&p.f?'<small>fold</small>':'',p&&p.ai&&!p.f?'<small style="color:var(--gold)">ALL-IN</small>':''].join(' ');
    const info=p?(ph==='done'&&r?`<small>Stok ${fmt(p.s+(r.won||0))}</small>`:`<small>Stok ${fmt(p.s)}${p.b?' · taruh '+fmt(p.b):''}</small>`):'<small>'+(ph==='idle'?'siap':'tidak ikut')+'</small>';
    const res=r&&ph==='done'?`<span class="tag ${r.net>0?'win':r.net<0?'lose':'push'}">${r.net>0?'+'+fmt(r.net):r.net<0?'−'+fmt(-r.net):'0'}</span>${st.show&&st.show[k]?'<small>'+esc(st.show[k])+'</small>':''}`:(st.log&&st.log[k]&&ph==='play'?`<small>${esc(st.log[k])}</small>`:'');
    return `<div data-sk="${k}" class="oseat${turn?' turn':''}${isMe?' me':''}${p&&p.f?' folded':''}"><div class="bn">${avHTML(st,k)}${esc(isMe?'Kamu':s.name)}${s.k==='b'?' <small>bot</small>':''} ${tags}</div><div class="pkc">${cards}</div>${info}${res}</div>`}).join('');
  if(inR){const key=st.round+':'+st.street;if(L.pkBk!==key){L.pkBk=key;L.pkB={}}
    o.forEach(k=>{const b=st.p[k].tot,prev=L.pkB[k];if(prev!==undefined&&b>prev)flyChips(document.querySelector(`#pkSeats [data-sk="${k}"]`),$('pkPot'),Math.min(6,2+Math.round(Math.log10(b-prev+1))));L.pkB[k]=b})}
  const p=inR&&me&&st.p[me],myTurn=ph==='play'&&p&&st.turn===me&&t>=st.turnAt-50,wait=!acked(L.pend);
  $('pkCtl').hidden=!myTurn;
  if(myTurn){const toCall=st.cur-p.b,max=p.b+p.s,minTo=Math.min(max,st.cur+st.minr),pot=pkPot(st);
    $('pkCall').textContent=toCall>0?(toCall>=p.s?'All-in '+fmt(p.s):'Call '+fmt(toCall)):'Check';
    const canRaise=max>st.cur;$('pkRaiseBox').hidden=!canRaise;$('pkRaise').hidden=!canRaise;
    const am=$('pkAmt');am.min=minTo;am.max=max;am.step=1;if(!(+am.value>=minTo&&+am.value<=max))am.value=minTo;
    $('pkRange').min=minTo;$('pkRange').max=max;$('pkRange').value=am.value;
    $('pkRaise').textContent=(+am.value>=max?'All-in ':'Raise ')+fmt(+am.value);
    $('pkHalf').dataset.v=Math.min(max,Math.max(minTo,st.cur+Math.floor(pot/2)));$('pkFull').dataset.v=Math.min(max,Math.max(minTo,st.cur+pot));$('pkAll').dataset.v=max;$('pkMin').dataset.v=minTo;
    ['pkFold','pkCall','pkRaise','pkMin','pkHalf','pkFull','pkAll'].forEach(i=>$(i).disabled=wait)}
  hostCfgUI('pk',st,6);
  const cur=st.turn&&st.seats[st.turn];
  if(ph==='idle')oMsg('pkMsg',O.isHost?'Kamu host. Atur big blind & meja, lalu Mulai ronde.':`Menunggu ${hostName()} memulai ronde…`);
  else if(ph==='play'){if(t<(st.dealAt||0)+PK_DEAL)oMsg('pkMsg','Membagikan kartu…');else if(myTurn)oMsg('pkMsg',['Preflop','Flop','Turn','River'][st.street]+': giliranmu');
    else oMsg('pkMsg',p?`${['Preflop','Flop','Turn','River'][st.street]} · giliran ${cur?cur.name:'…'}`:'Kamu menonton ronde ini.')}
  else if(ph==='done'){const r=me&&st.res&&st.res[me],w=Object.keys(st.wins||{}).map(k=>(k===me?'Kamu':st.seats[k].name)+' ('+st.wins[k]+')');
    oMsg('pkMsg',r&&r.net>0?`Menang +${fmt(r.net)}! ${st.show&&st.show[me]?st.show[me]:''}`:r&&r.net<0?`Selamat, kamu kalah ${fmt(-r.net)}! Pemenang: ${w.join(', ')}`:`Pemenang: ${w.join(', ')}`,!!(r&&r.net))}
  if(ph==='play'&&st.turnAt>t&&!O.pkT)O.pkT=setTimeout(()=>{O.pkT=0;renderRoom()},st.turnAt-t+60)}
const pkSend=(m,v)=>{if($('pkCtl').hidden)return;L.pend=send(m,v);renderOPK()};
$('pkFold').onclick=()=>pkSend('fold');
$('pkCall').onclick=()=>{const st=O.st,p=st.p[myKey()];pkSend(st.cur-p.b>0?'call':'check')};
$('pkRaise').onclick=()=>{const v=Math.floor(+$('pkAmt').value),p=O.st.p[myKey()];pkSend(v>=p.b+p.s?'allin':'raise',v)};
['pkMin','pkHalf','pkFull','pkAll'].forEach(id=>$(id).onclick=()=>{$('pkAmt').value=$(id).dataset.v;renderOPK()});
$('pkRange').oninput=()=>{$('pkAmt').value=$('pkRange').value;$('pkRaise').textContent=(+$('pkRange').value>=+$('pkRange').max?'All-in ':'Raise ')+fmt(+$('pkRange').value)};
$('pkAmt').onchange=()=>renderOPK();

// ===== pengaturan meja (host) untuk Capsa Banting & Poker =====
function hostCfgUI(px,st,maxN){const ph=st.phase,canCfg=O.isHost&&(ph==='idle'||ph==='done'),nK=KEYS(st).length,hum=KEYS(st).filter(k=>st.seats[k]&&st.seats[k].k==='h').length;
  $(px+'Cfg').hidden=$(px+'Host').hidden=!canCfg;$(px+'Nv').textContent=nK;$(px+'Bots').textContent='Isi bot: '+(botsOn(st)?'nyala':'mati');
  $(px+'N').querySelector('[data-d="-1"]').disabled=nK<=Math.max(2,hum);$(px+'N').querySelector('[data-d="1"]').disabled=nK>=maxN;
  $(px+'Stakes').innerHTML=STAKES.map(c=>{const lock=S.level<c.l;return `<button class="chip${lock?' locked':''}${c.v===st.stake?' sel':''}" style="background:${CHIPS.find(x=>x.v>=c.v)?.c||'#c0263a'}" data-xs="${c.v}" ${lock?'disabled':''}>${c.v>=1000?c.v/1000+'K':c.v}</button>`}).join('');
  $(px+'Stake').textContent=fmt(st.stake||10);$(px+'Start').textContent=ph==='done'?'Ronde berikutnya':'Mulai ronde';
  $(px+'Info').textContent=`Meja ${nK} kursi · bot ${botsOn(st)?'nyala':'mati'} · `+(px==='pk'?`blind ${fmt(pkSB(st))}/${fmt(pkBB(st))}, stok maks ${fmt(pkBB(st)*PK_BUY)}`:`taruhan ${fmt(st.stake||10)}/kartu`)}
[['cb',cbStart],['pk',pkStart]].forEach(([px,start])=>{
  $(px+'N').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b||!O.st||b.disabled)return;bjSetCfg(((O.st.cfg&&O.st.cfg.n)||4)+(+b.dataset.d),botsOn(O.st))});
  $(px+'Bots').onclick=()=>{if(O.st)bjSetCfg((O.st.cfg&&O.st.cfg.n)||4,!botsOn(O.st))};
  $(px+'Stakes').addEventListener('click',e=>{const b=e.target.closest('[data-xs]');if(!b||b.disabled||!O.isHost||!O.st)return;const st=clone(O.st);if(!(st.phase==='idle'||st.phase==='done'))return;st.stake=+b.dataset.xs;commit(st);sfx.chip()});
  $(px+'Start').onclick=start});

// -- hasil ronde → chip di perangkat sendiri (localStorage) --
// tiap ronde hanya boleh dihitung sekali, walau pindah meja lalu balik
function once(key){const a=Array.isArray(S.dk)?S.dk:[];if(S.onKey===key||a.includes(key))return false;S.onKey=key;S.dk=[...a,key].slice(-30);if(S.pend)delete S.pend[key];return true}
// Ronde yang sedang kuikuti dicatat di akun (S.pend). Kalau aku keluar sebelum selesai, settleAll menagih hasilnya nanti.
function markPend(){const st=O.st,me=myKey();if(!ACC||ACC.ro||!st||!me||!O.code||!(st.round>0))return;const ph=st.phase;
  if(ph==='idle'||isRes(st))return;if(st.game==='bj'?!((st.bets&&st.bets[me])||(ph!=='bet'&&st.bk===me)):st.game!=='cp'&&!order(st).includes(me))return;
  const key=O.code+':'+st.round;S.pend=S.pend||{};if(S.pend[key]||S.onKey===key||(S.dk||[]).includes(key))return;
  S.pend[key]={c:O.code,r:st.round,id:myId,t:now(),g:st.game};const ks=Object.keys(S.pend);if(ks.length>5)delete S.pend[ks.sort((a,b)=>S.pend[a].t-S.pend[b].t)[0]];save()}
let settling=false;
async function settleAll(){if(settling||!ACC||ACC.ro||W.c==null||!S.pend||!Object.keys(S.pend).length)return;settling=true;const uid=ACC.uid;
  try{const net=await getNet();for(const [key,p] of Object.entries(S.pend)){
    const here=O.code===p.c;if(here&&(!O.st||!(O.st.round>p.r)))continue;
    let st=here?O.st:null;if(!here){try{const m=await net.get('rooms/'+p.c+'/meta');st=m&&m.expires>net.now()?await net.get('rooms/'+p.c+'/state'):null}catch(e){continue}}
    if(!ACC||ACC.uid!==uid||ACC.ro)return;if(!S.pend||!S.pend[key])continue;
    const d=st&&st.due&&st.due[p.id];
    if(!d||d.r!==p.r){if(!st||st.round>p.r||isRes(st)){delete S.pend[key];save()}continue}// belum selesai: cek lagi nanti
    if(!once(key))continue;let n=Math.round(+d.n)||0;if(n<0)n=-Math.min(-n,S.on);S.on+=n;S.peak=Math.max(S.peak,S.on);gRes(n);oRes(p.g,n>0?1:0,n);
    histLog(p.g,n,'Keluar sebelum ronde selesai',{c:p.c,r:p.r});save();render();
    if(n)toast(`Hasil ronde yang kamu tinggalkan di <b>${esc(p.c)}</b>: <b>${n>0?'+':''}${fmt(n)}</b> chip`)}}
  finally{settling=false}}
setInterval(settleAll,7000);
function applyResult(){markPend();
  const st=O.st,me=myKey();if(!st||!me||!st.res||!st.res[me])return;
  const key=O.code+':'+st.round;
  if((st.game==='cb'||st.game==='pk')&&st.phase==='done'){if(!once(key))return;const r=st.res[me],g=st.game;
    let net=r.net;if(net<0)net=-Math.min(-net,S.on);S.on+=net;S[g+'Played']=(S[g+'Played']||0)+1;gRes(net);oRes(g,net>0?1:0,net);if(net>0){S[g+'Wins']=(S[g+'Wins']||0)+1;unlock('first')}
    qEv('online');S.peak=Math.max(S.peak,S.on);if(S.peak>=10000)unlock('k10');if(S.peak>=100000)unlock('k100');
    addXP(12+(net>0?25:0));save();render();roundFx(g+'Msg',net,st.stake||10,g);return}
  if(st.game==='rm'&&st.phase==='done'){if(!once(key))return;const r=st.res[me];
    let net=r.net;if(net<0)net=-Math.min(-net,S.on);S.on+=net;S.rmPlayed=(S.rmPlayed||0)+1;gRes(r.win?1:net<0?-1:0);oRes('rm',r.win?1:0,r.win?1:net<0?-1:0);if(r.win){S.rmWins=(S.rmWins||0)+1;unlock('first')}
    qEv('online');S.peak=Math.max(S.peak,S.on);if(S.peak>=10000)unlock('k10');if(S.peak>=100000)unlock('k100');
    addXP(12+(r.win?25:0));save();render();roundFx('rmMsg',net,st.stake||10,'rm');return}
  if(st.game==='re'&&st.phase==='done'){if(!once(key))return;const r=st.res[me];
    let net=r.net;if(net<0)net=-Math.min(-net,S.on);S.on+=net;S.rePlayed=(S.rePlayed||0)+1;gRes(r.win?1:net<0?-1:0);oRes('re',r.win?1:0,r.win?1:net<0?-1:0);if(r.win){S.reWins=(S.reWins||0)+1;unlock('first')}
    qEv('online');S.peak=Math.max(S.peak,S.on);if(S.peak>=10000)unlock('k10');if(S.peak>=100000)unlock('k100');
    addXP(10+(r.win?20:0));save();render();
    roundFx('reMsg',net,st.stake||10,'re');return}
  if(st.game==='cp'&&st.phase==='show'){if(!once(key))return;const r=st.res[me],pts=r.p;
    let chips=pts*(st.stake||10);if(chips<0)chips=-Math.min(-chips,S.on);S.on+=chips;O.lastChips=chips;
    S.cpPlayed++;gRes(pts);oRes('cp',pts>0?1:0,pts);if(pts>0){S.cpWins++;unlock('cwin')}qEv('cpplay');qEv('online');if(pts>0)qEv('cpwin');if(r.sw)unlock('sweep');if(r.sw===3)unlock('grand');
    S.peak=Math.max(S.peak,S.on);if(S.peak>=10000)unlock('k10');if(S.peak>=100000)unlock('k100');
    addXP(15+Math.max(0,pts)*4);save();render();
    roundFx('oMsg',chips,st.stake||10,'cp',(pts>0?'+':'')+pts+' poin');renderOCP()}
  if(st.game==='bj'&&st.phase==='done'){if(!once(key))return;const r=st.res[me];
    if(r.bandar){let net=r.net;if(net<0)net=-Math.min(-net,S.on);S.on+=net;gRes(net);oRes('bj',net>0?1:0,net);qEv('online');S.peak=Math.max(S.peak,S.on);addXP(10+(net>0?15:0));save();render();roundFx('obMsg',net,50,'bj','Jadi bandar');return}
    let net=r.net;if(net<0)net=-Math.min(-net,S.on);S.on+=net;
    S.hands+=r.w+r.l+r.p;qEv('bjhand',r.w+r.l+r.p);qEv('bjwin',r.w);qEv('online');if(r.bj)qEv('bjbj');if(r.dw)qEv('dblwin');S.wins+=r.w;S.losses+=r.l;S.pushes+=r.p;gRes(net);oRes('bj',r.w,net);if(r.bj){S.bjs++;unlock('bj')}
    if(r.w){unlock('first');if(r.dw)unlock('dbl');if(r.sw)unlock('spl');if(r.five)unlock('five')}
    S.peak=Math.max(S.peak,S.on);if(S.peak>=10000)unlock('k10');if(S.peak>=100000)unlock('k100');if(S.hands>=100)unlock('h100');
    addXP(10+r.w*15+r.bj*25+Math.round(Math.sqrt(r.tb||0)));save();render();
    roundFx('obMsg',net,r.tb||10,'bj')}}
// efek akhir ronde online: chip terbang ke/dari saldo, BIG WIN, catat riwayat
// Riwayat ronde online di database (hist/<uid>/<id>): hanya bisa ditambah, tidak bisa diubah/dihapus pemain. Admin bisa baca.
// v:true = "terverifikasi": database mencocokkan entri dengan hasil di meja (rooms/<kode>/state/res). Kalau tidak cocok, dicatat tanpa v.
async function histLog(g,net,desc,at){if(!ACC||ACC.ro)return;const uid=ACC.uid,st=O.st,k=myKey();
  const e={g:String(g).slice(0,3),n:Math.round(net)||0,c:Math.floor(S.on||0)};
  if(at){e.r=at.c;e.rd=at.r}else{if(O.code)e.r=O.code;if(st&&typeof st.round==='number')e.rd=st.round}if(desc)e.d=String(desc).slice(0,80);
  try{const n=await getNet(),put=(id,x)=>{const t=n.now();return n.update('',{['hist/'+uid+'/'+id]:{...x,t},['histrl/'+uid]:{t,id}})};
    if(!at&&k&&e.r&&e.rd){try{return await put(e.r+'-'+e.rd+'-'+k,{...e,k,v:true})}catch(x){}}
    await put('x'+Date.now().toString(36)+rid(6),e)}catch(x){console.warn('hist',x)}}
function roundFx(id,net,unit,g,desc){histLog(g,net,desc);logHist({bj:'Blackjack online',cp:'Capsa susun online',re:'Reme',rm:'Remi',cb:'Capsa banting',pk:'Poker'}[g]||g,net,desc||'');save();
  if(net>0){sfx.win();floatAt(id,'+'+fmt(net));flyChips($(id),$('bank'),8);if(isBig(net,unit))setTimeout(()=>bigWin(net),500)}
  else if(net<0){loseParty();flyChips($('bank'),$(id),5)}}
function floatAt(id,t){const f=document.createElement('div');f.className='float';f.textContent=t;const r=$(id).getBoundingClientRect();f.style.left=(r.left+r.width/2-40)+'px';f.style.top=(r.top-10)+'px';document.body.appendChild(f);setTimeout(()=>f.remove(),1300)}


// ===== ATURAN MAIN (panel "?") =====
const RULES={
 bj:['Blackjack',`<p>Dekati 21 tanpa lewat. Kartu J/Q/K = 10, A = 1 atau 11.</p><ul><li><b>Ambil</b> tambah kartu, <b>Berhenti</b> selesai.</li><li><b>Gandakan</b>: taruhan ×2, dapat tepat 1 kartu lagi.</li><li><b>Pisah</b>: dua kartu bernilai sama jadi dua tangan.</li><li>Dealer wajib ambil sampai 17. Blackjack (A + 10) bayar 3:2.</li><li>Menang 3× berturut-turut = bonus streak.</li></ul><p class="kbd">Shortcut: H ambil · S berhenti · D gandakan · P pisah · Spasi bagikan · R ulang · A all-in</p>`],
 cp:['Capsa susun',`<p>Susun 13 kartu jadi 3 baris: <b>belakang (5) ≥ tengah (5) ≥ depan (3)</b>. Kalau urutannya terbalik = <b>busuk</b>.</p><ul><li>Tiap baris dibandingkan dengan tiap lawan. Menang satu baris = +1 poin.</li><li>Bonus: trips di depan 3, full house di tengah 2, four of a kind 4 (belakang) / 8 (tengah), straight flush 5 / 10.</li><li>Menang ketiga baris atas lawan yang sama (sapu bersih) = poin ×2.</li><li>Chip = poin × nilai per poin.</li></ul>`],
 bjo:['Blackjack online',`<p>Aturan sama dengan blackjack biasa. Semua pemain melawan dealer yang sama, bergiliran sesuai urutan kursi.</p><ul><li>Pasang taruhan dalam 20 detik. Tidak pasang = tidak ikut ronde.</li><li>Giliranmu 30 detik. Waktu habis = Berhenti.</li><li>Host atur jumlah kursi 2–6 dan bot.</li></ul>`],
 re:['Reme',`<p>Tanpa bandar: semua pemain adu reme.</p><ul><li>Putar roda 0–36. Reme = jumlah digit, ambil angka belakang (28 → 2+8=10 → <b>0</b>).</li><li><b>0, 19, 28 = REME</b>, paling kuat. Lalu 9, 8 … 1.</li><li>Semua taruhan masuk pot. Reme tertinggi ambil pot; seri dibagi rata.</li><li>Tidak memutar dalam 20 detik = diputar otomatis.</li></ul>`],
 rm:['Remi',`<p>Tiap pemain pegang 7 kartu.</p><ul><li>Giliran: ambil 1 (dek atau kartu teratas buangan), lalu buang 1. Kartu yang baru diambil dari buangan tidak boleh langsung dibuang.</li><li><b>Seri</b>: 3+ kartu berurutan jenis sama (A-2-3 atau Q-K-A). <b>Kembar</b>: 3–4 angka sama.</li><li>Kartu bergaris emas sudah masuk susunan.</li><li>7 kartu tersusun semua → <b>Tutup!</b> Pemenang dapat taruhan dari tiap lawan.</li><li>Lewat 160 giliran tanpa ada yang tutup = seri.</li></ul>`],
 cb:['Capsa banting',`<p>Habiskan 13 kartu duluan.</p><ul><li>Urutan: 3 terkecil … K, A, <b>2 terbesar</b>. Jenis: ♦ < ♣ < ♥ < ♠.</li><li>Lempar satu / pair / triple / 5 kartu (straight < flush < full house < four of a kind < straight flush). Straight tanpa angka 2.</li><li>Lawan harus lempar jumlah sama yang lebih kuat, atau Pass. Semua pass → pelempar terakhir bebas buka.</li><li>Pemegang kartu terkecil jalan duluan, kartu itu wajib ikut.</li><li>Lawan bayar taruhan × sisa kartu (×2 kalau masih 13).</li></ul>`],
 pk:['Poker Texas Hold\'em',`<p>No-Limit: boleh bertaruh berapa pun sampai seluruh stok (all-in).</p><ul><li>2 kartu tangan + 5 kartu meja. 5 kartu terbaik menang.</li><li>Small blind = ½ big blind. Tombol dealer (D) berputar tiap ronde.</li><li>Fold, check, call, atau raise (minimal sebesar raise sebelumnya).</li><li>Stok tiap ronde = chip-mu, maksimal 100× big blind. Ada side pot kalau ada yang all-in.</li></ul>`]};
const RULE_FOOT='<p class="note" style="text-align:left">Chip virtual, tidak bisa dibeli atau diuangkan. Kartu disimpan tanpa enkripsi, jadi orang yang paham teknis bisa mengintip: main santai saja.</p>';
document.addEventListener('click',e=>{const b=e.target.closest('[data-rules]');if(!b)return;
  let g=b.dataset.rules;if(g==='room')g=O.st?({bj:'bjo',cp:'cp'}[O.st.game]||O.st.game):'bjo';if(g==='cps')g='cp';
  const r=RULES[g]||RULES.bj;$('rulesBody').innerHTML='<h3>'+r[0]+'</h3>'+r[1]+RULE_FOOT;PTITLE.rules='Aturan main';openPanel('rules')});

// ===== NAVBAR MENU =====
const PTITLE={admin:'Panel admin',bug:'Lapor bug',shop:'Toko',support:'Dukung Developer',pl:'Pemain',install:'Pasang ke layar utama',akun:'Akun',quest:'Quest harian',bonus:'Bonus harian',stat:'Statistik',ach:'Pencapaian',rank:'Papan peringkat',gift:'Kirim chip',friends:'Teman'};
// ===== PAPAN PERINGKAT (live) =====
// Berlangganan leaderboard/ hanya saat panel Peringkat terbuka. Firebase mengirim ulang
// data setiap ada perubahan, lalu kita urutkan di browser per kategori.
let rankKey='wins',rankData=null,rankOff=null;
const RLABEL={wins:'menang',best:'streak',chips:'chip',ww:'menang',bj:'menang',cp:'menang',re:'menang',rm:'menang',cb:'menang',pk:'menang'};
let rankG='bj';
function renderRank(){
  [...$('rankTab').children].forEach(b=>b.classList.toggle('on',b.dataset.r===rankKey));
  $('rankGame').hidden=rankKey!=='g';[...$('rankGame').children].forEach(b=>b.classList.toggle('on',b.dataset.g===rankG));
  const K=rankKey==='g'?rankG:rankKey;
  if(!rankData){$('rankNote').textContent='Memuat…';$('rankList').innerHTML='';return}
  const wk=weekId(),rows=Object.entries(rankData).filter(([u,r])=>r&&r.name&&(rankKey!=='ww'||r.wk===wk)).map(([u,r])=>({u,...r})).sort((x,y)=>(y[K]||0)-(x[K]||0)||(x.ts||0)-(y.ts||0));
  const myIdx=ACC?rows.findIndex(r=>r.u===ACC.uid):-1;
  $('rankNote').textContent=(rows.length?rows.length+' pemain berakun. ':'Belum ada pemain berakun. ')+(ACC?(myIdx>=0?`Kamu peringkat #${myIdx+1}.`:'Main dulu biar namamu muncul.'):'Login supaya namamu masuk papan.')+(rankKey==='ww'?` Musim ${wk} berakhir Senin 00:00 (${Math.ceil((7-((new Date().getDay()+6)%7))-new Date().getHours()/24)} hari lagi).`:' Update langsung.');
  $('rankList').innerHTML=rows.slice(0,20).map((r,i)=>`<li class="${ACC&&r.u===ACC.uid?'me':''}"><span class="no">${i+1}</span><span class="nm"><span class="av">${avInner(r.av,r.u)}</span>${esc(r.name)}</span><span class="vl">${fmt(r[K]||0)} <small style="color:var(--mute);font-weight:600">${RLABEL[K]}</small>${K==='best'&&r.cur>0?`<small style="display:block;color:var(--mute);font-weight:600">sekarang ${fmt(r.cur)}</small>`:''}</span></li>`).join('')
    +(myIdx>=20?`<li class="me"><span class="no">${myIdx+1}</span><span class="nm">${esc(rows[myIdx].name)}</span><span class="vl">${fmt(rows[myIdx][K]||0)}</span></li>`:'')}
async function rankOpen(){const net=await getNet();if(rankOff)return;rankOff=net.on('leaderboard',v=>{rankData=v||{};if(openP==='rank')renderRank()});renderRank()}
function rankClose(){if(rankOff){try{rankOff()}catch(e){}rankOff=null}}
$('rankTab').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(!b)return;rankKey=b.dataset.r;renderRank()});
$('rankGame').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;rankG=b.dataset.g;renderRank()});
let openP=null,lastFocus=null;
// ===== PANEL ADMIN (hanya baca) =====
// Akun di admins/<uid> bisa melihat daftar pemain, saldo, statistik, dan riwayat ronde. Tidak ada tombol ubah:
// aturan database tidak memberi admin hak tulis ke wallet/noc/users/hist.
let IS_ADM=false,admSel=null;
async function admCheck(){IS_ADM=false;if(ACC){try{IS_ADM=(await(await getNet()).get('admins/'+ACC.uid))===true}catch(e){}}$('admBtn').hidden=!IS_ADM}
const GNAME={bj:'Blackjack',cp:'Capsa susun',re:'Reme',rm:'Remi',cb:'Capsa banting',pk:'Poker'};
const tstr=t=>{const d=new Date(t);return d.toLocaleDateString('id-ID',{day:'2-digit',month:'short'})+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
async function admOpen(){if(!IS_ADM)return;const n=await getNet();$('admBody').innerHTML='<small>Memuat…</small>';
  try{const u=await n.get('unames')||{};const list=Object.entries(u).sort((a,b)=>a[0].localeCompare(b[0]));
    $('admList').innerHTML=list.map(([nm,uid])=>`<button type="button" class="btn ghost${admSel===uid?' gold':''}" data-adm="${esc(uid)}">${esc(nm)}</button>`).join('');
    $('admBody').innerHTML=admSel?'':'<small>Pilih pemain di atas.</small>';if(admSel)admShow(admSel)}
  catch(e){$('admBody').innerHTML='<small>Gagal memuat: '+esc(e.code||e.message)+'</small>'}}
async function admShow(uid){admSel=uid;document.querySelectorAll('#admList [data-adm]').forEach(b=>b.classList.toggle('gold',b.dataset.adm===uid));
  const n=await getNet();$('admBody').innerHTML='<small>Memuat…</small>';
  const g=p=>n.get(p).catch(e=>({__err:e.code||e.message}));
  const [usr,w,nc,h]=await Promise.all([g('users/'+uid),g('wallet/'+uid),g('noc/'+uid),n.last('hist/'+uid,100).catch(e=>({__err:e.code||e.message}))]);
  if(admSel!==uid)return;const sv=(usr&&usr.save)||{},num=x=>fmt(Number(x)||0);const row=(a,b)=>`<span>${a}</span><b>${esc(b)}</b>`;
  const rows=[['Nama',(usr&&usr.name)||'?'],['Daftar',usr&&usr.created?tstr(usr.created):'–'],['Terakhir online',usr&&usr.seen?tstr(usr.seen):'–'],
    ['Chip online (dompet)',w&&typeof w.c==='number'?fmt(w.c):'–'],['Naik chip 24 jam',w&&typeof w.inc==='number'?fmt(w.inc):'–'],['🔮 Nocta',nc&&typeof nc.n==='number'?fmt(nc.n):'–'],
    ['Level',num(sv.level)],['Tangan blackjack',num(sv.hands)],['Menang / Kalah',num(sv.wins)+' / '+num(sv.losses)],['Chip tertinggi',num(sv.oPeak||sv.peak)],
    ['Capsa main/menang',num(sv.cpPlayed)+' / '+num(sv.cpWins)],['Reme main/menang',num(sv.rePlayed)+' / '+num(sv.reWins)],['Poker menang',num(sv.pkWins)],['Pencapaian',Object.keys(sv.ach||{}).length]];
  const hs=h&&!h.__err?Object.values(h).sort((a,b)=>b.t-a.t):[];
  $('admBody').innerHTML=`<div class="rows">${rows.map(r=>row(r[0],r[1])).join('')}</div><h2 style="margin-top:14px">Riwayat ronde online (${hs.length} terakhir)</h2>`
    +(h&&h.__err?'<small>Gagal: '+esc(h.__err)+'</small>':'')
    +`<div class="hist admhist">${hs.map(x=>`<div><small>${tstr(x.t)}</small><span>${esc(GNAME[x.g]||x.g)}${x.r?` <small>meja ${esc(x.r)}${x.rd!=null?' · ronde '+x.rd:''}</small>`:''}${x.d?` <small>${esc(x.d)}</small>`:''}<small>${x.v===true?'✓ cocok dengan meja':'belum terverifikasi'} · saldo ${fmt(x.c)}</small></span><b class="${x.n>0?'up':x.n<0?'dn':''}">${x.n>0?'+':''}${fmt(x.n)}</b></div>`).join('')||'<small>Belum ada ronde tercatat (pencatatan mulai 18 Des 2026).</small>'}</div>`}
function openPanel(p){
  if(openP===p)return closePanel();
  openP=p;lastFocus=document.activeElement;$('sheetTitle').textContent=PTITLE[p];
  document.querySelectorAll('#sheet section').forEach(x=>x.hidden=x.dataset.p!==p);
  document.querySelectorAll('#menu button').forEach(b=>b.classList.toggle('on',b.dataset.p===p));
  $('sheet').hidden=$('sheetBg').hidden=false;render();renderAcc();renderFriends();$('giftBank').textContent=fmt(S.on);if(p==='rank')rankOpen();else rankClose();if(p==='bug')bugOpen();if(p==='admin')admOpen();if(p==='support')$('supState').textContent=frOK('sup')?'Kamu Supporter ❤️ Terima kasih! Bingkainya ada di Toko → Spesial.':'';setTimeout(()=>$('sheetClose').focus(),30)}
function closePanel(){openP=null;rankClose();$('sheet').hidden=$('sheetBg').hidden=true;document.querySelectorAll('#menu button').forEach(b=>b.classList.remove('on'));if(lastFocus&&lastFocus.focus)lastFocus.focus()}
$('menu').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(b)openPanel(b.dataset.p)});
$('sheetClose').onclick=closePanel;$('sheetBg').onclick=closePanel;
addEventListener('keydown',e=>{if(e.key==='Escape'&&openP)closePanel()},true);
$('quests').addEventListener('click',e=>{const b=e.target.closest('[data-q]');if(b&&!b.disabled)claimQ(b.dataset.q)});

// ===== TEMAN: tambah teman, status online, undang ke meja =====
// unames/<username>=uid · freq/<uid>/<dari>=permintaan · friends/<uid>/<teman>={name}
// status/<uid>={online, room} · invites/<uid>/<dari>={room}
const SOC={net:null,uid:null,offs:[],friends:{},reqs:{},stat:{},statOffs:{},hb:0};
const fOn=st=>st&&st.online&&now()-(st.ts||0)<180000;
function socStop(){SOC.offs.forEach(f=>{try{f&&f()}catch(e){}});Object.values(SOC.statOffs).forEach(f=>{try{f&&f()}catch(e){}});
  clearInterval(SOC.hb);if(SOC.net&&SOC.uid)SOC.net.update('status/'+SOC.uid,{online:false,ts:now()}).catch(()=>{});
  Object.assign(SOC,{net:null,uid:null,offs:[],friends:{},reqs:{},stat:{},statOffs:{}});renderFriends();$('invite').hidden=true}
function setStatus(){if(!SOC.net||!ACC)return;SOC.net.update('status/'+SOC.uid,{name:ACC.name,online:true,room:O.code||'',ts:now()}).catch(()=>{});SOC.net.onDisconnect('status/'+SOC.uid+'/online',false)}
async function socStart(net,uid){
  socStop();Object.assign(SOC,{net,uid});
  const k=ACC.name.toLowerCase();
  try{const cur=await net.get('unames/'+k);if(!cur)await net.set('unames/'+k,uid)}catch(e){console.warn('unames',e)}
  setStatus();SOC.hb=setInterval(setStatus,60000);
  SOC.offs.push(net.on('friends/'+uid,v=>{SOC.friends=v||{};
    for(const f of Object.keys(SOC.friends))if(!SOC.statOffs[f])SOC.statOffs[f]=net.on('status/'+f,st=>{SOC.stat[f]=st;renderFriends()});
    for(const f of Object.keys(SOC.statOffs))if(!SOC.friends[f]){SOC.statOffs[f]();delete SOC.statOffs[f];delete SOC.stat[f]}
    renderFriends()}));
  SOC.offs.push(net.on('freq/'+uid,v=>{const prev=Object.keys(SOC.reqs).length;SOC.reqs=v||{};
    if(Object.keys(SOC.reqs).length>prev)toast('Ada permintaan teman baru. Buka menu <b>Teman</b>');renderFriends()}));
  SOC.offs.push(net.on('invites/'+uid,v=>showInvite(v||{})))}
function renderFriends(){
  $('dotFriends').hidden=!Object.keys(SOC.reqs).length;
  if(!ACC){$('frNote').textContent='Login dulu untuk menambah teman.';$('frF').hidden=true;$('frReq').innerHTML=$('frList').innerHTML='';return}
  $('frF').hidden=false;
  const ent=Object.entries(SOC.friends),onl=ent.filter(([u])=>fOn(SOC.stat[u])).length;
  $('frNote').textContent=ent.length?`${ent.length} teman · ${onl} online.`:'Belum punya teman. Tambah pakai username mereka.';
  const reqs=Object.entries(SOC.reqs).filter(([u])=>!isBlk(u));$('frReq').innerHTML=reqs.length?'<p class="frh">Permintaan masuk</p>'+reqs.map(([u,r])=>`<div class="fr"><i class="on"></i><div><b>${esc(r.name||'?')}</b><small>ingin berteman</small></div><div class="act"><button class="btn gold" data-acc="${esc(u)}">Terima</button><button class="btn ghost" data-rej="${esc(u)}">Tolak</button></div></div>`).join(''):'';
  ent.sort((a,b)=>(fOn(SOC.stat[b[0]])-fOn(SOC.stat[a[0]]))||String(a[1].name).localeCompare(b[1].name));
  $('frList').innerHTML=(ent.length?'<p class="frh">Teman</p>':'')+ent.map(([u,f])=>{const st=SOC.stat[u],on=fOn(st),room=on&&st.room;
    const btn=on&&O.code&&room!==O.code?`<button class="btn gold" data-inv="${esc(u)}">Undang</button>`:room&&room!==O.code?`<button class="btn" data-go="${esc(room)}">Gabung</button>`:'';
    return `<div class="fr"><i class="${room?'room':on?'on':''}"></i><div><b>${esc(f.name)}</b><small>${room?'di meja '+esc(room):on?'online':'offline'}</small></div><div class="act">${btn}<button class="btn ghost iconbtn" data-del="${esc(u)}" aria-label="Hapus ${esc(f.name)}"><svg><use href="#i-x"/></svg></button></div></div>`}).join('')}
$('frF').addEventListener('submit',async e=>{e.preventDefault();const er=$('frErr');er.textContent='';
  const n=$('frIn').value.trim();if(!ACC||!SOC.net)return er.textContent='Login dulu.';
  if(!UNAME.test(n))return er.textContent='Username tidak valid.';
  if(n.toLowerCase()===ACC.name.toLowerCase())return er.textContent='Itu username kamu sendiri.';
  let fu=null;try{fu=await SOC.net.get('unames/'+n.toLowerCase())}catch(x){return er.textContent='Gagal mencari: '+x.message}
  if(!fu)return er.textContent='Username '+n+' tidak ditemukan.';
  if(SOC.friends[fu])return er.textContent='Sudah berteman.';
  if(SOC.reqs[fu]){acceptReq(fu);$('frIn').value='';return}
  try{await SOC.net.set('freq/'+fu+'/'+SOC.uid,{name:ACC.name,ts:now()});$('frIn').value='';toast('Permintaan teman terkirim ke <b>'+esc(n)+'</b>')}catch(x){er.textContent='Gagal: '+x.message}});
async function acceptReq(u){const r=SOC.reqs[u];if(!r)return;const net=SOC.net;
  try{await net.set('friends/'+SOC.uid+'/'+u,{name:r.name});await net.set('friends/'+u+'/'+SOC.uid,{name:ACC.name});await net.remove('freq/'+SOC.uid+'/'+u);toast('Sekarang berteman dengan <b>'+esc(r.name)+'</b>')}
  catch(x){toast('Gagal menerima: '+esc(x.message))}}
$('frReq').addEventListener('click',e=>{const a=e.target.closest('[data-acc]'),r=e.target.closest('[data-rej]');
  if(a)acceptReq(a.dataset.acc);if(r)SOC.net.remove('freq/'+SOC.uid+'/'+r.dataset.rej)});
$('frList').addEventListener('click',async e=>{const inv=e.target.closest('[data-inv]'),go=e.target.closest('[data-go]'),del=e.target.closest('[data-del]');
  if(inv&&O.code){await SOC.net.set('invites/'+inv.dataset.inv+'/'+SOC.uid,{from:ACC.name,room:O.code,ts:now()}).catch(x=>toast('Gagal: '+esc(x.message)));sendPush(inv.dataset.inv,O.code);toast('Undangan terkirim ke <b>'+esc(SOC.friends[inv.dataset.inv].name)+'</b>');inv.disabled=true}
  if(go){closePanel();goRoom(go.dataset.go)}
  if(del){const u=del.dataset.del,n=SOC.friends[u]&&SOC.friends[u].name;if(del.dataset.sure!=='1'){del.dataset.sure='1';del.textContent='Hapus?';setTimeout(()=>{del.dataset.sure='';del.innerHTML='<svg><use href="#i-x"/></svg>'},3000);return}
    await SOC.net.remove('friends/'+SOC.uid+'/'+u).catch(()=>{});SOC.net.remove('friends/'+u+'/'+SOC.uid).catch(()=>{});toast('<b>'+esc(n||'Teman')+'</b> dihapus dari daftar teman')}});
async function goRoom(code){if(O.code===code)return;if(O.code)await leaveRoom();setMode('on');try{history.replaceState(null,'',location.pathname+'#online')}catch(e){}joinRoom(code)}
let invCur=null;
function showInvite(v){const list=Object.entries(v).filter(([u,i])=>i&&i.room&&!isBlk(u)&&now()-(i.ts||0)<120000&&i.room!==O.code).sort((a,b)=>b[1].ts-a[1].ts);
  // undangan basi dibuang
  Object.entries(v).forEach(([u,i])=>{if(!i||now()-(i.ts||0)>=120000)SOC.net.remove('invites/'+SOC.uid+'/'+u)});
  if(!list.length){$('invite').hidden=true;invCur=null;return}
  const[u,i]=list[0];if(invCur&&invCur[0]===u&&invCur[1].ts===i.ts)return;invCur=[u,i];
  $('invText').textContent=`${i.from} mengajak kamu main di meja ${i.room}`;$('invite').hidden=false;sfx.win(false)}
$('invYes').onclick=()=>{if(!invCur)return;const[u,i]=invCur;SOC.net.remove('invites/'+SOC.uid+'/'+u);$('invite').hidden=true;invCur=null;goRoom(i.room)};
$('invNo').onclick=()=>{if(!invCur)return;SOC.net.remove('invites/'+SOC.uid+'/'+invCur[0]);$('invite').hidden=true;invCur=null};

// ===== AKUN (username + password lewat Firebase Authentication) =====
let authMode='in';
const UNAME=/^[A-Za-z0-9_]{3,16}$/;
function renderAcc(){$('pwBox').hidden=!ACC;if($('admBtn'))$('admBtn').hidden=!IS_ADM;
  $('authBox').hidden=!!ACC;$('lobbyMain').hidden=!ACC;if(ACC)$('accName').textContent=ACC.name;
  $('accNote').textContent=ACC?'Masuk sebagai '+ACC.name+'. Chip, level, dan pencapaian tersimpan di akun.':'Belum masuk. Chip hanya tersimpan di perangkat ini. Login wajib untuk main online.';
  $('accBtn').textContent=ACC?'Keluar akun':'Masuk / daftar akun';
  [...$('authTab').children].forEach(b=>b.classList.toggle('on',b.dataset.a===authMode));
  $('aPass2Row').hidden=authMode!=='up';$('aSubmit').textContent=authMode==='up'?'Buat akun':'Masuk';
  $('aPass').autocomplete=authMode==='up'?'new-password':'current-password'}
$('authTab').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;authMode=b.dataset.a;$('authErr').textContent='';renderAcc()});
const AUTHERR={'auth/email-already-in-use':'Username sudah dipakai orang lain.','auth/invalid-credential':'Username atau password salah.','auth/wrong-password':'Username atau password salah.','auth/user-not-found':'Username atau password salah.','auth/invalid-email':'Username tidak valid.','auth/weak-password':'Password minimal 6 karakter.','auth/too-many-requests':'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.','auth/network-request-failed':'Koneksi internet bermasalah.','net/down':'Server game tidak bisa dihubungi. Cek internet atau matikan adblock, lalu muat ulang.','auth/requires-recent-login':'Keluar lalu masuk lagi, baru ganti password.','auth/operation-not-allowed':'Login belum diaktifkan di Firebase.'};
$('authF').addEventListener('submit',async e=>{e.preventDefault();const u=$('aUser').value.trim(),p=$('aPass').value,er=$('authErr');er.textContent='';
  if(!UNAME.test(u))return er.textContent='Username 3–16 karakter: huruf, angka, atau _ (tanpa spasi).';
  if(p.length<6)return er.textContent='Password minimal 6 karakter.';
  if(authMode==='up'&&p!==$('aPass2').value)return er.textContent='Ulangi password tidak sama.';
  const net=await getNet();$('aSubmit').disabled=true;
  try{if(authMode==='up'){O.newAcct=true;await net.auth.signUp(u,p)}else await net.auth.signIn(u,p);$('aPass').value=$('aPass2').value=''}
  catch(x){O.newAcct=false;er.textContent=AUTHERR[x.code]||('Gagal: '+(x.code||x.message));
    if(/app-check|network/.test(x.code||'')&&window.__acCheck){const r=await window.__acCheck();er.textContent+=' [cek keamanan: '+String(r).slice(0,90)+']'}}
  finally{$('aSubmit').disabled=false}});
$('logoutBtn').onclick=$('accBtn').onclick=async()=>{
  if(!ACC){closePanel();setMode('on');try{history.replaceState(null,'',location.pathname+location.search+'#online')}catch(x){}setTimeout(()=>$('aUser').focus(),50);return}
  if(O.code)await leaveRoom();cloudFlush();(await getNet()).auth.signOut()};
// Saat status login berubah: muat progres akun dari database (atau pindahkan progres perangkat ke akun baru).
let sidOff=null;
function gate(h,t,b){$('gateH').textContent=h;$('gateT').textContent=t;$('gateB').textContent=b;$('gate').hidden=false;$('gateB').focus()}
$('gateB').onclick=()=>location.reload();
async function otherDevice(){ACC.ro=true;watchGifts(null,null);if(O.code)try{await leaveRoom()}catch(e){}socStop();
  gate('Akunmu dibuka di tempat lain','Satu akun hanya aktif di satu HP atau tab, supaya chip dan kosmetik tidak saling timpa.','Pakai di sini')}
// history lebih dari 30 hari dihapus sedikit-sedikit tiap login (database gratis cuma 1 GB)
async function histTrim(net,uid){try{const o=await net.before('hist/'+uid,'t',net.now()-30*864e5-60000,50);const ks=Object.keys(o||{});if(ks.length)await net.update('hist/'+uid,Object.fromEntries(ks.map(k=>[k,null])))}catch(e){}}
async function onAuth(u){
  const prev=ACC&&ACC.uid;
  if(!u){if(sidOff){sidOff();sidOff=null}watchGifts(null,null);socStop();W.c=null;N.n=null;N.add=0;IS_ADM=false;admSel=null;if(prev){ACC=null;S=Object.assign({},def);try{const r=localStorage.getItem('bj-malam');if(r)S=Object.assign({},def,JSON.parse(r))}catch(e){};fixS();toast('Kamu keluar dari akun.');render()}ACC=null;renderAcc();return}
  if(prev===u.uid){if(u.name&&ACC.name!==u.name&&!ACC.fixed){ACC.name=u.name;renderAcc()}return}
  const net=await getNet();ACC={uid:u.uid,name:u.name,net};renderAcc();
  let doc=null,readFail=false;try{doc=await net.get('users/'+u.uid)}catch(e){console.warn(e);readFail=true}
  if(readFail){ACC.ro=true;renderAcc();gate('Datamu gagal dimuat','Koneksi ke server bermasalah. Chip dan progresmu aman, tidak ada yang diubah.','Coba lagi');return}
  // Satu akun aktif di satu tempat: tulis id sesi ini, lalu baca ulang data terbaru. Tab/HP lama melihat id berubah dan berhenti menyimpan.
  if(doc&&doc.save){try{await net.set('users/'+u.uid+'/save/sid',SID);doc=await net.get('users/'+u.uid)||doc}catch(e){console.warn('sid',e)}}
  if(!ACC||ACC.uid!==u.uid)return;
  if(doc&&doc.name){ACC.name=doc.name;ACC.fixed=1}
  {const u=ACC.uid;getNet().then(n=>n.get('supporters/'+u)).then(v=>{SUP[u]=v===true;if(ACC&&ACC.uid===u)render()}).catch(()=>{})}
  if(doc&&doc.save){S=Object.assign({},def,doc.save,{ach:doc.save.ach||{}});fixS();if(!O.newAcct)toast('Halo <b>'+esc(ACC.name)+'</b>! Progres akunmu dimuat.')}
  else{toast(O.newAcct?'Akun <b>'+esc(ACC.name)+'</b> dibuat. Progres di perangkat ini dipindah ke akunmu.':'Halo <b>'+esc(ACC.name)+'</b>!')}
  await walletLoad();if(!ACC||ACC.uid!==u.uid||ACC.ro)return;await nocLoad();admCheck();
  O.newAcct=false;try{net.cleanup()}catch(e){}
  try{await net.update('users/'+u.uid,{name:ACC.name,seen:net.now(),...(doc&&doc.created?{}:{created:net.now()})})}catch(e){}
  save();render();renderAcc();if(openP==='rank')renderRank();watchGifts(net,u.uid);socStart(net,u.uid);pushUI();settleAll();histTrim(net,u.uid);
  if(sidOff)sidOff();sidOff=net.on('users/'+u.uid+'/save/sid',v=>{if(v&&v!==SID&&ACC&&ACC.uid===u.uid&&!ACC.ro)otherDevice()});
  if(mode==='on'&&!O.code){O.auto=false;onEnter()}
  autoRejoin()}
// Buka lagi web (dari halaman awal / ikon home screen) dalam 10 menit: langsung balik ke meja terakhir
async function autoRejoin(){const l=getLast();if(!ACC||O.code||O.auto||!l||Date.now()-l.ts>10*60e3)return;
  if(new URLSearchParams(location.search).get('room'))return;
  try{const net=await getNet(),meta=await net.get('rooms/'+l.code+'/meta');if(!meta||meta.expires<net.now()){setLast(null);return}
    toast('Balik ke meja <b>'+esc(l.code)+'</b>');goRoom(l.code)}catch(e){}}
$('pwF').addEventListener('submit',async e=>{e.preventDefault();const o=$('pwOld').value,n=$('pwNew').value,m=$('pwMsg');m.textContent='';
  if(n.length<6)return m.textContent='Password baru minimal 6 karakter.';if(n!==$('pwNew2').value)return m.textContent='Ulangi password baru tidak sama.';
  $('pwGo').disabled=true;try{await(await getNet()).auth.changePw(o,n);$('pwF').reset();m.textContent='Password sudah diganti.'}
  catch(x){m.textContent=x.code==='auth/invalid-credential'||x.code==='auth/wrong-password'?'Password lama salah.':AUTHERR[x.code]||('Gagal: '+(x.code||x.message))}
  finally{$('pwGo').disabled=false}});
renderAcc();
getNet().then(net=>net.auth.onChange(onAuth));
// ===== CHAT LIPAT =====
// Tertutup: satu baris (pesan terakhir + jumlah pesan baru). MutationObserver memantau log,
// jadi kode chat lama tidak perlu diubah.
document.querySelectorAll('[data-chat]').forEach(box=>{
  const head=box.querySelector('.chathead'),body=box.querySelector('.chatbody'),log=box.querySelector('.log'),prev=box.querySelector('.chatprev'),badge=box.querySelector('.unread');let unread=0;
  const set=open=>{body.hidden=!open;head.setAttribute('aria-expanded',String(open));box.classList.toggle('open',open);if(open){unread=0;badge.hidden=true;log.scrollTop=log.scrollHeight}try{localStorage.setItem('bj-chat',open?'1':'0')}catch(e){}};
  let o=false;try{o=localStorage.getItem('bj-chat')==='1'}catch(e){}set(o);
  head.onclick=()=>{set(body.hidden);if(!body.hidden)setTimeout(()=>box.querySelector('input').focus(),30)};
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;prev.textContent=n.textContent;
    const mine=/^Kamu:/.test(n.textContent);if(body.hidden&&!mine&&!n.classList.contains('sys')){unread++;badge.textContent=unread>9?'9+':unread;badge.hidden=false}}}).observe(log,{childList:true})});
// ===== LAYAR PENUH + LANDSCAPE =====
// Android Chrome: fullscreen lalu kunci orientasi landscape. iPhone tidak mengizinkan web
// mengunci rotasi, jadi cukup miringkan HP (tata letak landscape diatur lewat CSS).
$('fsBtn').onclick=async()=>{const d=document,el=d.documentElement;
  try{if(!d.fullscreenElement&&!d.webkitFullscreenElement){const rq=el.requestFullscreen||el.webkitRequestFullscreen;if(!rq)throw 0;await rq.call(el,{navigationUI:'hide'});
      try{await screen.orientation.lock('landscape')}catch(e){toast('Miringkan HP untuk mode landscape')}}
    else{try{screen.orientation.unlock()}catch(e){}await (d.exitFullscreen||d.webkitExitFullscreen).call(d)}}
  catch(e){toast('Browser ini tidak mendukung layar penuh. Miringkan HP untuk mode landscape')}};
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))window.__fx={bigWin,flyChips,S:()=>S,render:()=>render()};// hanya untuk tes lokal
// Upload foto: potong tengah jadi persegi, kecilkan ke 96x96, simpan sebagai webp/jpeg (~5 KB)
$('picIn').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f||!ACC)return;
  if(!/^image\//.test(f.type))return toast('Pilih file gambar ya');if(f.size>15e6)return toast('Gambar terlalu besar (maks 15 MB)');
  try{const url=URL.createObjectURL(f),img=new Image();await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url});
    const S0=96,c=document.createElement('canvas');c.width=c.height=S0;const m=Math.min(img.naturalWidth,img.naturalHeight);
    c.getContext('2d').drawImage(img,(img.naturalWidth-m)/2,(img.naturalHeight-m)/2,m,m,0,0,S0,S0);URL.revokeObjectURL(url);
    let d=c.toDataURL('image/webp',.8);if(!d.startsWith('data:image/webp'))d=c.toDataURL('image/jpeg',.82);if(!okPic(d))d=c.toDataURL('image/jpeg',.6);
    if(!okPic(d))return toast('Foto gagal diproses, coba gambar lain');
    await ACC.net.set('avatars/'+ACC.uid,d);PIC[ACC.uid]=d;S.av='pic';sfx.chip();save();render();if(O.code)renderRoom();toast('Foto avatar dipasang')}
  catch(x){toast('Gagal upload foto: '+esc(x&&x.message||'coba lagi'))}});
$('picDel').onclick=async()=>{if(!ACC)return;try{await ACC.net.remove('avatars/'+ACC.uid)}catch(e){}PIC[ACC.uid]=null;if(S.av==='pic')S.av='🙂';save();render();if(O.code)renderRoom();toast('Foto avatar dihapus')};
// ---------- PASANG KE LAYAR UTAMA (PWA) + NOTIFIKASI UNDANGAN ----------
// Web tetap web: service worker (/sw.js) cuma menyimpan salinan file untuk offline dan menerima notifikasi.
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isStandalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){return false}};
let swReg=null,installEvt=null;
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').then(r=>{swReg=r;pushUI()}).catch(()=>{});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;instUI()});
addEventListener('appinstalled',()=>{installEvt=null;instUI();toast('Terpasang di layar utama')});
function instUI(){$('installBtn').hidden=isStandalone()}
const SHARE_I='<span class="ico"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8"/></svg></span>';
function instHTML(){if(isStandalone())return'<h2>Sudah terpasang</h2><p class="note" style="text-align:left;margin:0">Kamu sedang membuka Blackjack Malam dari layar utama.</p>';
  if(isIOS)return`<div class="inst"><h2>iPhone / iPad</h2><ol><li>Buka web ini di <b>Safari</b> (atau Chrome).</li><li>Ketuk tombol <b>Share</b> ${SHARE_I} di bawah/atas layar.</li><li>Gulir, pilih <b>Add to Home Screen</b> (Tambah ke Layar Utama).</li><li>Pastikan <b>Open as Web App</b> nyala, lalu ketuk <b>Add</b>.</li><li>Buka dari ikon baru di layar utama.</li></ol><p class="note" style="text-align:left;margin:8px 0 0">Di iPhone, notifikasi undangan hanya bisa dinyalakan dari ikon di layar utama (iOS 16.4 ke atas).</p></div>`;
  return`<div class="inst"><h2>Android</h2>${installEvt?'<button type="button" class="btn gold" id="instGo">Pasang sekarang</button><p class="note" style="text-align:left;margin:8px 0 0">Atau lewat menu browser:</p>':''}<ol><li>Ketuk menu <b>⋮</b> di pojok kanan atas Chrome.</li><li>Pilih <b>Add to Home screen</b> / <b>Tambahkan ke layar utama</b>.</li><li>Ketuk <b>Add</b>, lalu buka dari ikon baru.</li></ol></div>`}
function openInstall(){$('instBody').innerHTML=instHTML();const g=$('instGo');if(g)g.onclick=async()=>{if(!installEvt)return;installEvt.prompt();await installEvt.userChoice.catch(()=>{});installEvt=null;$('instBody').innerHTML=instHTML()};pushUI();openPanel('install')}
$('installBtn').onclick=openInstall;
const b64u=s=>{const p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
const pushOK=()=>'PushManager' in window&&'Notification' in window&&'serviceWorker' in navigator;
async function pushOn(){try{if(!swReg||!pushOK()||Notification.permission!=='granted')return false;return!!(await swReg.pushManager.getSubscription())}catch(e){return false}}
async function pushUI(){const on=await pushOn();const t=!ACC?'Login dulu untuk notifikasi':on?'Notifikasi undangan: nyala ✓':isIOS&&!isStandalone()?'Notifikasi: pasang ke layar utama dulu':'Notifikasi undangan: mati';
  $('pushNote').textContent=t;$('pushBtn').hidden=on||!ACC;$('pushBtn').textContent=isIOS&&!isStandalone()?'Caranya':'Nyalakan';$('pushBtn').closest('.pushrow').classList.toggle('on',on);
  $('pushBtn2').hidden=on;$('pushNote2').textContent=on?'Notifikasi nyala ✓':'';}
async function enablePush(){if(!ACC)return toast('Login dulu ya');
  if(isIOS&&!isStandalone())return openInstall();
  if(!pushOK()||!swReg)return toast('Browser ini belum mendukung notifikasi');
  try{const perm=await Notification.requestPermission();if(perm!=='granted')return toast('Izin notifikasi ditolak. Bisa dinyalakan lagi di pengaturan browser');
    let sub=await swReg.pushManager.getSubscription();if(!sub)sub=await swReg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(window.VAPID_PUBLIC)});
    const j=sub.toJSON(),sid=btoa(j.endpoint).replace(/[^A-Za-z0-9]/g,'').slice(-32);
    await ACC.net.set('push/'+ACC.uid+'/'+sid,{endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,ts:ACC.net.now()});
    toast('Notifikasi undangan nyala');pushUI()}catch(e){toast('Gagal menyalakan notifikasi: '+esc(e&&e.message||''))}}
$('pushBtn').onclick=enablePush;$('pushBtn2').onclick=enablePush;
async function sendPush(to,room){try{if(!ACC||!ACC.net.auth||!ACC.net.auth.token)return;const tk=await ACC.net.auth.token();if(!tk)return;
  await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tk},body:JSON.stringify({to,room})})}catch(e){}}
// Matikan zoom: Safari iPhone mengabaikan user-scalable=no, jadi gestur pinch dicegah manual.
['gesturestart','gesturechange','gestureend'].forEach(ev=>document.addEventListener(ev,e=>e.preventDefault(),{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches&&e.touches.length>1)e.preventDefault()},{passive:false});
document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
instUI();
// ---------- TUTORIAL ----------
// Tiap game: beberapa langkah singkat dengan contoh kartu. Di langkah terakhir ada tombol "Coba main".
const TC=s=>'<div class="tcards">'+s.split(' ').map(x=>cardHTML({r:x.slice(0,-1),s:x.slice(-1)})).join('')+'</div>';
const TL=t=>'<div class="tlab">'+t+'</div>';
const TR=(l,s)=>'<div class="trow"><small>'+l+'</small>'+TC(s)+'</div>';
const TUT={
 bj:['Blackjack','Lawan dealer',[
  ['Tujuan',TC('K♠ 9♥')+TL('19'),'Kumpulkan kartu sampai nilainya <b>sedekat mungkin ke 21</b>, tapi jangan lewat. Lebih dekat dari dealer = menang.'],
  ['Nilai kartu',TC('A♠ K♦')+TL('Blackjack!'),'Angka 2–10 sesuai angkanya. <b>J, Q, K = 10</b>. <b>A = 1 atau 11</b>, otomatis dipilih yang menguntungkan. A + kartu bernilai 10 di awal = Blackjack, dibayar 3:2.'],
  ['Ambil atau Berhenti',TC('10♣ 6♦ 9♠')+TL('25: lewat, kalah'),'<b>Ambil</b> = tambah satu kartu. <b>Berhenti</b> = puas dengan kartumu. Kalau lewat 21 langsung kalah, jadi hati-hati kalau nilaimu sudah 16 ke atas.'],
  ['Gandakan & Pisah',TC('8♥ 8♠'),'<b>Gandakan</b>: taruhan jadi 2×, kamu dapat tepat 1 kartu lagi. <b>Pisah</b>: dua kartu bernilai sama dipecah jadi dua tangan, masing-masing dengan taruhan sendiri.'],
  ['Giliran dealer',TC('Q♦ 7♣')+TL('Dealer berhenti di 17'),'Setelah kamu selesai, dealer membuka kartunya dan <b>wajib ambil sampai minimal 17</b>. Menang 3× berturut-turut dapat bonus streak.']]],
 cp:['Capsa susun','Lawan 3 bot',[
  ['13 kartu, 3 baris',TR('Depan','Q♠ Q♥ 4♦')+TR('Tengah','9♣ 9♦ 6♠ 6♥ 2♣')+TR('Belakang','K♥ J♥ 8♥ 5♥ 3♥'),'Kamu dapat 13 kartu. Susun jadi 3 baris: <b>depan 3 kartu</b>, <b>tengah 5</b>, <b>belakang 5</b>.'],
  ['Urutan kekuatan',TL('Belakang ≥ Tengah ≥ Depan'),'Baris belakang harus paling kuat, lalu tengah, lalu depan. Kalau terbalik, susunanmu <b>busuk</b> dan kalah di semua baris.'],
  ['Kombinasi',TC('7♠ 7♦ 7♣ K♥ K♠')+TL('Full house'),'Dari lemah ke kuat: kartu tinggi, pair, two pair, three of a kind, straight, flush, <b>full house</b>, four of a kind, straight flush.'],
  ['Hitung poin',TL('Menang 3 baris = sapu bersih ×2'),'Tiap baris dibandingkan dengan baris lawan. Menang satu baris <b>+1 poin</b>, kalah −1. Ada bonus untuk kombinasi besar. Chip = poin × nilai per poin.']]],
 re:['Reme','Online, adu angka',[
  ['Putar roda',TL('0 – 36'),'Semua pemain pasang taruhan yang sama, lalu masing-masing <b>memutar roda</b> angka 0 sampai 36.'],
  ['Hitung reme','<div class="tbig">28 → 2+8 = 10 → 0</div>','Jumlahkan digit angkamu, lalu <b>ambil angka paling belakang</b>. Contoh 17 → 1+7 = 8. Hasilnya angka reme 0–9.'],
  ['Siapa menang',TL('0 · 19 · 28 = REME'),'<b>REME (0)</b> paling kuat, lalu 9, 8, sampai 1. Reme tertinggi <b>ambil semua pot</b>. Kalau seri, pot dibagi rata.']]],
 rm:['Remi','Online, 7 kartu',[
  ['Ambil 1, buang 1',TC('4♥ 9♠ 9♦ J♣ 5♥ 9♣ 6♥'),'Tiap pemain pegang 7 kartu. Saat giliranmu, <b>ambil 1 kartu</b> (dari dek atau kartu buangan teratas), lalu <b>buang 1 kartu</b>.'],
  ['Seri',TC('4♥ 5♥ 6♥')+TL('3+ berurutan, jenis sama'),'Kartu berurutan dengan jenis sama disebut <b>seri</b>, minimal 3 kartu. A bisa di bawah (A-2-3) atau di atas (Q-K-A).'],
  ['Kembar',TC('9♠ 9♦ 9♣')+TL('3–4 angka sama'),'Tiga atau empat kartu dengan angka sama disebut <b>kembar</b>. Kartu yang sudah masuk susunan diberi garis emas.'],
  ['Tutup!',TL('7 kartu tersusun semua'),'Kalau ketujuh kartumu sudah masuk seri/kembar, tekan <b>Tutup</b>. Kamu menang dan dapat taruhan dari tiap lawan.']]],
 cb:['Capsa banting','Online, habiskan kartu',[
  ['Tujuan',TL('Habiskan 13 kartu duluan'),'Semua pemain dapat 13 kartu. Yang <b>pertama kehabisan kartu</b> menang.'],
  ['Urutan kartu',TC('3♦ 9♣ A♥ 2♠')+TL('3 terkecil … 2 terbesar'),'Angka: 3 paling kecil, lalu 4 … K, A, dan <b>2 paling besar</b>. Jenis: ♦ < ♣ < ♥ < ♠.'],
  ['Lempar & lawan',TC('6♣ 6♥'),'Lempar 1 kartu, pair, triple, atau kombinasi 5 kartu. Pemain berikutnya harus lempar <b>jumlah kartu yang sama tapi lebih kuat</b>, atau <b>Pass</b>.'],
  ['Mulai & bayar',TC('3♦')+TL('Pegang 3♦ jalan duluan'),'Pemegang kartu terkecil jalan duluan dan kartu itu wajib ikut. Yang kalah bayar taruhan × sisa kartu.']]],
 pk:['Poker Texas Hold\'em','Online, No-Limit',[
  ['Kartumu',TR('Tangan','A♠ K♠')+TR('Meja','Q♠ J♠ 10♠ 4♦ 2♣'),'Kamu dapat <b>2 kartu tangan</b>. Lalu 5 kartu meja dibuka bertahap. Pakai <b>5 kartu terbaik</b> dari 7 kartu itu.'],
  ['Blind',TL('Small blind · Big blind'),'Dua pemain setelah tombol dealer wajib pasang taruhan awal: <b>small blind</b> (½) dan <b>big blind</b>. Tombol dealer berputar tiap ronde.'],
  ['Aksi',TL('Fold · Check · Call · Raise · All-in'),'<b>Fold</b> menyerah, <b>Check</b> lewat tanpa taruhan, <b>Call</b> samakan taruhan, <b>Raise</b> naikkan. No-Limit: boleh <b>all-in</b> kapan saja.'],
  ['Showdown',TC('A♠ K♠ Q♠ J♠ 10♠')+TL('Royal flush'),'Setelah kartu meja kelima, pemain yang tersisa membuka kartu. <b>Kombinasi 5 kartu terkuat</b> ambil pot.']]]};
let tutG='bj',tutI=0;
$('tutPick').innerHTML=Object.entries(TUT).map(([k,[n,sub]])=>`<button type="button" class="hcard" data-t="${k}"><b>${n}</b><span>${sub}</span></button>`).join('');
$('tutPick').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;tutG=b.dataset.t;tutI=0;homeStep('hTutStep');tutRender()});
function tutRender(){const [n,,st]=TUT[tutG],s=st[tutI],last=tutI===st.length-1;
  $('tutNum').textContent=n+' · langkah '+(tutI+1)+' dari '+st.length;$('tutTitle').textContent=s[0];$('tutDemo').innerHTML=s[1];$('tutText').innerHTML=s[2];
  $('tutDots').innerHTML=st.map((_,i)=>`<i class="${i===tutI?'on':''}"></i>`).join('');
  $('tutPrev').disabled=tutI===0;$('tutNext').textContent=last?'Coba main':'Lanjut'}
$('tutPrev').onclick=()=>{if(tutI>0){tutI--;tutRender()}};
$('tutNext').onclick=()=>{const st=TUT[tutG][2];if(tutI<st.length-1){tutI++;tutRender();return}
  try{localStorage.setItem('bj-tut-'+tutG,'1')}catch(e){}
  if(tutG==='bj'||tutG==='cp')return goMode(tutG);
  goMode('on');const b=document.querySelector('#gamePick [data-g="'+tutG+'"]');if(b)b.click();toast('Buat meja, bot akan menemani latihan')};
$('tutBack').onclick=()=>homeStep('hTut');
$('admBtn').onclick=()=>openPanel('admin');$('admList').addEventListener('click',e=>{const b=e.target.closest('[data-adm]');if(b)admShow(b.dataset.adm)});
setMode(modeFromURL());
render();
}

