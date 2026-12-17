// Efek Legenda versi 3D (Three.js). Dibundel jadi capsa/vendor/fxgl.js dan baru diunduh saat dibutuhkan.
// Koordinat: 1 unit = 1 piksel layar di bidang meja (z=0). Kamera melihat ke bawah dari depan layar,
// jadi benda dengan z besar tampak dekat (besar) dan "jatuh" ke meja saat z menuju 0.
import {WebGLRenderer,Scene,PerspectiveCamera,AmbientLight,DirectionalLight,PointLight,CanvasTexture,SpriteMaterial,Sprite,AdditiveBlending,
  InstancedMesh,CylinderGeometry,MeshStandardMaterial,Object3D,IcosahedronGeometry,Mesh,RingGeometry,MeshBasicMaterial,DoubleSide,
  CircleGeometry,ShaderMaterial,Vector3,CatmullRomCurve3,TubeGeometry,ConeGeometry,SphereGeometry,PlaneGeometry,MeshPhongMaterial,Color,BoxGeometry,Group} from 'three';

const rnd=(a,b)=>a+Math.random()*(b-a);
let glowTex=null;
function glow(){if(glowTex)return glowTex;const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.6)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return glowTex=new CanvasTexture(c)}
function spr(color,size,op=1){const m=new SpriteMaterial({map:glow(),color,blending:AdditiveBlending,transparent:true,depthWrite:false,opacity:op});const s=new Sprite(m);s.scale.set(size,size,1);return s}

export function supported(){try{const c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'))}catch(e){return false}}
export let slow=false;

// --- satu adegan per efek ---
export function play(id,sx,sy,rect){
  if(slow||!supported())return false;
  const W=innerWidth,H=innerHeight,dpr=Math.min(1.5,devicePixelRatio||1);
  let R;try{R=new WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})}catch(e){return false}
  R.setPixelRatio(dpr);R.setSize(W,H);R.setClearColor(0,0);const cv=R.domElement;cv.className='fxgl-cv';document.body.appendChild(cv);
  const S=new Scene(),fov=40,D=(H/2)/Math.tan(fov*Math.PI/360),cam=new PerspectiveCamera(fov,W/H,10,D*3);cam.position.set(0,0,D);
  S.add(new AmbientLight(0xffffff,.9));const dl=new DirectionalLight(0xffffff,2.2);dl.position.set(-.6,.8,1.4);S.add(dl);
  const ix=sx-W/2,iy=H/2-sy,tw=rect?rect.width:300,th=rect?rect.height:300,tcx=rect?rect.left+rect.width/2-W/2:ix,tcy=rect?H/2-(rect.top+rect.height/2):iy;
  const upd=[];let dur=1.9,t=0,last=performance.now(),frames=0,slowSum=0;const dummy=new Object3D();
  const on=f=>upd.push(f);

  if(id==='goldrain'){// koin emas 3D jatuh, berputar, memantul di meja
    const N=80,geo=new CylinderGeometry(10,10,2.4,24),mat=new MeshStandardMaterial({color:0xf2c230,metalness:.75,roughness:.22,emissive:0x5a3c00,emissiveIntensity:.6});
    const im=new InstancedMesh(geo,mat,N);S.add(im);const C=[];for(let i=0;i<N;i++)C.push({x:tcx+rnd(-tw*.4,tw*.4),y:tcy+rnd(-th*.38,th*.38),z:rnd(220,760),vz:rnd(-160,-40),rx:rnd(0,6),ry:rnd(0,6),vr:rnd(6,14),b:0});
    const pl=new PointLight(0xfff0a0,3,0,0);pl.position.set(ix,iy,260);S.add(pl);
    on(dt=>{C.forEach((c,i)=>{c.vz-=1500*dt;c.z+=c.vz*dt;if(c.z<6){c.z=6;c.vz*=-.32;c.vr*=.6;if(c.b++<2){const s=spr(0xfff3b0,46,.9);s.position.set(c.x,c.y,10);S.add(s);upd.push((d,T)=>{s.material.opacity-=d*2.2;s.scale.multiplyScalar(1+d*2)})}}
      c.rx+=c.vr*dt;c.ry+=c.vr*.6*dt;dummy.position.set(c.x,c.y,c.z);dummy.rotation.set(c.rx,c.ry,0);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix)});im.instanceMatrix.needsUpdate=true});
  }
  else if(id==='meteor'){// batu menyala jatuh miring, ekor api, ledakan, gelombang kejut, puing
    const g=new IcosahedronGeometry(30,2),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=new Vector3().fromBufferAttribute(p,i);v.multiplyScalar(1+rnd(-.18,.18));p.setXYZ(i,v.x,v.y,v.z)}g.computeVertexNormals();
    const rock=new Mesh(g,new MeshStandardMaterial({color:0x3a2418,roughness:.9,emissive:0xff5a10,emissiveIntensity:.9,flatShading:true}));S.add(rock);
    const halo=spr(0xff7a1a,170,.9);S.add(halo);const from=new Vector3(ix+W*.55,iy+H*.6,900),to=new Vector3(ix,iy,10);const pl=new PointLight(0xff7a1a,0,0,0);pl.position.set(ix,iy,120);S.add(pl);
    let hit=false;const tHit=.42;
    on((dt,T)=>{if(T<tHit){const k=T/tHit;rock.position.lerpVectors(from,to,k*k);rock.rotation.x+=dt*6;rock.rotation.y+=dt*4;halo.position.copy(rock.position);
        for(let j=0;j<3;j++){const s=spr(j?0xff9a3c:0xffe08a,rnd(30,70),.85);s.position.copy(rock.position).add(new Vector3(rnd(-10,10),rnd(-10,10),rnd(-10,10)));S.add(s);upd.push(d=>{s.material.opacity-=d*1.8;s.scale.multiplyScalar(1-d*.8)})}}
      else if(!hit){hit=true;S.remove(rock);S.remove(halo);pl.intensity=6;
        const fl=spr(0xffd27a,300,.85);fl.position.set(ix,iy,40);S.add(fl);upd.push(d=>{fl.material.opacity=Math.max(0,fl.material.opacity-d*3.2);fl.scale.multiplyScalar(1+d*1.2)});
        const ring=new Mesh(new RingGeometry(.8,1,64),new MeshBasicMaterial({color:0xffa040,transparent:true,opacity:.55,blending:AdditiveBlending,side:DoubleSide,depthWrite:false}));ring.position.set(ix,iy,4);S.add(ring);let rs=20;upd.push(d=>{rs+=d*520;ring.scale.set(rs,rs,1);ring.material.opacity=Math.max(0,ring.material.opacity-d*.9)});
        const N=40,dg=new IcosahedronGeometry(6,0),dm=new MeshStandardMaterial({color:0x2a1a12,emissive:0xff4a00,emissiveIntensity:.5,flatShading:true}),im=new InstancedMesh(dg,dm,N);S.add(im);
        const P=[];for(let i=0;i<N;i++){const a=rnd(0,6.28),v=rnd(180,520);P.push({x:ix,y:iy,z:10,vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:rnd(200,700),r:rnd(0,6),s:rnd(.6,1.8)})}
        upd.push(d=>{P.forEach((q,i)=>{q.vz-=1400*d;q.x+=q.vx*d;q.y+=q.vy*d;q.z=Math.max(0,q.z+q.vz*d);q.r+=d*8;dummy.position.set(q.x,q.y,q.z);dummy.rotation.set(q.r,q.r*.7,0);dummy.scale.setScalar(q.s);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix)});im.instanceMatrix.needsUpdate=true;pl.intensity=Math.max(0,pl.intensity-d*12)})}});
  }
  else if(id==='bolt'){// petir 3D bercabang menyambar titik jatuh + percikan listrik
    const mkBolt=(x0,y0,z0,x1,y1,z1,rad,col)=>{const pts=[],n=14;for(let i=0;i<=n;i++){const k=i/n;pts.push(new Vector3(x0+(x1-x0)*k+(i&&i<n?rnd(-34,34):0),y0+(y1-y0)*k+(i&&i<n?rnd(-20,20):0),z0+(z1-z0)*k))}
      const m=new Mesh(new TubeGeometry(new CatmullRomCurve3(pts,false,'catmullrom',0),60,rad,6),new MeshBasicMaterial({color:col}));S.add(m);
      const gl=[];pts.forEach((p,i)=>{if(i%2)return;const s=spr(0x6fb8ff,rad*26,.55);s.position.copy(p);S.add(s);gl.push(s)});return {m,gl}};
    const B=[];const top=H/2+60;
    on((dt,T)=>{if(T<.75&&(B.length===0||Math.random()<.35)){B.forEach(b=>{S.remove(b.m);b.gl.forEach(s=>S.remove(s))});B.length=0;
        B.push(mkBolt(ix+rnd(-80,80),top,500,ix,iy,8,3.2,0xffffff));B.push(mkBolt(ix+rnd(-160,160),top,400,ix+rnd(-120,120),iy+rnd(-60,90),60,1.4,0xcfe8ff));
        for(let i=0;i<8;i++){const s=spr(i%2?0x9fd2ff:0xffffff,rnd(10,22),1);s.position.set(ix,iy,10);const v=new Vector3(rnd(-1,1),rnd(-1,1),rnd(.2,1)).normalize().multiplyScalar(rnd(250,600));S.add(s);upd.push(d=>{s.position.addScaledVector(v,d);v.multiplyScalar(1-d*3);s.material.opacity-=d*2.5})}}
      else if(T>=.75&&B.length){B.forEach(b=>{S.remove(b.m);b.gl.forEach(s=>S.remove(s))});B.length=0}
      B.forEach(b=>{b.m.visible=Math.random()>.15})});
    const fl=spr(0xbfe3ff,420,.9);fl.position.set(ix,iy,30);S.add(fl);on(d=>{fl.material.opacity=Math.max(0,fl.material.opacity-d*1.4)});
  }
  else if(id==='blackhole'){// lubang hitam miring 3D: piringan akresi berputar + partikel tersedot
    const grp=new Group();grp.position.set(ix,iy,40);grp.rotation.x=-1.05;S.add(grp);
    const disk=new Mesh(new RingGeometry(42,150,96,1),new ShaderMaterial({transparent:true,blending:AdditiveBlending,depthWrite:false,side:DoubleSide,uniforms:{t:{value:0},a:{value:0}},
      vertexShader:'varying vec2 vUv;varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float t;uniform float a;varying vec3 vP;void main(){float r=length(vP.xy);float an=atan(vP.y,vP.x);float sw=sin(an*3.+r*.08-t*7.)*.5+.5;float fall=smoothstep(150.,60.,r)*smoothstep(40.,56.,r);vec3 c=mix(vec3(.45,.2,1.),vec3(1.,.55,.85),sw);c=mix(c,vec3(1.,.95,.8),smoothstep(70.,44.,r));gl_FragColor=vec4(c*(.6+sw*.8),fall*a);}'}));
    grp.add(disk);const hole=new Mesh(new CircleGeometry(40,48),new MeshBasicMaterial({color:0x000000}));hole.position.z=1;S.add(hole);hole.position.set(ix,iy,42);
    const ring=spr(0xc9a6ff,130,.9);ring.position.set(ix,iy,41);S.add(ring);
    const P=[];for(let i=0;i<160;i++){const s=spr([0xb06bff,0xff7ad9,0xffffff,0x7a5cff][i%4],rnd(8,16),.9);S.add(s);P.push({s,a:rnd(0,6.28),r:rnd(120,Math.max(240,tw*.6)),va:rnd(2,4)})}
    on((dt,T)=>{const k=T<.3?T/.3:T>1.5?Math.max(0,(1.9-T)/.4):1;grp.scale.setScalar(.2+.8*k);hole.scale.setScalar(.2+.8*k);ring.scale.setScalar(130*k+1);disk.material.uniforms.t.value=T;disk.material.uniforms.a.value=k;
      P.forEach(p=>{p.a+=p.va*dt*(1+T*2);p.r=Math.max(0,p.r-dt*(90+T*120));p.s.position.set(ix+Math.cos(p.a)*p.r,iy+Math.sin(p.a)*p.r*.45,40+p.r*.25);p.s.material.opacity=p.r<44?0:.9*k})});
  }
  else if(id==='tsunami'){// ombak 3D: punggung ombak naik ke arah kamera, puncak putih berbuih, menyapu meja kiri ke kanan
    const L=tw*1.5,WW=170,HT=105,geo=new PlaneGeometry(WW,th*.95,40,30),base=geo.attributes.position.array.slice(),n=geo.attributes.position.count;
    const col=new Float32Array(n*3);geo.setAttribute('color',new (geo.attributes.position.constructor)(col,3));
    const mat=new MeshPhongMaterial({vertexColors:true,specular:0xffffff,shininess:90,transparent:true,opacity:.9,side:DoubleSide});
    const wave=new Mesh(geo,mat);S.add(wave);const cA=new Color(0x0b3f86),cB=new Color(0x2fa6ff),cC=new Color(0xffffff),tmp=new Color();
    const foam=[];for(let i=0;i<34;i++){const s=spr(0xffffff,rnd(16,30),.75);S.add(s);foam.push({s,y:rnd(-th*.46,th*.46),o:rnd(-6,6)})}
    const dg=new SphereGeometry(4,10,8),dm=new MeshPhongMaterial({color:0xd8f2ff,specular:0xffffff,shininess:150,transparent:true,opacity:.9}),im=new InstancedMesh(dg,dm,110);S.add(im);
    const drops=[];for(let i=0;i<110;i++)drops.push({x:0,y:0,z:-999,vx:0,vy:0,vz:0,s:rnd(.6,1.8),on:false});let di=0;
    on((dt,T)=>{const k=Math.min(1,T/1.3),cx=tcx-L/2+L*k,fade=T<1.5?1:Math.max(0,(1.9-T)/.4);const p=geo.attributes.position,c=geo.attributes.color;
      for(let i=0;i<n;i++){const bx=base[i*3],by=base[i*3+1];const u=(bx+WW/2)/WW;// 0 = punggung (belakang), 1 = muka ombak
        const h=Math.pow(Math.sin(Math.min(1,u*1.15)*Math.PI*.5),1.6)*HT*fade*(1+.12*Math.sin(by*.04+T*7));// tinggi ombak
        const curl=u>.82?(u-.82)/.18:0;// puncak melengkung ke depan
        p.setXYZ(i,cx+bx+curl*26,tcy+by+Math.sin(by*.02+T*5)*8,h-curl*curl*40*fade);
        const hh=Math.min(1,h/HT);tmp.copy(cA).lerp(cB,Math.min(1,hh*1.4));if(hh>.75)tmp.lerp(cC,(hh-.75)*3.2);c.setXYZ(i,tmp.r,tmp.g,tmp.b)}
      p.needsUpdate=true;c.needsUpdate=true;geo.computeVertexNormals();mat.opacity=.9*fade;
      foam.forEach(f=>{f.s.position.set(cx+WW/2+10+f.o,tcy+f.y,HT*.85*fade);f.s.material.opacity=.75*fade});
      for(let j=0;j<4&&T<1.4;j++){const d=drops[di++%drops.length];Object.assign(d,{x:cx+WW/2+6,y:tcy+rnd(-th*.45,th*.45),z:HT*.8,vx:rnd(80,320),vy:rnd(-90,90),vz:rnd(60,380),on:true})}
      drops.forEach((d,i)=>{if(d.on){d.vz-=1300*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;if(d.z<0)d.on=false}dummy.position.set(d.x,d.y,d.on?d.z:-9999);dummy.scale.setScalar(d.s);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix)});im.instanceMatrix.needsUpdate=true});
  }
  else if(id==='dragon'){// naga oriental 3D meliuk di atas meja, mata menyala, semburan api
    const N=34,segLen=16,body=[];const bodyMat=new MeshStandardMaterial({color:0xb3121a,roughness:.45,metalness:.3,emissive:0x3a0000,flatShading:true});
    let tube=null;const head=new Group();S.add(head);
    const hm=new Mesh(new ConeGeometry(22,58,6),new MeshStandardMaterial({color:0xc4161f,roughness:.4,metalness:.3,emissive:0x2a0000,flatShading:true}));hm.rotation.z=-Math.PI/2;head.add(hm);
    const gold=new MeshStandardMaterial({color:0xf2c230,metalness:.8,roughness:.3,emissive:0x3a2a00});
    [-1,1].forEach(sd=>{const h=new Mesh(new ConeGeometry(4,34,5),gold);h.position.set(-14,sd*12,16);h.rotation.set(sd*.5,-.9,0);head.add(h);
      const e=spr(0xffe14a,24,1);e.position.set(6,sd*10,14);head.add(e)});
    const mane=[];for(let i=0;i<N;i+=3){const sp=new Mesh(new ConeGeometry(4,16,4),gold);S.add(sp);mane.push({sp,i})}
    const path=(s)=>{const x=tcx-tw*.9+s*tw*1.9;return new Vector3(x,tcy+Math.sin(s*7)*th*.18+th*.05,170+Math.sin(s*5+1)*70)};
    on((dt,T)=>{const hs=Math.min(1.25,T/1.45);const pts=[];for(let i=0;i<N;i++)pts.push(path(hs-i*segLen/(tw*1.9)));
      const curve=new CatmullRomCurve3(pts);if(tube){S.remove(tube);tube.geometry.dispose()}
      const tg=new TubeGeometry(curve,N*2,1,10,false);const pa=tg.attributes.position;
      // jari-jari mengecil ke ekor: skala ulang terhadap titik kurva
      for(let i=0;i<pa.count;i++){const seg=Math.floor(i/11),u=seg/(N*2),c=curve.getPointAt(Math.min(1,u)),r=16*(1-u*.8);const v=new Vector3().fromBufferAttribute(pa,i).sub(c).multiplyScalar(r);pa.setXYZ(i,c.x+v.x,c.y+v.y,c.z+v.z)}
      tg.computeVertexNormals();tube=new Mesh(tg,bodyMat);S.add(tube);
      head.position.copy(pts[0]);const dir=pts[0].clone().sub(pts[1]);head.rotation.z=Math.atan2(dir.y,dir.x);head.rotation.y=-Math.atan2(dir.z,Math.hypot(dir.x,dir.y))*.6;
      mane.forEach(m=>{const p=pts[m.i];m.sp.position.set(p.x,p.y,p.z+14*(1-m.i/N));m.sp.rotation.set(0,0,Math.atan2(dir.y,dir.x))});
      if(T>.35&&T<1.3)for(let j=0;j<4;j++){const s=spr(j%2?0xff7a1a:0xffd23f,rnd(24,48),.95);const hp=pts[0].clone().add(dir.clone().normalize().multiplyScalar(36));s.position.copy(hp);S.add(s);
        const v=dir.clone().normalize().multiplyScalar(rnd(200,380)).add(new Vector3(rnd(-60,60),rnd(-60,60),rnd(-200,-80)));upd.push(d=>{s.position.addScaledVector(v,d);s.material.opacity-=d*1.6;s.scale.multiplyScalar(1+d*.9)})}});
  }
  else{R.dispose();cv.remove();return false}

  function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;t+=dt;frames++;
    if(frames>3&&frames<20){slowSum+=dt;if(frames===19&&slowSum/16>.045)slow=true}// HP terlalu berat: efek berikutnya pakai versi canvas
    for(let i=0;i<upd.length;i++)upd[i](dt,t);
    cv.style.opacity=t>dur-.25?Math.max(0,(dur-t)/.25):1;R.render(S,cam);
    if(t<dur)requestAnimationFrame(frame);else{S.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose())}});R.dispose();R.forceContextLoss&&R.forceContextLoss();cv.remove()}}
  requestAnimationFrame(frame);return true}
