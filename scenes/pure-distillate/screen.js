'use strict';
const $=sel=>document.querySelector(sel), wet=$('#wet'), v=$('#screen'), films=[wet,v], dialog=$('#study'),play=$('#pause'),gallery=$('#gallery'),look=$('#look'),reduced=matchMedia('(prefers-reduced-motion: reduce)'),buttons=Array.from(document.querySelectorAll('.names button'));

const shape=matchMedia('(max-aspect-ratio:6/5)');
const filmVersion='?v=bloom75';
// At 24 fps a 43-frame lead brings the first fall forward by 1.79 s.
// During the mist intro we gain the same time by shortening the wipe.
const fallLead=43/24, swipeSeconds=2.05, liftSeconds=.74;
// Keep the full bouquets in view at the end of the shorter wipe.
const mistRate=.575;
const embedded=parent!==window;
let visible=!embedded,announced=false,framePending=false;
const poster=new Image(),clearPoster=new Image();
const ctx=look.getContext('2d',{alpha:false}),hint=$('#hint');
let active=0,exitTimer,tall=null,running=!reduced.matches;
let pointer=null,dirty=true,then=null,lastV=-1,lastSync=0,seek=0;
let glass,tour=0,interrupted=false,strokes=[],reveal=null,settled=reduced.matches;
const stateKey='golabii-pure-distillate-v2';
try{settled=settled||sessionStorage.getItem(stateKey)==='clear'}catch{}
function remember(){
  try{sessionStorage.setItem(stateKey,settled||reveal!==null?'clear':'mist')}catch{}
}
function update(){dirty=true;scheduleFrame()}
poster.onload=clearPoster.onload=update;
const cue=$('#invitation'), plate=new Image(),imprint=new Image(),invitation=new Relief(plate,imprint);
let riseAt=null;
plate.onload=imprint.onload=update;
plate.src='Rise.webp?v=rubyrelief';imprint.src='Names.webp?v=rubyrelief';
function positionCue(){
 const r=look.getBoundingClientRect();
 invitation.layout(look.width,look.height,r.width,r.height,(innerHeight-r.top)/r.height);
 const box=invitation.box;
 cue.style.left=(box.x/look.width*100)+'%';
 cue.style.top=((box.y+box.height/2)/look.height*100)+'%';
 cue.style.width=(box.width/look.width*100)+'%';
 cue.style.height=(box.height/look.height*100)+'%';
 const grid=$('.names');
 grid.style.left=100*invitation.left+'%';
 grid.style.right=100*(1-invitation.right)+'%';
 grid.style.top=invitation.labelTop*100+'%';
 grid.style.bottom=(1-invitation.bottom)*100+'%';
 update();
}
function riseTime(now){
 if(!settled)return null;
 return riseAt===null||reduced.matches?99:(now-riseAt)/1000;
}
function showCue(now){
 const elapsed=riseTime(now);
 cue.hidden=!settled||elapsed<=.52||!plate.naturalWidth;
 if(!settled)return;
 if(elapsed<1.18)update();
 else riseAt=null;
}
function icon(){
 play.classList.toggle('stopped',!running);
 play.setAttribute('aria-label',running?'Pause animation':'Play animation');
 play.title=running?'Pause · Space':'Play · Space';
}
function syncPlayback(){
 then=null;
 syncPortrait();
 for(const el of films){
   if(!visible||document.hidden||dialog.open||!running||(settled&&el===wet)){
     el.pause();
   }else if(el.src){
     // Keep both views in step as the buds open behind the glass.
     // Return to normal speed for the cascade once the glass clears.
     el.playbackRate=settled?1:mistRate;
     el.muted=true;
     el.play().catch(err=>{
       if(err.name==='NotAllowedError'&&el===v){running=false;syncPlayback();icon()}
     });
   }
 }
 update();
}
function toggle(){
 running=!running;
 if(running)ensureFilms();
 syncPlayback();icon()
}
function crop(){
 const r=look.getBoundingClientRect();
 return [Math.max(0,-r.top/r.height),Math.min(1,(innerHeight-r.top)/r.height)];
}
function restore(){
 glass=new GlassPane(tall,crop());
 if(settled||reveal!==null){
   settled=true;reveal=null;glass.develop(1);
 }else{
   // Reproject the example and real touches in the new pane.
   glass.demo(tour);
   for(const path of strokes){
     for(let i=1;i<path.length;i++)glass.line(path[i-1],path[i]);
   }
   if(glass.over)clearAll();
 }
 hint.hidden=settled||reveal!==null;
 update();
}
function loadFilm(el,url){
 el.onloadedmetadata=()=>{if(seek>0&&seek<el.duration)el.currentTime=seek};
 el.onloadeddata=el.onseeked=el.onerror=update;
 el.src=url+filmVersion;
}
function choose(){
 const portrait=shape.matches;
 if(portrait===tall){positionCue();glass.crop(crop());if(glass.over)clearAll();return}
 tall=portrait;
 const name=tall?'Portrait':'Ruby';
 seek=v.readyState>=2?v.currentTime:(settled?fallLead:0);
 lastV=-1;pointer=null;then=null;
 look.width=tall?1152:2048;look.height=tall?2304:1152;positionCue();
 poster.src=name+'.webp'+filmVersion;
 clearPoster.src=name+'-clear.webp'+filmVersion;
 restore();
 // A return visit only needs the clear loop. Keep the stills usable when
 // video is unavailable, including data saver and reduced motion.
 for(const film of films){
   film.pause();film.removeAttribute('src');film.load();
 }
 if(running&&!navigator.connection?.saveData){
   loadFilm(v,name+'-clear.mp4');
   if(!settled)loadFilm(wet,name+'.mp4');
 }else if(navigator.connection?.saveData){running=false}
 $('#save').href=name+'-clear.mp4'+filmVersion;
 $('#save').download='Golabii - Pure Distillate'+(tall?' - portrait':'')+'.mp4';
 syncPlayback();
}
function ensureFilms(){
 const name=tall?'Portrait':'Ruby';
 if(!v.src)loadFilm(v,name+'-clear.mp4');
 if(!settled&&!wet.src)loadFilm(wet,name+'.mp4');
}
function restart(){
 if(dialog.open)return;
 for(const el of films){if(el.readyState)el.currentTime=0;el.playbackRate=1}
 seek=tour=0;then=reveal=pointer=null;
 interrupted=settled=false;strokes=[];riseAt=null;cue.hidden=true;
 lastV=-1;restore();remember();running=true;ensureFilms();syncPlayback();icon()
}
function clearAll(){
 if(settled||reveal!==null)return;
 interrupted=true;hint.hidden=true;reveal=performance.now();
 // When someone swipes early, advance through the remaining bloom during
 // the lift. Both views keep the same clock, with no cut under the finger.
 if(running&&wet.readyState>=2&&v.readyState>=2){
   const remaining=Math.max(0,1-wet.currentTime/(mistRate*swipeSeconds));
   const rate=mistRate+remaining*1.31/liftSeconds;
   for(const el of films)el.playbackRate=rate;
 }
 if(!glass.amount)glass.line({x:.49,y:.5},{x:.51,y:.5},.22);
 remember();update()
}
hint.onclick=clearAll;
function animateGlass(now){
 const dt=then===null?0:Math.max(0,(now-then)/1000);
 then=now;
 if(!settled&&reveal===null&&!interrupted&&!pointer&&running&&tour<3.35){
   tour=Math.min(3.35,tour+dt*3.35/swipeSeconds);
   glass.demo(tour);
   if(glass.over)clearAll();
   if(tour===3.35&&embedded)clearAll();
   update();
 }
 if(reveal!==null){
   glass.develop(reduced.matches?1:(now-reveal)/(liftSeconds*1000));
   if(glass.done){
     settled=true;riseAt=now;reveal=null;strokes=[];wet.pause();remember()
   }
   update();
 }
 const phase=settled?'clear':reveal!==null?'lifting':interrupted?'manual':tour<1.5?'written':tour<3.35?'swiping':'waiting';
 if(look.dataset.phase!==phase)look.dataset.phase=phase;
 if(dirty)look.dataset.cleared=(100*glass.coverage).toFixed(2);
}
function paint(now){
 if(dialog.open)return;
 const ready=wet.readyState>=2&&v.readyState>=2;
 const clear=v.readyState>=2?v:clearPoster;
 const mist=ready?wet:poster;
 if((clear===clearPoster&&(!clear.complete||!clear.naturalWidth))||
    (!settled&&mist===poster&&(!mist.complete||!mist.naturalWidth)))return;
 if(!settled&&ready&&now-lastSync>160&&!wet.seeking&&!v.seeking){
   lastSync=now;
   let d=v.currentTime-wet.currentTime;
   if(Math.abs(d)>wet.duration*.5)d-=Math.sign(d)*wet.duration;
   if(Math.abs(d)>.09)v.currentTime=wet.currentTime;
   else v.playbackRate=wet.playbackRate-(Math.abs(d)>.012?Math.max(-.06,Math.min(.06,d*.84)):0);
 }else if(settled&&v.playbackRate!==1)v.playbackRate=1;
 if(visible&&!document.hidden)animateGlass(now);
 showCue(now);
 const frame=Math.floor(v.currentTime*24);
 if(lastV===frame&&!dirty)return;
 glass.render(ctx,mist,clear);
 const moving=invitation.draw(ctx,riseTime(now),gallery.classList.contains('cinema'),now);
 if(!interrupted&&!settled&&tour<3.35)glass.hand(ctx,tour);
 lastV=frame;dirty=moving;
 look.classList.add('ready');
 if(!announced){
   announced=true;
   if(embedded)parent.postMessage({type:'golabii-scene-ready'},location.origin);
 }
}
function scheduleFrame(){
 if(!framePending){framePending=true;requestAnimationFrame(tick)}
}
function tick(now){
 framePending=false;
 if(!announced||(visible&&!document.hidden))paint(now);
 if(!dialog.open&&visible&&!document.hidden&&(running||dirty||reveal!==null))scheduleFrame();
}
new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting&&entry.intersectionRatio>=.25;
 syncPlayback();
},{threshold:[0,.25]}).observe(gallery);
document.addEventListener('visibilitychange',syncPlayback);
function coord(e){
 const r=look.getBoundingClientRect();
 return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
}
function hit(p){return settled?invitation.hit(p):null}
function drag(p){
 if(settled||reveal!==null)return;
 if(!pointer.path){
   interrupted=true;
   pointer.path=[pointer.start];strokes.push(pointer.path)
 }
 const a=pointer.path[pointer.path.length-1];
 glass.line(a,p);pointer.path.push(p);
 if(glass.over)clearAll();
 update();
}
look.addEventListener('pointerdown',e=>{
 if(e.button!==0||pointer)return;
 pointer={id:e.pointerId,start:coord(e),x:e.clientX,y:e.clientY,moved:false};
 look.setPointerCapture(e.pointerId)
});
function move(e){
 const p=coord(e);
 if(!pointer){
   const h=hit(p);look.dataset.hit=h!==null;
   invitation.hover(settled&&typeof h==='number'?h:null);update();return
 }
 if(e.pointerId!==pointer.id)return;
 if(Math.hypot(pointer.x-e.clientX,pointer.y-e.clientY)>4)pointer.moved=true;
 // Vertical gestures belong to the parent page. A cancelled scroll
 // must not interrupt the demonstration or add a permanent stroke.
 if(pointer.moved&&e.pointerType==='touch'&&!pointer.path&&
    Math.abs(e.clientY-pointer.y)>Math.abs(e.clientX-pointer.x))return;
 if(pointer.moved)drag(p)
}
look.addEventListener('pointermove',move);
look.addEventListener('pointerleave',()=>{invitation.hover(null);update()});
buttons.forEach((b,i)=>{
 b.addEventListener('focus',()=>{if(settled){invitation.hover(i);update()}});
 b.addEventListener('blur',()=>{invitation.hover(null);update()});
});
look.addEventListener('lostpointercapture',e=>{
 if(pointer?.id===e.pointerId)pointer=null;
});
look.addEventListener('pointerup',e=>{
 if(pointer?.id!==e.pointerId)return;
 move(e);
 const p=pointer;pointer=null;
 if(p.moved){
   // A single deliberate horizontal sweep is enough on a phone.
   if(Math.abs(e.clientX-p.x)>look.clientWidth*.32)clearAll();
   return
 }
 const what=hit(p.start);
 if(gallery.classList.contains('cinema'))exitCinema();
 else if(!settled)clearAll();
 else if(what!==null)openPlant(what)
});
$('#replay').onclick=restart;
window.addEventListener('resize',choose);
shape.addEventListener('change',choose);
play.onclick=toggle;
function exitCinema(){
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 gallery.classList.remove('cinema');update()
}
$('#expand').onclick=async()=>{
 if(gallery.classList.contains('cinema')){exitCinema();return}
 gallery.classList.add('cinema');update();
 try{await gallery.requestFullscreen()}catch{exitCinema()}
};
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement){gallery.classList.remove('cinema');update()}});
// A single, muted portrait follows the selected plant. The two overview
// films remain paused for as long as the notes are open.
const portrait=$('#bloom'),motion=$('#motion'),zoom=$('#zoom'),backButton=$('#back');
let portraitURL='',wantsMotion=!reduced.matches&&!navigator.connection?.saveData;
function motionLabel(){
  const label=wantsMotion?'Pause close-up':'Play close-up';
  motion.classList.toggle('stopped',!wantsMotion);
  motion.setAttribute('aria-label',label);motion.title=label;
}
function syncPortrait(){
  if(!dialog.open||!visible||document.hidden||!wantsMotion||!portraitURL){
    portrait.pause();
    return;
  }
  if(!portrait.hasAttribute('src'))portrait.src=portraitURL;
  if(!portrait.paused)return;
  portrait.muted=true;
  const playing=portraitURL;
  portrait.play().catch(err=>{
    if(playing!==portraitURL||err.name==='AbortError')return;
    wantsMotion=false;motionLabel();
  });
}
function loadPortrait(i){
  const stem=notes[i].name;
  portrait.pause();
  portrait.removeAttribute('src');
  portrait.poster=stem+'.webp'+filmVersion;
  portrait.load();
  portraitURL=stem+'.mp4'+filmVersion;
  $('.caption').style.backgroundPositionX=(i*100/3)+'%';
  motion.hidden=false;
  motionLabel();
}
function enlarge(on){
  dialog.classList.toggle('enlarged',on);
  zoom.setAttribute('aria-expanded',String(on));
  const label=on?'Show benefits':'Enlarge close-up';
  zoom.setAttribute('aria-label',label);zoom.title=label;
  backButton.setAttribute('aria-label',on?'Return to benefits':'Return to garden');
}
portrait.onloadedmetadata=()=>{if(portrait.duration>fallLead)portrait.currentTime=fallLead};
motion.onclick=()=>{wantsMotion=!wantsMotion;motionLabel();syncPortrait()};
portrait.onerror=()=>{
  if(!portrait.error)return;
  // Keep the matching still and the notes usable even on a failed download.
  portraitURL='';motion.hidden=true;
  portrait.removeAttribute('src');portrait.load();
};
zoom.onclick=()=>enlarge(!dialog.classList.contains('enlarged'));
portrait.onclick=zoom.onclick;
reduced.addEventListener('change',e=>{
  if(e.matches){wantsMotion=false;motionLabel();syncPortrait()}
});

function openPlant(i){
  const first=!dialog.open;
  clearTimeout(exitTimer);
  active=(i+4)%4;
  const plant=notes[active];
  $('#name').textContent=plant.name;
  $('#persian').textContent=plant.fa;
  $('#note').textContent=plant.note;
  loadPortrait(active);
  const list=$('#notes');
  list.replaceChildren();
  for(const [label,line,url] of plant.rows){
    const li=document.createElement('li'),a=document.createElement('a');
    a.href=url;a.target='_blank';a.rel='noreferrer noopener';
    a.title=plant.tradition?'Open source ↗':'Open study ↗';
    a.setAttribute('aria-label',label+'. '+line+(plant.tradition?' Open source':' Open study')+' in a new tab.');
    const title=document.createElement('span'),text=document.createElement('span');
    title.textContent=label;text.textContent=line;
    a.append(title,text);
    a.insertAdjacentHTML('beforeend','<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 15 15 3M5 3h10v10"/></svg>');
    li.append(a);list.append(li);
  }
  $('#previous span').textContent=notes[(active+3)%4].name;
  $('#next span').textContent=notes[(active+1)%4].name;
  if(first){
    dialog.showModal();syncPlayback();$('#back').focus({preventScroll:true});
    dialog.getBoundingClientRect();
  }else{
    syncPortrait();
    if(!reduced.matches){
      for(const item of [$('article'),$('.heading')]){
        item.animate([{opacity:.28,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:270,easing:'ease-out'});
      }
    }
  }
  $('article').scrollTop=0;
  requestAnimationFrame(()=>dialog.classList.add('opened'));
}
function back(){
  if(dialog.classList.contains('enlarged')){enlarge(false);return}
  dialog.classList.remove('opened');clearTimeout(exitTimer);
  portrait.pause();
  exitTimer=setTimeout(()=>{
    dialog.close();
    portraitURL='';
    portrait.removeAttribute('src');portrait.load();
    if(buttons.includes(document.activeElement))buttons[active].focus({preventScroll:true});
    syncPlayback();
  },reduced.matches?0:300)
}
buttons.forEach((b,i)=>b.onclick=()=>{clearAll();openPlant(i)});
cue.onclick=()=>openPlant(0);
$('#back').onclick=back;
dialog.oncancel=e=>{e.preventDefault();back()};
$('#previous').onclick=()=>openPlant(active-1);
$('#next').onclick=()=>openPlant(active+1);
dialog.addEventListener('click',e=>{
 if(e.target===dialog)back();
});
document.addEventListener('keydown',e=>{
 if(dialog.open){if(e.key==='ArrowLeft')openPlant(active-1);if(e.key==='ArrowRight')openPlant(active+1);return}
 if(e.metaKey||e.altKey||e.ctrlKey)return;
 if(e.key==='Escape')exitCinema();
 else if(e.key.toLowerCase()==='r')restart();
 else if(e.key.toLowerCase()==='c')clearAll();
 else if(e.code==='Space'&&!e.target.closest('button,a')){e.preventDefault();toggle()}
});
document.fonts.ready.then(update);
choose();icon();
