'use strict';
// A tile is one height of the moulded floor, including its rounded foot and cast shadow.
// Eight stages raise the face. The last one gives it extra height on focus.
class Relief {
  constructor(rise,names){
    this.rise=rise;
    this.names=names;
    this.hovered=null;
    this.lifts=[0,0,0,0];
    this.lastTime=null;
    this.scratch=document.createElement('canvas');
    this.scratch.width=760;
    this.scratch.height=196;
  }
  layout(w,h,viewportW,viewportH,pageBottom){
    const tall=h>w;
    const aspect=viewportW/viewportH*h/w;
    // Match the horizontal framing of the two cameras. Counter any stretch
    // of the film in the browser so type keeps the same proportions.
    const scale=tall?1920/1696:1;
    const axes=[.192,.397,.602,.805].map(x=>.5+(x-.5)*scale);
    this.edges=axes.slice(1).map((x,i)=>(x+axes[i])/2);
    this.left=axes[0]-(axes[1]-axes[0])/2;
    this.right=axes[3]+(axes[3]-axes[2])/2;
    // pageBottom is the bottom of the section in local canvas coordinates.
    // Cropping a tall frame or letterboxing a wide one changes that position.
    const size=tall?.734:1;
    const sy=size*aspect;
    const stems=h*(tall?.577:.763);
    const middle=Math.min((stems+pageBottom*h)/2,h*.984-95*sy);
    const y=middle-89*sy;
    this.columns=axes.map(x=>({
      x:x*w-200*size,y,width:400*size,height:196*sy
    }));
    this.labelTop=(y+7*sy)/h;
    const k=tall?1.06:.82;
    this.box={x:(w-760*k)/2,y:h*(tall?.337:.118)-52*k*aspect,width:760*k,height:108*k*aspect};
    this.top=tall?.389:.192;
    this.bottom=Math.min(pageBottom,(y+188*sy)/h);
  }
  hit({x,y}){
    if(x<this.left||x>this.right||y<this.top||y>this.bottom)return null;
    return this.edges.filter(edge=>x>edge).length;
  }
  hover(i){this.hovered=i}
  // Cross-fade premultiplied pixels so fine outlines retain their weight.
  stamp(ctx,img,col,w,h,r,pressure){
    if(pressure<=0||!img.naturalWidth)return;
    const f=pressure<1 ? 8*pressure-1 : Math.min(8,7*pressure);
    const lo=Math.floor(f),mix=f-lo;
    const draw=(c,j,x,y,dw,dh)=>c.drawImage(img,col*w,j*h,w,h,x,y,dw,dh);
    if(mix<.001){draw(ctx,lo,r.x,r.y,r.width,r.height);return}
    const c=this.scratch.getContext('2d');
    c.clearRect(0,0,w,h);
    c.globalCompositeOperation='lighter';
    if(lo>=0){c.globalAlpha=1-mix;draw(c,lo,0,0,w,h)}
    c.globalAlpha=mix;draw(c,lo+1,0,0,w,h);
    ctx.drawImage(this.scratch,0,0,w,h,r.x,r.y,r.width,r.height);
  }
  draw(ctx,elapsed,cinema,now){
    if(elapsed===null)return false;
    const dt=this.lastTime===null?0:Math.min(.1,(now-this.lastTime)/1000);
    this.lastTime=now;
    let moving=false;
    const press=t=>{
      if(t>=1)return 1;
      moving=true;
      if(t<=0)return 0;
      // The die lifts the surface, pushes a little past its final height,
      // then releases while the foot stays fixed to the floor.
      const u=Math.min(1,t/.78);
      const release=Math.max(0,(t-.78)/.22);
      return 1.115*u*u*(3-2*u)-.115*release*release*(3-2*release);
    };
    for(let i=0;i<4;i++){
      const target=this.hovered===i?1:0;
      this.lifts[i]+=(target-this.lifts[i])*(1-Math.exp(-dt*11));
      if(Math.abs(target-this.lifts[i])>.003)moving=true;
      else this.lifts[i]=target;
      const p=press((elapsed-.063*i)/.88);
      this.stamp(ctx,this.names,i,400,196,this.columns[i],Math.min(8/7,p*(1+this.lifts[i]/7)));
    }
    if(!cinema)this.stamp(ctx,this.rise,0,760,108,this.box,press((elapsed-.28)/.85));
    return moving;
  }
}
