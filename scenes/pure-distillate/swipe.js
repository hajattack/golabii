'use strict';
const GlassPane=(()=>{
 const clamp=x=>Math.max(0,Math.min(1,x));
 const ease=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
 const tau=2*Math.PI;
 const ivory='#fff8e9';
 const hand=new Path2D('M -3 15 L -3 2.1 C -3 -1.3 -1.65 -2.9 .24 -2.9 C 2.45 -2.9 3.4 -1.15 3.4 1.9 L 3.4 10.3 C 4 7.65 9.4 7.7 9.65 11.64 C 11.1 9.1 15.35 10.52 15.5 13.66 C 17.7 11.59 21.14 13.32 21.24 16.7 L 21.32 22 C 21.32 28 17.96 31.2 17.5 34.3 L 2.6 34.3 C 1.96 31 -1.9 29 -4.55 25.5 L -11.6 16.81 C -14.45 13.38 -10.75 10.65 -8.12 12.43 L -3 16.33 Z');

 function disk(c,x,y,r,fill,outline,width){
   c.beginPath();c.arc(x,y,r,0,tau);
   if(fill){c.fillStyle=fill;c.fill()}
   if(outline){c.lineWidth=width;c.strokeStyle=outline;c.stroke()}
 }
 function finger(c,x,y,t,u){
   const show=ease(.53,.96,t)*ease(3.35,2.99,t);
   if(!show)return;
   const contact=ease(1.13,1.51,t)*ease(3.24,2.93,t);
   const pulse=ease(1.01,1.67,t);
   c.save();c.translate(x,y);c.globalAlpha*=show;
   c.shadowColor='#23070ac4';c.shadowBlur=6;c.shadowOffsetY=2;
   if(pulse>0&&pulse<1)disk(c,0,0,13+18*pulse,null,'rgba(255,247,221,'+(1-pulse)+')',.92);
   disk(c,0,0,13.3-2*contact,'#fffdf51a',ivory,1.1);
   c.translate(0,5*(1-contact));
   c.rotate(-.44+.39*u+.042*Math.sin(tau*u));const k=.93-.13*contact;c.scale(k,k);
   c.lineJoin='round';c.fillStyle='#49151a92';c.fill(hand);
   c.lineWidth=1.85;c.strokeStyle=ivory;c.stroke(hand);
   c.restore();
 }
 // A permanent alpha field in pane coordinates. Subpixel coverage is
 // counted once, even if two finger paths cross or retrace each other.
 const width=576;
 function canvas(w,h){
   const c=document.createElement('canvas');c.width=w;c.height=h;return c;
 }
 class Pane{
  constructor(tall,visible=[0,1]){
   this.tall=tall;
   const w=width,h=this.h=tall?1152:324;
   this.mask=canvas(w,h);this.m=this.mask.getContext('2d');
   this.raster=this.m.createImageData(w,h);
   this.alpha=new Uint8Array(w*h);
   this.texture=new Float32Array(w*h);
   for(let y=0,i=0;y<h;y++){
    for(let x=0;x<w;x++,i++){
     const h0=(Math.imul(x+37,1538407)^Math.imul(y+171,3348079))>>>0;
     const hash=(Math.imul(h0^(h0>>>15),2246822519)>>>0)/4294967296;
     this.texture[i]=.28*Math.sin(x*.226+y*.153)+.22*Math.cos(x*.107-y*.35)+.5*(hash-.5);
    }
   }
   this.step=0;this.progress=0;this.done=false;
   this.changed=false;this.pane=null;this.crop(visible);
  }
  crop(visible){
   const n=width*this.h;
   this.first=Math.round(this.h*clamp(visible[0]))*width;
   this.end=Math.round(this.h*clamp(visible[1]))*width;
   if(this.end<=this.first){this.first=0;this.end=n}
   this.all=(this.end-this.first)*255;
   this.amount=0;
   for(let j=this.first;j<this.end;j++)this.amount+=this.alpha[j];
  }
  get coverage(){return this.done?1:this.amount/this.all}
  get over(){return 4*this.amount>this.all}
  dab(x,y,r){
   const w=width,h=this.h,alpha=this.alpha,noise=this.texture;
   const x1=Math.min(w,Math.ceil(x+r+3)),y1=Math.min(h,Math.ceil(y+r+3));
   for(let j=Math.max(0,Math.floor(y-r-3));j<y1;j++){
    for(let i=Math.max(0,Math.floor(x-r-3));i<x1;i++){
     const k=j*w+i;
     if(alpha[k]===255)continue;
     const dist=Math.hypot(i+.5-x,(j+.5-y)*1.09);
     // Broken wet rim around the contact patch.
     const tip=dist/r+noise[k]*.124+.023*Math.sin(.86*j+.32*i);
     if(tip>=1.03)continue;
     const edge=ease(.59,.91,tip);
     const a=Math.round(255*ease(1.03,.73,tip)*(1-edge*.1*(.5+.5*Math.cos(45*tip))));
     if(a>alpha[k]){
       if(k>=this.first&&k<this.end)this.amount+=a-alpha[k];
       this.raster.data[4*k+3]=alpha[k]=a;this.changed=true;
     }
    }
   }
  }
  line(from,to,scale=1){
   if(this.done||this.progress>0)return;
   const dx=(to.x-from.x)*width,dy=(to.y-from.y)*this.h;
   const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/(this.tall?6:3.2)));
   for(let i=0;i<=steps;i++){
    const x=from.x*width+dx*i/steps,y=from.y*this.h+dy*i/steps;
    this.dab(x,y,width*(this.tall?.087:.049)*scale*(1+.041*Math.sin(.072*x+.05*y)+.017*Math.cos(.12*x-.076*y)));
   }
  }
  tip(u){
   const arc=Math.sin(Math.PI*u),drift=Math.sin(2*Math.PI*u);
   return this.tall?{x:.17+.59*u,y:.549-.048*arc-.014*u+.003*drift}:
       {x:.264+.365*u,y:.566-.111*arc-.033*u+.009*drift};
  }
  demo(t){
   if(t<=1.5||this.done||this.progress>0)return;
   // Replay the same contact patches regardless of refresh rate or orientation.
   const end=Math.floor(144*ease(1.5,3,t));
   for(;this.step<end;this.step++){
     const u=(this.step+1)/144;
     const pressure=(.52+.48*ease(0,.19,u))*(1-.52*ease(.79,1,u));
     this.line(this.tip(this.step/144),this.tip(u),(.64+.041*Math.sin(u*9))*pressure);
   }
  }
  hand(ctx,t){
   if(t<.53||t>3.35)return;
   const u=ease(1.5,3,t),pos=this.tip(u),k=ctx.canvas.width/(this.tall?428:1040);
   ctx.save();ctx.translate(pos.x*ctx.canvas.width,pos.y*ctx.canvas.height);
   ctx.scale(k,k);finger(ctx,0,0,t,u);ctx.restore();
  }
  // A two-pass distance transform starts the clearing front right at the
  // existing strokes. Moisture breaks up in fine scallops as the front spreads.
  distances(){
   const w=width,h=this.h,n=w*h,d=new Float32Array(n);
   for(let i=0;i<n;i++){
    const x=i%w;
    d[i]=this.alpha[i]>126?0:Math.min(
     x?d[i-1]+1:3000,i>=w?d[i-w]+1:3000,
     x&&i>w?d[i-w-1]+1.414:3000,x<w-1&&i>=w?d[i-w+1]+1.414:3000);
   }
   let max=1;
   for(let i=n-1;i>=0;i--){
    let x=i%w;
    d[i]=Math.min(d[i],x<w-1?d[i+1]+1:3000,i<n-w?d[i+w]+1:3000,
     x&&i<n-w?d[i+w-1]+1.414:3000,x<w-1&&i<n-w?d[i+w+1]+1.414:3000);
    max=Math.max(max,d[i]);
   }
   for(let i=0;i<n;i++){
     const x=i%w,y=i/w;
     const ripple=.027*Math.sin(x*.061+.016*y)+.014*Math.sin(.079*y-x*.022)+.013*this.texture[i]+.021*Math.sin(.029*y+x*.031);
     d[i]=clamp(.022+.708*d[i]/max+ripple);
   }
   this.timing=d;
  }
  develop(k){
   if(this.done||k<=this.progress)return;
   this.progress=clamp(k);
   if(k>=1){this.done=true;this.timing=null;return}
   if(!this.timing)this.distances();
   const data=this.raster.data,alpha=this.alpha;
   for(let i=0;i<alpha.length;i++){
     const q=this.timing[i];
     data[i*4+3]=alpha[i]+Math.round((255-alpha[i])*ease(q-.018,q+.201,k));
   }
   this.changed=true;
  }
  render(ctx,wet,clear){
   const w=ctx.canvas.width,h=ctx.canvas.height;
   if(this.done){ctx.drawImage(clear,0,0,w,h);return}
   if(!this.amount&&!this.progress){ctx.drawImage(wet,0,0,w,h);return}
   if(this.changed){this.m.putImageData(this.raster,0,0);this.changed=false}
   if(!this.pane||this.pane.width!==w||this.pane.height!==h){
    this.pane=canvas(w,h);this.fp=this.pane.getContext('2d');
   }
   const fp=this.fp;
   fp.globalCompositeOperation='source-over';fp.drawImage(wet,0,0,w,h);
   fp.globalCompositeOperation='destination-out';fp.drawImage(this.mask,0,0,w,h);
   ctx.drawImage(clear,0,0,w,h);
   ctx.drawImage(this.pane,0,0,w,h);
  }
 }
 return Pane;
})();
if(typeof module!=='undefined'&&module.exports)module.exports=GlassPane;
