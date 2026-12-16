/* Individually sculpted arils. Geometry and material are generated locally. */
'use strict';
const Jewels = (() => {
  const fs = `#version 300 es
  precision highp float;
  precision highp sampler2D;
  uniform sampler2D instances;
  in vec3 nrm, local, pos;
  flat in int idx;
  flat in vec4 variant;
  out vec4 frag;
  float hash(vec3 p) {
    p = fract(p * vec3(.1031, .1030, .0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 x) {
    vec3 f=fract(x),i=floor(x); f=f*f*(3.-2.*f);
    vec2 t=mix(vec2(hash(i),hash(i+vec3(0,0,1))),vec2(hash(i+vec3(1,0,0)),hash(i+vec3(1,0,1))),f.x);
    vec2 u=mix(vec2(hash(i+vec3(0,1,0)),hash(i+vec3(0,1,1))),vec2(hash(i+vec3(1,1,0)),hash(i+vec3(1))),f.x);
    t=mix(t,u,f.y);return mix(t.x,t.y,f.z);
  }
  float panel(vec3 r,vec3 d,vec2 size,float slope,float blur) {
    d=normalize(d);
    vec3 u=normalize(cross(vec3(slope,1.,0.),d));
    vec3 v=cross(d,u);
    float z=dot(r,d);
    vec2 c=abs(vec2(dot(r,u),dot(r,v)))/max(.035,z);
    vec2 q=c-size;
    float dst=length(max(q,0.))+min(max(q.x,q.y),.0);
    return (1.-smoothstep(-blur,blur,dst))*smoothstep(.04,.15,z);
  }
  void main(){
    vec3 localP=local*1.5+vec3(float(idx)*.7);
    float s=variant.x, k=variant.y;
    float pulp=noise(localP*2.7)-.5;
    float pore=noise(localP*8.8)-.5;
    float fil=noise(localP*vec3(12.,2.6,11.))-.5;
    vec3 N=normalize(nrm+vec3(pulp+.25*pore,.25*pore+fil,.3*fil)*.035);
    vec3 view=vec3(0.,0.,1.);
    vec3 R=reflect(-view,N);
    R.x=-R.x;
    vec3 L=normalize(vec3(.62,.82,.53));
    float edge=clamp(N.z,.0,1.);
    float fres=pow(1.-edge,3.);
    float key=dot(L,N);
    float occl=1.,lit=1.;
    for(int i=5;i<11;i++){
      vec4 neighbor=texelFetch(instances,ivec2(i,idx),0);
      vec3 v=neighbor.xyz-pos;
      float d=max(.06,length(v));
      float l=neighbor.w/d;
      float shade=clamp(dot(N,v/d)*.82+.31,0.,1.);
      occl*=1.-min(.81, l*l*shade*.87);
      float hit=dot(v/d,L);
      lit*=1.-min(1.,l)*.61*smoothstep(.57-.23*l,1.,hit);
    }
    float trans=.72+.28*edge;
    float thick=smoothstep(-.32,.94,edge+fil*.07);
    float soft=clamp(.46+key*.6+fil*.065,.0,1.);
    vec2 lamp=vec2(-.26-.17*s,-.28+.2*k);
    float dist=length((pos.xy-lamp)*vec2(.86,1.17));
    float glow=exp(-2.45*dist*dist)*(1.-.30*s)+.34*exp(-7.*dot(pos.xy+.18,pos.xy+.18));
    float center=exp(-4.35*dot((local.xy-vec2(.06,-.19))*vec2(1.27,.8),(local.xy-vec2(.06,-.19))*vec2(1.27,.8)));
    float veil=.79+.21*smoothstep(-1.,1.,local.y);
    float depth=.57+.58*s;
    // Dark crimson edge, diffuse seed inside the sac and a transmitted caustic.
    vec3 wine=mix(vec3(.186,.014,.066),vec3(.355,.023,.077),s);
    vec3 col=wine*(.58+.36*soft+.16*edge);
    col+=vec3(.26,.026,.022)*thick*(.62+.38*soft);
    col+=vec3(.445,.067,.014)*glow*depth*thick;
    col+=vec3(.223,.066,.031)*center*thick*(.53+.6*k);
    col+=vec3(.098,.041,.035)*pulp+vec3(.049,.023,.018)*fil+vec3(.022,.011,.009)*pore;
    col*=veil*trans*(.67+.33*lit)*(.47+.53*occl);
    col+=vec3(.061,.003,.01)*(1.-occl)*thick;
    vec3 extra=vec3(.0);
    float rim=pow(max(.0,dot(R,normalize(vec3(-.18,.6,-.59)))),3.);
    extra+=vec3(.18,.079,.115)*rim;
    extra+=vec3(.055,.056,.082)*pow(max(.0,dot(R,normalize(vec3(-.61,.18,.96)))),2.5);
    extra+=vec3(.19,.107,.119)*pow(max(.0,dot(R,normalize(vec3(.82,-.1,-.31)))),8.);
    extra+=vec3(.2,.1,.16)*fres;
    // The tall studio window, the seam in its glass and the small opposite bounce.
    vec3 K=normalize(vec3(-.63,.72,.38));
    float shine=panel(R,K,vec2(.205,.293),-.24,.093);
    float keySoft=panel(R,K,vec2(.235,.301),-.24,.27);
    float slash=panel(R,vec3(-1.,.22,-.05),vec2(.068,.322),-.31,.056);
    float pin=panel(R,vec3(.37,.96,-.31),vec2(.28,.048),.14,.058);
    float back=panel(R,vec3(.95,.3,-.3),vec2(.074,.175),.36,.068);
    float glint=panel(R,vec3(-.14,.72,.36),vec2(.063,.12),-.19,.065);
    float coating=(.48+.52*lit)*(.32+.68*occl)*(.71+.38*k);
    extra+=vec3(.95,.81,.87)*(.62*shine+.21*keySoft+slash*.44+.54*pin+.46*back+glint*.69);
    extra+=vec3(.08,.06,.073)*pow(max(0.,dot(R,normalize(vec3(-.84,.61,.12)))),6.);
    col+=extra*coating;
    col=clamp((col-vec3(.23,.095,.09))*1.086+vec3(.216,.096,.094),.0,1.);
    frag=vec4(col*(1.+variant.z*.075),1.);
  }`;
  const vs=`#version 300 es
  precision highp float;
  precision highp sampler2D;
  uniform sampler2D instances;
  uniform vec2 viewport;
  layout(location=0) in vec3 v;
  layout(location=1) in vec3 n;
  layout(location=2) in float id;
  out vec3 nrm, local, pos;
  flat out int idx;
  flat out vec4 variant;
  void main(){
    idx=int(id);
    vec4 center=texelFetch(instances,ivec2(0,idx),0);
    mat3 rot=mat3(texelFetch(instances,ivec2(1,idx),0).xyz,
      texelFetch(instances,ivec2(2,idx),0).xyz,texelFetch(instances,ivec2(3,idx),0).xyz);
    variant=texelFetch(instances,ivec2(4,idx),0);
    pos=rot*v;local=v;nrm=rot*n;
    vec3 p=center.xyz+center.w*pos;
    gl_Position=vec4(p.xy*2./viewport-vec2(1.,-1.),-p.z/(viewport.x+viewport.y)/3.,1.);
  }`;
  const {sin,cos,pow,abs,sqrt,PI}=Math;
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const signed=(a,q)=>Math.sign(a)*pow(abs(a),q);
  const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  function shape(s,t,p) {
    const A=s.shape, H=s.hue, i=s.id;
    let y=sin(p), x=cos(p)*cos(t), z=cos(p)*sin(t);
    let lobes=(.042*sin(3*t+i)+.025*sin(5*t-2*y+i*1.62))*(1-y*y);
    let taper=1+(.09+A*.16)*y-.058*y*y+lobes+.039*sin(3*y+i);
    const q=.71+.19*H;
    let X=signed(x,q)*taper*(.892+.125*H)+.083*(y*y-.45)*s.spin;
    let Z=signed(z,q)*taper*(.78+.153*A)+.058*H*x*y;
    let Y=signed(y,q)*(1.01+.185*A)+.046*sin(i+4*x+z)+.033*sin(3*z+i*1.3);
    Y-=.085*pow(Math.max(0,y),9);
    X+=.047*sin(4*z+i+y*2);
    Z+=.04*sin(4*y+x*3+i);
    return [X,Y,Z];
  }
  function surface(m) {
    const vb=[], eb=[],nu=40,nv=24;
    for(const s of m) {
      const first=vb.length/7;
      for(let j=0;j<=nv;j++) for(let k=0;k<nu;k++){
        const t=k*2*PI/nu,p=(j/nv-.5)*PI,pc=p*.9995,d=.002;
        const point=shape(s,t,p);
        const a=diff(shape(s,t+d,pc),shape(s,t-d,pc));
        const b=diff(shape(s,t,pc+d),shape(s,t,pc-d));
        const no=cross(b,a);
        const inv=1/(sqrt(no[0]**2+no[1]**2+no[2]**2)||1);
        vb.push(...point,no[0]*inv,no[1]*inv,no[2]*inv,s.id);
        let h=first+j*nu+k,f=first+j*nu+(k+1)%nu;
        if(j<nv) eb.push(h,h+nu,f,f,h+nu,f+nu);
      }
    }
    return [new Float32Array(vb),new Uint16Array(eb)];
  }
  // A local orientation for each kernel, followed by a turn in screen space.
  function axes(d,off,a,b,c) {
    const C=cos(c),S=sin(c), X=cos(a),Y=sin(a),A=cos(b),B=sin(b);
    d[off]=C*A; d[off+1]=S*A; d[off+2]=-B;
    d[off+4]=C*B*Y-S*X; d[off+5]=S*B*Y+C*X; d[off+6]=A*Y;
    d[off+8]=C*B*X+S*Y;d[off+9]=S*B*X-C*Y;d[off+10]=A*X;
  }
  function make(canvas,m) {
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,depth:true,powerPreference:'low-power'});
    if(!gl) return simple(canvas);
    const program=gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const [verts,ids]=surface(m);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,verts,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ids,gl.STATIC_DRAW);
    for(let j=0;j<3;j++) {
      gl.enableVertexAttribArray(j);
      gl.vertexAttribPointer(j,j===2?1:3,gl.FLOAT,false,28,j*12);
    }
    const per=11, stride=per*4, inst=new Float32Array(stride*m.length);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,per,m.length,0,gl.RGBA,gl.FLOAT,null);
    gl.uniform1i(gl.getUniformLocation(program,'instances'),0);
    const vp=gl.getUniformLocation(program,'viewport');
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);
    return function draw(list,w,h) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(vp,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      inst.fill(0);
      for(const v of list){
        const k=v.id*stride;
        inst[k]=v.x; inst[k+1]=-v.y;inst[k+2]=v.z;inst[k+3]=v.r;
        axes(inst,k+4,v.a,v.b,v.c);
        inst[k+16]=m[v.id].hue;inst[k+17]=m[v.id].shape;inst[k+18]=v.hot||0;
        const near=[];
        for (const j of list) {
          if(j===v)continue;
          const x=(j.x-v.x)/v.r,y=(v.y-j.y)/v.r,z=(j.z-v.z)/v.r;
          const d=x*x+y*y+z*z;
          if(d<16)near.push({x,y,z,r:j.r/v.r,d});
        }
        near.sort((a,b)=>a.d-b.d);
        for(let i=0;i<Math.min(6,near.length);i++) {
          let j=near[i],q=k+20+i*4;
          inst[q]=j.x;inst[q+1]=j.y;inst[q+2]=j.z;inst[q+3]=j.r;
        }
      }
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,per,m.length,gl.RGBA,gl.FLOAT,inst);
      gl.drawElements(gl.TRIANGLES,ids.length,gl.UNSIGNED_SHORT,0);
    };
  }
  // Canvas fallback for browsers without hardware acceleration.
  function simple(canvas) {
    const ctx=canvas.getContext('2d');
    return function draw(list,w,h) {
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.clearRect(0,0,w,h);
      for(const v of [...list].sort((a,b)=>a.z-b.z)) {
        ctx.save();ctx.translate(v.x,v.y);ctx.scale(v.r,v.r);
        const g=ctx.createRadialGradient(.15,.14,0,.12,.1,1.13);
        g.addColorStop(0,'#f0563a');g.addColorStop(.34,'#bd2530');g.addColorStop(.74,'#791326');g.addColorStop(1,'#320715');
        ctx.fillStyle=g;
        ctx.rotate(-v.c);ctx.beginPath();ctx.moveTo(-.19,1.06);
        ctx.bezierCurveTo(-.73,.84,-1.16,-.3,-.87,-.77);
        ctx.bezierCurveTo(-.61,-1.17,.7,-1.14,.93,-.57);
        ctx.bezierCurveTo(1.12,-.08,.42,1.28,-.19,1.06);
        ctx.fill();ctx.rotate(v.c);
        for(const [x,y,r,a] of [[-.39,-.52,.29,.37],[-.39,-.55,.17,.7],[.44,-.65,.084,.52],[.59,.35,.11,.35]]){
          ctx.fillStyle='rgba(255,229,235,'+a+')';
          ctx.beginPath();ctx.ellipse(x,y,r,r*.49,-.48,0,7);ctx.fill();
        }
        ctx.restore();
      }
    };
  }
  return {make,simple};
})();
