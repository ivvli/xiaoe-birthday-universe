(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const defaultWish = '愿你的每一个愿望，都有温柔的回响。\n新的一岁，也要永远自由发光。';
  let config = { name: '小e', age: '', wish: defaultWish, photos: [] };
  Object.assign(config, JSON.parse($('birthday-config').textContent));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = $('cake'), overlay = $('effects'), ctx = overlay.getContext('2d');
  let w = 1, h = 1, dpr = 1, angle = -.2, tilt = -.22, exploded = false, explosionAt = 0, lastTime = 0, drag = null, moved = false;
  let revealTimer;
  let seed = 99;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const colors = ['#ffda43','#ffec99','#68d345','#f51d39','#fc8c16','#27c9dc','#fff3cc','#a029c9','#85ca38','#e33b84','#edc581','#653419'];
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const palette = colors.map(rgb);
  const candies = [], dust = [], stars = [];
  // Three hollow tier surfaces, with staggered candy rings and open space inside.
  const tiers = [{ r: 142, bottom: -105, top: -18, rows: 3, n: 24 }, { r: 104, bottom: -3, top: 66, rows: 3, n: 19 }, { r: 69, bottom: 81, top: 140, rows: 3, n: 14 }];
  for (const tier of tiers) {
    for (let row = 0; row < tier.rows; row++) {
      for (let i = 0; i < tier.n; i++) {
        const a = (i + (row % 2) * .5) / tier.n * Math.PI * 2 + (random() - .5) * .11;
        const r = tier.r + (random() - .5) * 19;
        candies.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: tier.bottom + (tier.top - tier.bottom) * row / (tier.rows - 1) + (random() - .5) * 15, size: 7 + random() * 9, color: Math.floor(random() * colors.length), vx: Math.cos(a) * (115 + random() * 160), vz: Math.sin(a) * (115 + random() * 160), vy: (random() - .3) * 400, phase: random() * 7 });
      }
    }
    // Candy rims make the stepped, airy silhouette readable from above.
    for (let i = 0; i < Math.ceil(tier.n / 2); i++) {
      const a = i / Math.ceil(tier.n / 2) * Math.PI * 2;
      candies.push({ x: Math.cos(a) * (tier.r - 18), z: Math.sin(a) * (tier.r - 18), y: tier.top + 2, size: 5 + random() * 6, color: Math.floor(random() * colors.length), vx: Math.cos(a) * 240, vz: Math.sin(a) * 240, vy: random() * 330, phase: random() * 7 });
    }
  }
  for (let i = 0; i < 420; i++) {
    const y = -110 + random() * 255, r = y < -10 ? 141 : y < 75 ? 104 : 69, a = random() * Math.PI * 2;
    dust.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, size: .3 + random() * 1.1, phase: random() * 7 });
  }
  for (let i = 0; i < 115; i++) stars.push({ x: random(), y: random(), r: .25 + random() * .9, phase: random() * 6.3, spark: i % 13 === 0 });
  for(const b of candies){b.r=b.size;b.color=palette[b.color];let tx,ty;do{tx=random()*1.1-.05;ty=.04+random()*.92;}while(tx>.15&&tx<.85&&ty>.37&&ty<.86);b.tx=tx;b.ty=ty;b.tz=-150+random()*570;b.delay=random()*.25;}
  function layout() {
    const landscape = w > h && h < 500;
    return { cx: w * (landscape ? .48 : .5), cy: h * (landscape ? .59 : .555), scale: Math.min(w / (landscape ? 800 : 420), h / 790, 1.2) };
  }
  function camera(x, y, z) { const c = Math.cos(angle), s = Math.sin(angle), rx = x * c - z * s, rz = x * s + z * c; return [rx, y * Math.cos(tilt) - rz * Math.sin(tilt), y * Math.sin(tilt) + rz * Math.cos(tilt)]; }
  function screen(p, l) { const f = 650 / (650 + p[2]); return { x: l.cx + p[0] * l.scale * f, y: l.cy - p[1] * l.scale * f, scale: l.scale * f }; }
  function setOverlayPosition(element, x, y) { element.style.left = `${x}px`; element.style.top = `${y}px`; }
  class CandyRenderer {
    constructor(canvas) {
      this.canvas=canvas;this.ctx=canvas.getContext('2d');this.sources=[];
      this.sprites=colors.map(color=>{
        const c=document.createElement('canvas');c.width=c.height=80;const s=c.getContext('2d');
        const g=s.createRadialGradient(26,22,1,40,40,36);g.addColorStop(0,'#fffffff0');g.addColorStop(.15,color);g.addColorStop(.48,color+'e8');g.addColorStop(.78,color+'99');g.addColorStop(1,color+'44');s.fillStyle=g;s.beginPath();s.arc(40,40,35,0,Math.PI*2);s.fill();s.strokeStyle=color+'d0';s.lineWidth=1.1;s.stroke();s.fillStyle='#ffffffb0';s.beginPath();s.ellipse(28,24,8,4.5,-.6,0,Math.PI*2);s.fill();s.strokeStyle='#ffffff70';s.lineWidth=1.5;s.beginPath();s.arc(40,40,31,.3,1.45);s.stroke();s.strokeStyle='#fff9c9a0';s.lineWidth=3;s.beginPath();s.arc(40,40,28,.9,2.1);s.stroke();return c;
      });
    }
    setPhotos(sources){this.sources=sources;}
    triangle(image,src,dst){
      const c=this.ctx,[s0,s1,s2]=src,[d0,d1,d2]=dst;
      const sx1=s1[0]-s0[0],sy1=s1[1]-s0[1],sx2=s2[0]-s0[0],sy2=s2[1]-s0[1],det=sx1*sy2-sx2*sy1;
      if(Math.abs(det)<.001)return;
      const dx1=d1.x-d0.x,dy1=d1.y-d0.y,dx2=d2.x-d0.x,dy2=d2.y-d0.y;
      const a=(dx1*sy2-dx2*sy1)/det,b=(dy1*sy2-dy2*sy1)/det,cc=(dx2*sx1-dx1*sx2)/det,d=(dy2*sx1-dy1*sx2)/det;
      c.save();c.beginPath();c.moveTo(d0.x,d0.y);c.lineTo(d1.x,d1.y);c.lineTo(d2.x,d2.y);c.closePath();c.clip();c.transform(a,b,cc,d,d0.x-a*s0[0]-cc*s0[1],d0.y-b*s0[0]-d*s0[1]);c.drawImage(image,0,0);c.restore();
    }
    render(spheres,photos,l,time){
      const c=this.ctx;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
      for(const star of stars){const alpha=.09+(reduced?.17:(1+Math.sin(time*.55+star.phase))*.15);c.globalAlpha=alpha;c.fillStyle='#e8d8ef';const x=star.x*w,y=star.y*h;if(star.spark){const size=star.r*2;c.beginPath();c.moveTo(x-size,y);c.quadraticCurveTo(x,y,x,y-size);c.quadraticCurveTo(x,y,x+size,y);c.quadraticCurveTo(x,y,x,y+size);c.quadraticCurveTo(x,y,x-size,y);c.fill();}else{c.beginPath();c.arc(x,y,star.r,0,6.283);c.fill();}}
      c.globalAlpha=1;
      const objects=[...spheres.map(s=>({...s,type:'sphere'})),...photos.map(p=>({...p,type:'photo'}))].sort((a,b)=>b.p[2]-a.p[2]);
      for(const o of objects){
        const p=screen(o.p,l);
        if(o.type==='photo'){
          const image=this.sources[o.i],width=o.width,height=width*1.28;
          const corners=[[-width/2,height/2],[width/2,height/2],[-width/2,-height/2],[width/2,-height/2]].map(([x,y])=>{const rx=x*Math.cos(o.roll)-y*Math.sin(o.roll),ry=x*Math.sin(o.roll)+y*Math.cos(o.roll);return screen([o.p[0]+rx*Math.cos(o.yaw),o.p[1]+ry,o.p[2]+rx*Math.sin(o.yaw)],l);});
          this.triangle(image,[[0,0],[image.width,0],[0,image.height]],[corners[0],corners[1],corners[2]]);
          this.triangle(image,[[image.width,0],[image.width,image.height],[0,image.height]],[corners[1],corners[3],corners[2]]);
        }else{
          const rx=o.size[0]*p.scale,ry=o.size[1]*p.scale;if(rx<.01||ry<.01)continue;
          const index=palette.findIndex(color=>color.every((v,k)=>v===o.color[k]));
          c.globalAlpha=Math.max(.48,1-(o.p[2]+200)/1200);c.drawImage(this.sprites[Math.max(0,index)],p.x-rx,p.y-ry,rx*2,ry*2);c.globalAlpha=1;
        }
      }
    }
  }
  const renderer = new CandyRenderer(canvas);
  function resize(){const box=$('universe').getBoundingClientRect();w=box.width;h=box.height;dpr=Math.min(devicePixelRatio||1,2);for(const c of [canvas,overlay]){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}ctx.setTransform(dpr,0,0,dpr,0,0);}
  new ResizeObserver(resize).observe($('universe'));
  const originalCards=[{x:-115,y:5,z:-80,roll:.18},{x:74,y:-80,z:-129,roll:-.18},{x:85,y:68,z:-50,roll:.12},{x:-45,y:40,z:78,roll:-.1}];
  function frame(time){
    requestAnimationFrame(frame);if(document.hidden){lastTime=time;return;}const dt=Math.min((time-lastTime)/1000,.05);lastTime=time;const t=time/1000,l=layout(),elapsed=exploded?(time-explosionAt)/1000:0,progress=exploded?smooth(elapsed/3.15):0;
    if(!drag&&!exploded&&!reduced)angle+=dt*.075;
    ctx.clearRect(0,0,w,h);

    const spheres=candies.map(b=>{
      const start=camera(b.x,b.y+(reduced?0:Math.sin(t*.5+b.phase)*1.3),b.z),p=exploded?(reduced?1:smooth((elapsed-b.delay)/3.0)):0;
      const f=650/(650+b.tz),tx=(b.tx*w-l.cx)/(l.scale*f),ty=(l.cy-b.ty*h)/(l.scale*f);
      const drift=exploded&&!reduced?progress:0;
      return {p:[lerp(start[0],tx,p)+Math.sin(t*.25+b.phase)*9*drift,lerp(start[1],ty,p)+Math.cos(t*.3+b.phase)*12*drift,lerp(start[2],b.tz,p)],size:[b.r*(1+p*.32),b.r*(1+p*.32),b.r*(1+p*.32)],color:b.color};
    });
    const candleFade=exploded?1-smooth(elapsed/.65):1;
    if(candleFade>.005){
      const candleColor=rgb('#ffe08b');spheres.push({p:camera(0,169,0),size:[6*candleFade,25*candleFade,6*candleFade],color:candleColor});
      for(let i=0;i<5;i++)spheres.push({p:camera(0,149+i*9,0),size:[6.7*candleFade,4.6*candleFade,6.7*candleFade],color:rgb(i%2?'#ffca6c':'#fff0b7')});
    }
    const cards=renderer.sources.map((_,i)=>{
      const original=originalCards[i],start=camera(original.x,original.y+(reduced?0:Math.sin(t+i)*2),original.z),count=renderer.sources.length;
      const p=exploded?(reduced?1:smooth((elapsed-.35)/2.65)):0;
      let target;
      if(count===4)target=[(i%2?1:-1)*69, i<2?52:-78, -45-(i%2)*12];
      else target=[(i-(count-1)/2)*94,i===1?12:-5,i===1?-80:-18];
      return {p:start.map((v,k)=>lerp(v,target[k],p)),width:lerp(39,count===4?102:111,p),roll:lerp(original.roll,count===4?(i%2?-.07:.07):(i-(count-1)/2)*-.14,p),yaw:lerp(angle*.25,0,p),i};
    });
    renderer.render(spheres,cards,l,t);
    if(!exploded||progress<.8)for(const d of dust){const p=screen(camera(d.x,d.y,d.z),l);ctx.globalAlpha=(.2+.5*(1+Math.sin(t+d.phase))/2)*(1-progress);ctx.fillStyle='#ffefd6';ctx.beginPath();ctx.arc(p.x,p.y,d.r*p.scale,0,6.283);ctx.fill();}ctx.globalAlpha=1;
    const wick=screen(camera(0,198,0),l),flameScale=exploded?1-smooth(elapsed/.32):1;
    if(flameScale>0){const s=wick.scale*flameScale,fx=wick.x+(reduced?0:Math.sin(t*5)*1.2*s),fy=wick.y-8*s;
      const glow=ctx.createRadialGradient(fx,fy,1,fx,fy,42*s);glow.addColorStop(0,'#ffd57c55');glow.addColorStop(.5,'#ffb45d16');glow.addColorStop(1,'#ffb45d00');ctx.fillStyle=glow;ctx.fillRect(fx-45*s,fy-45*s,90*s,90*s);
      ctx.fillStyle='#ffd080';ctx.beginPath();ctx.moveTo(fx,fy-15*s);ctx.bezierCurveTo(fx+11*s,fy,fx+8*s,fy+12*s,fx,fy+12*s);ctx.bezierCurveTo(fx-10*s,fy+10*s,fx-7*s,fy,fx,fy-15*s);ctx.fill();ctx.fillStyle='#fff8d1';ctx.beginPath();ctx.ellipse(fx,fy+4*s,3.7*s,7*s,0,0,6.283);ctx.fill();
    }
    if(exploded&&elapsed<1.5&&!reduced){ctx.globalAlpha=(1-elapsed/1.5)*.25;ctx.strokeStyle='#c0b5c4';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(wick.x,wick.y);ctx.bezierCurveTo(wick.x-12,wick.y-20,wick.x+16,wick.y-32,wick.x,wick.y-60*elapsed);ctx.stroke();ctx.globalAlpha=1;}
    if(config.age&&!exploded){const p=screen(camera(0,138,-22),l);ctx.font=`${17*l.scale}px sans-serif`;ctx.textAlign='center';ctx.fillStyle='#ffe0d6';ctx.fillText(config.age,p.x,p.y);}
    setOverlayPosition($('candle-hit'),wick.x,wick.y+14*wick.scale);
    const guideWidth=Math.min(230,Math.max(140,w*.44));
    setOverlayPosition($('birthday-guide'),Math.min(w-guideWidth-10,wick.x+20),wick.y-20);
  }
  let photoVersion=0;
  async function buildPhotos(){
    const version=++photoVersion,count=Math.max(3,config.photos.length),images=await Promise.all(Array.from({length:count},(_,i)=>new Promise(resolve=>{const src=config.photos[i % config.photos.length];if(!src){resolve(null);return;}const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=src;})));
    if(version!==photoVersion)return;
    const sources=images.map((image,i)=>{const c=document.createElement('canvas');c.width=320;c.height=410;const g=c.getContext('2d');g.fillStyle='#fff6e8';g.fillRect(0,0,320,410);if(image){const tw=288,th=325,scale=Math.max(tw/image.width,th/image.height),sw=tw/scale,sh=th/scale;g.drawImage(image,(image.width-sw)/2,(image.height-sh)/2,sw,sh,16,16,tw,th);}else{const gradient=g.createLinearGradient(0,0,300,340);gradient.addColorStop(0,['#d9b6d8','#c9c5e1','#e7b7c7'][i%3]);gradient.addColorStop(1,['#edc6c5','#b6cfcf','#eddaaf'][i%3]);g.fillStyle=gradient;g.fillRect(16,16,288,325);g.fillStyle='#fff5e7';g.font='90px serif';g.textAlign='center';g.fillText(['♡','✿','✧'][i%3],160,196);g.font='20px sans-serif';g.fillText('每一刻，都值得珍藏',160,260);}g.textAlign='center';g.fillStyle='#98727e';g.font='17px sans-serif';g.fillText(['our little moments','you are so loved','a wish just for you','keep this memory'][i],160,383);return c;});renderer.setPhotos(sources);
  }
  function applyConfig(){
    $('dedication').textContent=`今天，宇宙为${config.name}闪闪发光。`;$('greeting-name').textContent=config.name;$('photo-caption').textContent=`${config.name}，生日快乐。`;$('revealed-wish').textContent=config.wish||defaultWish;document.title=`${config.name}，生日快乐 ♡`;buildPhotos();
  }
  function makeWish(){
    clearTimeout(revealTimer);
    if(exploded){exploded=false;$('universe').classList.remove('is-revealed');$('reveal-copy').hidden=true;$('replay-wrap').hidden=true;$('birthday-guide').hidden=false;$('candle-hit').hidden=false;$('wish-helper').textContent='轻触烛光，把愿望交给宇宙。';$('live-status').textContent='蛋糕和烛光已重新点亮。';return;}
    exploded=true;explosionAt=performance.now();$('universe').classList.add('is-revealed');$('candle-hit').hidden=true;$('wish-helper').textContent='愿望已收到，生日快乐。';$('live-status').textContent='蜡烛熄灭，糖果轻轻散开，藏在蛋糕里的照片正在展开。';
    revealTimer=setTimeout(()=>{$('birthday-guide').hidden=true;$('reveal-copy').hidden=false;$('replay-wrap').hidden=false;},reduced?30:2400);playChime();
  }
  $('candle-hit').onclick=makeWish;$('make-wish').onclick=makeWish;
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY};moved=false;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag||exploded)return;if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6)moved=true;angle+=(e.clientX-drag.x)*.007;tilt=Math.max(-.65,Math.min(-.1,tilt-(e.clientY-drag.y)*.002));drag.x=e.clientX;drag.y=e.clientY;});
  canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('pointercancel',()=>drag=null);
  let audio = null, musicTimer = null, musicOn = false;
  function audioContext() { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume().catch(() => {}); return audio; }
  function note(frequency, start, duration, volume = .045) {
    const a = audioContext(), o = a.createOscillator(), gain = a.createGain(); o.type = 'sine'; o.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(volume, start + .015); gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    o.connect(gain); gain.connect(a.destination); o.start(start); o.stop(start + duration + .02);
  }
  function playChime() { if (!musicOn) return; try { const a = audioContext(); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, a.currentTime + i * .12, 1.1)); } catch { /* Audio is optional. */ } }
  function playMelody() {
    if (!musicOn) return;
    const a = audioContext(), melody = [[60,.5],[60,.5],[62,1],[60,1],[65,1],[64,2],[60,.5],[60,.5],[62,1],[60,1],[67,1],[65,2],[60,.5],[60,.5],[72,1],[69,1],[65,1],[64,1],[62,2],[70,.5],[70,.5],[69,1],[65,1],[67,1],[65,2]];
    let offset = .1; for (const [midi, beats] of melody) { note(440 * 2 ** ((midi - 69) / 12), a.currentTime + offset, beats * .42 + .7, .035); offset += beats * .48; }
    musicTimer = setTimeout(playMelody, (offset + 3) * 1000);
  }
  $('sound').onclick = async () => {
    try {
      musicOn = !musicOn;
      if (musicOn) { const a = audioContext(); await a.resume(); playMelody(); } else { clearTimeout(musicTimer); if (audio) await audio.suspend(); }
      $('sound').setAttribute('aria-pressed', String(musicOn)); $('sound').setAttribute('aria-label', musicOn ? '关闭音乐' : '播放音乐'); $('sound').title = musicOn ? '关闭音乐' : '播放音乐';
    } catch { musicOn = false; $('sound').setAttribute('aria-pressed', 'false'); $('sound').setAttribute('aria-label','当前浏览器暂时无法播放音乐'); }
  };
  document.querySelector('.brand').onclick=e=>{e.preventDefault();if(exploded)makeWish();};
  applyConfig();resize();requestAnimationFrame(frame);
})();
