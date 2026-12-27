'use strict';
/* Musik dan efek suara, semuanya dibuat langsung oleh browser (Web Audio), tanpa file audio. */
const Sound=(()=>{
  let ac,out,mus,fx,motor,noiseBuf,music=true,sfxOn=true,step=0,at=0,shift=0;
  const VOL={music:.42,sfx:2.3};

  function boot(ctx){
    ac=ctx;
    out=ac.createDynamicsCompressor();out.threshold.value=-14;out.ratio.value=5;out.connect(ac.destination);
    mus=ac.createGain();fx=ac.createGain();mus.connect(out);fx.connect(out);
    mus.gain.value=music?VOL.music:0;fx.gain.value=sfxOn?VOL.sfx:0;
    noiseBuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
    const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    // Dengung motor listrik forklift, volumenya mengikuti jumlah forklift yang jalan
    const o=ac.createOscillator(),o2=ac.createOscillator(),f=ac.createBiquadFilter();
    motor=ac.createGain();motor.gain.value=0;
    o.type='sawtooth';o.frequency.value=74;o2.type='triangle';o2.frequency.value=223;f.type='lowpass';f.frequency.value=420;
    o.connect(f);o2.connect(f);f.connect(motor).connect(fx);o.start();o2.start();
  }
  function env(g,t,v,d,a=.005){g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+d)}
  function tone(f,d,{at:w=0,v=.2,type='triangle',to=0,bus=fx,t=ac.currentTime+w,a}={}){
    const o=ac.createOscillator(),g=ac.createGain();
    o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);
    env(g,t,v,d,a);o.connect(g).connect(bus);o.start(t);o.stop(t+d+.02);
  }
  function hiss(d,{at:w=0,v=.2,f=1200,to=0,q=.8,type='bandpass',bus=fx,t=ac.currentTime+w,a}={}){
    const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();
    s.buffer=noiseBuf;s.loop=true;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);if(to)b.frequency.exponentialRampToValueAtTime(to,t+d);
    env(g,t,v,d,a);s.connect(b).connect(g).connect(bus);s.start(t,Math.random()*.5);s.stop(t+d+.02);
  }

  const FX={
    scan(){tone(1760,.07,{type:'square',v:.1});tone(2349,.09,{type:'square',v:.1,at:.07})},
    tap(){tone(620,.08,{v:.32})},
    no(){tone(240,.1,{type:'square',v:.07});tone(200,.12,{type:'square',v:.07,at:.11})},
    truck(){tone(92,.8,{type:'sawtooth',v:.1,to:58,a:.08});hiss(.55,{v:.22,f:3200,to:900,at:.55})},
    door(){tone(190,.22,{type:'square',v:.09,to:95});hiss(.3,{v:.35,f:700,q:2});tone(420,.35,{v:.1,at:.12,to:380});tone(633,.3,{v:.07,at:.12})},
    thud(){tone(130,.16,{type:'sine',v:.5,to:52});hiss(.07,{v:.16,f:900})},
    rack(){tone(150,.14,{type:'sine',v:.4,to:60});tone(880,.12,{v:.06,at:.02});tone(1320,.1,{v:.04,at:.02})},
    good(){tone(784,.1,{v:.2});tone(1175,.18,{v:.2,at:.08})},
    bad(){tone(196,.18,{type:'sawtooth',v:.14});tone(147,.32,{type:'sawtooth',v:.14,at:.16})},
    ready(){[659,784,988].forEach((f,i)=>tone(f,.2,{v:.17,at:i*.08}))},
    horn(){for(const w of[0,.2]){tone(415,.15,{type:'square',v:.08,at:w});tone(523,.15,{type:'square',v:.07,at:w})}},
    drill(){tone(310,.3,{type:'sawtooth',v:.17,to:520});hiss(.3,{v:.32,f:2600,q:3})},
    clang(){tone(110,.25,{type:'sine',v:.5,to:55});tone(523,.45,{v:.1});tone(787,.4,{v:.08});hiss(.1,{v:.3,f:1500})},
    wrench(){for(let i=0;i<6;i++){hiss(.04,{v:.3,f:1900,q:2,at:i*.055});tone(170,.04,{type:'square',v:.1,at:i*.055})}},
    car(){tone(220,1.1,{v:.13,to:880,a:.15});tone(330,1.1,{type:'sine',v:.1,to:1320,a:.15});[523,659,784,1047].forEach((f,i)=>tone(f,.26,{v:.17,at:i*.1}))},
    alarm(){for(const w of[0,.32]){tone(740,.15,{type:'square',v:.07,at:w});tone(587,.15,{type:'square',v:.07,at:w+.16})}},
    fee(){tone(330,.16,{type:'square',v:.09});tone(262,.16,{type:'square',v:.09,at:.17});tone(196,.34,{type:'square',v:.09,at:.34})},
    tick(){tone(1200,.07,{type:'square',v:.2})},
    start(){hiss(.45,{v:.35,f:2900,q:12});tone(2900,.45,{type:'sine',v:.18,to:2750})},
    win(){[523,659,784,1047,784,1047].forEach((f,i)=>{tone(f,.3,{v:.2,at:i*.13});tone(f/2,.3,{v:.12,at:i*.13})})},
    lose(){[440,392,349,294].forEach((f,i)=>tone(f,.4,{v:.2,at:i*.2}))}
  };

  /* Musik: 8 birama, melodi pentatonik. Tiap shift punya tempo dan urutan akor sendiri. */
  const BPM=[100,110,122], KEY=[0,2,-3];
  const PROG=[[48,43,45,41],[45,41,48,43],[45,48,43,41]];      // C G Am F, dan variasinya
  const TRI={48:[60,64,67],43:[59,62,67],45:[60,64,69],41:[60,65,69]};
  const PEN=[0,2,4,7,9], _=null;
  const TUNE=[[4,_,5,_,7,_,5,4],[2,_,_,4,_,2,_,_],[0,_,2,_,4,_,5,_],[4,_,_,_,2,_,_,_],[7,_,9,_,7,5,_,4],[5,_,_,4,_,5,_,_],[4,_,2,_,0,_,2,4],[2,_,_,_,_,_,_,_]];
  const hz=m=>440*2**((m+KEY[shift]-69)/12);
  function beat(n,t,len){
    const bar=Math.floor(n/8)%8,s=n%8,root=PROG[shift][bar%4],lap=Math.floor(n/64);
    if(s===0||s===3||s===6)tone(hz(root),len*(s===6?1.6:2.4),{bus:mus,t,v:.3});
    if(s===2||s===6)for(const m of TRI[root])tone(hz(m),len*1.3,{bus:mus,t,v:.055});
    const d=TUNE[bar][s];
    // Putaran genap memakai melodi, putaran ganjil lebih sepi supaya tidak cepat bosan
    if(d!==_&&(lap%2===0||bar>3))tone(hz(72+12*Math.floor(d/5)+PEN[d%5]),len*1.7,{bus:mus,t,v:.12});
    if(s%4===0)tone(120,.13,{bus:mus,t,type:'sine',v:.4,to:45});
    if(s%4===2)hiss(.09,{bus:mus,t,v:.1,f:1800});
    if(s%2)hiss(.035,{bus:mus,t,v:.06,f:7000,type:'highpass'});
  }
  function schedule(until,fast){
    const len=30/BPM[shift]/(fast?1.18:1);
    if(at<ac.currentTime)at=ac.currentTime+.05;
    while(at<until){beat(step,at,len);step++;at+=len}
  }

  const guard=f=>(...a)=>{try{return f(...a)}catch{}};
  return{
    boot,FX,schedule,
    begin:guard(n=>{
      if(!ac){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;boot(new C())}
      ac.resume();shift=n;step=0;at=0;FX.start();
    }),
    play:guard(k=>{if(ac&&sfxOn)FX[k]()}),
    // Dipanggil tiap frame selama permainan berjalan
    run:guard((busy,fast)=>{
      if(!ac)return;
      motor.gain.setTargetAtTime(busy?.012+.006*busy:0,ac.currentTime,.12);
      if(ac.state==='running')schedule(ac.currentTime+.2,fast);
    }),
    quiet:guard(()=>{if(ac)motor.gain.setTargetAtTime(0,ac.currentTime,.05)}),
    pause:guard(p=>{if(ac)p?ac.suspend():ac.resume()}),
    set:guard((m,s)=>{music=m;sfxOn=s;if(ac){mus.gain.setTargetAtTime(m?VOL.music:0,ac.currentTime,.03);fx.gain.setTargetAtTime(s?VOL.sfx:0,ac.currentTime,.03)}})
  };
})();
