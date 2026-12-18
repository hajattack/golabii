// Depth-averaged flow on a vertical plate. Positive Y points down.
// State is (depth, velocity at right face, velocity at lower face, retained film).
// Timesteps are fixed, independent of refresh rate. All fluxes use cell units.
export const frequency=210;
const common=`#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D state, resist, grain, spill;
uniform float t;
out vec4 result;
const ivec2 X=ivec2(1,0), Y=ivec2(0,1);
vec4 get(ivec2 i){return texelFetch(state,clamp(i,ivec2(0),textureSize(state,0)-1),0);}
float bell(float x){return exp(-x*x);}
float pattern(vec2 p){
  vec2 f=fract(p);
  return textureLod(grain,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r-.5;
}
`;

// Momentum. Semi-Lagrangian backtrace, viscous drag, gravity, hydrostatic head,
// and a short-range curvature pressure to round exposed fluid boundaries.
export const forces=common+`
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy);
  ivec2 sz=textureSize(state,0);
  vec2 inv=1./vec2(sz);
  vec2 uv=gl_FragCoord.xy*inv;
  vec4 c=get(i),r=get(i+X),d=get(i+Y),l=get(i-X),u=get(i-Y);
  if(c.x+r.x+d.x+l.x+u.x<.00001){result=vec4(0.);return;}
  if(textureLod(resist,uv,0.).r<.50){result=vec4(0.);return;}
  float h=c.x;
  vec2 h2=vec2(r.x,d.x);
  vec2 gate=step(vec2(.5),vec2(textureLod(resist,uv+vec2(inv.x,0),0.).r,
                                textureLod(resist,uv+vec2(0,inv.y),0.).r));
  if(i.x==sz.x-1)gate.x=0.;
  vec2 v=vec2(c.y+l.y,c.z+u.z)*.5;
  vec2 momentum=textureLod(state,uv-inv*v,0.).yz;
  vec2 mean=.25*(r.yz+l.yz+u.yz+d.yz);
  vec2 speed=mix(mix(c.yz,momentum,.81),mean,.094);
  float lap=4.*h-(l.x+r.x+u.x+d.x);
  float rd=get(i+X+Y).x;
  vec2 lap2=4.*h2-h-rd-vec2(get(i+X+X).x+get(i+X-Y).x,get(i+Y+Y).x+get(i+Y-X).x);
  vec2 head=max(vec2(h),h2);
  vec2 wet=smoothstep(.13,.81,head);
  // A thin film sticks harder than a full rivulet.
  vec2 p=gl_FragCoord.xy;
  float slip=pattern(p/vec2(9.,18.))+.38*pattern(p/vec2(4.,9.));
  float guide=pattern(p/vec2(13.,17.)+13.1);
  float proximity=1.-smoothstep(.53,.99,textureLod(resist,uv,0.).r);
  speed*=.862+.102*wet;
  speed+=vec2(.012*guide,.029+.012*slip)*(.18+.82*wet);
  vec2 pressure=(.113*(h-h2)-.0108*(lap-lap2))/(1.+.74*head);
  // Contact-angle hysteresis. A fresh contact has to overcome a dry threshold.
  vec2 dry=1.-smoothstep(.006,.17,min(vec2(h),h2));
  pressure*=vec2(.29+.71*proximity,.86);
  pressure-=dry*sign(h-h2)*min(abs(pressure),vec2(.013+.007*slip)*(1.-.93*proximity));
  // Spread a wet contact along the perimeter of a letter.
  pressure+=proximity*dry*clamp((h-h2)*.095,vec2(-.023),vec2(.023));
  speed.y*=1.-.08*proximity;
  // Lateral capillary pressure is most effective in the wake. It
  // closes the long dry gaps between adjacent streams over time.
  float wetSide=smoothstep(.085,.65,min(l.x,r.x));
  pressure.x+=.028*clamp((h-r.x)*4.,-1.,1.)*
    smoothstep(.18,.72,head.x)*dry.x*(.12+.88*wetSide);
  speed+=pressure;
  speed=clamp(speed,vec2(-.50,-.34),vec2(.5,.77))*gate;
  result=vec4(h,speed,c.w);
}`;

// Integrated face flux over one time step. The same signed quantity leaves
// one cell and enters its neighbour. Limit a cell's total outgoing flux.
export const flow=common+`
float mobile(vec4 c){return max(0.,c.x-max(c.w,.121));}
float portion(vec4 c,vec4 l,vec4 u){
  float outgoing=max(0.,c.y)+max(0.,c.z)+max(0.,-l.y)+max(0.,-u.z);
  return mobile(c)/max(1.,outgoing/.93);
}
float inlet(float x,float w){
  float u=x/w;
  float depth=0.;
  // A continuous feed wets the entire lip at once. Thicker filaments
  // catch up with it at different rates and outrun the slower edge.
  float stride=min(192.,w*.24);
  for(int k=-1;k<=1;k++){
    float id=floor((x-w*.49)/stride+.5)+float(k);
    float phase=id*5.31;
    float start=abs(id)<.5?0.:.085+.81*(.5+.5*sin(phase-.35));
    float age=t-start;
    float pos=w*.49+stride*(id+.20*sin(phase*1.67))+
      6.*sin(phase+1.57*t)+3.*cos(phase*2.3+3.51*t);
    float width=5.7+2.43*sin(4.41*id+.54)+1.24*cos(1.8*t+phase)+
      18.*smoothstep(1.7,4.3,age)+26.*smoothstep(4.,6.,age);
    float stream=bell((x-pos)/width)*smoothstep(.0,.24,age);
    depth+=stream*(1.38+.35*sin(phase+5.44*t)+.31*cos(phase*2.1+3.84*t));
    float second=pos+stride*.46;
    depth+=1.29*bell((x-second)/(3.5+8.*smoothstep(2.4,4.,age)))*
      smoothstep(.04,1.10,age+.29*cos(phase))*(.87+.53*cos(phase*.53+t*3.84));
    float early=age-.39+.28*sin(phase);
    float sprig=w*.49+stride*(id+.28)+3.*sin(phase+2.46*t);
    depth+=1.13*bell((x-sprig)/3.45)*(bell((early-.14)*4.2)+bell((early-1.01)*6.1)+bell((early-2.13)*3.5));
  }
  float lip=.322+.048*sin(x*.061)+.037*cos(x*.105)+.036*sin(x*.026+.57*t);
  float timing=3.56+.75*abs(u-.5)+.6*sin(x*.022)+.25*cos(x*.091);
  float supply=mix(lip,.84+.18*sin(x*.041+t*1.9)+.09*cos(x*.132-t*2.4),smoothstep(timing,timing+1.7,t));
  return smoothstep(.0,.088,t)*min(1.75,supply+.152*bell((t-.105)/.105)+depth*(1.-.55*smoothstep(5.,7.,t)));
}
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy);
  ivec2 sz=textureSize(state,0);
  vec4 c=get(i),l=get(i-X),r=get(i+X),u=get(i-Y),d=get(i+Y);
  if(i.y<2){
    float h=inlet(gl_FragCoord.x*900./float(sz.y),900.*float(sz.x)/float(sz.y));
    result=vec4(h,.062*sin(gl_FragCoord.x*.063+t*2.7),.74*smoothstep(.01,1.,h),0.);
    return;
  }
  int link=int(round(texelFetch(spill,i,0).r*255.))-128;
  if(link==0 && l.x+r.x+d.x+u.x+c.x<.00001){result=vec4(0.);return;}
  float own=portion(c,l,u);
  float fromL=l.y*(l.y>0.?portion(l,get(i-2*X),get(i-X-Y)):own);
  float fromU=u.z*(u.z>0.?portion(u,get(i-X-Y),get(i-2*Y)):own);
  float toR=c.y*(c.y>0.?own:portion(r,c,get(i+X-Y)));
  float toD=c.z*(c.z>0.?own:portion(d,get(i+Y-X),c));
  float h=max(0.,c.x+(i.x==0?0.:fromL)+fromU-toR-toD);
  vec2 uv=gl_FragCoord.xy/vec2(sz);
  // Surface film can wick sideways even where the bulk flow stalls.
  // This diffuses only the residual fraction. The face coefficients
  // are symmetric and no liquid crosses the solid.
  if(textureLod(resist,uv,0.).r>=.50){
    vec2 dp=1./vec2(sz);
    float dl=min(l.x,.17)-min(c.x,.17),dr=min(r.x,.17)-min(c.x,.17);
    float du=min(u.x,.17)-min(c.x,.17),dd=min(d.x,.17)-min(c.x,.17);
    vec4 gate=step(vec4(.5),vec4(textureLod(resist,uv-vec2(dp.x,0),0.).r,
                              textureLod(resist,uv+vec2(dp.x,0),0.).r,
                              textureLod(resist,uv-vec2(0,dp.y),0.).r,
                              textureLod(resist,uv+vec2(0,dp.y),0.).r));
    float cap=.188*(dl*gate.x+dr*gate.y)+.124*(du*gate.z+dd*gate.w);
    h+=cap;
  }
  if(link!=0){
    float other=get(i+Y*link).x;
    float upper=link>0?c.x:other, lower=link>0?other:c.x;
    // Gravity feeds the narrow spillway once a pool forms. The two
    // sides exchange the same volume until the pocket fills.
    float bleed=.049*min(1.8,max(0.,upper-.38))*max(0.,1.-lower/1.9);
    h-=sign(float(link))*bleed;
  }
  float retained=min(h,max(.121,max(c.w*.9999,.162*smoothstep(.15,.71,h))));
  result=vec4(max(0.,h),c.yz,max(0.,retained));
}`;
