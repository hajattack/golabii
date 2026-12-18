/* Gravity-driven thin-film model for Golabii.
   All lengths are in a plane 900 units high. The high resolution optical
   boundary and coarser transport solver share exactly the same contours. */
import outlines from './glyphs.js';


const paths = new Map();
const advance = key => outlines[key].w / 1000;
function resist(ctx, aspect) {
  const w = 900 * aspect;
  ctx.scale(ctx.canvas.height/900,ctx.canvas.height/900);
  ctx.fillStyle='white';
  function draw(key, x, y, size) {
    if (!paths.has(key)) paths.set(key, new Path2D(outlines[key].d));
    ctx.save();
    ctx.translate(x - advance(key) * size * .5, y);
    ctx.scale(size/1000, -size/1000);
    ctx.fill(paths.get(key));
    ctx.restore();
  }
  function row(keys,y,size) {
    const gap = .92;
    const units = keys.reduce((s,k)=>s+advance(k),0) + gap*(keys.length-1);
    size=Math.min(size,w*.88/units);
    let x=(w-size*units)*.5;
    keys.forEach((key,i)=>{
      const span=size*advance(key);
      draw(key,x+span*.5,y,size);
      x+=span+gap*size;
      if (i<keys.length-1) {
        ctx.beginPath();
        ctx.arc(x-gap*size*.5,y-.268*size,size*.084,0,2*Math.PI);
        ctx.fill();
      }
    });
  }
  if (aspect>=1.13) {
    const s=Math.min(86,w*.816/advance('luxury premium ingredients'));
    ['luxury premium ingredients','for good causes','by the people, for the people']
      .forEach((k,i)=>draw(k,w*.5,356+s*1.25*(i-1),s));
    row(['gifts','events','decentralized','community-based'],356+2.57*s,46);
    draw('Golabii',w*.5,752,142);
    draw('find out',w*.5,827,39);
  } else {
    const s=Math.min(66,w*.873/advance('luxury premium'));
    const step=Math.max(58,s*1.20);
    ['luxury premium','ingredients','for good causes','by the people,','for the people']
      .forEach((k,i)=>draw(k,w*.5,315+step*(i-2),s));
    const y=315+step*3.18, sz=Math.min(38,w*.88/16);
    row(['gifts','events'],y,sz);
    row(['decentralized','community-based'],y+sz*1.44,sz);
    draw('Golabii',w*.5,753,Math.min(130,w*.63/advance('Golabii')));
    draw('find out',w*.5,820,Math.min(36,w*.21/advance('find out')));
  }
}

// Two sweeps propagate the subpixel distance from the type boundary.
// Dry interior is negative. The mask is never composited over the image.
function opticalBoundary(aspect) {
  const c=typeof document==='undefined' ? new OffscreenCanvas(1,1) : document.createElement('canvas');
  const h=c.height=Math.round(Math.min(2112,3072/aspect,Math.sqrt(4650000/aspect)));
  const w=c.width=Math.round(aspect*h);
  const ctx=c.getContext('2d',{willReadFrequently:true});
  resist(ctx,aspect);
  const px=ctx.getImageData(0,0,w,h).data;
  const n=w*h, d=new Float32Array(n);
  const range=h*18/900;
  for(let i=0;i<n;i++){
    const a=px[4*i+3];
    d[i]=(a>0&&a<255)?Math.abs(a/255-.5):range;
    if ((px[4*i+3]>127)!=(px[4*i-1]>127)) d[i]=d[i-1]=Math.min(.5,d[i],d[i-1]);
    if (i>=w && (a>127)!=(px[(i-w)*4+3]>127)) d[i]=d[i-w]=Math.min(.5,d[i],d[i-w]);
  }
  for (let i=w+1;i<n-1;i++) d[i]=Math.min(d[i],1+d[i-1],1+d[i-w],1.4142+Math.min(d[i-w+1],d[i-w-1]));
  for (let i=n-w-2;i>0;i--) d[i]=Math.min(d[i],1+d[i+1],1+d[i+w],1.4142+Math.min(d[i+w+1],d[i+w-1]));
  const sdf=new Uint8Array(n);
  for(let i=0;i<n;i++)sdf[i]=Math.round(127.5+((px[i*4+3]>127)?-127.5:127.5)*d[i]/range);
  return {w,h,sdf};
}

export function solve(aspect) {
  return boundaries(opticalBoundary(aspect),aspect);
}

// Label enclosed counters at solver resolution. The centre of a closed
// loop can only take liquid via a spill over its crown. Each inlet and
// outlet pair shares one signed flux, even if the typeface changes.
function boundaries(b,aspect) {
  const fh=450,fw=Math.round(fh*aspect),n=fw*fh;
  const mark=new Uint8Array(n), queue=new Int32Array(n), link=new Uint8Array(n).fill(128);
  for(let j=0;j<fh;j++)for(let i=0;i<fw;i++){
    const x=(i+.5)*b.w/fw-.5, y=(j+.5)*b.h/fh-.5;
    const k=Math.floor(y)*b.w+Math.floor(x),dx=x%1,dy=y%1;
    const d=(1-dy)*((1-dx)*b.sdf[k]+dx*b.sdf[k+1])+dy*((1-dx)*b.sdf[k+b.w]+dx*b.sdf[k+b.w+1]);
    mark[j*fw+i]=d<127.5?1:0;
  }
  let tail=0;
  const add=k=>{if(mark[k]===0){mark[k]=2;queue[tail++]=k;}};
  for(let start=0;start<n;start++){
    if(mark[start])continue;
    tail=0;add(start);
    let x0=fw,x1=0;
    for(let p=0;p<tail;p++){
      const k=queue[p],x=k%fw;
      if(x>0)add(k-1);
      if(x<fw-1)add(k+1);
      add(k-fw);add(k+fw);
      x0=Math.min(x,x0);x1=Math.max(x,x1);
    }
    if(start===0 || tail>6000)continue;
    const mid=(x0+x1)*.5,r=Math.max(.65,(x1-x0)*.255);
    for(let p=0;p<tail;p++){
      const k=queue[p];
      if(Math.abs(k%fw-mid)>r || mark[k-fw]!==1)continue;
      let j=k-fw;
      while(j>=fw && mark[j]===1)j-=fw;
      const dist=(k-j)/fw;
      if(dist>33||link[j]!==128||link[k]!==128)continue;
      link[k]=128-dist;link[j]=128+dist;
    }
  }
  return {...b,link,fw,fh};
}
