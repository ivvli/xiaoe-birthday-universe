(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const defaultWish = '尽情享受你的二十岁吧！';
  let config = { name: '小e', age: '', wish: defaultWish, photos: [] };
  Object.assign(config, JSON.parse($('birthday-config').textContent));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = $('cake'), overlay = $('effects'), ctx = overlay.getContext('2d');
  let w = 1, h = 1, dpr = 1, angle = -.2, tilt = -.22, exploded = false, explosionAt = 0, lastTime = 0, drag = null, moved = false;
  let burst=null;
  let revealTimer, spaceYaw=0, spacePitch=0, velocityYaw=0, velocityPitch=0;
  const FOCAL=1500;
  let motionOn=true,animationTime=0;
  const motionAmount=reduced?.6:1;
  let seed = 99;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const colors = ['#ffda43','#ffec99','#68d345','#f51d39','#fc8c16','#27c9dc','#fff3cc','#a029c9','#85ca38','#e33b84','#edc581','#653419'];
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const palette = colors.map(rgb);
  const candies = [], dust = [], stars = [];
  // Three hollow tier surfaces, with staggered candy rings and open space inside.
  const tiers = [{ r: 157, bottom: -105, top: -26, rows: 3, n: 29 }, { r: 98, bottom: -8, top: 65, rows: 3, n: 20 }, { r: 46, bottom: 83, top: 141, rows: 3, n: 11 }];
  for (const tier of tiers) {
    for (let row = 0; row < tier.rows; row++) {
      for (let i = 0; i < tier.n; i++) {
        const a = (i + (row % 2) * .5) / tier.n * Math.PI * 2 + (random() - .5) * .11;
        const r = tier.r + (random() - .5) * 11;
        candies.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: tier.bottom + (tier.top - tier.bottom) * row / (tier.rows - 1) + (random() - .5) * 10, size: 7 + random() * (tier.r < 50 ? 6 : 9), color: Math.floor(random() * colors.length), vx: Math.cos(a) * (115 + random() * 160), vz: Math.sin(a) * (115 + random() * 160), vy: (random() - .3) * 400, phase: random() * 7 });
      }
    }
    // Candy rims make the stepped, airy silhouette readable from above.
    for (let i = 0; i < Math.ceil(tier.n / 2); i++) {
      const a = i / Math.ceil(tier.n / 2) * Math.PI * 2;
      candies.push({ x: Math.cos(a) * (tier.r - 18), z: Math.sin(a) * (tier.r - 18), y: tier.top + 2, size: 5 + random() * 6, color: Math.floor(random() * colors.length), vx: Math.cos(a) * 240, vz: Math.sin(a) * 240, vy: random() * 330, phase: random() * 7 });
    }
  }
  // Smaller marbles on the inner rear shell add depth without filling the hollow center.
  for(let i=0;i<110;i++){
    const tier=tiers[i%tiers.length],a=.15*Math.PI+random()*.7*Math.PI,r=tier.r-9-random()*12;
    candies.push({x:Math.cos(a)*r,z:Math.sin(a)*r,y:lerp(tier.bottom,tier.top,random()),size:4+random()*4,color:Math.floor(random()*colors.length),phase:random()*7,backdrop:true});
  }
  for (let i = 0; i < 420; i++) {
    const y = -110 + random() * 255, r = y < -16 ? 157 : y < 75 ? 98 : 46, a = random() * Math.PI * 2;
    dust.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, size: .3 + random() * 1.1, phase: random() * 7 });
  }
  for (let i = 0; i < 115; i++) stars.push({ x: random(), y: random(), r: .25 + random() * .9, phase: random() * 6.3, spark: i % 13 === 0 });
  for(const b of candies){b.r=b.size;b.color=palette[b.color];}
  function burstTarget(b,l){
    const start=camera(b.x,b.y,b.z),horizontal=Math.hypot(start[0],start[1]-20)||1;
    const radial=.42+.58*(.5+.5*Math.sin(b.phase*2.17));
    const back=start[2]>=0;
    const depth=back?(b.backdrop?720:480)+(.5+.5*Math.sin(b.phase*1.7))*300:-400-(.5+.5*Math.sin(b.phase*1.7))*250;
    const f=FOCAL/(FOCAL+depth);
    const x=start[0]/horizontal*w*.48*radial/(l.scale*f);
    const y=(start[1]-20)/horizontal*h*.46*radial/(l.scale*f);
    // Keep every destination on its original side of the center: no orbit or homing across the screen.
    const point=[Math.sign(start[0])*Math.max(Math.abs(start[0])*1.08,Math.abs(x)),20+Math.sign(start[1]-20)*Math.max(Math.abs(start[1]-20)*1.08,Math.abs(y)),depth];
    const length=Math.hypot(...point),limit=1150;
    return length>limit?point.map(v=>v*limit/length):point;
  }
  function beginBurst(){
    burst={time:0,accumulator:0,kicked:false,collisions:0,bodies:candies.map(b=>{
      const p=camera(b.x,b.y+Math.sin(animationTime*.65+b.phase)*1.3*motionAmount,b.z);
      const length=Math.hypot(p[0],p[1]-20,p[2])||1;
      const direction=[p[0]/length,(p[1]-20)/length,p[2]/length];
      return {p,v:direction.map(v=>v*-125),direction,r:b.r*.88,inverseMass:1/(b.r**3),phase:b.phase};
    })};
  }
  function resolveMarbleCollision(a,b){
    const delta=b.p.map((v,k)=>v-a.p[k]),distanceSquared=delta.reduce((sum,v)=>sum+v*v,0),r=a.r+b.r;
    if(distanceSquared>=r*r)return false;
    const distance=Math.sqrt(distanceSquared),normal=distance>.0001?delta.map(v=>v/distance):[1,0,0];
    const inverseMass=a.inverseMass+b.inverseMass,correction=Math.max(0,r-distance-.02)*.65/inverseMass;
    for(let k=0;k<3;k++){a.p[k]-=normal[k]*correction*a.inverseMass;b.p[k]+=normal[k]*correction*b.inverseMass;}
    const approach=b.v.reduce((sum,v,k)=>sum+(v-a.v[k])*normal[k],0);
    if(approach>=0)return false;
    const impulse=-(1+.91)*approach/inverseMass;
    for(let k=0;k<3;k++){a.v[k]-=impulse*normal[k]*a.inverseMass;b.v[k]+=impulse*normal[k]*b.inverseMass;}
    return true;
  }
  function advanceBurst(dt,l){
    if(!burst||burst.time>=1.7)return;
    burst.accumulator+=dt;
    const step=1/120;
    while(burst.accumulator>=step&&burst.time<1.7){
      burst.accumulator-=step;burst.time+=step;
      if(!burst.kicked&&burst.time>=.095){
        burst.kicked=true;
        burst.bodies.forEach((body,i)=>{
          const target=burstTarget(candies[i],l);
          for(let k=0;k<3;k++)body.v[k]=(target[k]-body.p[k])*4.8;
        });
      }
      const drag=burst.kicked?4.8:.5;
      for(const body of burst.bodies){
        for(let k=0;k<3;k++){body.v[k]*=Math.exp(-drag*step);body.p[k]+=body.v[k]*step;}
      }
      for(let i=0;i<burst.bodies.length;i++)for(let j=i+1;j<burst.bodies.length;j++)if(resolveMarbleCollision(burst.bodies[i],burst.bodies[j]))burst.collisions++;
    }
  }
  function layout() {
    const landscape = w > h && h < 500;
    return { cx: w * (landscape ? .48 : .5), cy: h * (landscape ? .59 : .555), scale: Math.min(w / (landscape ? 800 : 420), h / 790, 1.2) };
  }
  function camera(x, y, z) { const c = Math.cos(angle), s = Math.sin(angle), rx = x * c - z * s, rz = x * s + z * c; return [rx, y * Math.cos(tilt) - rz * Math.sin(tilt), y * Math.sin(tilt) + rz * Math.cos(tilt)]; }
  function spaceCamera(p){
    const c=Math.cos(spaceYaw),s=Math.sin(spaceYaw),x=p[0]*c-p[2]*s,z=p[0]*s+p[2]*c;
    return [x,p[1]*Math.cos(spacePitch)-z*Math.sin(spacePitch),p[1]*Math.sin(spacePitch)+z*Math.cos(spacePitch)];
  }
  function screen(p, l) { const f = FOCAL / Math.max(250,FOCAL + p[2]); return { x: l.cx + p[0] * l.scale * f, y: l.cy - p[1] * l.scale * f, scale: l.scale * f }; }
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
      for(const star of stars){const alpha=.2+(reduced?.3:(1+Math.sin(time*.55+star.phase))*.28);c.globalAlpha=alpha;c.fillStyle='#f3eaff';const x=(((star.x+(exploded?spaceYaw*.055:0))%1+1)%1)*w,y=(((star.y+(exploded?spacePitch*.04:0))%1+1)%1)*h;if(star.spark){const size=star.r*2.2;c.beginPath();c.moveTo(x-size,y);c.quadraticCurveTo(x,y,x,y-size);c.quadraticCurveTo(x,y,x+size,y);c.quadraticCurveTo(x,y,x,y+size);c.quadraticCurveTo(x,y,x-size,y);c.fill();}else{c.beginPath();c.arc(x,y,star.r,0,6.283);c.fill();}}
      c.globalAlpha=1;
      const objects=[...spheres.map(s=>({...s,type:'sphere'})),...photos.map(p=>({...p,type:'photo'}))].sort((a,b)=>b.p[2]-a.p[2]);
      for(const o of objects){
        const p=screen(o.p,l);
        if(o.type==='photo'){
          const image=this.sources[o.i],width=o.width,height=width*1.28;
          const corners=o.corners?o.corners.map(point=>screen(point,l)):[[-width/2,height/2],[width/2,height/2],[-width/2,-height/2],[width/2,-height/2]].map(([x,y])=>{const rx=x*Math.cos(o.roll)-y*Math.sin(o.roll),ry=x*Math.sin(o.roll)+y*Math.cos(o.roll);return screen([o.p[0]+rx*Math.cos(o.yaw),o.p[1]+ry,o.p[2]+rx*Math.sin(o.yaw)],l);});
          this.triangle(image,[[0,0],[image.width,0],[0,image.height]],[corners[0],corners[1],corners[2]]);
          this.triangle(image,[[image.width,0],[image.width,image.height],[0,image.height]],[corners[1],corners[3],corners[2]]);
        }else{
          const rx=o.size[0]*p.scale,ry=o.size[1]*p.scale;if(rx<.01||ry<.01)continue;
          const index=palette.findIndex(color=>color.every((v,k)=>v===o.color[k]));
          const originalAlpha=Math.max(.48,Math.min(1,1-(o.p[2]+200)/1200));
          const depthAlpha=Math.max(.44,Math.min(1,1-Math.max(0,o.p[2]+80)/2000));
          const opacity=exploded?lerp(originalAlpha,depthAlpha,smooth((performance.now()-explosionAt)/800)):originalAlpha;
          if(o.trail){const tail=screen(o.trail,l);c.globalAlpha=opacity*.22;c.strokeStyle=`rgb(${o.color.map(v=>Math.round(v*255)).join(',')})`;c.lineWidth=Math.max(.7,rx*.32);c.lineCap='round';c.beginPath();c.moveTo(tail.x,tail.y);c.lineTo(p.x,p.y);c.stroke();}
          c.globalAlpha=opacity;c.drawImage(this.sprites[Math.max(0,index)],p.x-rx,p.y-ry,rx*2,ry*2);c.globalAlpha=1;
        }
      }
    }
  }
  const renderer = new CandyRenderer(canvas);
  function resize(){const box=$('universe').getBoundingClientRect();w=box.width;h=box.height;dpr=Math.min(devicePixelRatio||1,2);for(const c of [canvas,overlay]){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}ctx.setTransform(dpr,0,0,dpr,0,0);}
  new ResizeObserver(resize).observe($('universe'));
  const originalCards=[{x:-115,y:5,z:-80,roll:.18},{x:74,y:-80,z:-129,roll:-.18},{x:85,y:68,z:-50,roll:.12},{x:-45,y:40,z:78,roll:-.1}];
  function frame(time){
    requestAnimationFrame(frame);
    if(document.hidden){lastTime=time;return;}
    const dt=Math.min((time-lastTime)/1000,.05);lastTime=time;
    if(motionOn)animationTime+=dt;
    const t=animationTime,l=layout(),elapsed=exploded?(time-explosionAt)/1000:0;
    const progress=exploded?smooth(elapsed/1.7):0;
    if(exploded)advanceBurst(dt,l);
    if(!drag&&motionOn){
      if(exploded){spaceYaw+=dt*velocityYaw;spacePitch=Math.max(-.85,Math.min(.85,spacePitch+velocityPitch*dt));velocityYaw*=Math.exp(-3.5*dt);velocityPitch*=Math.exp(-3.5*dt);}
      else angle+=dt*.075;
    }
    ctx.clearRect(0,0,w,h);
    const spheres=candies.map((b,i)=>{
      const start=camera(b.x,b.y+(motionOn?Math.sin(t*.65+b.phase)*1.3*motionAmount:0),b.z);
      if(!exploded)return {p:start,size:[b.r,b.r,b.r],color:b.color};
      const body=burst.bodies[i],target=burstTarget(b,l),settle=smooth((elapsed-1.05)/.65);
      const drift=progress*motionAmount;
      const point=body.p.map((v,k)=>lerp(v,target[k],settle));
      point[0]+=Math.sin(t*.63+b.phase)*15*drift;point[1]+=Math.cos(t*.51+b.phase)*17*drift;point[2]+=Math.sin(t*.39+b.phase)*23*drift;
      const radius=b.r*(1+progress*(b.backdrop?.6:.25));
      const trail=!reduced&&elapsed>.095&&elapsed<.65?spaceCamera(point.map((v,k)=>v-body.v[k]*.025)):null;
      return {p:spaceCamera(point),size:[radius,radius,radius],color:b.color,trail};
    });
    const cards=renderer.sources.map((_,i)=>{
      const original=originalCards[i],start=camera(original.x,original.y+(Math.sin(t+i)*2*motionAmount),original.z),count=renderer.sources.length;
      const p=exploded?smooth((elapsed-.55)/3.3):0;
      const target=count===4?[(i%2?1:-1)*69,i<2?52:-78,-45-(i%2)*12]:[(i-(count-1)/2)*94,i===1?12:-5,i===1?-80:-18];
      const point=start.map((v,k)=>lerp(v,target[k],p));
      const card={p:exploded?spaceCamera(point):point,width:lerp(39,count===4?102:111,p),roll:lerp(original.roll,count===4?(i%2?-.07:.07):(i-(count-1)/2)*-.14,p),yaw:lerp(angle*.25,0,p),i};
      if(exploded){
        const halfW=card.width/2,halfH=card.width*1.28/2;
        card.corners=[[-halfW,halfH],[halfW,halfH],[-halfW,-halfH],[halfW,-halfH]].map(([x,y])=>{
          const rx=x*Math.cos(card.roll)-y*Math.sin(card.roll),ry=x*Math.sin(card.roll)+y*Math.cos(card.roll);
          return spaceCamera([point[0]+rx*Math.cos(card.yaw),point[1]+ry,point[2]+rx*Math.sin(card.yaw)]);
        });
      }
      return card;
    });
    renderer.render(spheres,cards,l,t);
    if(!exploded||progress<.8)for(const d of dust){const point=camera(d.x,d.y,d.z),p=screen(exploded?spaceCamera(point):point,l);ctx.globalAlpha=(.2+.5*(1+Math.sin(t+d.phase))/2)*(1-progress);ctx.fillStyle='#ffefd6';ctx.beginPath();ctx.arc(p.x,p.y,d.size*p.scale,0,6.283);ctx.fill();}ctx.globalAlpha=1;
    const candleFade=exploded?1-smooth(elapsed/.8):1;
    if(candleFade>0)drawCandle(l,candleFade);
    const wick=screen(camera(0,205,0),l),flameScale=exploded?1-smooth(elapsed/.075):1;
    if(flameScale>0){
      const s=wick.scale*flameScale,flicker=1+motionAmount*(.11*Math.sin(t*11.1)+.065*Math.sin(t*17.7));
      const lean=motionAmount*(Math.sin(t*6.2)*2.8+Math.sin(t*13.3)*1.15),flameHeight=24*flicker;
      ctx.save();ctx.translate(wick.x,wick.y);ctx.scale(s,s);
      const glow=ctx.createRadialGradient(lean,-12,0,lean,-12,43*flicker);glow.addColorStop(0,'#ffd57c65');glow.addColorStop(.45,'#ffb45d18');glow.addColorStop(1,'#ffb45d00');ctx.fillStyle=glow;ctx.fillRect(-50,-65,100,110);
      ctx.fillStyle='#ffba57';ctx.beginPath();ctx.moveTo(0,2);ctx.bezierCurveTo(10,-1,7+lean,-13,lean,-flameHeight);ctx.bezierCurveTo(-6+lean,-13,-9,-2,0,2);ctx.fill();
      ctx.fillStyle='#ffe49a';ctx.beginPath();ctx.moveTo(0,1);ctx.bezierCurveTo(6,-2,4+lean*.6,-12,lean*.65,-flameHeight*.72);ctx.bezierCurveTo(-5,-10,-6,-1,0,1);ctx.fill();
      ctx.fillStyle='#fffce7';ctx.beginPath();ctx.ellipse(0,-4,2.5,5.5*flicker,lean*.035,0,6.283);ctx.fill();ctx.restore();
    }
    if(exploded&&elapsed<1.8&&!reduced){ctx.globalAlpha=(1-elapsed/1.8)*.25;ctx.strokeStyle='#c0b5c4';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(wick.x,wick.y);ctx.bezierCurveTo(wick.x-12,wick.y-20,wick.x+16,wick.y-32,wick.x,wick.y-50*elapsed);ctx.stroke();ctx.globalAlpha=1;}
    setOverlayPosition($('candle-hit'),wick.x,wick.y+12*wick.scale);
    const guideWidth=Math.min(230,Math.max(140,w*.44));
    setOverlayPosition($('birthday-guide'),Math.min(w-guideWidth-10,wick.x+20),wick.y-20);
  }
  function drawCandle(l,alpha){
    const top=screen(camera(0,200,0),l),bottom=screen(camera(0,144,0),l);
    const mid=screen(camera(0,169,0),l),s=mid.scale,x=mid.x;
    ctx.save();ctx.globalAlpha=alpha;
    const brass=ctx.createLinearGradient(x-12*s,0,x+12*s,0);brass.addColorStop(0,'#6e4d27');brass.addColorStop(.35,'#f4d798');brass.addColorStop(.7,'#b28a4f');brass.addColorStop(1,'#71522e');
    ctx.fillStyle=brass;ctx.beginPath();ctx.ellipse(bottom.x,bottom.y+2*s,12*s,3.6*s,0,0,6.283);ctx.fill();
    const wax=ctx.createLinearGradient(x-4.6*s,0,x+4.6*s,0);wax.addColorStop(0,'#bdad94');wax.addColorStop(.3,'#fff9e9');wax.addColorStop(.62,'#f5e9d0');wax.addColorStop(1,'#c9b89a');
    ctx.fillStyle=wax;ctx.beginPath();ctx.moveTo(top.x-2.7*top.scale,top.y);ctx.quadraticCurveTo(x-3.2*s,mid.y,bottom.x-4.5*bottom.scale,bottom.y);ctx.lineTo(bottom.x+4.5*bottom.scale,bottom.y);ctx.quadraticCurveTo(x+3.2*s,mid.y,top.x+2.7*top.scale,top.y);ctx.closePath();ctx.fill();
    ctx.fillStyle='#fff9ea';ctx.beginPath();ctx.ellipse(top.x,top.y,2.7*top.scale,1.3*top.scale,0,0,6.283);ctx.fill();
    ctx.strokeStyle='#fff5e1';ctx.lineWidth=1.6*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(top.x+1.5*s,top.y+1.5*s);ctx.quadraticCurveTo(top.x+3*s,top.y+6*s,top.x+1.2*s,top.y+9*s);ctx.stroke();
    ctx.strokeStyle='#3c2b28';ctx.lineWidth=1.1*s;ctx.beginPath();ctx.moveTo(top.x,top.y);ctx.lineTo(top.x+.6*s,top.y-4*s);ctx.stroke();ctx.restore();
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
    if(exploded){exploded=false;burst=null;spaceYaw=spacePitch=velocityYaw=velocityPitch=0;$('universe').classList.remove('is-revealed');$('reveal-copy').hidden=true;$('replay-wrap').hidden=true;$('birthday-guide').hidden=false;$('candle-hit').hidden=false;$('wish-helper').textContent='轻触烛光，把愿望交给宇宙。';$('live-status').textContent='蛋糕和烛光已重新点亮。';return;}
    exploded=true;spaceYaw=spacePitch=velocityYaw=velocityPitch=0;explosionAt=performance.now();beginBurst();$('universe').classList.add('is-revealed');$('candle-hit').hidden=true;$('wish-helper').textContent='滑动屏幕，转动你的糖果宇宙。';$('live-status').textContent='蜡烛熄灭，糖果轻轻散开，藏在蛋糕里的照片正在展开。';
    revealTimer=setTimeout(()=>{$('birthday-guide').hidden=true;$('reveal-copy').hidden=false;$('replay-wrap').hidden=false;},3500);
  }
  $('motion').onclick=()=>{motionOn=!motionOn;velocityYaw=velocityPitch=0;$('motion').textContent=motionOn?'Ⅱ':'▷';$('motion').setAttribute('aria-pressed',String(!motionOn));$('motion').setAttribute('aria-label',motionOn?'暂停漂浮':'继续漂浮');};
  $('candle-hit').onclick=makeWish;$('make-wish').onclick=makeWish;
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,time:performance.now()};velocityYaw=velocityPitch=0;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;const now=performance.now(),dt=Math.max((now-drag.time)/1000,.016),dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(exploded){spaceYaw+=dx*.006;spacePitch=Math.max(-.85,Math.min(.85,spacePitch-dy*.004));velocityYaw=Math.max(-1.2,Math.min(1.2,dx*.006/dt))*.3;velocityPitch=Math.max(-.8,Math.min(.8,-dy*.004/dt))*.3;}
    else{angle+=dx*.007;tilt=Math.max(-.65,Math.min(-.1,tilt-dy*.002));}
    drag.x=e.clientX;drag.y=e.clientY;drag.time=now;
  });
  canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('pointercancel',()=>{drag=null;velocityYaw=velocityPitch=0;});
  const music=$('bg-music');
  let musicOn=false,wantsMusic=true,playAttempt=0;
  music.volume=.7;music.muted=false;
  function updateMusicButton(){
    $('sound').setAttribute('aria-pressed',String(musicOn));
    $('sound').setAttribute('aria-label',musicOn?'关闭音乐':'播放音乐');
    $('sound').title=musicOn?'关闭音乐':'播放生日音乐';
  }
  function markPlaying(){
    if(!wantsMusic){music.pause();return;}
    musicOn=true;updateMusicButton();
  }
  async function tryStartMusic(fromGesture=false){
    if(!wantsMusic||musicOn)return;
    const attempt=++playAttempt;
    if(fromGesture&&music.error)music.load();
    try{
      await music.play();
      if(attempt===playAttempt&&wantsMusic&&!music.paused)markPlaying();
    }catch(error){
      if(attempt!==playAttempt||!wantsMusic||!music.paused)return;
      musicOn=false;updateMusicButton();
    }
  }
  music.addEventListener('playing',markPlaying);
  music.addEventListener('pause',()=>{musicOn=false;updateMusicButton();});
  music.addEventListener('error',()=>{musicOn=false;updateMusicButton();});
  music.addEventListener('canplay',()=>{if(wantsMusic&&!musicOn)tryStartMusic();});
  $('sound').onclick=()=>{
    if(musicOn){wantsMusic=false;playAttempt++;music.pause();musicOn=false;updateMusicButton();}
    else{wantsMusic=true;tryStartMusic(true);}
  };
  // Chrome may block audible autoplay; a normal tap or swipe can start native audio.
  const unlockMusic=e=>{if(!e.target?.closest?.('#sound'))tryStartMusic(true);};
  for(const event of ['pointerdown','pointerup','touchend','click','keydown'])document.addEventListener(event,unlockMusic,{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tryStartMusic();});
  document.addEventListener('WeixinJSBridgeReady',()=>tryStartMusic(),{once:true});
  window.addEventListener('pageshow',()=>tryStartMusic());
  tryStartMusic();
  document.querySelector('.brand').onclick=e=>{e.preventDefault();if(exploded)makeWish();};
  applyConfig();resize();requestAnimationFrame(frame);
})();
