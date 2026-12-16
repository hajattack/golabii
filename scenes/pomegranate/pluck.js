'use strict';
(() => {
const $=id=>document.getElementById(id);
const stage=$('stage'), floor=$('table'), cover=$('fx');
const ctx=floor.getContext('2d'), fx=cover.getContext('2d');
const {sin,cos,max,min,sqrt,abs,hypot,PI,exp}=Math;
const clamp=(a,x,b)=>min(b,max(a,x)), lerp=(x,y,t)=>x+(y-x)*t;
const smooth=x=>x*x*(3-2*x), rand=(a,b)=>lerp(a,b,Math.random());
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const plate=new Image();
plate.src='rind.webp';
// Only gestures that start on a seed should capture vertical drags on the homepage.
const arils=arilMap.map(s=>{
  const zone=document.createElement('span');
  zone.className='seed-grip';
  zone.setAttribute('aria-hidden','true');
  stage.appendChild(zone);
  return {...s,zone,phase:'in',hot:0};
});
let W,H,D,R,X,Y,unit,zoom=1,zoomIndex=2;
let raf=0,last=0,ready=false,drawJewels,webgl=$('jewels');
let hovering=null, focus=null, grip=null, count=0, beads=[], spots=[];
const zoomLevels=[.75,.875,1,1.125,1.25,1.375];
const shell={x:0,y:0,a:0,vx:0,vy:0,va:0};
function safeArea(){
  const flat=H<=520&&W>H, compact=W<=700||H<=550;
  const side=compact?15:clamp(22,W*.0325,68);
  const footer=flat?H-97:compact?H-101:H-clamp(24,.035*H,42)-93;
  return {flat,compact,header:flat?49:compact?56:clamp(20,H*.03,41)+48,
    footer,mid:flat?W-side-92:W/2,margin:104};
}
function layoutAt(z){
  const portrait=H>W*1.05, box=safeArea();
  const scale=min(H*(box.flat?.341:.321), W*(portrait?.358:.338));
  const radius=scale*z;
  const x=max(W*.362,radius*1.232+max(9,W*.024));
  const fitWidth=x+.955*radius<=W-9;
  const wall=max(0,box.mid-box.margin-x);
  const hull=1.055*radius*sqrt(max(0,1-(wall/radius)**2));
  const ceiling=box.header+6+radius*.801;
  const bottom=min(H-5-radius*1.06,box.footer-8-hull);
  const y=clamp(ceiling,H*(portrait?.445:box.flat?.51:.488)-.117*radius,bottom);
  return {x,y,r:radius,scale,fits:fitWidth&&ceiling<=bottom};
}
function geometry(){
  const m=layoutAt(zoom);R=m.r;X=m.x;Y=m.y;unit=m.scale;
  for(const s of arils){
    const style=s.zone.style;
    style.left=(X+s.x*R)+'px';
    style.top=(Y-s.y*R)+'px';
    style.width=style.height=2*max(17,s.r*R*1.2)+'px';
  }
}
function resize(){
  const oldW=W,oldH=H;
  W=stage.clientWidth;H=stage.clientHeight;
  D=clamp(1,window.devicePixelRatio||1,2.6);
  for (let c of [floor,webgl,cover]) {
    c.width=Math.round(W*D); c.height=Math.round(H*D);
  }
  while(zoomIndex>2&&!layoutAt(zoomLevels[zoomIndex]).fits)zoomIndex--;
  zoom=zoomLevels[zoomIndex];
  geometry();
  if(oldW&&oldH&&(oldW!==W||oldH!==H)){
    cancel();
    for(const s of arils)if(s.phase==='out'){
      const b=s.body;
      b.x*=W/oldW;b.y*=H/oldH;b.z*=H/oldH;
      b.vx*=W/oldW;b.vy*=H/oldH;b.vz*=H/oldH;b.asleep=false;
    }
  }
  zoomButtons(); wake();
}
function zoomButtons(){
  $('scale').textContent=Math.round(zoomLevels[zoomIndex]*100)+'%';
  $('less').disabled=zoomIndex===0;
  $('more').disabled=zoomIndex===zoomLevels.length-1||!layoutAt(zoomLevels[zoomIndex+1]).fits;
}
function setZoom(i){
  if(i<0||i>=zoomLevels.length||(i>2&&!layoutAt(zoomLevels[i]).fits))return;
  zoomIndex=i;zoomButtons();wake();
}
function feather(c,x,y,w,h,alpha,shade='36,17,16',fall=.32){
  c.save();c.translate(x,y);c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,'rgba('+shade+','+alpha+')');
  g.addColorStop(.54,'rgba('+shade+','+alpha*fall+')');
  g.addColorStop(1,'rgba('+shade+',0)');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function shadow(){
  feather(ctx,X-.07*R,Y+.943*R,1.42*R,.307*R,.23,'66,45,37',.48);
  feather(ctx,X-.035*R,Y+.983*R,.976*R,.19*R,.34,'53,30,27',.39);
  feather(ctx,X-.005*R,Y+1.024*R,.54*R,.082*R,.29,'44,19,24',.4);
}
function root(s){
  let u=s.x*R,v=-s.y*R;
  return {x:X+shell.x+u*cos(shell.a)-v*sin(shell.a),y:Y+shell.y+u*sin(shell.a)+v*cos(shell.a)};
}
function attached(s) {
  const p=root(s), t=s.tension||0;
  return {id:s.id,x:p.x+(s.dx||0)*R+(s.nx||0),y:p.y+(s.dy||0)*R+(s.ny||0),z:R*(s.z+.205*t),r:s.r*R*(1+.052*t),
    a:s.pitch*.54+.22-t*(s.uy||0)*.26,b:s.spin*.48+.16+t*(s.ux||0)*.29,c:s.a-shell.a+t*.11*s.spin,hot:s.hot};
}
function paint() {
  ctx.setTransform(D,0,0,D,0,0); fx.setTransform(D,0,0,D,0,0);
  ctx.clearRect(0,0,W,H);fx.clearRect(0,0,W,H);
  shadow();
  for (const j of spots) stain(j);
  const list=[];
  for(const s of arils) {
    const v=s.phase==='out'||s.phase==='carried'?outside(s):attached(s);
    list.push(v);s.screen=v;
  }
  ctx.save();
  ctx.translate(X+shell.x,Y+shell.y);ctx.rotate(shell.a);
  ctx.drawImage(plate,(-.066-1.24)*R,(.085-1.24)*R,2.48*R,2.48*R);
  ctx.restore();
  for(const s of arils) if(s.phase!=='out'&&s.phase!=='carried'){
    const v=s.screen, f=1-.52*(s.tension||0);
    feather(ctx,v.x-.16*v.r,v.y+.30*v.r,1.45*v.r,1.29*v.r,.60*f,'49,12,11',.62);
    feather(ctx,v.x+.03*v.r,v.y+.10*v.r,1.11*v.r,1.03*v.r,.66*f,'51,6,12',.74);
  }
  for(const s of arils)if(s.thread>0) filament(s);
  drawJewels(list,W,H);
  for(const b of beads) bead(b);
  if(focus!==null&&arils[focus].phase==='in'){
    const v=arils[focus].screen;
    fx.beginPath();fx.arc(v.x,v.y,v.r*1.16,0,PI*2);
    fx.lineWidth=4;fx.strokeStyle='#67142b';fx.stroke();
    fx.lineWidth=2;fx.strokeStyle='#fff9e7';fx.stroke();
  }
}
let announced=false;
function wake(){
  if(ready&&!raf)raf=requestAnimationFrame(frame);
}
function frame(now) {
  raf=0;
  let dt=last?clamp(.001,(now-last)/1000,.05):1/60;
  last=now;
  let live=update(dt);
  paint();
  if(!announced){
    announced=true;
    if(window.parent!==window) window.parent.postMessage({type:'golabii-scene-ready'},location.origin);
  }
  if(live)wake();else last=0;
}
function prepare(){
  try{drawJewels=Jewels.make(webgl,arilMap);}
  catch(e){
    console.warn('Switching to 2D',e);
    const next=webgl.cloneNode();webgl.replaceWith(next);webgl=next;
    drawJewels=Jewels.simple(webgl);
  }
  const icon=$('gem');
  webgl.width=webgl.height=100;
  drawJewels([{id:26,x:50,y:51,z:0,r:35,a:.07,b:.12,c:.42}],100,100);
  icon.getContext('2d').drawImage(webgl,0,0);
  ready=true;resize();
}
function update(dt) {
  const to=zoomLevels[zoomIndex];
  if(abs(zoom-to)>.0001){zoom=reduced.matches?to:lerp(zoom,to,1-exp(-24*dt));if(abs(to-zoom)<.001)zoom=to;geometry();
    for(const s of arils)if(s.phase==='out')s.body.asleep=false;
  }
  return physics(dt)||zoom!==to;
}
// Tiny, locally synthesized suction sound, wet release, then a quieter impact.
let sound=true, audio, bus, noise;
function primeSound(){
  if(!sound)return;
  try {
    if(!audio){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      audio=new AC();
      bus=audio.createGain();bus.gain.value=.54;bus.connect(audio.destination);
      noise=audio.createBuffer(1,Math.ceil(.16*audio.sampleRate),audio.sampleRate);
      const a=noise.getChannelData(0);
      for(let i=0;i<a.length;i++)a[i]=rand(-1,1);
    }
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  }catch{sound=false;}
}
function chirp(start,low,high,time,volume){
  const src=audio.createOscillator(),level=audio.createGain();
  src.frequency.setValueAtTime(low,start);
  src.frequency.exponentialRampToValueAtTime(high,start+time*.81);
  level.gain.setValueAtTime(.0001,start);
  level.gain.exponentialRampToValueAtTime(volume,start+.0023);
  level.gain.exponentialRampToValueAtTime(.0001,start+time);
  src.connect(level);level.connect(bus);
  src.start(start);src.stop(start+time+.005);
}
function texture(t,freq,dur,vol){
  const source=audio.createBufferSource(),q=audio.createBiquadFilter(),level=audio.createGain();
  source.buffer=noise;q.type='bandpass';q.frequency.value=freq;q.Q.value=.83;
  level.gain.setValueAtTime(.0001,t);level.gain.linearRampToValueAtTime(vol,t+.002);
  level.gain.exponentialRampToValueAtTime(.0001,t+dur);
  source.connect(q);q.connect(level);level.connect(bus);source.start(t);source.stop(t+dur);
}
function pop(s,force){
  if(!sound||!audio)return;
  const t=audio.currentTime+.002, k=(.109/s.r)*(.81+.2*force);
  texture(t,1680*k,.068,.19*force);
  chirp(t,322*k,965*k,.044,.148*force);
  chirp(t+.008,638*k,142*k,.074,.195*force);
  chirp(t+.022,980*k,2140*k,.028,.045);
  texture(t+.012,3150,.057,.083);
}
function tick(g){
  if(!sound||!audio)return;
  const t=audio.currentTime+.002;
  chirp(t,rand(245,320),96,.067,.19*g);
  texture(t,1040,.041,.14*g);
}
function toggleSound(){
  sound=!sound;
  if(sound)primeSound();
  if(bus)bus.gain.setTargetAtTime(sound?.54:0,audio.currentTime,.005);
  $('sound').setAttribute('aria-pressed',sound?'true':'false');
  $('sound').title=sound?'Mute sound':'Enable sound';
}
$('sound').onclick=toggleSound;

// Screen-space projection of a moving body. x,y is its footprint on the
// tabletop and z is height, so its visible center is (x,y-z). Both the
// position and the velocity of the point being held survive the release.
const gForce=()=>15.4*unit;
function clearance(x,y,r) {
  const dx=(x-X)/R,dy=(y-Y)/R-.112;
  const d=hypot(dx/1.02,dy/.94);
  const over=1-smooth(clamp(0,(d-.88)/.27,1));
  const rim=Y+.11*R+(.963*R+1.12*r)*sqrt(max(0,1-(dx/1.1)**2));
  return lerp(.23*r,max(.5*r,rim-y),over);
}
function freeSeed(s,carried,speed=0){
  const v=attached(s);
  const z=clearance(v.x,v.y,v.r);
  s.body={x:v.x,y:v.y+z,z,vx:0,vy:0,vz:0,a:v.a,b:v.b,c:v.c,
    wa:0,wb:0,wc:0,age:0,asleep:false,grounded:false,impacts:0,heldScale:v.r};
  s.zone.hidden=true;
  s.phase=carried?'carried':'out';
  s.thread=reduced.matches?0:1;
  const force=clamp(.45,.67+speed/(unit*10),1);
  if(!reduced.matches){
    shell.vx-=s.ux*min(34,R*.13)*force;
    shell.vy-=s.uy*min(30,R*.12)*force;
    shell.va-=.084*(s.x*s.uy+s.y*s.ux)*force;
    // Elastic relief in the neighboring arils, strongest beside the pocket.
    for(const q of arils)if(q.phase==='in'){
      const dx=s.x-q.x,dy=q.y-s.y,d=hypot(dx,dy);
      if(d>.325||d<.01)continue;
      const push=(1-d/.325)*min(4.4,unit*.017);
      q.nx=dx/d*push;q.ny=dy/d*push;
    }
    juice(s,force);
  }
  count++;
  $('num').textContent=count;
  $('hint').style.opacity='0';
  if(count===arils.length){$('hint').hidden=true;$('again').hidden=false;}
  pop(s,force);
  if(!reduced.matches&&$('gem').animate){
    $('gem').animate([{transform:'scale(1)'},{transform:'scale(1.12) rotate(-5deg)'},{transform:'scale(1)'}],{duration:195,easing:'ease-out'});
  }
}
function holdAt(s,x,y){
  const b=s.body,r=s.r*unit;
  x=clamp(r,x,W-r);y=clamp(r,y,H-r);
  // The contact point stays fixed on the aril as it leaves the pocket.
  b.z=clearance(x,y,r);
  b.x=x;b.y=y+b.z;
  b.a=s.pitch*.54+.22+clamp(-.62,(s.y+(y-Y)/R)*.8,.62);
  b.b=s.spin*.48+.16+clamp(-.82,((x-X)/R-s.x)*.85,.82);
  b.c=s.a+.27*sin((x-X)/R-s.x)*s.spin;
}
function fly(s,vx,vy) {
  const b=s.body;
  s.phase='out';
  b.age=0;
  // Separate down-screen momentum from vertical velocity without changing
  // the initial heading. No target is chosen for a plucked seed.
  b.vx=vx;
  b.vy=vy*(s.tap?(vy<0?.16:.36):(vy<0?.36:.51));
  b.vz=b.vy-vy;
  b.wa=clamp(-6.5,vy/unit*1.38,6.5);
  b.wb=clamp(-8,vx/unit*1.47,8);
  b.wc=(s.x*vy+s.y*vx)/unit*.71-vx/unit*.48;
  if(reduced.matches){
    b.z=b.vx=b.vy=b.vz=b.wa=b.wb=b.wc=0;
    b.grounded=true;b.age=1;
    keepOnTable(b,s.r*unit);
  }
}
function outside(s) {
  const b=s.body, carrying=s.phase==='carried';
  const t=carrying?0:smooth(min(1,b.age*5.2));
  const r=lerp(b.heldScale,unit*s.r*.964,t);
  const lift=b.z/unit;
  const occl=(carrying?.47:1)/(1+lift*8);
  feather(ctx,b.x-.16*r-lift*12,b.y+.75*r,r*(1.48+lift*.64),r*(.65+lift*.7),.42*occl,'49,25,27',.43);
  if(lift<.2)feather(ctx,b.x-.04*r,b.y+.78*r,r*.89,r*.37,.56*occl,'41,10,18',.55);
  return {id:s.id,x:b.x,y:b.y-b.z,z:R*1.63+b.y*.54+b.z*.55+(carrying?.6*R:0),r,
    a:b.a,b:b.b,c:b.c,hot:carrying?.7:0};
}
// The cut half, the edge of the table, and the controls occupy space.
// Reflect only the inward component, leaving tangential motion intact.
function deflect(b,nx,ny,dist,loss=.21) {
  if(dist<=0)return;
  b.x+=dist*nx;b.y+=dist*ny;
  const vn=b.vx*nx+b.vy*ny;
  if(vn<0){b.vx-=nx*(1+loss)*vn;b.vy-=ny*(1+loss)*vn;}
}
function keepOnTable(b,r){
  const {mid,footer}=safeArea();
  const rx=R*.992+r, ry=R*.939+r;
  const dx=(b.x-X+.034*R)/rx,dy=(b.y-Y-.113*R)/ry;
  const d=hypot(dx,dy);
  if(d<1){
    const norm=hypot(dx/rx,dy/ry)||1;
    deflect(b,dx/rx/norm,dy/ry/norm,(1-d)*min(rx,ry)+.01);
  }
  // Round the lower edge of the zoom control. Its glass sits above
  // the tabletop, so an aril already beneath it is left in place.
  const fx=b.x-clamp(mid-49,b.x,mid+49),fy=b.y-(footer+67);
  const near=hypot(fx,fy);
  if(near>0&&near<r+25&&near>r+18)deflect(b,fx/near,fy/near,r+25-near);
  edge(b,r);
}
function edge(b,r){
  deflect(b,1,0,r+4-b.x);
  deflect(b,-1,0,b.x-(W-r-4));
  deflect(b,0,1,r+4-b.y);
  deflect(b,0,-1,b.y-(H-r-4));
}
function moveBody(s,h){
  const b=s.body, r=s.r*unit*.964;
  b.age+=h;
  b.x+=b.vx*h;b.y+=b.vy*h;
  b.a+=b.wa*h;b.b+=b.wb*h;b.c+=b.wc*h;
  if(!b.grounded){
    b.z+=b.vz*h-.5*gForce()*h*h;
    b.vz-=gForce()*h;
    if(b.y-b.z<r+3){
      b.z=max(0,b.y-r-3);b.vz=min(b.vz,b.vy*.72);
    }
    // If the footprint is still over the half, keep falling in front of
    // it. Advancing depth and height together leaves the image continuous.
    if(!b.impacts&&b.z<r*1.7&&b.vz<0){
      const sx=(b.x-X+.034*R)/(.992*R+1.09*r);
      if(abs(sx)<1){
        const span=(.939*R+1.09*r)*sqrt(1-sx*sx);
        const front=Y+.113*R+span,back=front-2*span;
        if(b.y>back&&b.y<front){
          const extra=front-b.y;
          b.y+=extra;b.z+=extra;
        }
      }
    }
    if(b.z<=0&&b.vz<=0){
      const impact=-b.vz;
      b.z=0;b.impacts++;
      if(impact>unit*.36)tick(min(.5,impact/unit*.089));
      b.vz=impact*(.185+.048*s.shape);
      b.vx*=.45;b.vy*=.42;b.wa*=.53;b.wb*=.53;b.wc*=.69;
      if(b.vz<.39*unit||b.impacts>=3){b.grounded=true;b.vz=0;}
    }
  }
  const friction=exp(-(b.grounded?16:.82)*h);
  b.vx*=friction;b.vy*=friction;
  const drag=exp(-(b.grounded?15.8:.75)*h);
  b.wa*=drag;b.wb*=drag;b.wc*=drag;
  if(b.impacts||b.grounded)keepOnTable(b,r*1.05);
  else {deflect(b,1,0,r+4-b.x);deflect(b,-1,0,b.x-W+r+4);}
  if(b.grounded&&hypot(b.vx,b.vy)<.008*unit&&abs(b.wa)+abs(b.wb)+abs(b.wc)<.058){
    b.vx=b.vy=b.wa=b.wb=b.wc=0;
    b.asleep=true;
  }
}
function collide(a,c){
  const p=a.body,q=c.body;
  if(p.asleep&&q.asleep||p.z>.06*unit||q.z>.06*unit)return;
  const dx=q.x-p.x,dy=q.y-p.y;
  const gap=(a.r+c.r)*unit*.929;
  const d2=dx*dx+dy*dy;
  if(d2>=gap*gap)return;
  const d=sqrt(d2),nx=d>0?dx/d:1,ny=d>0?dy/d:0;
  const speed=(q.vx-p.vx)*nx+(q.vy-p.vy)*ny;
  const share=p.asleep?0:q.asleep?1:.5;
  const expand=min(.008*unit,max(0,gap-d-.08)*.6);
  p.x-=nx*expand*share;p.y-=ny*expand*share;
  q.x+=nx*expand*(1-share);q.y+=ny*expand*(1-share);
  if(speed<-.015*unit){
    const impulse=-.57*speed;
    p.asleep=q.asleep=false;
    p.vx-=nx*impulse;p.vy-=ny*impulse;
    q.vx+=nx*impulse;q.vy+=ny*impulse;
    p.wc-=ny*impulse/unit;q.wc+=nx*impulse/unit;
  }
}
function onTable(dt) {
  const loose=arils.filter(s=>s.phase==='out');
  if(!loose.some(s=>!s.body.asleep))return false;
  const steps=max(1,Math.ceil(dt*180));
  for(let j=0;j<steps;j++){
    for(const s of loose)if(!s.body.asleep)moveBody(s,dt/steps);
    for(let a=0;a<loose.length;a++)for(let b=a+1;b<loose.length;b++)collide(loose[a],loose[b]);
  }
  for(const s of loose)edge(s.body,s.r*unit*1.01);
  return loose.some(s=>!s.body.asleep);
}
// A thin wet strand stretches out of the exact cavity, then retracts.
// The beads share the pull axis and depart from the point of separation.
function filament(s){
  const p=root(s),v=s.screen,r=s.r*R;
  if(!v)return;
  const dx=v.x-p.x,dy=v.y-p.y,len=hypot(dx,dy);
  if(len<r*.82)return;
  const f=min(1,(s.thread**.64)*2.1,2.1*r/len);
  const ex=p.x+dx*f,ey=p.y+dy*f;
  ctx.save();ctx.lineCap='round';ctx.globalAlpha=s.thread;
  ctx.beginPath();ctx.moveTo(p.x,p.y);
  ctx.quadraticCurveTo((p.x+ex)*.5,(p.y+ey)*.5+r*.11,ex,ey);
  ctx.lineWidth=max(.65,2.2*s.thread);ctx.strokeStyle='rgba(170,46,42,.67)';ctx.stroke();
  ctx.lineWidth=.46;ctx.strokeStyle='#ffdcbb';ctx.stroke();ctx.restore();
}
function juice(s,force) {
  const p=root(s);
  for(let i=0;i<4;i++){
    const spread=sin(s.id*4.74+i*2.61)*.35;
    const speed=(.58+.36*i+s.shape*.21)*unit*force;
    const dx=(s.ux-spread*s.uy),dy=(s.uy+spread*s.ux);
    const speedX=dx*speed,speedY=dy*speed;
    const v=attached(s);
    const bx=lerp(p.x,v.x,.4),by=lerp(p.y,v.y,.4);
    const duration=clamp(.12,(sqrt(speedY*speedY+2*gForce()*max(unit*.08,Y+R*(.998+.12*s.z+.151*sin(2.56*i+1.82*s.id)+.045*force)-by))-speedY)/gForce(),.62);
    beads.push({x0:bx/W,y0:by/H,vx:speedX/W,vy:speedY/H,age:0,duration,
      drop:.0055+.0026*i,hue:10+3*i,ratio:.43,spread:1.4+.27*i,tilt:spread*.42});
  }
}
function advanceJuice(dt){
  let live=false;
  for(const b of beads){
    live=true;
    b.age=min(b.duration,b.age+dt);
    b.x=b.x0+b.vx*b.age;b.y=b.y0+b.vy*b.age+.5*gForce()*b.age*b.age/H;
    if(b.age>=b.duration)spots.push(b);
  }
  if(beads.length)beads=beads.filter(b=>b.age<b.duration);
  if(spots.length>84)spots.splice(0,spots.length-84);
  for(const j of spots)if(j.age<j.duration+.22){j.age+=dt;live=true;}
  return live;
}
function bead(b){
  const x=b.x*W,y=b.y*H,r=b.drop*unit;
  fx.save();fx.translate(x,y);fx.rotate(Math.atan2(b.vy*H+gForce()*b.age,b.vx*W));
  const grad=fx.createRadialGradient(-r*.2,-r*.16,.1*r,0,0,r);
  grad.addColorStop(0,'#ffe4db');grad.addColorStop(.25,'#c23644');grad.addColorStop(.82,'#93182e');grad.addColorStop(1,'#591321');
  fx.fillStyle=grad;fx.beginPath();fx.ellipse(0,0,r*1.23,r*.91,0,0,2*PI);fx.fill();fx.restore();
}
function stain(j){
  const x=j.x*W,y=j.y*H;
  const area=safeArea();
  if(y>area.footer-15&&abs(x-area.mid)<area.margin+9)return;
  const spread=1-(1-min(1,(j.age-j.duration)/.16))**3;
  const w=unit*j.drop*lerp(.94,j.spread,spread);
  ctx.save();ctx.translate(x,y);ctx.rotate(j.tilt);
  ctx.fillStyle='rgba('+(142+j.hue)+',19,40,'+(.77-.23*spread)+')';
  ctx.beginPath();ctx.ellipse(0,0,w,w*j.ratio,0,0,2*PI);ctx.fill();
  ctx.fillStyle='rgba(255,227,223,.52)';ctx.beginPath();
  ctx.ellipse(-.23*w,-w*j.ratio*.4,w*.23,w*j.ratio*.17,0,0,PI*2);ctx.fill();ctx.restore();
}

// Tension lives on the chosen aril. The half is fixed to a very stiff,
// damped spring. Nothing integrates unless there's input or residual motion.
function at(x,y,touch=false){
  let closest=null, best=Infinity;
  for(const s of arils){
    if(s.phase!=='in'||!s.screen)continue;
    const v=s.screen;
    const dx=(x-v.x),dy=(y-v.y);
    const u=(dx*cos(v.c)-dy*sin(v.c))/v.r;
    const b=(dy*cos(v.c)+dx*sin(v.c))/v.r;
    const distance=hypot(u/(.965-.105*clamp(-1,b,1)),b/1.06);
    if(distance>(touch?max(1.2,17/v.r):1.055))continue;
    // A visible front seed wins a close overlap.
    const rank=distance-.97*s.z+(distance>.89?.17:0);
    if(rank<best){best=rank;closest=s;}
  }
  return closest;
}
function begin(s,pointer,x,y,now=performance.now()){
  if(!s||s.phase!=='in'||grip)return;
  primeSound();
  const v=root(s);
  // A tap pulls along the local surface normal. A real pointer motion
  // replaces that direction the instant it leaves the tap tolerance.
  const ax=.602+1.06*s.x,ay=-.42-.81*s.y,mag=hypot(ax,ay)||1;
  grip={s,pointer,x,y,ox:v.x-x,oy:v.y-y,trail:[{x,y,t:now}],d:0,
    limit:clamp(12,s.r*R*(.86+.21*s.shape),32)};
  Object.assign(s,{phase:'held',tap:false,ux:ax/mag,uy:ay/mag,drag:0,tension:0,dx:0,dy:0,hot:1,nx:0,ny:0,thread:0});
  stage.style.cursor='grabbing';wake();
}
function velocity(g){
  const t=g.trail, last=t[t.length-1];
  if(t.length===1)return {x:0,y:0};
  let dx=0,dy=0,weight=0,biasX=0,biasY=0;
  for(let i=t.length-1;i>=1;i--){
    const b=t[i],a=t[i-1],age=last.t-b.t;
    if(age>80)break;
    const u=b.x-a.x,v=b.y-a.y,ms=max(1,b.t-a.t);
    if((biasX*u+biasY*v)<0&&hypot(biasX,biasY)>3)break;
    const k=exp(-age/31)*min(ms,35);
    biasX+=u;biasY+=v;dx+=u*k/ms;dy+=v*k/ms;weight+=k;
    if(ms>78&&hypot(u,v)<1)return {x:0,y:0};
  }
  if(!weight)return {x:0,y:0};
  const magnitude=hypot(dx,dy)*1000/weight;
  if(magnitude<.08*unit)return {x:0,y:0};
  const cap=unit*3.7;
  const gain=cap*Math.tanh(.58*magnitude/cap)/magnitude;
  return {x:dx*1000/weight*gain,y:dy*1000/weight*gain};
}
function pullSample(x,y,now) {
  const g=grip,s=g.s;
  const prev=g.trail[g.trail.length-1];
  if(now>prev.t||x!==prev.x||y!==prev.y){
    g.trail.push({x,y,t:max(prev.t,now)});
    while(g.trail.length>2&&g.trail[1].t<now-100)g.trail.shift();
  }
  const dx=x-g.x,dy=y-g.y,d=hypot(dx,dy);
  g.d=d;
  if(s.phase==='carried'){
    holdAt(s,x+g.ox,y+g.oy);wake();return;
  }
  if(d>2.5){
    s.ux=dx/d;s.uy=dy/d;
    s.drag=clamp(0,d/g.limit,1);
  }else s.drag=0;
  if(d>=g.limit){
    s.tension=1;
    s.dx=.68*g.limit*s.ux/R;s.dy=.68*g.limit*s.uy/R;
    const rate=velocity(g);
    freeSeed(s,true,hypot(rate.x,rate.y));
    holdAt(s,x+g.ox,y+g.oy);
  }
  wake();
}
function pull(e){
  if(!grip||grip.pointer!==e.pointerId)return;
  for(const p of e.getCoalescedEvents?.()||[])pullSample(p.clientX,p.clientY,p.timeStamp);
  pullSample(e.clientX,e.clientY,e.timeStamp);
}
function release(){
  if(!grip)return;
  const g=grip,s=g.s,rate=velocity(g);
  grip=null;
  if(s.phase==='carried'){
    fly(s,rate.x,rate.y);
  }else{
    const directed=g.d>2.5;
    s.tap=!directed;
    // A short tug that ends before the break gets a small elastic release
    // in that same direction. A stationary tap uses the pocket's angle.
    const speed=directed?clamp(.78*unit,hypot(rate.x,rate.y)+.64*unit,4.7*unit)
                        :unit*(2.53+.39*s.shape-.39*s.y+.32*s.x);
    const vel=directed&&hypot(rate.x,rate.y)>.72*unit?rate:{x:s.ux,y:s.uy};
    const len=hypot(vel.x,vel.y)||1;
    s.launchX=speed*vel.x/len;s.launchY=speed*vel.y/len;
    s.phase='lifting';s.clock=0;s.initial=s.tension;
    s.fromDx=s.dx;s.fromDy=s.dy;
    s.travel=(directed?.66:.54)*g.limit/R;
    s.duration=lerp(.106,.041,s.initial)*(1-.26*s.drag);
  }
  stage.style.cursor='default';hovering=null;wake();
}
function cancel(){
  if(!grip)return;
  const s=grip.s;
  if(s.phase==='carried')fly(s,0,0);
  else Object.assign(s,{phase:'in',tension:0,dx:0,dy:0,hot:0});
  grip=null;hovering=null;stage.style.cursor='default';wake();
}
function physics(dt){
  let live=onTable(dt),tx=0,ty=0,ta=0;
  if(advanceJuice(dt))live=true;
  for(const s of arils){
    if(s.thread>0){s.thread=max(0,s.thread-dt*7.8);live=true;}
    if(s.phase==='in'){
      if(s.nx||s.ny){
        s.nx*=exp(-dt*17);s.ny*=exp(-dt*17);
        if(abs(s.nx)+abs(s.ny)<.015)s.nx=s.ny=0;
        live=true;
      }
      continue;
    }
    if(s.phase==='out'||s.phase==='carried')continue;
    if(s.phase==='held'){
      const target=s.drag**.83;
      s.tension=target;
      const travel=grip.limit/R*s.drag*(.84-.16*s.drag);
      s.dx=s.ux*travel;s.dy=s.uy*travel;
    }else{
      s.clock+=dt;
      const step=min(1,s.clock/s.duration);
      s.tension=lerp(s.initial,1,smooth(step));
      s.dx=lerp(s.fromDx,s.ux*s.travel,step*step);
      s.dy=lerp(s.fromDy,s.uy*s.travel,step*step);
      live=true;
    }
    const t=s.tension,amp=min(2.12,R*.0088)*t;
    tx+=s.ux*amp;ty+=s.uy*amp*.83;
    ta+=((s.x*s.uy+s.y*s.ux)*.0077+s.ux*.002)*t;
    if(s.phase==='lifting'&&s.clock>=s.duration){
      freeSeed(s,false,hypot(s.launchX,s.launchY));
      fly(s,s.launchX,s.launchY);
    }
  }
  const p=shell;
  if(!reduced.matches){
    tx=clamp(-2.3,tx,2.3);ty=clamp(-1.95,ty,1.95);ta=clamp(-.0062,ta,.0062);
    const n=max(1,Math.ceil(dt*180)), h=dt/n;
    for(let j=0;j<n;j++){
      p.vx+=((tx-p.x)*1910-p.vx*49)*h;p.x+=p.vx*h;
      p.vy+=((ty-p.y)*1910-p.vy*49)*h;p.y+=p.vy*h;
      p.va+=((ta-p.a)*1580-p.va*43)*h;p.a+=p.va*h;
    }
    p.x=clamp(-2.55,p.x,2.55);p.y=clamp(-2.2,p.y,2.2);p.a=clamp(-.007,p.a,.007);
    if(abs(p.x-tx)+abs(p.y-ty)+abs(p.a-ta)*R+.024*(abs(p.vx)+abs(p.vy)+abs(p.va)*R)>.007)live=true;
    else Object.assign(p,{x:tx,y:ty,a:ta,vx:0,vy:0,va:0});
  } else Object.assign(p,{x:0,y:0,a:0,vx:0,vy:0,va:0});
  return live;
}
function hover(s){
  if(hovering===s)return;
  if(hovering)hovering.hot=0;
  if(s)s.hot=1;
  hovering=s;
  stage.style.cursor=s?'grab':'default';wake();
}
stage.addEventListener('pointerdown',e=>{
  if(!ready||e.button!==0||!e.isPrimary)return;
  focus=null;
  const s=at(e.clientX,e.clientY,e.pointerType!=='mouse');
  if(!s){hover(null);wake();return;}
  e.preventDefault();stage.setPointerCapture(e.pointerId);
  hover(s);begin(s,e.pointerId,e.clientX,e.clientY,e.timeStamp);
});
stage.addEventListener('pointermove',e=>{
  if(grip)return pull(e);
  if(e.pointerType==='mouse'&&!e.buttons)hover(at(e.clientX,e.clientY));
});
stage.addEventListener('pointerup',e=>{
  if(grip&&grip.pointer===e.pointerId){pull(e);release();}
  if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
});
for(const event of ['pointercancel','lostpointercapture']){
  stage.addEventListener(event,e=>{if(grip&&grip.pointer===e.pointerId)cancel()});
}
stage.addEventListener('pointerleave',()=>{if(!grip)hover(null)});
stage.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('blur',cancel);
function reset(){
  cancel();
  for(const s of arils)s.zone.hidden=false;
  count=0;hovering=null;focus=null;beads=[];spots=[];
  Object.assign(shell,{x:0,y:0,a:0,vx:0,vy:0,va:0});
  for(const s of arils)Object.assign(s,{phase:'in',dx:0,dy:0,tension:0,hot:0,body:null,nx:0,ny:0,thread:0});
  $('num').textContent='0';$('hint').style.opacity='1';$('hint').hidden=false;$('again').hidden=true;
  stage.style.cursor='default';wake();
}
function select(dx=0,dy=0){
  const old=focus===null?null:arils[focus];
  const from=old||{x:0,y:0};
  let metric=Infinity,choice=null;
  for(const s of arils){
    if(s.phase!=='in')continue;
    const x=s.x-from.x,y=s.y-from.y;
    const dot=x*dx+y*dy;
    if((dx||dy)&&dot<.015)continue;
    const cost=hypot(x,y)+2*abs(x*dy-y*dx);
    if(cost<metric){metric=cost;choice=s.id;}
  }
  focus=choice??(old?.phase==='in'?focus:null);wake();
}
stage.addEventListener('focus',()=>{if(stage.matches(':focus-visible'))select()});
stage.addEventListener('blur',()=>{focus=null;wake()});
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||!ready)return;
  if(e.key==='r'||e.key==='R')return reset();
  if(e.key==='m'||e.key==='M')return toggleSound();
  if(e.key==='-'||e.key==='_')return setZoom(zoomIndex-1);
  if(e.key==='+'||e.key==='=')return setZoom(zoomIndex+1);
  if(e.key==='0')return setZoom(2);
  if(e.target.closest('button'))return;
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
  if(dir){e.preventDefault();stage.focus({preventScroll:true});select(...dir);}
  else if((e.key===' '||e.key==='Enter')&&!grip){
    e.preventDefault();
    if(focus===null)select();
    if(focus!==null){begin(arils[focus],-1,0,0);release();select();}
    else if(count===arils.length)reset();
  }
});
$('reset').onclick=reset;
$('again').onclick=reset;

$('less').onclick=()=>setZoom(zoomIndex-1);
$('more').onclick=()=>setZoom(zoomIndex+1);
$('scale').onclick=()=>setZoom(2);
addEventListener('resize',resize);
webgl.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false});
webgl.addEventListener('webglcontextrestored',prepare);
if(plate.complete&&plate.naturalWidth)prepare();else plate.onload=prepare;
})();
