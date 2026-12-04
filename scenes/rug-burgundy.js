// The original interactive Persian rug, re-fitted to the French square Lava v5.
(() => {
  'use strict';
  const root = document.getElementById('golabii-burgundy-velvet');
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = 'true';
  const $ = selector => root.querySelector(selector);
  const stage = $('.gr-stage');
  const mount = $('.gr-canvas');
  const hint = $('.gr-hint');
  const revealButton = $('.gr-reveal');
  const redrapeButton = $('.gr-redrape');
  const turnButton = $('.gr-rotate');
  for (const control of [revealButton, redrapeButton, turnButton]) control.disabled = true;
  const asset = file => new URL(file, assetRoot).href;
  const assetRoot = new URL('./opera/', document.currentScript.src || location.href);
  let abandoned = false;
  function signalReady() {
    if (parent !== window && location.origin !== 'null') parent.postMessage({type:'rug-ready'}, location.origin);
  }
  function setAction(redrape) {
    const previous = document.activeElement;
    root.dataset.canRedrape = String(redrape);
    const next = redrape ? redrapeButton : revealButton;
    if ((previous === redrapeButton || previous === revealButton) && previous !== next) {
      next.focus({preventScroll:true});
    }
  }
  function fallback(error) {
    if (abandoned) return;
    abandoned = true;
    if (error) console.warn('Golabii scene unavailable.', error);
    mount.hidden = true;
    $('.gr-flat').hidden = true;
    $('.gr-loading').hidden = true;
    $('.gr-grip').hidden = true;
    stage.disabled = true;
    turnButton.disabled = true;
    turnButton.hidden = true;
    revealButton.disabled = false;
    redrapeButton.disabled = false;
    root.dataset.fallback = 'true';
    root.dataset.moving = 'false';
    root.dataset.turning = 'false';
    const poster = $('.gr-poster'), source = poster.querySelector('source'), image = poster.querySelector('img');
    function present(revealed) {
      const name = revealed ? 'revealed' : 'covered';
      source.srcset = asset(name+'-phone.webp');
      image.src = asset(name+'-desktop.webp');
      image.alt = revealed ? 'Golabii Lava Bottle with the Persian silk drawn aside' : 'Persian silk draped over the Golabii Lava Bottle';
      root.dataset.revealed = String(revealed);
      hint.textContent = revealed ? 'Bottle revealed' : 'Bottle covered';
      setAction(revealed);
    }
    revealButton.addEventListener('click', () => present(true));
    redrapeButton.addEventListener('click', () => present(false));
    present(root.dataset.revealed==='true');
    signalReady();
  }

  function createClothPhysics(envelope, initial, options={}) {
  const segments=44, side=segments+1, count=side*side, size=5.65;
  const position=new Float32Array(count*3), previous=new Float32Array(count*3), inverseMass=new Float32Array(count).fill(1);
  const contact=new Float32Array(count*3), rest=size/segments;
  const ca=[],cb=[],cr=[],cc=[];
  function constraint(a,b,length,compliance){ca.push(a);cb.push(b);cr.push(length);cc.push(compliance);}
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const k=j*side+i,o=k*3,x=(i/segments-.5)*size,z=(j/segments-.5)*size;
    position[o]=x+.025;position[o+1]=2.59+.012*Math.sin(i*.71)*Math.sin(j*.57);position[o+2]=z-.018;
    if(i<segments)constraint(k,k+1,rest,0.0000012);
    if(j<segments)constraint(k,k+side,rest,0.0000012);
    if(i<segments&&j<segments){constraint(k,k+side+1,rest*Math.SQRT2,.000009);constraint(k+1,k+side,rest*Math.SQRT2,.000009);}
    if(i<segments-1)constraint(k,k+2,rest*2,.0035);
    if(j<segments-1)constraint(k,k+side*2,rest*2,.0035);
  }
  if(initial)position.set(initial);
  previous.set(position);
  const initialState=new Float32Array(position);
  const A=Uint16Array.from(ca),B=Uint16Array.from(cb),R=Float32Array.from(cr),C=Float32Array.from(cc),lambda=new Float32Array(ca.length);
  let time=0,grabbed=[],handle=null,handleGoal=null;
  const rows=envelope.rows,cols=envelope.columns,he=envelope.height,base=envelope.base,table=envelope.radii,top=base+he;
  function radius(y,angle){
    const yy=Math.max(0,Math.min(rows-1.001,(y-base)/he*rows-.5));
    let aa=((angle/(Math.PI*2))%1+1)%1*cols;
    const y0=Math.floor(yy),y1=Math.min(rows-1,y0+1),a0=Math.floor(aa)%cols,a1=(a0+1)%cols,fy=yy-y0,fa=aa-Math.floor(aa);
    return (table[y0*cols+a0]*(1-fa)+table[y0*cols+a1]*fa)*(1-fy)+(table[y1*cols+a0]*(1-fa)+table[y1*cols+a1]*fa)*fy;
  }
  function collide(k,final=false){
    const o=k*3;
    let x=position[o],y=position[o+1],z=position[o+2];
    const floor=options.flatFloor ? .025 : (x*x+z*z<.78*.78 ? .098 : .025);
    if(y<floor){position[o+1]=floor;contact[o]=0;contact[o+1]=1;contact[o+2]=0;y=floor;}
    if(y>top+.022||y<base-.02||Math.abs(x)>.66||Math.abs(z)>.66)return;
    const r=Math.hypot(x,z),angle=Math.atan2(z,x),shell=radius(y,angle)+.023;
    if(r>=shell)return;
    if(y>top-.065&&r<radius(top,angle)+.025){position[o+1]=top+.023;contact[o]=0;contact[o+1]=1;contact[o+2]=0;return;}
    const ry=(radius(y+.022,angle)-radius(y-.022,angle))/.044;
    const ra=(radius(y,angle+.06)-radius(y,angle-.06))/.12;
    const ux=r>.0001?x/r:1,uz=r>.0001?z/r:0;
    let nx=ux+ra*uz/Math.max(r,.06),ny=-ry,nz=uz-ra*ux/Math.max(r,.06);
    const length=Math.hypot(nx,ny,nz);nx/=length;ny/=length;nz/=length;
    const push=(shell-r)/length+.00015;
    position[o]+=nx*push;position[o+1]+=ny*push;position[o+2]+=nz*push;
    if(final){const rr=Math.hypot(position[o],position[o+2]);const goal=radius(position[o+1],Math.atan2(position[o+2],position[o]))+.022;if(position[o+1]<top-.06&&rr<goal&&rr>.0001){position[o]*=goal/rr;position[o+2]*=goal/rr;}}
    contact[o]=nx;contact[o+1]=ny;contact[o+2]=nz;
  }
  function selfContact(){
    const cell=.075,minD=.048,grid=new Map();
    const hash=(x,y,z)=>(x+256)*1048576+(y+256)*1024+(z+256);
    for(let k=0;k<count;k++){
      const o=k*3,ix=Math.floor(position[o]/cell),iy=Math.floor(position[o+1]/cell),iz=Math.floor(position[o+2]/cell);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
        const bucket=grid.get(hash(ix+dx,iy+dy,iz+dz));if(!bucket)continue;
        for(const other of bucket){if(Math.abs(other%side-k%side)<3&&Math.abs(Math.floor(other/side)-Math.floor(k/side))<3)continue;
          const a=other*3,vx=position[o]-position[a],vy=position[o+1]-position[a+1],vz=position[o+2]-position[a+2],d2=vx*vx+vy*vy+vz*vz;
          if(d2<minD*minD&&d2>1e-10){const d=Math.sqrt(d2),sum=inverseMass[k]+inverseMass[other];if(!sum)continue;const f=(minD-d)/(d*sum)*.65,wa=inverseMass[k]*f,wb=inverseMass[other]*f;position[o]+=vx*wa;position[o+1]+=vy*wa;position[o+2]+=vz*wa;position[a]-=vx*wb;position[a+1]-=vy*wb;position[a+2]-=vz*wb;}
        }
      }
      const key=hash(ix,iy,iz);if(!grid.has(key))grid.set(key,[]);grid.get(key).push(k);
    }
  }
  function pin(){if(!handle)return;for(const g of grabbed){const o=g.k*3;position[o]=handle[0]+g.offset[0];position[o+1]=handle[1]+g.offset[1];position[o+2]=handle[2]+g.offset[2];}}
  function step(dt=1/90,wind=0){
    time+=dt;contact.fill(0);lambda.fill(0);
    if(handle&&handleGoal){
      if(options.grabSpeed){
        const dx=handleGoal[0]-handle[0],dy=handleGoal[1]-handle[1],dz=handleGoal[2]-handle[2],distance=Math.hypot(dx,dy,dz);
        const fraction=Math.min(1-Math.exp(-28*dt),options.grabSpeed*dt/Math.max(distance,1e-8));
        handle[0]+=dx*fraction;handle[1]+=dy*fraction;handle[2]+=dz*fraction;
      }else for(let i=0;i<3;i++){const difference=handleGoal[i]-handle[i];handle[i]+=Math.max(-.09,Math.min(.09,difference*.27));}
    }
    for(let k=0;k<count;k++){
      const o=k*3,x=position[o],y=position[o+1],z=position[o+2];
      if(inverseMass[k]){
        let vx=(x-previous[o])*.993,vy=(y-previous[o+1])*.993,vz=(z-previous[o+2])*.993;
        const speed=Math.hypot(vx,vy,vz);if(speed>.15){vx*=.15/speed;vy*=.15/speed;vz*=.15/speed;}
        const flutter=wind*(.68+.32*Math.sin(time*1.7+z*.9));
        position[o]+=vx+flutter*2.2*dt*dt;position[o+1]+=vy-9.81*dt*dt;position[o+2]+=vz+flutter*Math.sin(time*.72)*dt*dt;
      }
      previous[o]=x;previous[o+1]=y;previous[o+2]=z;
    }
    pin();
    for(let iteration=0;iteration<(handle?(options.grabIterations||9):9);iteration++){
      const reverse=iteration%2;
      for(let v=0;v<A.length;v++){
        const c=reverse?A.length-v-1:v,a=A[c],b=B[c],ia=a*3,ib=b*3,wa=inverseMass[a],wb=inverseMass[b],sum=wa+wb;
        if(!sum)continue;
        const dx=position[ia]-position[ib],dy=position[ia+1]-position[ib+1],dz=position[ia+2]-position[ib+2],distance=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if(distance<1e-8)continue;
        const alpha=C[c]/(dt*dt),dl=(-(distance-R[c])-alpha*lambda[c])/(sum+alpha);lambda[c]+=dl;
        const f=dl/distance,fa=wa*f,fb=wb*f;
        position[ia]+=dx*fa;position[ia+1]+=dy*fa;position[ia+2]+=dz*fa;position[ib]-=dx*fb;position[ib+1]-=dy*fb;position[ib+2]-=dz*fb;
      }
      for(let k=0;k<count;k++)collide(k);
    }
    if(Math.round(time/dt)%2===0)selfContact();
    for(let k=0;k<count;k++){
      collide(k,true);const o=k*3,nx=contact[o],ny=contact[o+1],nz=contact[o+2];
      if(nx||ny||nz){let vx=position[o]-previous[o],vy=position[o+1]-previous[o+1],vz=position[o+2]-previous[o+2];const vn=vx*nx+vy*ny+vz*nz;
        if(vn<0){vx-=vn*nx;vy-=vn*ny;vz-=vn*nz;}
        const friction=position[o+1]<.03?.74:.88;previous[o]=position[o]-vx*friction;previous[o+1]=position[o+1]-vy*friction;previous[o+2]=position[o+2]-vz*friction;
      }
    }
  }
  function release(){for(const g of grabbed){inverseMass[g.k]=1;if(options.releaseDamping!==undefined){const o=g.k*3;for(let i=0;i<3;i++)previous[o+i]=position[o+i]-(position[o+i]-previous[o+i])*options.releaseDamping;}}grabbed=[];handle=null;handleGoal=null;}
  function grab(k){release();const ox=position[k*3],oy=position[k*3+1],oz=position[k*3+2];handle=[ox,oy,oz];handleGoal=handle.slice();const row=Math.floor(k/side),col=k%side;
    for(let y=Math.max(0,row-1);y<=Math.min(segments,row+1);y++)for(let x=Math.max(0,col-1);x<=Math.min(segments,col+1);x++){const v=y*side+x;inverseMass[v]=0;grabbed.push({k:v,offset:[position[v*3]-ox,position[v*3+1]-oy,position[v*3+2]-oz]});}
  }
  function move(target){if(handleGoal)for(let i=0;i<3;i++)if(Number.isFinite(target[i]))handleGoal[i]=Math.max(i===1?(options.minGrabHeight??.08):-5.5,Math.min(5.5,target[i]));}
  function reset(){release();position.set(initialState);previous.set(initialState);time=0;}
  function saveRest(){initialState.set(position);previous.set(position);}
  return {segments,side,count,size,rest,position,previous,step,grab,move,release,reset,saveRest,radius,hasGrab:()=>!!handle,handle:()=>handle};
}



  async function initialize() {
    const T = window.THREE;
    if (!T || !window.GolabiiOperaStage || !window.GolabiiVessel) throw new Error('Scene modules are missing');
    const v3 = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
    const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    const small = matchMedia('(max-width: 720px), (pointer: coarse)').matches;
    let reduced = motionQuery.matches;
    const state = {
      ready:false, visible:true, drag:null, turning:!reduced, turnSpeed:0, turnDelay:0,
      simulating:false, settle:0, motion:null, phase:0, clock:0
    };
    const renderer = new T.WebGLRenderer({antialias:true, alpha:false, powerPreference:'high-performance'});
    renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); fallback(); });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.45 : 1.65));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    mount.appendChild(renderer.domElement);
    const scene = new T.Scene();
    const atelier = window.GolabiiOperaStage.create(T, renderer, scene);
    const camera = new T.PerspectiveCamera(31, 1, .08, 80);
    const exhibit = new T.Group();
    exhibit.name = 'Persian silk';
    const bottleDisplay = new T.Group();
    bottleDisplay.name = 'Lava v5';
    scene.add(exhibit, bottleDisplay);
    const vertexComponents = 45 * 45 * 3;
    const quantization = 4500;
    const sequenceRequest = fetch(asset('silk-motion.bin')).then(async response => {
      if (!response.ok) throw new Error('Silk poses could not load');
      const poses = new Int16Array(await response.arrayBuffer());
      if (poses.length % vertexComponents || poses.length < vertexComponents * 2) {
        throw new Error('Silk pose file is incomplete');
      }
      return poses;
    });
    const loader = new T.TextureLoader();
    const [vessel, sequence, albedo, normalMap, maskMap] = await Promise.all([
      window.GolabiiVessel.load(T), sequenceRequest,
      loader.loadAsync(asset('silk.webp')), loader.loadAsync(asset('silk-normal.webp')),
      loader.loadAsync(asset('silk-orm.webp'))
    ]);
    if (abandoned) return;
    bottleDisplay.add(vessel.group);
    const envelope = vessel.envelope;
    const settled = Float32Array.from(sequence.subarray(0, vertexComponents), q => q / quantization);
    const frameCount = sequence.length / vertexComponents;
    const physical = createClothPhysics(envelope, settled, {
      grabSpeed:3.6, grabIterations:10, releaseDamping:.18, minGrabHeight:.025, flatFloor:true
    });
    for (const texture of [albedo, normalMap, maskMap]) {
      texture.flipY = false;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
    albedo.colorSpace = T.SRGBColorSpace;
    const rugMat = new T.MeshPhysicalMaterial({
      map:albedo, normalMap, normalScale:new T.Vector2(.72,.72), roughnessMap:maskMap, metalnessMap:maskMap,
      roughness:1, metalness:1, sheen:.83, sheenColor:0xf4c69a, sheenRoughness:.64,
      anisotropy:.55, anisotropyRotation:Math.PI/2, side:T.FrontSide, envMapIntensity:.77, specularIntensity:.68
    });
    const reverseMat = new T.MeshPhysicalMaterial({
      map:albedo, color:0xa27a63, roughness:.87, metalness:.01,
      sheen:.35, sheenColor:0xdfb79a, sheenRoughness:.72, side:T.BackSide
    });
  const seg=physical.segments*2,side=seg+1,p=new Float32Array(side*side*3),backP=new Float32Array(p.length),uv=new Float32Array(side*side*2),index=[];
  for(let j=0;j<=seg;j++)for(let i=0;i<=seg;i++){const k=j*side+i;uv[k*2]=i/seg;uv[k*2+1]=j/seg;if(j<seg&&i<seg)index.push(k,k+side,k+1,k+1,k+side,k+side+1);}
  const frontGeo=new T.BufferGeometry();frontGeo.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));frontGeo.setAttribute('uv',new T.BufferAttribute(uv,2));frontGeo.setIndex(index);
  const backGeo=new T.BufferGeometry();backGeo.setAttribute('position',new T.BufferAttribute(backP,3).setUsage(T.DynamicDrawUsage));backGeo.setAttribute('uv',frontGeo.attributes.uv);backGeo.setIndex(index);
  const front=new T.Mesh(frontGeo,rugMat),back=new T.Mesh(backGeo,reverseMat);front.castShadow=back.castShadow=true;front.receiveShadow=back.receiveShadow=true;front.frustumCulled=back.frustumCulled=false;exhibit.add(front,back);
  const edgeIds=[];for(let i=0;i<=seg;i++)edgeIds.push(i);for(let j=1;j<=seg;j++)edgeIds.push(j*side+seg);for(let i=seg-1;i>=0;i--)edgeIds.push(seg*side+i);for(let j=seg-1;j>0;j--)edgeIds.push(j*side);
  const edgeP=new Float32Array(edgeIds.length*6),edgeIndex=[];for(let i=0;i<edgeIds.length;i++){const a=i*2,b=(i+1)%edgeIds.length*2;edgeIndex.push(a,b,a+1,a+1,b,b+1);}
  const edgeGeo=new T.BufferGeometry();edgeGeo.setAttribute('position',new T.BufferAttribute(edgeP,3).setUsage(T.DynamicDrawUsage));edgeGeo.setIndex(edgeIndex);const edging=new T.Mesh(edgeGeo,new T.MeshStandardMaterial({color:0x95633a,roughness:.74,side:T.DoubleSide}));edging.frustumCulled=false;edging.castShadow=true;exhibit.add(edging);
  const cubic=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  function updateRug(){const source=physical.position;
    for(let j=0;j<=seg;j++)for(let i=0;i<=seg;i++){const x=i/2,z=j/2,x0=Math.min(physical.segments-1,Math.floor(x)),z0=Math.min(physical.segments-1,Math.floor(z)),fx=x-x0,fz=z-z0,k=(j*side+i)*3;
      for(let v=0;v<3;v++){let a=0,b=0,c=0,d=0;for(let row=-1;row<=2;row++){const rr=Math.max(0,Math.min(physical.segments,z0+row))*physical.side,value=cubic(source[(rr+Math.max(0,x0-1))*3+v],source[(rr+x0)*3+v],source[(rr+x0+1)*3+v],source[(rr+Math.min(physical.segments,x0+2))*3+v],fx);if(row===-1)a=value;else if(row===0)b=value;else if(row===1)c=value;else d=value;}p[k+v]=cubic(a,b,c,d,fz);}
      const r=Math.hypot(p[k],p[k+2]),a=Math.atan2(p[k+2],p[k]),top=envelope.base+envelope.height;p[k+1]=Math.max(p[k+1],.025);
      if(p[k+1]<top+.033&&p[k+1]>envelope.base&&r<.65){const shell=physical.radius(p[k+1],a)+.036;if(r<shell){if(p[k+1]>top-.09&&r<physical.radius(top,a)+.036)p[k+1]=top+.034;else if(r>.0001){p[k]*=shell/r;p[k+2]*=shell/r;}}}
    }
    frontGeo.attributes.position.needsUpdate=true;frontGeo.computeVertexNormals();frontGeo.computeBoundingSphere();const n=frontGeo.attributes.normal.array;
    for(let i=0;i<p.length;i++)backP[i]=p[i]-n[i]*.013;backGeo.attributes.position.needsUpdate=true;backGeo.setAttribute('normal',frontGeo.attributes.normal);backGeo.computeBoundingSphere();
    for(let i=0;i<edgeIds.length;i++){const a=edgeIds[i]*3,k=i*6;for(let j=0;j<3;j++){edgeP[k+j]=p[a+j];edgeP[k+3+j]=backP[a+j];}}edgeGeo.attributes.position.needsUpdate=true;edgeGeo.computeVertexNormals();
  }
    // Silk warp fringes: small gravity-driven chains anchored to the rug's two ends.
  function makeFringe(parent=scene){
    const bundles=small?56:82,ends=2,nodes=6,strands=2,sides=4,total=bundles*ends,spacing=.032;
    const pos=new Float32Array(total*nodes*3),prev=new Float32Array(pos.length),seed=new Float32Array(total),rootPoint=new T.Vector3(),innerPoint=new T.Vector3();
    const dummyA=new T.Vector3(),dummyB=new T.Vector3(),tangent=new T.Vector3(),normal=new T.Vector3(),binormal=new T.Vector3(),vertical=new T.Vector3(0,1,0);
    const verts=new Float32Array(total*strands*nodes*sides*3),normals=new Float32Array(verts.length),colors=new Float32Array(verts.length),indices=[];
    function sampleEdge(b,inside,out){const x=(b%bundles)/(bundles-1)*physical.segments,i=Math.min(physical.segments-1,Math.floor(x)),f=x-i,row=b<bundles?inside:physical.segments-inside;const a=(row*physical.side+i)*3;return out.set(physical.position[a]*(1-f)+physical.position[a+3]*f,physical.position[a+1]*(1-f)+physical.position[a+4]*f,physical.position[a+2]*(1-f)+physical.position[a+5]*f);}
    function reset(){for(let b=0;b<total;b++){sampleEdge(b,0,rootPoint);sampleEdge(b,1,innerPoint);tangent.copy(rootPoint).sub(innerPoint).normalize();seed[b]=Math.sin(b*17.3)*.5+.5;for(let j=0;j<nodes;j++){const o=(b*nodes+j)*3;pos[o]=rootPoint.x+tangent.x*spacing*j;pos[o+1]=Math.max(.014,rootPoint.y+tangent.y*spacing*j-.002*j*j);pos[o+2]=rootPoint.z+tangent.z*spacing*j;}}prev.set(pos);}
    for(let b=0;b<total;b++)for(let t=0;t<strands;t++)for(let j=0;j<nodes;j++)for(let a=0;a<sides;a++){
      const v=((b*strands+t)*nodes+j)*sides+a,k=v*3;
      const c=new T.Color(b%9===0?0xa47d3c:b%4===0?0xe3c084:0xe9d5ad);colors[k]=c.r;colors[k+1]=c.g;colors[k+2]=c.b;
      if(j<nodes-1){const an=(a+1)%sides,base=((b*strands+t)*nodes+j)*sides;indices.push(base+a,base+sides+a,base+an,base+an,base+sides+a,base+sides+an);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage));g.setAttribute('normal',new T.BufferAttribute(normals,3).setUsage(T.DynamicDrawUsage));g.setAttribute('color',new T.BufferAttribute(colors,3));g.setIndex(indices);
    const m=new T.Mesh(g,new T.MeshPhysicalMaterial({vertexColors:true,roughness:.52,metalness:.035,sheen:1,sheenColor:0xffe2b4,sheenRoughness:.45}));m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;parent.add(m);
    function step(dt){
      for(let b=0;b<total;b++){
        sampleEdge(b,0,rootPoint);const base=b*nodes*3;pos[base]=rootPoint.x;pos[base+1]=rootPoint.y-.003;pos[base+2]=rootPoint.z;
        for(let j=1;j<nodes;j++){const k=base+j*3;for(let a=0;a<3;a++){const value=pos[k+a],velocity=Math.max(-.12,Math.min(.12,(value-prev[k+a])*.97));pos[k+a]+=velocity-(a===1?9.81*dt*dt:0);prev[k+a]=value;}}
        for(let it=0;it<4;it++)for(let j=1;j<nodes;j++){const k=base+j*3,a=k-3,dx=pos[k]-pos[a],dy=pos[k+1]-pos[a+1],dz=pos[k+2]-pos[a+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz)||1;const f=(d-spacing*(.94+.12*seed[b]))/d,wa=j===1?0:.5,wb=1-wa;pos[a]+=dx*f*wa;pos[a+1]+=dy*f*wa;pos[a+2]+=dz*f*wa;pos[k]-=dx*f*wb;pos[k+1]-=dy*f*wb;pos[k+2]-=dz*f*wb;if(pos[k+1]<.013){pos[k+1]=.013;prev[k]+=(pos[k]-prev[k])*.35;prev[k+2]+=(pos[k+2]-prev[k+2])*.35;}}
      }
    }
    function update(){for(let b=0;b<total;b++)for(let j=0;j<nodes;j++){
      const k=(b*nodes+j)*3,k0=(b*nodes+Math.max(0,j-1))*3,k1=(b*nodes+Math.min(nodes-1,j+1))*3;
      dummyA.fromArray(pos,k0);dummyB.fromArray(pos,k1);tangent.copy(dummyB).sub(dummyA).normalize();if(tangent.lengthSq()<.001)tangent.set(0,0,1);normal.crossVectors(tangent,vertical);if(normal.lengthSq()<.001)normal.set(1,0,0);normal.normalize();binormal.crossVectors(tangent,normal).normalize();
      for(let t=0;t<strands;t++)for(let a=0;a<sides;a++){const angle=a/sides*Math.PI*2,braid=t/strands*Math.PI*2+j*.85,offset=.0036*(1-j*.035),r=.0022*(1-j*.06),nx=normal.x*Math.cos(angle)+binormal.x*Math.sin(angle),ny=normal.y*Math.cos(angle)+binormal.y*Math.sin(angle),nz=normal.z*Math.cos(angle)+binormal.z*Math.sin(angle),v=(((b*strands+t)*nodes+j)*sides+a)*3;
        verts[v]=pos[k]+offset*(normal.x*Math.cos(braid)+binormal.x*Math.sin(braid))+nx*r;verts[v+1]=pos[k+1]+offset*(normal.y*Math.cos(braid)+binormal.y*Math.sin(braid))+ny*r;verts[v+2]=pos[k+2]+offset*(normal.z*Math.cos(braid)+binormal.z*Math.sin(braid))+nz*r;normals[v]=nx;normals[v+1]=ny;normals[v+2]=nz;
      }
    }g.attributes.position.needsUpdate=true;g.attributes.normal.needsUpdate=true;}
    reset();update();return {step,update,reset};
  }


    updateRug();
    const fringe = makeFringe(exhibit);
    let hostVisible = true, raf = 0, last = 0, debt = 0, disposed = false;
    const shortestAngle = (from,to) => Math.atan2(Math.sin(to-from), Math.cos(to-from));
    const smooth = n => n*n*(3-2*n);
    const clamp = n => Math.max(0,Math.min(1,n));
    function turnState() {
      root.dataset.turning = String(state.turning);
      turnButton.textContent = state.turning ? 'Pause rotation' : 'Rotate';
      turnButton.setAttribute('aria-label', turnButton.textContent);
      turnButton.setAttribute('aria-pressed', String(state.turning));
    }
    function applyPose(phase) {
      const scaled = clamp(phase)*(frameCount-1), lo = Math.floor(scaled);
      const a = lo*vertexComponents, b = Math.min(lo+1,frameCount-1)*vertexComponents;
      const blend = scaled-lo, pos = physical.position;
      for (let c=0; c<vertexComponents; c++) {
        pos[c] = (sequence[a+c]+(sequence[b+c]-sequence[a+c])*blend)/quantization;
      }
    }
    function refreshFabric(resetFringe=false) {
      updateRug();
      if (resetFringe) fringe.reset();
      fringe.update();
    }
    function finishMotion(target) {
      state.phase = target;
      applyPose(target);
      physical.previous.set(physical.position);
      state.simulating=false;
      state.motion=null;
      state.turnDelay=.2;
      state.turnSpeed=0;
      root.dataset.revealed=String(target===1);
      setAction(target===1);
      root.dataset.moving='false';
      if (target===0) bottleDisplay.rotation.y=exhibit.rotation.y;
      hint.textContent = target===1 ? 'Bottle revealed' : 'Drag the silk';
      refreshFabric(true);
      draw();
    }
    function startMotion(target) {
      if (!state.ready || abandoned) return;
      const wasManual=state.simulating || (!state.motion && root.dataset.canRedrape==='true' && state.phase===0);
      endGrab();
      const from=state.phase;
      const difference=new Float32Array(physical.position);
      applyPose(from);
      for (let k=0;k<difference.length;k++) difference[k]-=physical.position[k];
      const fromAngle=exhibit.rotation.y;
      const targetAngle=target===1 ? fromAngle+shortestAngle(fromAngle,0)
        : fromAngle+shortestAngle(fromAngle,bottleDisplay.rotation.y);
      state.motion={target,from,elapsed:0,duration:Math.max(wasManual?.95:.28,2.8*Math.abs(target-from)),difference,fromAngle,targetAngle};
      state.simulating=false;
      state.turnSpeed=0;
      setAction(target===1 || from>0 || wasManual);
      root.dataset.revealed='false';
      root.dataset.moving='true';
      hint.textContent=target===1 ? 'Drawing back the silk' : 'Redraping the silk';
      if (reduced) {
        exhibit.rotation.y=targetAngle;
        finishMotion(target);
      } else { tickMotion(0); wake(); }
    }
    function tickMotion(dt) {
      const motion=state.motion;
      if (!motion) return;
      motion.elapsed+=dt;
      const t=clamp(motion.elapsed/motion.duration), eased=smooth(t);
      state.phase=motion.from+(motion.target-motion.from)*t;
      exhibit.rotation.y=motion.fromAngle+(motion.targetAngle-motion.fromAngle)*eased;
      if (t>=1) {finishMotion(motion.target);return;}
      applyPose(state.phase);
      const offset=1-smooth(clamp(motion.elapsed/Math.min(.95,motion.duration)));
      if (offset>0) for (let k=0;k<physical.position.length;k++) physical.position[k]+=motion.difference[k]*offset;
      // Fringes follow the recorded fabric anchors under their own gravity.
      for (let i=0;i<2;i++) fringe.step(Math.min(.025,dt*.5));
      refreshFabric();
    }
    function resize() {
      const w=stage.clientWidth,h=stage.clientHeight;
      if (!w||!h) return;
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      const narrow=w/h<.88, azimuth=.21, elevation=.135;
      const radius=narrow?8.8:7.45, target=v3(narrow?-.02:-.12,narrow?1.2:1.12,0);
      camera.position.set(
        target.x+radius*Math.cos(elevation)*Math.sin(azimuth),
        target.y+radius*Math.sin(elevation),
        target.z+radius*Math.cos(elevation)*Math.cos(azimuth)
      );
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (state.ready) draw();
    }
    function draw() {
      if (abandoned||!root.isConnected) return;
      renderer.render(scene,camera);
      const grip=$('.gr-grip');
      grip.hidden=!state.drag;
      if (state.drag&&physical.handle()) {
        const h=physical.handle(),point=exhibit.localToWorld(v3(...h).sub(state.drag.offset)).project(camera);
        grip.style.transform=`translate(${(point.x*.5+.5)*stage.clientWidth}px,${(-point.y*.5+.5)*stage.clientHeight}px)`;
      }
    }
  const raycaster=new T.Raycaster(),pointer=new T.Vector2(),plane=new T.Plane(),hit=v3();
  function ray(e){exhibit.updateMatrixWorld(true);const r=stage.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);raycaster.setFromCamera(pointer,camera);}
  function beginGrab(worldPoint,id){const point=exhibit.worldToLocal(worldPoint.clone());let nearest=0,distance=Infinity;for(let i=0;i<physical.count;i++){const k=i*3,d=(physical.position[k]-point.x)**2+(physical.position[k+1]-point.y)**2+(physical.position[k+2]-point.z)**2;if(d<distance){distance=d;nearest=i;}}
    physical.grab(nearest);const offset=v3(...physical.handle()).sub(point);state.motion=null;setAction(true);state.drag={id,offset,target:v3(...physical.handle())};plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(v3()),worldPoint);state.simulating=true;state.turnSpeed=0;stage.setAttribute('aria-pressed','true');hint.textContent='Holding the silk';wake();draw();
  }
  function endGrab(){const d=state.drag;if(!d)return;state.drag=null;physical.release();state.turnDelay=.75;stage.setAttribute('aria-pressed','false');if(typeof d.id==='number'&&stage.hasPointerCapture(d.id))stage.releasePointerCapture(d.id);hint.textContent='Drag the silk';state.settle=2.1;wake();draw();}
  stage.addEventListener('pointerdown',e=>{if(abandoned||!state.ready||state.drag||state.motion||e.button!==0)return;ray(e);const hits=raycaster.intersectObjects([front,back],false);if(!hits.length)return;e.preventDefault();beginGrab(hits[0].point,e.pointerId);stage.setPointerCapture(e.pointerId);});
  stage.addEventListener('pointermove',e=>{const d=state.drag;if(!d||d.id!==e.pointerId)return;e.preventDefault();ray(e);if(raycaster.ray.intersectPlane(plane,hit)){d.target.copy(exhibit.worldToLocal(hit)).add(d.offset);physical.move(d.target.toArray());}});
  function release(e){if(state.drag?.id===e.pointerId)endGrab();}
  stage.addEventListener('pointerup',release);stage.addEventListener('pointercancel',release);stage.addEventListener('lostpointercapture',release);stage.addEventListener('contextmenu',e=>e.preventDefault());
  // A tap never starts choreography, snaps the rug back, or changes the camera.
  stage.addEventListener('click',e=>e.preventDefault());
  stage.addEventListener('keydown',e=>{if(abandoned||!state.ready||state.motion)return;if(e.key==='Escape'){e.preventDefault();endGrab();return;}if(e.key==='Enter'||e.key===' '){e.preventDefault();if(e.repeat)return;if(state.drag?.id==='keyboard')endGrab();else if(!state.drag){const k=(28*physical.side+22)*3;beginGrab(exhibit.localToWorld(v3(physical.position[k],physical.position[k+1],physical.position[k+2])),'keyboard');}return;}
    const d=state.drag;if(d?.id!=='keyboard'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const inverse=exhibit.getWorldQuaternion(new T.Quaternion()).invert(),right=v3(1,0,0).applyQuaternion(camera.quaternion).applyQuaternion(inverse),up=v3(0,1,0).applyQuaternion(camera.quaternion).applyQuaternion(inverse),amount=e.shiftKey?.16:.075;d.target.addScaledVector(e.key==='ArrowLeft'||e.key==='ArrowRight'?right:up,e.key==='ArrowLeft'||e.key==='ArrowDown'?-amount:amount);physical.move(d.target.toArray());
  });
  stage.addEventListener('blur',()=>{if(state.drag?.id==='keyboard')endGrab();});
    // On touch screens, a finger on the carpet owns the gesture in both axes.
    // A finger on the surrounding stage keeps the host page's normal vertical scroll.
    stage.addEventListener('touchstart', event => {
      if (abandoned || !state.ready || state.motion || !event.cancelable || event.touches.length!==1) return;
      const touch=event.changedTouches[0], id='touch:'+touch.identifier;
      if (state.drag && typeof state.drag.id==='number') {
        event.preventDefault();
        state.drag.id=id;
        return;
      }
      if (state.drag) return;
      ray(touch);
      const hits=raycaster.intersectObjects([front,back],false);
      if (!hits.length) return;
      event.preventDefault();
      beginGrab(hits[0].point,id);
    }, {passive:false});
    stage.addEventListener('touchmove', event => {
      const drag=state.drag;
      if (abandoned || !drag || typeof drag.id!=='string' || !drag.id.startsWith('touch:')) return;
      const touch=Array.from(event.changedTouches).find(item=>'touch:'+item.identifier===drag.id);
      if (!touch) return;
      if (event.cancelable) event.preventDefault();
      ray(touch);
      if (raycaster.ray.intersectPlane(plane,hit)) {
        drag.target.copy(exhibit.worldToLocal(hit)).add(drag.offset);
        physical.move(drag.target.toArray());
      }
    }, {passive:false});
    const finishTouch=event=>{
      if (Array.from(event.changedTouches).some(touch=>'touch:'+touch.identifier===state.drag?.id)) endGrab();
    };
    stage.addEventListener('touchend',finishTouch);
    stage.addEventListener('touchcancel',finishTouch);
    revealButton.addEventListener('click',()=>startMotion(1));
    redrapeButton.addEventListener('click',()=>startMotion(0));
    turnButton.addEventListener('click',()=>{
      if (!state.ready || abandoned) return;
      state.turning=!state.turning;
      state.turnSpeed=0;
      turnState();
      wake();
    });
    function allowed() {
      return !abandoned&&!disposed&&state.ready&&state.visible&&hostVisible&&!document.hidden;
    }
    function wake() {
      if (!raf&&allowed()) {
        last=performance.now();
        raf=requestAnimationFrame(frame);
      }
    }
    function syncVisibility() {
      if (allowed()) { wake();return; }
      endGrab();
      cancelAnimationFrame(raf);
      raf=0;last=0;debt=0;
    }
    function onHost(event) {
      if(event.source!==parent||event.origin!==location.origin||event.data?.type!=='scene-visibility')return;
      hostVisible=!!event.data.visible;
      syncVisibility();
    }
    function onMotionChange() {
      if (abandoned) return;
      reduced=motionQuery.matches;
      state.turning=!reduced;
      turnState();
      if(reduced&&state.motion) finishMotion(state.motion.target);
      wake();
    }
    window.addEventListener('message',onHost);
    window.addEventListener('blur',endGrab);
    document.addEventListener('visibilitychange',syncVisibility);
    motionQuery.addEventListener('change',onMotionChange);
    const observer=new ResizeObserver(resize);
    observer.observe(stage);
    const visibility=new IntersectionObserver(entries=>{
      state.visible=entries[0].isIntersecting;
      syncVisibility();
    },{threshold:.01});
    visibility.observe(root);
    function dispose() {
      if(disposed)return;
      disposed=true;
      cancelAnimationFrame(raf);
      observer.disconnect();visibility.disconnect();
      window.removeEventListener('message',onHost);
      window.removeEventListener('blur',endGrab);
      document.removeEventListener('visibilitychange',syncVisibility);
      motionQuery.removeEventListener('change',onMotionChange);
      vessel.dispose?.(); atelier?.dispose?.();
      for(const texture of [albedo,normalMap,maskMap]) texture.dispose();
      exhibit.traverse(object=>{object.geometry?.dispose();object.material?.dispose();});
      renderer.dispose();
    }
    window.addEventListener('pagehide',event=>{if(!event.persisted)dispose();});
    window.addEventListener('pageshow',syncVisibility);
    function frame(now) {
      raf=0;
      if(!root.isConnected){dispose();return;}
      if(!allowed())return;
      const delta=now-last;
      if(delta>=1000/40-.5) {
        const dt=Math.min(.07,delta/1000);
        last=now;
        if(state.motion) tickMotion(dt);
        else if(state.simulating) {
          // A short, bounded live solve keeps touch responsive and lets the fabric
          // settle after release. A settled rug needs no further solver work.
          debt+=Math.min(.033,dt);
          let steps=0;
          while(debt>=1/75&&steps<3) {physical.step(1/75);fringe.step(1/75);debt-=1/75;steps++;}
          refreshFabric();
          if(!state.drag) {
            state.settle-=dt;
            if(state.settle<=0){state.simulating=false;physical.previous.set(physical.position);debt=0;}
          }
        }
        if(!state.drag&&!state.motion) {
          state.turnDelay=Math.max(0,state.turnDelay-dt);
          if(state.turning&&state.turnDelay===0) {
            state.turnSpeed+=(.125-state.turnSpeed)*(1-Math.exp(-2.2*dt));
            bottleDisplay.rotation.y=(bottleDisplay.rotation.y+state.turnSpeed*dt)%(2*Math.PI);
            if(state.phase<.001)exhibit.rotation.y=bottleDisplay.rotation.y;
          }
        }
        if(state.turning)state.clock+=dt;
        vessel.update?.(state.clock);
        draw();
      }
      if(state.turning||state.drag||state.motion||state.simulating) raf=requestAnimationFrame(frame);
    }
    root.dataset.canRedrape='false';
    root.dataset.revealed='false';
    root.dataset.moving='false';
    revealButton.disabled=false;redrapeButton.disabled=false;turnButton.disabled=false;
    turnState();
    vessel.update?.(0);
    state.ready=true;
    resize();
    root.dataset.loaded='true';
    $('.gr-loading').hidden=true;
    signalReady();
    wake();
  }
  initialize().catch(fallback);
})();
