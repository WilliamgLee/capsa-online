// Efek naruh kartu 3D (tanpa library).
// Lapisan:
//  1. Kartu 3D jatuh ke meja (CSS perspective + translateZ), memakai belakang kartu milik pemain.
//  2. Partikel 3D di <canvas>: tiap partikel punya kedalaman z, diproyeksikan (yang dekat besar, yang jauh kecil).
//  3. "Ambil alih meja" (versi besar): lapisan di atas kain meja berubah sesuai efek (beku, terbakar, emas, ...).
//  4. Banner nama + goyangan layar untuk efek Legenda.
// FX3D.play(id,{big,from,table,name,cb}) — from: elemen kursi pemain, table: elemen .ptable yang sedang tampil.
(()=>{
  const TIER={spark:1,fire:2,ice:2,confetti:2,bolt:3,goldrain:3,tsunami:3,dragon:3,blackhole:3,meteor:3};
  const NAME={spark:'Kilau',fire:'Api',ice:'Es',confetti:'Konfeti',bolt:'Petir',goldrain:'Hujan Emas',tsunami:'Tsunami',dragon:'Naga',blackhole:'Lubang Hitam',meteor:'Meteor'};
  const ICON={spark:'✨',fire:'🔥',ice:'❄️',confetti:'🎉',bolt:'⚡',goldrain:'🪙',tsunami:'🌊',dragon:'🐉',blackhole:'🕳️',meteor:'☄️'};
  const TIERNAME=['','Biasa','Langka','Legenda'];
  const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd=(a,b)=>a+Math.random()*(b-a);

  // ---------- partikel 3D di canvas ----------
  let cv=null,ctx=null,parts=[],raf=0,last=0;
  function ensureCanvas(){
    if(!cv){cv=document.createElement('canvas');cv.className='fx3d-cv';document.body.appendChild(cv);ctx=cv.getContext('2d')}
    const d=Math.min(2,window.devicePixelRatio||1);if(cv.width!==Math.round(innerWidth*d)||cv.height!==Math.round(innerHeight*d)){cv.width=Math.round(innerWidth*d);cv.height=Math.round(innerHeight*d)}
    ctx.setTransform(d,0,0,d,0,0)}
  const FOCAL=700;
  // proyeksi: titik (x,y,z) relatif ke pusat efek; z positif = mendekat ke layar
  const proj=(p)=>{const f=FOCAL/Math.max(120,FOCAL-p.z);return {x:p.cx+p.x*f,y:p.cy+p.y*f,s:f}};
  function spawn(o){parts.push(Object.assign({x:0,y:0,z:0,vx:0,vy:0,vz:0,g:0,drag:.985,age:0,life:1,size:6,rot:0,vr:0,spin:0,vs:0,alpha:1,glow:false},o));if(!raf){last=performance.now();raf=requestAnimationFrame(loop)}}
  function loop(t){const dt=Math.min(.05,(t-last)/1000);last=t;ensureCanvas();ctx.clearRect(0,0,innerWidth,innerHeight);
    parts=parts.filter(p=>p.age<p.life);
    parts.sort((a,b)=>a.z-b.z);
    for(const p of parts){p.age+=dt;
      if(p.kind==='vortex'){p.ang+=p.va*dt*(1+p.age*2);p.rad=Math.max(0,p.rad-p.vrad*dt*(1+p.age));p.x=Math.cos(p.ang)*p.rad;p.y=Math.sin(p.ang)*p.rad*.55;p.z=p.rad*.2}
      else{p.vy+=p.g*dt;p.vx*=p.drag;p.vy*=p.drag;p.vz*=p.drag;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
        if(p.floor!=null&&p.y>p.floor){p.y=p.floor;p.vy*=-.38;p.vx*=.7;p.vr*=.6}}
      p.rot+=p.vr*dt;p.spin+=p.vs*dt;
      const k=p.age/p.life,a=p.alpha*(k<.75?1:1-(k-.75)/.25),q=proj(p),s=p.size*q.s;if(a<=0||s<=0)continue;
      ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,a));ctx.translate(q.x,q.y);ctx.rotate(p.rot);
      if(p.glow)ctx.globalCompositeOperation='lighter';
      draw(p,s);ctx.restore()}
    if(parts.length)raf=requestAnimationFrame(loop);else{raf=0;ctx.clearRect(0,0,innerWidth,innerHeight)}}
  function draw(p,s){const c=ctx;
    switch(p.kind){
      case 'ember':{const g=c.createRadialGradient(0,0,0,0,0,s);g.addColorStop(0,'#fff7c0');g.addColorStop(.35,p.color||'#ffb02e');g.addColorStop(1,'rgba(255,60,0,0)');c.fillStyle=g;c.beginPath();c.arc(0,0,s,0,7);c.fill();break}
      case 'glow':{const g=c.createRadialGradient(0,0,0,0,0,s);g.addColorStop(0,p.color||'#fff');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.beginPath();c.arc(0,0,s,0,7);c.fill();break}
      case 'shard':{c.scale(Math.cos(p.spin),1);c.fillStyle='rgba(215,245,255,.85)';c.strokeStyle='#ffffff';c.lineWidth=Math.max(1,s*.08);c.beginPath();c.moveTo(0,-s);c.lineTo(s*.45,-s*.1);c.lineTo(s*.2,s*.9);c.lineTo(-s*.4,s*.3);c.closePath();c.fill();c.stroke();break}
      case 'coin':{const w=Math.abs(Math.cos(p.spin));const g=c.createLinearGradient(-s,0,s,0);g.addColorStop(0,'#fff3b0');g.addColorStop(.5,'#e8b931');g.addColorStop(1,'#a0700a');c.fillStyle=g;c.beginPath();c.ellipse(0,0,Math.max(.5,s*w),s,0,0,7);c.fill();c.strokeStyle='#7a5a00';c.lineWidth=Math.max(1,s*.12);c.stroke();if(w>.5){c.fillStyle='#7a5a00';c.font=`bold ${s*1.1}px Arial`;c.textAlign='center';c.textBaseline='middle';c.fillText('$',0,s*.05)}break}
      case 'conf':{c.scale(Math.cos(p.spin),1);c.fillStyle=p.color;c.fillRect(-s*.35,-s*.6,s*.7,s*1.2);break}
      case 'spark':{c.strokeStyle=p.color||'#fff';c.lineWidth=Math.max(1,s*.18);c.lineCap='round';c.beginPath();c.moveTo(-s,0);c.lineTo(s,0);c.moveTo(0,-s);c.lineTo(0,s);c.stroke();break}
      case 'streak':{c.strokeStyle=p.color||'#fff';c.lineWidth=Math.max(1,s*.25);c.lineCap='round';c.beginPath();c.moveTo(0,0);c.lineTo(-p.vx*.04,-p.vy*.04);c.stroke();break}
      case 'rock':{c.fillStyle=p.color||'#3a2a22';c.strokeStyle='#ff7a1a';c.lineWidth=Math.max(1,s*.12);c.beginPath();for(let i=0;i<6;i++){const a=i/6*Math.PI*2,r=s*(.7+.3*Math.sin(i*3.7+p.seed));c.lineTo(Math.cos(a)*r,Math.sin(a)*r)}c.closePath();c.fill();c.stroke();break}
      case 'drop':{const g=c.createRadialGradient(-s*.3,-s*.3,0,0,0,s);g.addColorStop(0,'#ffffff');g.addColorStop(.4,'#8fd8ff');g.addColorStop(1,'rgba(30,120,200,.2)');c.fillStyle=g;c.beginPath();c.arc(0,0,s,0,7);c.fill();break}
      case 'vortex':{c.fillStyle=p.color;c.beginPath();c.arc(0,0,s,0,7);c.fill();break}
      case 'petal':{c.scale(Math.cos(p.spin),1);c.fillStyle=p.color;c.beginPath();c.ellipse(0,0,s*.5,s,0,0,7);c.fill();break}
    }}

  // ---------- bantuan DOM ----------
  function rectOf(el){if(!el||!el.getBoundingClientRect)return null;const r=el.getBoundingClientRect();return r.width?r:null}
  function el(tag,cls,parent,html){const e=document.createElement(tag);e.className=cls;if(html)e.innerHTML=html;(parent||document.body).appendChild(e);return e}
  const kill=(e,ms)=>setTimeout(()=>e.remove(),ms);
  function shake(power,ms){const r=document.getElementById('room')||document.body;r.style.setProperty('--shk',power+'px');r.classList.remove('fx-shake');void r.offsetWidth;r.classList.add('fx-shake');clearTimeout(shake.t);shake.t=setTimeout(()=>r.classList.remove('fx-shake'),ms)}
  function flash(color,ms,op){const f=el('div','fx3d-flash');f.style.background=color;f.style.setProperty('--op',op||.8);f.style.animationDuration=ms+'ms';kill(f,ms+50)}

  // kartu 3D jatuh ke titik (x,y) layar
  function card3d(x,y,cb,opt){const wrap=el('div','fx3d-cardwrap');wrap.style.left=x+'px';wrap.style.top=y+'px';
    const c=el('div','card back fx3d-card cb-'+(cb||'red'),wrap);const sh=el('div','fx3d-shadow',wrap);
    if(opt&&opt.spin)c.classList.add('spin');if(opt&&opt.meteor)c.classList.add('meteor');kill(wrap,1100);return wrap}

  // lapisan di atas kain meja (ikut bentuk meja karena border-radius: inherit)
  function tableLayer(table,kind,x,y,ms){if(!table)return null;const r=table.getBoundingClientRect();const L=el('div','fxt fxt-'+kind,table);
    L.style.setProperty('--ix',(x-r.left)+'px');L.style.setProperty('--iy',(y-r.top)+'px');L.style.animationDuration=ms+'ms';kill(L,ms+60);return L}

  function banner(table,id,name){const host=table||document.body;const b=el('div','fx3d-banner tier'+TIER[id],host,`<span>${ICON[id]}</span><b></b><small>${TIERNAME[TIER[id]]}</small>`);b.querySelector('b').textContent=(name?name+' · ':'')+NAME[id];if(!table)b.classList.add('fixed');kill(b,2100)}

  function cracks(L,x0,y0,n,color,len){if(!L)return;const r=L.getBoundingClientRect(),ns='http://www.w3.org/2000/svg';const s=document.createElementNS(ns,'svg');s.setAttribute('class','fxt-svg');s.setAttribute('viewBox',`0 0 ${r.width} ${r.height}`);
    for(let i=0;i<n;i++){let x=x0,y=y0,a=i/n*Math.PI*2+rnd(-.2,.2),d=`M${x} ${y}`;const L2=len*rnd(.6,1.1);for(let j=0;j<7;j++){a+=rnd(-.5,.5);x+=Math.cos(a)*L2/7;y+=Math.sin(a)*L2/7;d+=` L${x.toFixed(1)} ${y.toFixed(1)}`}
      const p=document.createElementNS(ns,'path');p.setAttribute('d',d);p.setAttribute('stroke',color);p.setAttribute('stroke-width',rnd(1.5,3));p.setAttribute('fill','none');p.setAttribute('pathLength','1');p.setAttribute('class','crk');s.appendChild(p)}
    L.appendChild(s)}

  function lightning(x,y){const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('class','fx3d-bolt');s.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);
    const mk=(x0,y0,x1,y1,w)=>{let d=`M${x0} ${y0}`;const n=10;for(let i=1;i<=n;i++){const t=i/n;d+=` L${(x0+(x1-x0)*t+(i<n?rnd(-26,26):0)).toFixed(1)} ${(y0+(y1-y0)*t).toFixed(1)}`}
      const p=document.createElementNS(ns,'path');p.setAttribute('d',d);p.setAttribute('stroke-width',w);s.appendChild(p)};
    const x0=x+rnd(-60,60);mk(x0,-10,x,y,7);mk(x0+rnd(-20,20),innerHeight*.15,x+rnd(-90,90),y-rnd(20,80),2.5);document.body.appendChild(s);kill(s,700)}

  // ---------- Three.js untuk efek Legenda (diunduh saat dibutuhkan) ----------
  let GL=null,glP=null;
  function preload(){if(glP||reduce())return glP;const weak=(navigator.deviceMemory&&navigator.deviceMemory<3)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<4);
    if(weak)return glP=Promise.resolve(null);
    glP=import('/capsa/vendor/fxgl.js').then(m=>{if(m.supported())GL=m;return GL}).catch(()=>null);return glP}

  // ---------- satu efek ----------
  function play(id,o){o=o||{};if(!TIER[id])return;const tier=TIER[id];const big=!!o.big&&tier>1&&!reduce();
    const table=o.table||null,tr=rectOf(table),fr=rectOf(o.from);
    // titik jatuh: tengah meja, kalau tidak ada meja pakai elemen asal / tengah layar
    const x=tr?tr.left+tr.width/2:fr?fr.left+fr.width/2:innerWidth/2,y=tr?tr.top+tr.height*.52:fr?fr.top+fr.height/2:innerHeight/2;
    const P=(o2)=>spawn(Object.assign({cx:x,cy:y},o2));
    const land=big?320:280;
    // efek Legenda versi 3D kalau Three.js sudah siap dan HP kuat; kalau tidak, versi canvas di bawah
    const gl=big&&tier===3&&GL&&!GL.slow?(id==='bolt'?(setTimeout(()=>GL.play(id,x,y,tr),land-60),true):GL.play(id,x,y,tr)):false;
    if(big&&tier===3&&!GL)preload();
    if(!reduce())card3d(x,y,o.cb,{spin:id==='goldrain',meteor:id==='meteor'&&big&&!gl});
    if(big&&tier===3)banner(table,id,o.name);
    setTimeout(()=>{
      const n=big?1:.45;// jumlah partikel versi kecil = 45%
      switch(id){
        case 'spark':for(let i=0;i<14;i++){const a=rnd(0,7),v=rnd(120,260);P({kind:'spark',color:i%2?'#fff3c4':'#ffd76a',vx:Math.cos(a)*v,vy:Math.sin(a)*v-60,vz:rnd(-80,220),g:200,size:rnd(4,8),life:rnd(.6,.9),vr:rnd(-6,6),glow:true})}
          if(table){const L=tableLayer(table,'ring',x,y,600)}break;
        case 'fire':{if(big){tableLayer(table,'fire',x,y,1300);shake(5,320);flash('radial-gradient(circle,#ff9a3c55,transparent 70%)',400,.9)}
          for(let i=0;i<60*n;i++){const a=rnd(0,7),v=rnd(60,300);P({kind:'ember',vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6-rnd(60,220),vz:rnd(-100,300),g:-120,drag:.97,size:rnd(4,11),life:rnd(.7,1.4),glow:true})}break}
        case 'ice':{if(big){const L=tableLayer(table,'ice',x,y,1500);if(L)cracks(L,x-tr.left,y-tr.top,9,'#ffffff',Math.max(tr.width,tr.height)*.55);el('div','fx3d-frost',document.body).style.animationDuration='1500ms';setTimeout(()=>{const f=document.querySelector('.fx3d-frost');f&&f.remove()},1550);shake(3,220)}
          for(let i=0;i<36*n;i++){const a=rnd(0,7),v=rnd(150,380);P({kind:'shard',vx:Math.cos(a)*v,vy:Math.sin(a)*v*.7-rnd(80,260),vz:rnd(-60,420),g:620,size:rnd(7,16),life:rnd(.8,1.3),vr:rnd(-5,5),vs:rnd(-9,9)})}
          for(let i=0;i<20*n;i++){const a=rnd(0,7),v=rnd(40,140);P({kind:'glow',color:'#e8fbff',vx:Math.cos(a)*v,vy:Math.sin(a)*v,size:rnd(3,7),life:rnd(.8,1.2),glow:true})}break}
        case 'confetti':{if(big){tableLayer(table,'spot',x,y,1400)}
          const sides=big?[-1,1]:[0];const cols=['#ffd23f','#3fd2ff','#ff4f8b','#7cff6b','#b06bff'];
          for(const sd of sides)for(let i=0;i<(big?70:30);i++){const ox=sd&&tr?sd*tr.width*.42:0,oy=sd&&tr?tr.height*.38:0;const a=sd?(-Math.PI/2+sd*-0.5+rnd(-.35,.35)):rnd(0,7),v=sd?rnd(420,720):rnd(140,320);
            P({kind:'conf',x:ox,y:oy,color:cols[i%5],vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:rnd(-200,350),g:520,drag:.975,size:rnd(7,12),life:rnd(1.1,1.7),vr:rnd(-8,8),vs:rnd(-12,12)})}break}
        case 'bolt':{if(big){flash('#000',260,.75);setTimeout(()=>{if(!gl)lightning(x,y);flash('#ffffff',260,.85);shake(9,420);tableLayer(table,'bolt',x,y,1200)},170)}else{lightning(x,y)}
          if(gl)break;
          setTimeout(()=>{for(let i=0;i<50*n;i++){const a=rnd(0,7),v=rnd(250,620);P({kind:'streak',color:i%3?'#9fd2ff':'#ffffff',vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:rnd(-50,250),drag:.93,size:rnd(3,6),life:rnd(.3,.6),glow:true})}},big?180:0);break}
        case 'goldrain':{if(big)tableLayer(table,'gold',x,y,1800);if(gl){shake(3,250);break}const w=tr?tr.width*.9:300,top=tr?tr.top-y-40:-260;
          for(let i=0;i<(big?60:22);i++)P({kind:'coin',x:rnd(-w/2,w/2),y:top-rnd(0,big?400:120),vy:rnd(250,420),vz:rnd(-150,260),g:900,drag:.995,floor:tr?tr.height*.4:120,size:rnd(8,13),life:big?1.9:1.1,vs:rnd(6,14),vr:rnd(-1,1)});
          for(let i=0;i<16;i++){const a=rnd(0,7),v=rnd(100,240);P({kind:'spark',color:'#fff3b0',vx:Math.cos(a)*v,vy:Math.sin(a)*v,size:rnd(4,8),life:.7,glow:true})}if(big)shake(3,250);break}
        case 'tsunami':{if(big){tableLayer(table,'wave',x,y,1700);shake(4,500)}if(gl)break;
          const w=tr?tr.width:320;for(let i=0;i<(big?70:28);i++){const delay=big?rnd(0,.6):0;setTimeout(()=>P({kind:'drop',x:big?rnd(-w/2,w/2):0,y:rnd(-20,40),vx:rnd(-160,160),vy:-rnd(250,520),vz:rnd(-80,320),g:900,size:rnd(4,9),life:rnd(.8,1.2)}),delay*1000)}break}
        case 'dragon':{if(big){const L=tableLayer(table,'dragon',x,y,1800);if(L)L.innerHTML='<svg viewBox="0 0 400 200" class="drg"><path d="M10 110 C60 60 120 70 160 95 C190 40 240 10 300 30 C270 45 255 60 250 78 C290 60 340 62 390 90 C330 92 300 110 285 125 C320 135 350 160 360 190 C320 165 280 150 240 150 C210 170 170 175 130 160 C100 175 60 172 20 150 C50 145 70 135 80 125 C55 125 30 120 10 110 Z"/><circle cx="300" cy="45" r="5" fill="#ff3d1f"/></svg>';if(gl&&L)L.innerHTML='';shake(6,600);flash('radial-gradient(circle,#ff3d1f33,transparent 70%)',900,.9)}
          if(gl)break;for(let i=0;i<50*n;i++){const a=rnd(-.6,.6),v=rnd(200,480);P({kind:'ember',color:'#ff5a1f',vx:Math.cos(a)*v*(Math.random()<.5?-1:1),vy:Math.sin(a)*v-80,vz:rnd(-100,250),g:-60,drag:.97,size:rnd(4,10),life:rnd(.8,1.5),glow:true})}break}
        case 'blackhole':{if(big){tableLayer(table,'hole',x,y,1800);const t=table;if(t){t.classList.remove('fx-suck');void t.offsetWidth;t.classList.add('fx-suck');setTimeout(()=>t.classList.remove('fx-suck'),1800)}}
          if(gl)break;const cols=['#b06bff','#7a5cff','#ff7ad9','#ffffff'];for(let i=0;i<(big?110:40);i++)P({kind:'vortex',ang:rnd(0,7),rad:rnd(80,tr?tr.width*.55:200),va:rnd(2,4),vrad:rnd(60,140),color:cols[i%4],size:rnd(2,4.5),life:big?1.7:1,glow:true});break}
        case 'meteor':{if(big){setTimeout(()=>{tableLayer(table,'crater',x,y,1700);flash('#ff7a1a',300,.6);shake(12,550)},gl?140:0)}if(gl)break;
          for(let i=0;i<40*n;i++){const a=rnd(Math.PI,Math.PI*2),v=rnd(200,520);P({kind:'rock',seed:rnd(0,9),color:'#3a2a22',vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:rnd(-80,300),g:900,size:rnd(4,10),life:rnd(.8,1.3),vr:rnd(-6,6)})}
          for(let i=0;i<60*n;i++){const a=rnd(0,7),v=rnd(100,400);P({kind:'ember',vx:Math.cos(a)*v,vy:Math.sin(a)*v-100,vz:rnd(-80,300),g:-60,drag:.96,size:rnd(4,10),life:rnd(.6,1.2),glow:true})}break}
      }
      if(!big&&table&&id!=='spark')tableLayer(table,'ring',x,y,600);
    },land);
    return {big,tier,dur:big?(tier===3?1900:1300):900}}

  // aura kursi untuk pemilik efek Legenda
  window.FX3D={play,preload,TIER,NAME,ICON,TIERNAME,isLegend:id=>TIER[id]===3,gl:()=>GL};
})();
