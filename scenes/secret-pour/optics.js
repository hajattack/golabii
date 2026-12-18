export const vertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;

const header=`#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 size;
uniform float imageAspect,clock;
uniform sampler2D plate,state,resist,grain,wall,film;
layout(location=0) out vec4 color;
float bell(float a){return exp(-a*a);}
float sat(float a){return clamp(a,0.,1.);}
float noise(vec2 p){
  vec2 f=fract(p);
  return textureLod(grain,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r-.5;
}
`;
// Pressed, clear glass blocks. This pass is cached until the view changes.
export const glass=header+`
layout(location=1) out vec4 flowerRay;
vec3 flowers(vec2 uv,float blur){
  float k=size.x/(size.y*imageAspect);
  vec2 coverage=min(vec2(k,1./k),vec2(1.));
  vec2 s=(uv-.5)*coverage+.5;
  return textureLod(plate,s,max(0.,log2(blur*float(textureSize(plate,0).y)*coverage.y/900.))).rgb;
}
void main(){
  vec2 span=vec2(900.*size.x/size.y,900.);
  vec2 uv=gl_FragCoord.xy/size;
  vec2 p=uv*span;
  float a=span.x/900.;
  float side=a<.92?156.:240.;
  vec2 ij=(p-span*.5)/side+vec2(.5,a<.92?.445:.685);
  vec2 d=(fract(ij)-.5)*side;
  vec2 z=abs(d)-.5*side+16.;
  float sd=16.-length(max(z,0.))-min(max(z.x,z.y),0.);
  vec2 n=normalize(sign(d)*max(z+23.,0.)+vec2(1.e-6));
  float seed=noise(floor(ij)*3.12);
  vec2 g=p+seed*81.;
  vec2 wavy=vec2(noise(g*.021),noise(g*.024+9.3))*12.+
    vec2(noise(g*.05),noise(g*.047+7.8))*4.+vec2(noise(g*.11+23.),noise(g*.11))*1.5;
  float bump=noise(g*.035)+.6*noise(g*.086)+.25*noise(g*.18);
  float s=sd+bump*smoothstep(1.,8.,sd)*1.95;
  float roll=bell((s-8.)*.16);
  vec2 refractPos=d*.068+wavy*(1.05+1.1*roll)+n*(roll*29.-bell((s-15.)*.16)*9.-bell((s-3.)*.49)*22.);
  vec2 source=uv+refractPos/span;
  vec3 c=flowers(source,4.05+2.0*bump+1.7*roll);
  c=mix(c,flowers(uv,15.),.134);
  float light=dot(n,vec2(.61,-.79));
  float upper=max(0.,light);
  float lower=max(0.,-light);
  float bevel=bell((s-5.2)*.48);
  float reflected=smoothstep(.16,.56,bump);
  float rim=.52*bell((s-3.4)*1.3)+.48*bell((s-6.3)*.95)+.30*bell((s-13.-4.*bump)*.57);
  vec3 ice=vec3(.92,.99,1.);
  vec3 white=vec3(1.,.948,.79);
  c=c*vec3(.976,1.,.993)+.017;
  c*=1.-.38*roll-.28*bevel+.21*light*roll;
  c+=ice*(.118+.22*upper+.23*reflected)*roll;
  c+=white*(.26+.74*upper+.43*lower+.52*bump)*rim;
  c+=white*(.36*reflected*bell((s-15.)*.095)+.04*reflected);
  c*=1.-.38*bell((s-2.7)*1.28)-.30*bell((s-8.5)*.78);
  float joint=1.-smoothstep(1.05,2.57,sd);
  c=mix(c,vec3(.78,.75,.64)*(.85+.25*light+.06*noise(p)),joint);
  float edge=dot(uv-.5,uv-.5);
  float glow=bell((uv.x-.76+.29*uv.y)/.20)*bell((uv.y-.135)/.34);
  c+=vec3(1.,.69,.26)*(.093*glow+.12*reflected*upper*glow);
  c*=1.025-.45*edge;
  float mist=.022*noise(p*.34)+.012*noise(p*.88);
  c+=mist;
  color=vec4(c,1.);
  float throughput=.866*(1.-joint)*(1.-.38*roll-.28*bevel+.21*light*roll)
                  *(1.-.38*bell((s-2.7)*1.28)-.30*bell((s-8.5)*.78))
                  *(1.025-.45*edge);
  flowerRay=vec4(.5+refractPos/80.,.1*(4.05+2.*bump+1.7*roll),throughput);
}`;

export const surface=header+`
// Filter the simulated depth in plate space. Normalise by available area
// near the immersed boundary, so a wall doesn't flatten the pile-up.
void main(){
  vec2 inv=1./vec2(textureSize(state,0));
  vec2 uv=gl_FragCoord.xy*inv;
  vec4 c=textureLod(state,uv,0.);
  float height=0.,weight=0.,wet=0.;
  for(int j=-2;j<=2;j++){
    for(int i=-2;i<=2;i++){
      vec2 d=vec2(i,j);
      vec2 s=uv+d*inv;
      float k=exp(-.34*dot(d,d));
      float h=textureLod(state,s,0.).x;
      float open=step(.50,textureLod(resist,s,0.).r);
      weight+=k*open;
      height+=k*min(8.,h);
      wet+=k*smoothstep(.021,.13,h);
    }
  }
  float h=height/max(2.,weight);
  float mask=wet/max(3.,weight);
  float rise=smoothstep(.2,.99,mask);
  float lens=1.55*rise+2.5*log(1.+h*1.58)+2.31*bell((mask-.81)*3.7)*smoothstep(.1,.43,h);
  color=vec4(h,mask,lens,c.w);
}`;

export const fragment=header+`
// A ray lookup is stored alongside the glass when the window is built.
// Only the plant radiance changes. The blocks, highlights and sun stay fixed.
uniform sampler2D stems, rays;
uniform float breeze;
vec3 flowersInAir(vec3 dry,vec2 uv, vec2 span){
  if(breeze<=0. || breeze>=8.6)return dry;
  vec4 ray=textureLod(rays,uv,0.);
  vec2 pos=uv+(ray.rg-.5)*80./span;
  float k=size.x/(size.y*imageAspect);
  vec2 cover=min(vec2(k,1./k),vec2(1.));
  vec2 s=(pos-.5)*cover+.5;
  // The Blender camera projection encodes how free each stem is to
  // flex, its phase relative to its neighbours, and leaf-tip flutter.
  vec3 flex=textureLod(stems,s,0.).rgb;
  float t=breeze;
  float x=s.x*imageAspect;
  float phase=flex.g-.5;
  float air=1.46*t-3.35*x+.83*s.y;
  float bend=5.8*sin(air+phase*.71)+1.56*sin(2.24*t-6.5*x+phase*1.63);
  float drift=1.16*cos(air+.84)+1.08*sin(2.83*t+phase*3.14+2.6*s.y);
  float flutter=flex.b*sin(5.3*t-11.*x+7.1*s.y+phase*4.2);
  vec2 motion=vec2(bend+1.94*flutter,drift+.82*flutter);
  // Ease back into the cached image as liquid takes over the pane.
  float strength=smoothstep(.0,.72,t)*(1.-smoothstep(5.65,8.6,t));
  vec2 moved=s-motion*flex.r*strength*cover/span;
  float lod=max(0.,log2(max(.01,ray.b*10.)*float(textureSize(plate,0).y)*cover.y/900.));
  vec3 diff=textureLod(plate,moved,lod).rgb-textureLod(plate,s,lod).rgb;
  return clamp(dry+diff*ray.a*vec3(.976,1.,.993),0.,1.);
}
float dist(vec2 p){return 36.*(textureLod(resist,p,0.).r-.5);}
vec3 room(vec3 r,vec2 uv){
  // Warm skylight, two long strip reflections and a small solar image.
  float v=r.y+.12*uv.y, u=r.x+.12*(uv.x-.5);
  float sky=smoothstep(.25,.86,-v+.27*u);
  float stripe=bell(14.*(u+.32*v-.346))+.48*bell(27.*(u+.32*v-.46));
  float soft=bell(6.*(u+.35*v+.57))+.5*bell(31.*(u+.35*v+.63));
  float overhead=bell(12.*(v+.64+.15*u));
  float sun=pow(max(0.,dot(r,normalize(vec3(.53,-.67,.54)))),52.);
  return vec3(1.,.984,.91)*(.51*stripe+.38*soft+.47*overhead+.145*sky)+vec3(1.,.94,.74)*sun*1.8;
}
void main(){
  vec2 uv=vec2(gl_FragCoord.x/size.x,1.-gl_FragCoord.y/size.y);
  vec2 span=vec2(900.*size.x/size.y,900.);
  vec2 p=uv*span;
  vec3 dry=textureLod(wall,uv,0.).rgb;
  vec4 f=textureLod(film,uv,0.);
  vec4 sh=textureLod(film,uv+vec2(3.,-5.2)/span,0.);
  if(f.y<.995 || (breeze>0. && dist(uv)<.8))
    dry=flowersInAir(dry,uv,span);
  if(f.y<.012&&sh.y<.04){color=vec4(dry,1.);return;}
  vec2 x=vec2(1.9,0.)/span,y=vec2(0.,1.9)/span;
  vec3 l=textureLod(film,uv-x,0.).rgb;
  vec3 r=textureLod(film,uv+x,0.).rgb;
  vec3 u=textureLod(film,uv-y,0.).rgb;
  vec3 b=textureLod(film,uv+y,0.).rgb;
  float d=dist(uv);
  float px=900./size.y;
  float footprint=max(.081,.5*length(vec2(r.g-l.g,b.g-u.g)));
  float lead=(f.y-.452)*1.9/footprint;
  float gap=min(d,lead);
  float water=smoothstep(-.65*px,.65*px,gap);
  float bulk=smoothstep(0.,1.1,f.r);
  float rim=bell((d-.48)/2.14);
  float edge=bell((lead-1.25)/2.72);
  vec2 dx=vec2(1.09,0.)/span,dy=vec2(0.,1.09)/span;
  vec2 wallN=vec2(dist(uv+dx)-dist(uv-dx),dist(uv+dy)-dist(uv-dy));
  wallN/=max(.16,length(wallN));
  vec2 front=vec2(r.g-l.g,b.g-u.g);
  front/=max(.045,length(front));
  vec2 grad=vec2(r.b-l.b,b.b-u.b)/3.8;
  float t=clock;
  vec2 s=p-vec2(0.,t*151.);
  float stream=noise(s/vec2(34.,85.));
  float path=noise((s+vec2(23.*stream,-38.*t))/vec2(14.,63.));
  float eddy=noise((s+vec2(26.*stream,-67.*t))/vec2(62.,126.));
  float thread=noise((s+vec2(9.*path,-75.*t))/vec2(4.,43.));
  float wave=1.74*stream+.39*path+2.24*eddy+.064*thread;
  vec2 g=vec2(noise((s+vec2(15.*path,0.))/vec2(17.,78.)+41.),
                noise((s+vec2(6.*eddy,-37.*t))/vec2(26.,34.)+3.));
  g+=vec2(path,.42*thread)*.23;
  float dryLine=bell((d-4.3)/2.6);
  grad=grad*.96+wallN*(1.05*rim-.24*dryLine)+front*(.55*edge-.26*bell((lead-5.)/2.))
      +g*vec2(.255,.15)*(.53+.47*bulk);
  vec3 n=normalize(vec3(-grad,1.));
  vec3 ref=reflect(vec3(0.,0.,-1.),n);
  float fres=pow(1.-n.z,2.);
  float lip=max(edge,rim);
  float shell=bell((gap-1.)/.93);
  float bend=length(n.xy);
  vec2 point=uv+n.xy*(67.+7.*wave+15.*bulk)/span;
  float lod=log2(max(1.,size.y/900.));
  vec3 lens=textureLod(wall,point,lod+mix(2.75,.54,sat(lip+.7*bend))).rgb;
  vec3 soft=textureLod(wall,uv,lod+4.95).rgb;
  float luma=dot(soft,vec3(.29,.64,.07));
  float depth=(.42+1.07*log(1.+f.r*1.47)+.095*wave)*(.62+.38*smoothstep(0.,3.2,gap));
  // Amber backscatter in shade and gold caustics in the transmitted sun.
  float sun=bell((uv.x-.807+uv.y*.24)/.248)*bell((uv.y-.14)/.54);
  vec3 trans=exp(-vec3(.066,.48,3.25)*depth);
  float shaft=.914+.098*sun+.055*wave+.036*thread;
  float outsideLight=.16+.70*luma+.045*sun;
  vec3 c=mix(lens*lens,soft*soft,.35);
  vec3 amber=c*trans+vec3(1.,.524,.008)*outsideLight*(1.-exp(-depth*1.48))*(.91-.55*lip);
  amber*=shaft;
  amber*=1.-.69*bell((gap-.02)/1.24)-.37*bell((gap-5.)/2.);
  amber+=vec3(1.,.52,.034)*(.189+.098*luma)*(.66+.34*bulk)*(1.-lip);
  float gloss=.049+.82*smoothstep(.049,.285,bend);
  amber+=room(ref,uv)*gloss*(.44+.95*bend);
  amber*=1.-.25*bell((gap-3.4)/1.7);
  amber+=vec3(.23,.12,.026)*bell((gap-6.)/2.)*max(0.,dot(n.xy,vec2(-.46,.88)));
  amber+=vec3(1.,.98,.87)*(.64*fres+shell*.093);
  float side=sat(dot(n.xy,vec2(.57,-.82)));
  amber+=vec3(1.,.98,.85)*side*shell*1.28;
  float shade=smoothstep(.18,.85,sh.g)*smoothstep(-.1,2.9,dist(uv+vec2(3.,-5.2)/span));
  vec3 base=mix(dry,textureLod(wall,uv,3.32+lod).rgb,.61*shade)*(1.-vec3(.54,.6,.66)*shade);
  base+=vec3(.28,.16,.017)*bell((sh.g-.62)*4.)*shade;
  // Scattered air caught in the liquid. Tiny pinned bubbles stay on
  // the pane while the larger ones fall more slowly than the flow.
  for(int i=0;i<3;i++){
    float sizeCell=i==0?49.:i==1?22.:11.;
    vec2 q=(p-vec2(0.,i==0?t*83.:i==1?t*62.:0.))/sizeCell;
    vec2 cell=floor(q);
    float salt=noise(cell*2.+float(i)*32.1);
    if(salt<(i==0?-.06:i==1?-.20:-.28)){
      vec2 center=vec2(noise(cell+38.),noise(cell+72.))*.65;
      vec2 rel=(fract(q)-.5-center)*sizeCell;
      float radius=sizeCell*(.016+.059*pow(.5+noise(cell+9.),3.));
      float e=length(rel)-radius;
      float light=clamp(dot(rel,vec2(.58,-.82))/max(.35,radius),-1.,1.);
      float power=smoothstep(.2,1.8,gap)*smoothstep(.34,.89,f.r)*.76;
      float rimB=bell((e+.13)/max(.6*px,.33*radius));
      amber*=1.-.54*power*rimB;
      amber+=vec3(1.,.92,.64)*power*rimB*(.6*pow(max(0.,light),5.)+.53*pow(max(0.,-light),4.));
    }
  }
  color=vec4(mix(base,sqrt(max(amber,vec3(0.))),water),1.);
}`;
