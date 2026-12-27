'use strict';
/* FIFO simulation. Semua angka keseimbangan game ada di SHIFTS dan PTS. */
const SHIFTS=[
  {n:'Morning shift',d:'Learn the flow with hints. No damaged cases.',time:180,goal:5,dmg:0,suv:0,wait:75,hint:true},
  {n:'Afternoon shift',d:'Dual-motor SUVs join the plan and some cases arrive torn.',time:180,goal:7,dmg:.1,suv:.35,wait:55,hint:false},
  {n:'Night shift',d:'Higher target, more damage, shorter dock time.',time:180,goal:9,dmg:.15,suv:.4,wait:40,hint:false}
];
const PTS={car:100,fifo:10,hold:15,lifo:-25,waste:-20,late:-30,bad:-40,stop:-1};
const FIT=2.2, STOP_OK=60; // detik per part di assembly, batas line stop untuk bintang ketiga
const T={bat:'Battery',mot:'Motor',sea:'Seats',bod:'Body',whl:'Wheels'};
const HATCH=['bat','mot','sea','bod','whl'], SUV=['bat','mot','mot','sea','bod','whl'];
const PAINT=['#ffffff','#e2492f','#3f8fe0','#ffc72e','#8fd16a','#49545e'];
const CONT=['#2f74b8','#b5472f','#2b7a30','#5b4a9c'];

const $=id=>document.getElementById(id), rnd=n=>Math.floor(Math.random()*n);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const icon=t=>`<svg aria-hidden="true"><use href="#i-${t}"/></svg>`;
const crate=(c,x='')=>`<span class="cr t-${c.t} ${c.bad?'dmg':''} ${x}">${icon(c.t)}<b>Lot ${c.lot}</b></span>`;
const mini=t=>`<span class="mn t-${t}">${icon(t)}</span>`;
const store={get(k){try{return localStorage.getItem('fifo-'+k)}catch{return null}},set(k,v){try{localStorage.setItem('fifo-'+k,v)}catch{}}};

/* ---------- Elemen tetap ---------- */
const docksEl=[$('dock0'),$('dock1')], kitsEl=[$('kit0'),$('kit1')];
$('lane').innerHTML=Array.from({length:6},(_,i)=>`<button type="button" data-lane="${i}"></button>`).join('');
$('rack').innerHTML=Array.from({length:18},(_,i)=>`<button type="button" data-slot="${i}"></button>`).join('');
kitsEl.forEach((k,i)=>k.innerHTML=`<div class="hd"></div><div class="ks"></div><button type="button" data-kit="${i}">Supply to line</button>`);
const laneEl=[...$('lane').children], slotEl=[...$('rack').children];
const put=(el,html)=>{if(el._h!==html){el._h=html;el.innerHTML=html}};
const label=(el,t)=>{if(el._l!==t){el._l=t;el.setAttribute('aria-label',t)}};

/* ---------- Keadaan ---------- */
let S, shift=0, running=false, paused=false, hints=true, msgT=0;
let musicOn=store.get('music')!=='0', sfxOn=(store.get('sfx')??(store.get('mute')==='1'?'0':'1'))!=='0';
const sfx=Sound.play;

function order(i){
  while(S.orders.length<=i){
    const suv=Math.random()<S.L.suv;
    S.orders.push({no:S.orders.length+1,suv,paint:PAINT[rnd(PAINT.length)],parts:suv?SUV:HATCH});
  }
  return S.orders[i];
}
const newKit=()=>{const o=order(S.kitNo++);return{o,busy:false,s:o.parts.map(t=>({t,st:'need',c:null}))}};
function newContainer(){
  while(S.pool.length<6)S.pool.push(...shuffle([...order(S.supNo++).parts]));
  const lot=S.lot++, cases=shuffle(S.pool.splice(0,6)).map(t=>({t,lot,bad:Math.random()<S.L.dmg}));
  return{lot,cases,open:false,wait:S.L.wait,color:CONT[lot%CONT.length],move:1};
}
function reset(n){
  shift=n;
  S={L:SHIFTS[n],time:SHIFTS[n].time,score:0,cars:0,picks:0,good:0,stop:0,late:0,began:false,
    orders:[],kitNo:0,supNo:3,pool:[],lot:4,lane:Array(6).fill(null),rack:Array(18).fill(null),sel:null,
    docks:[null,null],next:[0,5],kits:[],line:{kit:null,buf:null,res:false,i:0,t:0}};
  // Stok awal: bahan untuk tiga mobil pertama, dari lot 1 sampai 3
  const spots=shuffle([...Array(18).keys()]);
  [0,1,2].flatMap(i=>order(i).parts).forEach(t=>{S.rack[spots.pop()]={c:{t,lot:1+rnd(3),bad:false},st:'ok'}});
  S.kits=[newKit(),newKit()];
  S.docks[0]=newContainer();S.docks[0].move=0;S.next[0]=null;
  $('fx').innerHTML='';$('cargo').innerHTML='';
  V={dock:vehicle('#ffc72e',docksEl[1]),put:vehicle('#ff9d2e',laneEl[4]),pick:vehicle('#8fd16a',slotEl[16]),tug:vehicle('#ffc72e',kitsEl[0])};
  hints=S.L.hint;tools();draw();
}

/* ---------- Kendaraan ---------- */
let V={};
// Forklift selalu di lantai section asalnya. h = tinggi muatan dari lantai itu, minus berarti diturunkan ke section di bawahnya
function spot(el,home){
  const m=$('map').getBoundingClientRect(), r=el.getBoundingClientRect(), f=home.getBoundingClientRect().bottom-m.top-9;
  return{x:r.left+r.width/2-m.left,f,h:f-(r.bottom-m.top)};
}
function vehicle(color,home){
  const el=document.createElement('div');el.className='v';
  el.innerHTML=`<div class="fl"><svg class="b" style="--vc:${color}"><use href="#truck"/></svg><i class="mast"></i><i class="fork"></i></div>`;
  $('fx').append(el);
  const ld=document.createElement('div'), sec=home.closest('.sec'), p=spot(home,sec);
  ld.className='ld';$('cargo').append(ld);
  return{el,sec,fl:el.firstChild,ld,mast:el.querySelector('.mast'),fork:el.querySelector('.fork'),q:[],j:null,x:p.x,f:p.f,h:0,dir:1};
}
const mix=(a,b,k)=>a+(b-a)*k, ease=k=>k<.5?2*k*k:1-((2-2*k)**2)/2;
function start(v,to){
  const p=spot(typeof to==='function'?to():to,v.sec), m=$('map');
  v.a={x:v.x,f:v.f,h:v.h};v.t=0;
  v.len=.3+1.1*Math.hypot(p.x-v.x,p.h/2)/Math.hypot(m.clientWidth,m.clientHeight*.6);
  if(Math.abs(p.x-v.x)>6)v.dir=p.x>v.x?1:-1;
}
function drive(v,dt){
  if(!v.j){v.j=v.q.shift();if(!v.j){v.h=Math.max(0,v.h-dt*260);return}v.p=0;start(v,v.j.a)}
  v.t+=dt;
  const to=v.p?v.j.b:v.j.a, p=spot(typeof to==='function'?to():to,v.sec), k=Math.min(1,v.t/v.len), on=(a,b)=>ease(Math.max(0,Math.min(1,(k-a)/(b-a))));
  // Turunkan garpu, jalan di lantai, baru angkat: muatan tidak menyapu peti lain
  v.f=p.f;v.x=mix(v.a.x,p.x,on(v.a.h>4?.2:0,.72));
  v.h=k<.5?mix(v.a.h,0,on(0,.22)):mix(0,p.h,on(.72,1));
  if(v.t>=v.len+.12){
    if(!v.p){v.j.pick();v.ld.className='ld'+(v.j.wide?' wide':'');v.ld.innerHTML=`<div>${v.j.html}</div>`;v.p=1;start(v,v.j.b)}
    else{const j=v.j;v.j=null;v.ld.innerHTML='';v.ld.className='ld';v.h=Math.max(0,v.h);j.drop()}
  }
}
function place(v){
  const css=getComputedStyle(document.documentElement), s=+css.getPropertyValue('--vs')||1, l=+css.getPropertyValue('--ls')||1;
  v.el.style.transform=`translate(${v.x}px,${v.f}px) scale(${s})`;
  v.fl.style.transform=`scaleX(${v.dir})`;
  v.ld.style.transform=`translate(${v.x}px,${v.f-v.h-2}px) scale(${l})`;
  const h=Math.max(0,v.h)/s;
  v.fork.style.bottom=h+1+'px';v.mast.style.height=Math.max(58,h+44)+'px';
}

/* ---------- Pesan ---------- */
function say(t,kind='',hold=2.6){$('say').textContent=t;$('say').className=kind;msgT=hold}
function points(n){S.score+=n}

/* ---------- Aksi pemain ---------- */
function openDock(i){
  const c=S.docks[i];
  if(!c||c.move||c.open)return;
  c.open=true;sfx('door');say(`Unloading container lot ${c.lot} to the handover lane.`);
}
function tapLane(i){
  const l=S.lane[i];
  if(!l||l.st!=='ok')return;
  if(S.sel===i){
    const j=S.rack.findIndex(r=>!r);
    if(j<0)return sfx('no'),say('The rack is full. Pick parts for a kit first.','bad');
    return putAway(j);
  }
  S.sel=i;sfx('scan');
  say(l.c.bad?`This ${T[l.c.t]} case is torn. Send it to the hold area.`:`${T[l.c.t]}, lot ${l.c.lot}: choose an empty rack slot.`);
}
function putAway(j){
  const i=S.sel,c=S.lane[i].c;
  S.lane[i].st='out';S.sel=null;S.rack[j]={c,st:'res'};sfx('tap');
  V.put.q.push({a:laneEl[i],b:slotEl[j],html:crate(c),pick(){S.lane[i]=null},drop(){S.rack[j].st='ok';sfx('rack')}});
}
function toHold(){
  if(S.sel===null)return sfx('no'),say('Tap a torn case at handover first, then the hold area.');
  const i=S.sel,c=S.lane[i].c;
  S.lane[i].st='out';S.sel=null;sfx('tap');
  V.put.q.push({a:laneEl[i],b:$('hold'),html:crate(c),pick(){S.lane[i]=null},drop(){
    S.pool.unshift(c.t);
    if(c.bad){points(PTS.hold);sfx('good');say(`Good catch. Supplier claim opened for the ${T[c.t]} case. +15`,'good')}
    else{points(PTS.waste);sfx('bad');say(`That ${T[c.t]} case was fine. −20`,'bad')}
  }});
}
function pickCase(j){
  const r=S.rack[j];
  if(!r||r.st!=='ok')return;
  const c=r.c;
  let to=null,k=0;
  for(;k<2&&!to;k++)if(!S.kits[k].busy)to=S.kits[k].s.find(s=>s.t===c.t&&s.st==='need');
  if(!to)return sfx('no'),say(`No open kit needs ${T[c.t]} right now. Check the lists at P Point.`);
  k--;
  const old=Math.min(...S.rack.filter(x=>x&&x.st==='ok'&&x.c.t===c.t).map(x=>x.c.lot));
  S.picks++;
  if(c.lot<=old){S.good++;points(PTS.fifo);sfx('good');say(`FIFO pick: ${T[c.t]} lot ${c.lot}. +10`,'good',1.4)}
  else{points(PTS.lifo);sfx('bad');say(`FIFO broken: lot ${c.lot} left while ${T[c.t]} lot ${old} is still on the rack. −25`,'bad',4)}
  r.st='out';to.st='res';
  // Sel kit digambar ulang tiap berubah, jadi dicari lagi setiap saat
  const kit=S.kits[k],at=kit.s.indexOf(to),cell=()=>kitsEl[k].children[1].children[at]||kitsEl[k];
  V.pick.q.push({a:slotEl[j],b:cell,html:crate(c),pick(){S.rack[j]=null},drop(){to.st='ok';to.c=c;sfx(ready(kit)?'ready':'thud')}});
}
const ready=k=>!k.busy&&k.s.every(s=>s.st==='ok');
const sideFree=()=>!S.line.buf&&!S.line.res;
function supply(i){
  const k=S.kits[i];
  if(!ready(k)||!sideFree())return;
  k.busy=true;S.line.res=true;sfx('horn');
  say(`Kit for car ${k.o.no} is on its way to line-side.`,'good');
  V.tug.q.push({a:kitsEl[i],b:$('buf'),wide:true,html:k.s.map(s=>mini(s.t)).join(''),pick(){S.kits[i]=newKit()},drop(){S.line.buf=k;S.line.res=false;sfx('thud')}});
}

/* Langkah berikutnya yang paling berguna, dipakai untuk petunjuk */
function next(){
  const L=S.lane.findIndex(l=>l&&l.st==='ok'&&l.c.bad);
  if(L>=0)return S.sel===L?[$('hold'),'Send the torn case to the hold area.']:[laneEl[L],'This case is torn. Tap it.'];
  const k=S.kits.findIndex(ready);
  if(k>=0&&sideFree())return[kitsEl[k].lastChild,`Kit for car ${S.kits[k].o.no} is complete. Supply it to the line.`];
  for(const q of S.kits)if(!q.busy)for(const s of q.s)if(s.st==='need'){
    let b=-1;S.rack.forEach((r,j)=>{if(r&&r.st==='ok'&&r.c.t===s.t&&(b<0||r.c.lot<S.rack[b].c.lot))b=j});
    if(b>=0)return[slotEl[b],`Pick ${T[s.t]} for car ${q.o.no}. Lot ${S.rack[b].c.lot} is the oldest on the rack.`];
  }
  const free=S.rack.findIndex(r=>!r);
  if(free>=0){
    if(S.sel!==null)return[slotEl[free],'Put the case into an empty rack slot.'];
    const i=S.lane.findIndex(l=>l&&l.st==='ok');
    if(i>=0)return[laneEl[i],'Tap a case at handover to put it away.'];
  }
  const d=S.docks.map((c,i)=>[c,i]).filter(([c])=>c&&!c.open&&!c.move).sort((a,b)=>a[0].lot-b[0].lot)[0];
  if(d)return[docksEl[d[1]],`Unload container lot ${d[0].lot}. It arrived first.`];
  return[null,'Forklifts are working. Plan your next pick.'];
}

/* ---------- Simulasi ---------- */
function tick(dt){
  if(S.time<=10&&Math.ceil(S.time)!==Math.ceil(S.time-dt))sfx('tick');
  S.time-=dt;msgT-=dt;
  // Dock
  S.docks.forEach((c,i)=>{
    if(!c){S.next[i]-=dt;if(S.next[i]<=0){S.docks[i]=newContainer();sfx('truck')}return}
    if(c.move>0)c.move=Math.max(0,c.move-dt*.9);
    else if(c.gone!==undefined){c.gone+=dt*.9;if(c.gone>=1){S.docks[i]=null;S.next[i]=4}}
    else if(!c.open){c.wait-=dt;if(c.wait<=0){c.wait=S.L.wait;S.late++;points(PTS.late);sfx('fee');say(`Container lot ${c.lot} waited too long. Demurrage fee −30`,'bad',4)}}
  });
  if(!V.dock.j&&!V.dock.q.length){
    const free=S.lane.findIndex(l=>!l);
    const i=S.docks.map((c,i)=>i).filter(i=>S.docks[i]?.open&&S.docks[i].cases.length).sort((a,b)=>S.docks[a].lot-S.docks[b].lot)[0];
    if(free>=0&&i!==undefined){
      const c=S.docks[i],x=c.cases[c.cases.length-1];
      S.lane[free]={c:x,st:'res'};
      V.dock.q.push({a:docksEl[i],b:laneEl[free],html:crate(x),pick(){c.cases.pop();if(!c.cases.length)c.gone=0},drop(){S.lane[free].st='ok';sfx('thud')}});
    }
  }
  for(const k in V)drive(V[k],dt);
  // Lini perakitan
  const A=S.line;
  if(!A.kit&&A.buf){A.kit=A.buf;A.buf=null;A.i=0;A.t=0;S.began=true}
  if(A.kit){
    A.t+=dt;
    if(A.i<A.kit.s.length){
      if(A.t>=FIT){
        const c=A.kit.s[A.i++].c;A.t=0;sfx({bod:'clang',whl:'wrench'}[c.t]||'drill');
        if(c.bad){A.t=-4;points(PTS.bad);say(`Damaged ${T[c.t]} reached the line. Rework stops the station. −40`,'bad',4)}
      }
    }else if(A.t>=1.5){
      A.kit=null;S.cars++;points(PTS.car);S.halt=0;sfx('car');
      say(S.cars===S.L.goal?`Target reached: ${S.cars} cars. Keep going for a higher score.`:`Car ${S.cars} rolled off the line. +100`,'good');
    }
  }else if(S.began){
    S.stop+=dt;S.score+=PTS.stop*dt;
    S.halt=(S.halt||0)+dt;if(S.halt>=1.2&&S.halt-dt<1.2)sfx('alarm');
  }
  if(S.time<=0){S.time=0;finish()}
}

/* ---------- Gambar ---------- */
function carSvg(o){
  const b=o.suv
    ?'M14 100V76q0-12 14-15l30-7 26-36q5-7 14-7h112q12 0 19 9l24 33 32 6q15 3 15 18v23z'
    :'M14 100V82q0-13 15-17l34-8q34-37 84-37 50 0 82 35l44 9q18 4 18 20v16z';
  const w=o.suv
    ?'M74 54l20-28q3-5 9-5h46v33zM159 21h48q7 0 11 6l19 27h-78z'
    :'M80 56q30-26 66-27v27zM156 29q38 1 62 27h-62z';
  const m=x=>`<path fill="#8b62d6" d="M${x-13} 86h26v20h-26z"/><path stroke="#fff" stroke-width="3" d="M${x-6} 90v12M${x} 90v12M${x+6} 90v12"/>`;
  const wh=x=>`<circle cx="${x}" cy="106" r="23" fill="#10240f"/><circle cx="${x}" cy="106" r="13" fill="#dfe6da"/><path stroke="#6c7a68" stroke-width="3" d="M${x} 95v22M${x-11} 106h22"/>`;
  const seat=x=>`<path fill="#c2452d" d="M${x} 44q8-3 11 4l6 26h20q5 0 5 5v7H${x+8}q-5 0-6-5z"/>`;
  return`<svg viewBox="0 0 305 130" aria-hidden="true"><path fill="#7d8f79" d="M22 102h262v9H22z"/><path fill="#5b6b55" d="M62 98h16v16H62zM224 98h16v16h-16z"/>
  <g data-t="bat"><path fill="#1d5fc0" d="M100 92h102v18H100z"/><path fill="#7fb0f2" d="M106 96h20v10h-20zM130 96h20v10h-20zM154 96h20v10h-20zM178 96h18v10h-18z"/></g>
  <g data-t="mot">${m(232)}</g>${o.suv?`<g data-t="mot">${m(70)}</g>`:''}
  <g data-t="sea">${seat(104)}${seat(166)}</g>
  <g data-t="bod"><path fill="${o.paint}" stroke="#0c2c14" stroke-width="2.500" stroke-linejoin="round" fill-rule="evenodd" d="${b}${w}"/><path fill="#bfe3ee73" d="${w}"/><path fill="#0002" d="M14 88h278v12H14z"/><path stroke="#0004" stroke-width="2.500" fill="none" d="M152 58v40"/><path fill="#fff6c9" d="M14 74h13v8H14z"/><path fill="#d6331f" d="M281 72h11v9h-11z"/><path fill="#0005" d="M162 66h16v4h-16z"/></g>
  <g data-t="whl">${wh(70)}${wh(232)}</g></svg>`;
}
const fmt=s=>`${Math.floor(Math.ceil(s)/60)}:${String(Math.ceil(s)%60).padStart(2,'0')}`;
const acc=()=>S.picks?Math.round(100*S.good/S.picks):100;

function draw(){
  $('h-time').textContent=fmt(S.time);$('h-time').parentNode.className=S.time<=20?'bad':'';
  $('h-cars').textContent=`${S.cars}/${S.L.goal}`;
  $('h-fifo').textContent=acc()+'%';$('h-fifo').parentNode.className=acc()<90?'bad':'';
  $('h-stop').textContent=Math.floor(S.stop)+' s';
  $('h-score').textContent=Math.round(S.score);

  S.docks.forEach((c,i)=>{
    const el=docksEl[i];
    if(!c){put(el,'<span class="none">Next truck is on its way</span>');label(el,'Empty dock');return}
    put(el,`<span class="rig" style="--cc:${c.color}"><span class="cont"><b>Lot ${c.lot}<em>${c.open?'Unloading':'Unload'}</em></b><span class="in2">${c.cases.map(x=>mini(x.t)).join('')}</span><span class="bar"><i></i></span></span><svg class="cab"><use href="#cab"/></svg><span class="wh1"></span></span>`);
    label(el,`Container lot ${c.lot}, ${c.cases.length} cases, ${c.open?'unloading':'tap to unload'}`);
    el.firstChild.style.transform=`translateX(${-(c.move||c.gone||0)*130}%)`;
    const b=el.querySelector('.bar i'),k=c.open?0:c.wait/S.L.wait;b.style.width=k*100+'%';b.className=k<.3?'low':'';
  });
  S.lane.forEach((l,i)=>{
    const on=l&&l.st!=='res';
    put(laneEl[i],on?crate(l.c,l.st==='out'?'gone':''):'');
    laneEl[i].className=S.sel===i?'sel':'';
    label(laneEl[i],on?`Handover: ${T[l.c.t]} lot ${l.c.lot}${l.c.bad?', torn':''}`:'Handover: empty');
  });
  $('rack').className=S.sel!==null?'aim':'';
  S.rack.forEach((r,j)=>{
    const on=r&&r.st!=='res';
    put(slotEl[j],on?crate(r.c,r.st==='out'?'gone':''):'');
    slotEl[j].className=r?'':'free';
    label(slotEl[j],`Rack ${'CBA'[Math.floor(j/6)]}${j%6+1}: `+(on?`${T[r.c.t]} lot ${r.c.lot}${r.c.bad?', torn':''}`:r?'reserved':'empty'));
  });
  S.kits.forEach((k,i)=>{
    const [hd,ks,bt]=kitsEl[i].children, ok=ready(k), left=k.s.filter(s=>s.st!=='ok').length;
    put(hd,`<i style="background:${k.o.paint}"></i>Car ${k.o.no}: ${k.o.suv?'SUV':'Hatchback'}`);
    put(ks,k.s.map(s=>s.st==='ok'?crate(s.c):`<span class="need t-${s.t} ${s.st}">${icon(s.t)}${T[s.t]}</span>`).join(''));
    const t=k.busy?'On the way':!ok?`${left} part${left>1?'s':''} to go`:sideFree()?'Supply to line':'Line-side is full';
    if(bt.textContent!==t)bt.textContent=t;
    bt.disabled=!ok||!sideFree();
  });
  const A=S.line, a=$('andon');
  put($('buf'),A.buf?A.buf.s.map(s=>mini(s.t)).join(''):'');
  const rework=A.kit&&A.t<0, st=!A.kit?(S.began?'r':'y'):rework?'y':'';
  a.className=st;a.textContent=!A.kit?(S.began?'Line stop':'Waiting for kit'):rework?'Rework':'Running';
  put($('car'),A.kit?carSvg(A.kit.o):'');
  let out=0;
  if(A.kit){
    const g=[...$('car').querySelectorAll('g[data-t]')], done=A.kit.s.slice(0,A.i).map(s=>s.t);
    g.forEach(e=>{const n=done.indexOf(e.dataset.t);e.classList.toggle('on',n>=0);if(n>=0)done.splice(n,1)});
    if(A.i>=A.kit.s.length)out=Math.max(0,(A.t-.4)/1.1);
  }
  $('car').style.transform=`translateX(${-(out**2)*150}%)`;
  const w=A.kit&&A.i<A.kit.s.length&&A.t>0?Math.sin(Math.min(1,A.t/FIT)*Math.PI):0;
  $('arm1').style.transform=`rotate(${-14*w}deg)`;$('arm2').style.transform=`rotate(${26*w}deg)`;
  $('belt').style.backgroundPositionX=-(out*300)+'px';
  for(const k in V)place(V[k]);

  document.querySelectorAll('.tip').forEach(e=>e.classList.remove('tip'));
  if(running&&!paused){
    const [el,t]=next();
    if(hints&&el)el.classList.add('tip');
    if(msgT<=0){$('say').className='';const s=hints?t:'Unload, put away, pick the lowest lot, then supply complete kits.';if($('say').textContent!==s)$('say').textContent=s}
  }
}

/* ---------- Layar awal dan hasil ---------- */
const best=n=>{const b=store.get('best'+n);return b?`Best ${b}`:`Target ${SHIFTS[n].goal} cars`};
function menu(){
  running=false;Sound.quiet();$('over').hidden=false;
  $('box').innerHTML=`<h2>Keep the EV line running</h2><p>Unload Knock-Down containers, store the cases, pick the oldest lot first and supply complete kits so the plant can build cars.</p>
  <div class="picks">${SHIFTS.map((s,i)=>`<button type="button" data-go="${i}">${s.n}<small>${s.d}</small><em>${best(i)}</em></button>`).join('')}</div>`;
}
function finish(){
  running=false;
  const score=Math.round(S.score), won=S.cars>=S.L.goal, stars=[won,won&&acc()>=95,won&&S.stop<=STOP_OK].filter(Boolean).length;
  const old=store.get('best'+shift), rec=old===null||score>+old;
  if(rec)store.set('best'+shift,score);
  Sound.quiet();sfx(won?'win':'lose');
  $('over').hidden=false;
  $('box').innerHTML=`<h2>${won?'Shift target reached':`${S.L.goal-S.cars} car${S.L.goal-S.cars>1?'s':''} short of target`}</h2>
  <div class="stars" role="img" aria-label="${stars} of 3 stars">${[0,1,2].map(i=>`<svg class="${i<stars?'on':''}" viewBox="0 0 24 24"><path d="m12 2 3 6.700 7.300.8-5.400 4.900 1.500 7.200L12 18l-6.400 3.600 1.500-7.200L1.700 9.500 9 8.700z"/></svg>`).join('')}</div>
  <p>Stars: reach the target, keep FIFO at 95% or better, and hold line stop to ${STOP_OK} seconds.</p>
  <dl class="sum"><div><dt>Cars built</dt><dd>${S.cars} of ${S.L.goal}</dd></div><div><dt>FIFO accuracy</dt><dd>${acc()}% of ${S.picks} picks</dd></div><div><dt>Line stop</dt><dd>${Math.floor(S.stop)} s</dd></div><div><dt>Demurrage fees</dt><dd>${S.late}</dd></div><div><dt>Score${rec?' (new best)':''}</dt><dd>${score}</dd></div></dl>
  <div class="row">${won&&shift<2?`<button type="button" data-go="${shift+1}">Start ${SHIFTS[shift+1].n.toLowerCase()}</button>`:''}<button type="button" data-go="${shift}">Play again</button><button type="button" data-menu>Choose shift</button></div>`;
}
function go(n){reset(n);$('over').hidden=true;running=true;paused=false;msgT=0;tools();Sound.begin(n);if(innerWidth>860)scrollTo(0,0);else $('game').scrollIntoView({block:'start'})}
function pause(p){
  if(!running)return;
  paused=p;tools();Sound.pause(p);$('over').hidden=!p;
  if(p)$('box').innerHTML=`<h2>Paused</h2><p>The plant waits for you.</p><div class="row"><button type="button" data-resume>Resume</button><button type="button" data-go="${shift}">Restart shift</button><button type="button" data-menu>Choose shift</button></div>`;
}
function tools(){
  const set=(id,on,a)=>{$(id).textContent=`${a} ${on?'on':'off'}`;$(id).setAttribute('aria-pressed',on)};
  set('hint',hints,'Hints');set('mus',musicOn,'Music');set('snd',sfxOn,'SFX');$('pause').textContent=paused?'Resume':'Pause';
}

/* ---------- Kontrol ---------- */
$('map').addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||!running||paused)return;
  const d=b.dataset;
  if(b.classList.contains('dock'))openDock(docksEl.indexOf(b));
  else if(d.lane)tapLane(+d.lane);
  else if(d.slot){const j=+d.slot;if(S.rack[j])pickCase(j);else if(S.sel!==null)putAway(j)}
  else if(d.kit)supply(+d.kit);
  else if(b.id==='hold')toHold();
});
$('box').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.go)go(+b.dataset.go);
  else if('menu' in b.dataset){paused=false;tools();menu()}
  else if('resume' in b.dataset)pause(false);
});
$('hint').onclick=()=>{hints=!hints;msgT=0;tools()};
const audio=()=>{store.set('music',musicOn?'1':'0');store.set('sfx',sfxOn?'1':'0');Sound.set(musicOn,sfxOn);tools()};
$('mus').onclick=()=>{musicOn=!musicOn;audio()};
$('snd').onclick=()=>{sfxOn=!sfxOn;audio();sfx('tap')};
$('pause').onclick=()=>pause(!paused);
addEventListener('keydown',e=>{
  if(e.key==='Escape'&&S.sel!==null&&!paused)S.sel=null;
  else if(e.key==='p'||e.key==='P')pause(!paused);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running&&!paused)pause(true)});

$('demo').innerHTML=[['Lot 3 leaves first: correct','',3,5,8],['Lot 8 leaves first: older lots stay behind','no',8,3,5]].map(([t,c,...l])=>
  `<div class="${c}"><strong>${t}</strong>${l.map((n,i)=>crate({t:'bat',lot:n},i?'':'out')).join('')}</div>`).join('');

let last=0;
function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;
  if(running&&!paused){tick(dt);draw();if(running)Sound.run(Object.values(V).filter(v=>v.j).length,S.time<=20)}
  requestAnimationFrame(frame);
}
Sound.set(musicOn,sfxOn);reset(0);menu();
addEventListener('resize',()=>{if(!running||paused)draw()});
requestAnimationFrame(frame);
