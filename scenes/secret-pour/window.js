import {solve} from './film.js';
import {frequency,forces,flow} from './hydraulics.js';
import {vertex,glass,surface,fragment} from './optics.js';
const WIDE='bouquets.webp', TALL='pair.webp';
const canvas=document.querySelector('#pane'), replay=document.querySelector('#replay');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const stopAt=location.hash.match(/^#still-at([\d.]+)$/);
const hold=.14, finish=12, rate=1.20;
let visible=window.parent===window, paused=document.hidden;
// Track the first actual entry while the shaders and images load. A cold
// load may consume the short dry hold but never skips the opening drips.
let entered=visible?performance.now():null;
let gl,program,active=false,elapsed=0,last=0,raf=0,ready=false,token=0,ratio=0,staticMode=false;
const textures=[];

function setReady(){
  window.__ready=true;
  if(!ready && parent!==window && location.origin!=='null')parent.postMessage({type:'golabii-scene-ready'},location.origin);
  ready=true;
}
function shader(src){
  const prog=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,src]]){
    const part=gl.createShader(type);
    gl.shaderSource(part,source);gl.compileShader(part);
    if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(part));
    gl.attachShader(prog,part);gl.deleteShader(part);
  }
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  ['plate','state','resist','grain','wall','film','spill','stems','rays'].forEach((name,i)=>{
    gl.uniform1i(gl.getUniformLocation(prog,name),i);
  });
  const u={};
  for(const name of ['size','imageAspect','clock','t','breeze'])u[name]=gl.getUniformLocation(prog,name);
  return {prog,u};
}
function bind(unit,texture){
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(gl.TEXTURE_2D,texture);
}
function sampler(unit,wrap=gl.CLAMP_TO_EDGE,mip=false){
  const texture=gl.createTexture();bind(unit,texture);
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,wrap);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  return texture;
}
function target(unit,format,w,h,mip=false){
  const texture=sampler(unit,gl.CLAMP_TO_EDGE,mip);
  gl.texStorage2D(gl.TEXTURE_2D,mip?1+Math.floor(Math.log2(Math.max(w,h))):1,format,w,h);
  const fb=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Missing float attachment');
  gl.clear(gl.COLOR_BUFFER_BIT);
  return {fb,texture,w,h};
}
function dispose(target){
  if(target){gl.deleteTexture(target.texture);gl.deleteFramebuffer(target.fb);}
}
let acceleration,integrate,optics,polish,tick=0,fluid,scratch,wall,film;
function gpu(){
  gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:false});
  if(!gl||!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float')))
    throw Error('Floating point targets unavailable');
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.disable(gl.DITHER);
  acceleration=shader(forces);integrate=shader(flow);
  optics=shader(glass);polish=shader(surface);program=shader(fragment);
  textures[0]=sampler(0,gl.MIRRORED_REPEAT,true);
  textures[7]=sampler(7,gl.MIRRORED_REPEAT);
  textures[2]=sampler(2);textures[6]=sampler(6);
  textures[3]=sampler(3,gl.REPEAT);
  const noise=new Uint8Array(256*256);
  let seed=1613;
  for(let i=0;i<noise.length;i++)noise[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24;
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,noise);
}
function pass(effect,target,time){
  gl.useProgram(effect.prog);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target?.fb||null);
  gl.viewport(0,0,target?.w||canvas.width,target?.h||canvas.height);
  gl.uniform2f(effect.u.size,canvas.width,canvas.height);
  gl.uniform1f(effect.u.t,time);
  gl.uniform1f(effect.u.clock,time);
  gl.drawArrays(gl.TRIANGLES,0,3);
}
let current='', cancel=null;
async function transport(aspect) {
  if (!new URL(import.meta.url).pathname.endsWith('/window.js') || !window.Worker || !window.OffscreenCanvas)
    return solve(aspect);
  try {
    return await new Promise((resolve,reject)=>{
      const worker=new Worker(new URL('./transport.js',import.meta.url),{type:'module'});
      const close=()=>{worker.terminate();cancel=null};
      cancel=()=>{close();resolve(null)};
      worker.onmessage=event=>{close();resolve(event.data)};
      worker.onerror=event=>{event.preventDefault();close();reject(event)};
      worker.postMessage(aspect);
    });
  } catch {
    return solve(aspect);
  }
}
async function configure(w,h,source){
  const id=++token;
  if(cancel)cancel();
  const rebuild=ratio!==w/h || !fluid;
  let image,wind;
  if(current!==source){
    image=new Image();wind=new Image();
    image.src=source;
    wind.src=source===TALL?'sway-phone.webp':'sway.webp';
  }
  const geometry=rebuild?transport(w/h):null;
  if(image){
    await Promise.all([image.decode(),wind.decode()]);
    if(id!==token)return false;
    bind(7,textures[7]);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,wind);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.BROWSER_DEFAULT_WEBGL);
    bind(0,textures[0]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);
    for(const shader of [optics,program]){
      gl.useProgram(shader.prog);gl.uniform1f(shader.u.imageAspect,image.width/image.height);
    }
    current=source;
  }
  if(rebuild){
    const boundary=await geometry;
    if(id!==token||!boundary||gl.isContextLost())return false;
    ratio=w/h;
    bind(2,textures[2]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,boundary.w,boundary.h,0,gl.RED,gl.UNSIGNED_BYTE,boundary.sdf);
    const {fw,fh}=boundary;
    bind(6,textures[6]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,fw,fh,0,gl.RED,gl.UNSIGNED_BYTE,boundary.link);
    dispose(fluid);dispose(scratch);dispose(film);
    fluid=target(1,gl.RGBA16F,fw,fh);
    scratch=target(1,gl.RGBA16F,fw,fh);
    film=target(5,gl.RGBA16F,fw,fh);
    tick=0;
  }
  canvas.width=w;canvas.height=h;
  dispose(wall);wall=target(4,gl.RGBA8,w,h,true);
  // Cache refraction, blur and transmission with the wall in one pass.
  if(textures[8] && gl.isTexture(textures[8]))gl.deleteTexture(textures[8]);
  textures[8]=sampler(8);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,textures[8],0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Missing glass targets');
  pass(optics,wall,0);
  bind(4,wall.texture);gl.generateMipmap(gl.TEXTURE_2D);
  return true;
}
function draw(seconds){
  const time=Math.max(Math.min(seconds,finish)-hold,0.)*rate;
  const n=Math.round(time*frequency);
  if(tick>n){
    gl.bindFramebuffer(gl.FRAMEBUFFER,fluid.fb);gl.clear(gl.COLOR_BUFFER_BIT);tick=0;
  }
  while(tick<n){
    bind(1,fluid.texture);pass(acceleration,scratch,tick/frequency);
    bind(1,scratch.texture);pass(integrate,fluid,tick/frequency);
    tick++;
  }
  bind(1,fluid.texture);
  pass(polish,film,time);
  bind(5,film.texture);
  gl.useProgram(program.prog);
  gl.uniform1f(program.u.breeze,seconds);
  pass(program,null,time);
}
function step(now){
  raf=0;
  if(!active||paused||!visible||staticMode)return;
  if(last)elapsed=Math.min(finish,elapsed+Math.max(0,now-last)/1000);
  last=now;draw(elapsed);
  if(elapsed>=finish){active=false;replay.hidden=false;last=0;return;}
  raf=requestAnimationFrame(step);
}
function resume(){
  last=0;
  if(active&&!paused&&visible&&!staticMode&&!raf)raf=requestAnimationFrame(step);
}
function fallback(error){
  console.warn('Secret Pour — showing the still image',error);
  program=null;
  active=false;
  token++;if(cancel)cancel();
  canvas.style.display='none';
  replay.hidden=true;
  const picture=document.querySelector('picture');
  picture.removeAttribute('aria-hidden');
  picture.querySelector('img').alt=canvas.getAttribute('aria-label');
  picture.querySelector('source').srcset='fallback-mobile.webp';
  picture.querySelector('img').src='fallback.webp';
  picture.style.visibility='visible';
  setReady();
}
async function resize(){
  const w=innerWidth,h=innerHeight;
  if(!gl||gl.isContextLost()||!w||!h||!program)return;
  const scale=Math.min(devicePixelRatio||1,2.5,Math.sqrt(3.15e6/(w*h)));
  const full=elapsed>=finish;
  if(!await configure(Math.round(w*scale),Math.round(h*scale),w/h<=.8?TALL:WIDE))return;
  if(!ready && visible && entered!=null && !paused)elapsed=Math.min(hold,(performance.now()-entered)/1000);
  if(full)elapsed=finish;
  staticMode=!!stopAt||reduce.matches;
  if(stopAt)elapsed=+stopAt[1];
  else if(reduce.matches)elapsed=finish;
  draw(elapsed);
  canvas.style.display='block';
  document.querySelector('picture').style.visibility='hidden';
  replay.hidden=staticMode||elapsed<finish;
  active=!staticMode && elapsed<finish;setReady();resume();
}
function boot(){
  try{gpu();resize().catch(fallback);}catch(error){fallback(error)}
}
replay.onclick=()=>{elapsed=0;active=true;replay.hidden=true;draw(0);resume()};
if(!visible) {
  if('IntersectionObserver' in window) new IntersectionObserver(([e])=>{
    const inView=e.isIntersecting && e.intersectionRatio>=.35;
    if(!visible && inView)entered=e.time;
    if(visible!==inView){visible=inView;resume();}
  },{threshold:[0,.35,.6]}).observe(document.documentElement);
  else visible=true;
}
document.addEventListener('visibilitychange',()=>{paused=document.hidden;resume()});
let timer;
addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>resize().catch(fallback),150)});
reduce.addEventListener('change',()=>{elapsed=0;resize().catch(fallback)});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.querySelector('picture').style.visibility='visible';fallback('Graphics context lost')});
canvas.addEventListener('webglcontextrestored',()=>{
  current='';ratio=0;
  fluid=scratch=film=wall=null;
  textures.length=0;boot();
});
boot();
