float dropSeed(float k){return fract(sin(k*11.73+1.41)*2354.83);}
float rimHeight(float x,float flatWidth,float radius){
  float run=max(0.,abs(x)-flatWidth);
  return sqrt(max(0.,radius*radius-run*run));
}
vec2 wetPearl(vec2 p,vec2 radii){
  vec2 q=p/max(radii,vec2(.05));
  float d=length(q),aa=.58/max(.15,min(radii.x,radii.y));
  float body=1.-smoothstep(1.-aa,1.+aa,d);
  float edge=1.-smoothstep(.94,1.+aa*1.6,d);
  float catchlight=exp(-11.*dot(q-vec2(-.31,.39),q-vec2(-.31,.39)));
  float foot=exp(-18.*pow(abs(q.y+.61),2.))*exp(-1.8*q.x*q.x);
  return vec2(edge*(.28+.48*smoothstep(.28,1.,d)),
    body*(.10+.64*foot+1.32*catchlight+.27*smoothstep(.66,.96,d)));
}
// A short exposure of a moving bead, integrated along its trajectory.
vec2 sprayDrop(vec2 p,vec2 v,float size){
  vec2 trail=v*.011;
  float along=clamp(dot(p,trail)/max(.001,dot(trail,trail)),-.5,.5);
  return wetPearl(p-trail*along,vec2(size))/(1.+.13*length(trail));
}
void glassShower(vec2 px,inout vec3 color){
  if(seasonMix.x<.003)return;
  for(int i=0;i<4;i++){
    vec4 box=glassRects[i];vec2 p=px-box.xy;
    if(box.w<1.||abs(p.x)>box.z+15.||p.y>box.w+88.||p.y< -box.w-54.)continue;
    vec2 shine=vec2(0.);
    float span=box.z-box.w;
    float top=rimHeight(p.x,span,box.w);
    float exposed=1.-smoothstep(box.z-4.,box.z,abs(p.x));
    float line=p.y-top;
    float film=.24+.12*sin(.22*p.x+clock*1.15+float(i));
    float lanes=clamp(floor(box.z/16.+.5),5.,10.);
    for(int j=0;j<10;j++){
      if(float(j)>=lanes)break;
      float seed=17.*float(i)+float(j)+1.;
      float period=1.84+.86*dropSeed(seed);
      float u=clock/period+fract(.61803*float(j)+.36*float(i)+.14*dropSeed(seed));
      float k=seed*53.+floor(u);
      float dt=fract(u)*period-.175;
      float x=((float(j)+.08+.84*dropSeed(k+5.))/lanes*2.-1.)*(span+.79*box.w);
      float y=rimHeight(x,span,box.w);
      vec2 hit=p-vec2(x,y);
      if(abs(hit.x)>33.)continue;
      float size=.80+.46*dropSeed(k+8.);
      if(dt<0.){
        float h=-dt*655.;
        vec2 q=hit-vec2(.12*hit.y,h);
        float streak=exp(-1.46*q.x*q.x)*smoothstep(-4.,1.,q.y)*(1.-smoothstep(0.,30.,q.y));
        shine+=vec2(.43,.77)*streak;
        continue;
      }
      if(dt<.43){
        float life=dt/.43,fade=1.-smoothstep(.21,1.,life);
        // The pressure wave follows the lip and flattens as it spreads.
        float wave=length(vec2(hit.x,line*4.2));
        float ring=exp(-.58*pow(abs(wave-17.*(1.-exp(-6.*life))),2.));
        shine+=vec2(.31,.63)*ring*fade*exposed*smoothstep(0.,.025,dt);
        shine.y+=.92*exp(-.12*dot(hit,hit)-dt*21.);
        for(int n=0;n<4;n++){
          float a=float(n),salt=dropSeed(k+2.7*a);
          vec2 v=vec2((a-1.67)*36.+12.*salt,(61.+52.*salt)*size);
          vec2 loc=dt*(v-vec2(0.,336.*dt));
          float strength=fade*smoothstep(-1.,2.,loc.y);
          shine+=sprayDrop(hit-loc,v-vec2(0.,672.*dt),(.79+.56*salt)*size)*strength;
        }
      }
      float age=dt/(period-.175);
      float release=.34+.13*dropSeed(k+4.);
      float gather=smoothstep(.0,release,age);
      float slide=smoothstep(release,release+.245,age);
      float weight=smoothstep(.68,.89,age);
      float drain=smoothstep(.85,.94,age);
      float lateral=x+(dropSeed(k+7.)-.5)*9.*gather-2.2*slide;
      float rim=rimHeight(lateral,span,box.w);
      float dx=p.x-lateral;
      float volume=smoothstep(.0,.052,age)*(1.-smoothstep(release,release+.11,age));
      float pool=volume*exp(-dx*dx/(18.+56.*gather));
      film+=pool;
      // The cap spreads along the curved edge and rounds up before spilling.
      vec2 cap=vec2(2.4+4.9*gather,1.02+1.52*gather)*size;
      shine+=volume*wetPearl(vec2(dx,line-.33*gather),cap)*exposed;
      if(age<release||abs(dx)>9.)continue;
      float fall=max(0.,age-.89)/.11;
      float elongation=sin(3.14159*slide);
      float beadY=mix(rim,-rim,slide)-1.7*slide-2.2*weight-71.*fall*fall;
      vec2 q=vec2(dx+1.4*fall,p.y-beadY);
      vec2 radii=size*vec2(2.13+.84*weight-.74*elongation,2.36+1.58*weight+2.41*elongation+2.28*fall);
      float flow=smoothstep(.0,.13,slide)*(1.-smoothstep(.92,1.,age));
      float ribbon=smoothstep(.0,4.,q.y)*(1.-smoothstep(4.,19.,q.y));
      shine+=vec2(.31,.39)*ribbon*exp(-.89*dx*dx)*elongation;
      // Surface tension draws a narrowing neck between the lip and the
      // descending pearl. The last small bead retracts as the drop detaches.
      float neck=1.-smoothstep(.83,.935,age);
      float join=smoothstep(-.5,1.,q.y)*(1.-smoothstep(-.55,1.55,p.y+rim));
      shine+=vec2(.51,.60)*join*exp(-dx*dx/(.09+3.8*neck))*neck;
      shine+=wetPearl(q,radii)*flow*(.94-.52*elongation);
      shine+=wetPearl(vec2(dx,p.y+rim),vec2(2.58,1.33))*drain*(1.-smoothstep(.94,1.,age));
    }
    float level=line-.90*min(1.6,film);
    shine+=exposed*min(1.,film)*vec2(.53*exp(-.94*abs(level+1.34)),.79*exp(-1.39*abs(level)));
    float wet=seasonMix.x;
    color=mix(color,vec3(.016,.042,.063),wet*min(.83,shine.x));
    color=mix(color,vec3(.96,.99,1.),wet*(1.-exp(-1.52*shine.y)));
  }
}

void glassSnow(vec2 px,inout vec3 color){
  if(seasonMix.y<.003)return;
  float snowAmt=seasonMix.y;
  for(int i=0;i<4;i++){
    vec4 box=glassRects[i];vec2 p=px-box.xy;
    if(box.w<1.||abs(p.x)>box.z+18.||p.y>box.w+64.||p.y<-box.w-48.)continue;
    float span=box.z-box.w;
    float top=rimHeight(p.x,span,box.w);
    float exposed=1.-smoothstep(box.z-4.,box.z,abs(p.x));
    float line=p.y-top;

    // Pillowed snowdrift resting on the upper curved edge of each control
    float driftH=(3.6+1.15*sin(.075*p.x+float(i)*2.3)+.65*cos(.18*p.x+1.1))*exposed;
    float capTop=smoothstep(driftH+.9,driftH-1.1,line);
    float capBot=smoothstep(-2.3,-0.4,line);
    float capMask=capTop*capBot*step(abs(p.x),box.z-1.5);
    float heightNorm=clamp((line+2.0)/max(1.,driftH+2.0),0.,1.);
    float grain=dropSeed(floor(p.x*1.2)*17.3+floor(p.y*1.2)*39.1+float(i)*7.);
    float glint=step(.92,dropSeed(floor(p.x*1.4)*13.1+floor(p.y*1.4)*29.3+floor(clock*1.5)));
    vec3 snowShade=vec3(.58,.72,.86);
    vec3 snowCrest=vec3(.98,.995,1.);
    vec3 capCol=mix(snowShade,snowCrest,smoothstep(.12,.72,heightNorm)+.08*(grain-.5));
    capCol+=vec3(.12,.16,.20)*glint*capMask;
    float capAlpha=capMask*(.82+.14*heightNorm)*snowAmt;
    color=mix(color,capCol,clamp(capAlpha,0.,1.));

    // Subtle icy frost rim hugging bottom curve
    float frostRim=exp(-pow(abs(p.y+top-.5)/1.4,2.))*exposed*.24*snowAmt;
    color=mix(color,vec3(.88,.94,1.),frostRim);

    // Multi-lane falling snowflakes landing in soft powder puffs & shedding clumps
    float lanes=clamp(floor(box.z/18.+.5),4.,8.);
    for(int j=0;j<8;j++){
      if(float(j)>=lanes)break;
      float seed=29.*float(i)+float(j)+3.;
      float period=2.35+.95*dropSeed(seed);
      float u=clock/period+fract(.61803*float(j)+.27*float(i)+.19*dropSeed(seed));
      float k=seed*47.+floor(u);
      float dt=fract(u)*period-.38;
      float x=((float(j)+.12+.76*dropSeed(k+5.))/lanes*2.-1.)*(span+.72*box.w);
      float y=rimHeight(x,span,box.w);
      vec2 hit=p-vec2(x,y);
      if(abs(hit.x)>28.)continue;
      float size=1.15+.65*dropSeed(k+8.);
      if(dt<0.){
        vec2 fpos=hit-vec2(-dt*34.+2.2*sin(clock*3.+float(j)),-dt*115.);
        float d=length(fpos)/size;
        float flake=exp(-d*d*.75)*(1.-smoothstep(-4.,-1.,dt*12.));
        color=mix(color,vec3(.96,.985,1.),snowAmt*min(.75,flake*.72));
        continue;
      }
      if(dt<.48){
        float t=dt/.48;
        float fade=(1.-smoothstep(.25,1.,t))*exposed;
        // Soft powder puff radiating on landing
        vec2 puff=vec2(hit.x/(1.+t*2.4),line-t*6.5*(1.-t*.65));
        float mist=exp(-dot(puff,puff)/(7.+18.*t))*fade*.46;
        color=mix(color,vec3(.95,.98,1.),snowAmt*mist);
        for(int n=0;n<3;n++){
          float fn=float(n),salt=dropSeed(k+3.1*fn);
          vec2 v=vec2((fn-1.0)*22.+10.*salt,(30.+24.*salt));
          vec2 loc=dt*(v-vec2(8.*dt,95.*dt));
          float sp=exp(-dot(hit-loc,hit-loc)/(1.6+salt))*fade*.65;
          color=mix(color,vec3(.96,.985,1.),snowAmt*sp);
        }
      }
      // Periodic loose snow clump slipping off outer curve
      float age=dt/(period-.38);
      float release=.55+.16*dropSeed(k+4.);
      if(age>=release){
        float s=(age-release)/max(.05,1.-release);
        float fall=s*s;
        float sx=x+(x>=0.?1.:-1.)*(4.*s)-5.*fall;
        float rim=rimHeight(sx,span,box.w);
        float sy=mix(rim,-rim,smoothstep(0.,.55,s))-28.*max(0.,s-.45)*max(0.,s-.45);
        vec2 q=p-vec2(sx,sy);
        float clump=exp(-dot(q,q)/(2.2*size))*(1.-smoothstep(.78,1.,s));
        color=mix(color,vec3(.94,.97,1.),snowAmt*clump*.72);
      }
    }
  }
}

void glassSand(vec2 px,inout vec3 color){
  if(seasonMix.z<.003)return;
  float sandAmt=seasonMix.z;
  for(int i=0;i<4;i++){
    vec4 box=glassRects[i];vec2 p=px-box.xy;
    if(box.w<1.||abs(p.x)>box.z+22.||p.y>box.w+58.||p.y<-box.w-44.)continue;
    float span=box.z-box.w;
    float top=rimHeight(p.x,span,box.w);
    float exposed=1.-smoothstep(box.z-4.,box.z,abs(p.x));
    float line=p.y-top;

    // Asymmetric wind-swept alkali sand ridge banked on top lip (thicker downwind left)
    float asym=clamp(.74-.34*(p.x/max(1.,box.z)),.32,1.08);
    float duneWave=2.9+.95*sin(.12*p.x+float(i)*1.9)+.55*cos(.27*p.x-clock*.4);
    float ridgeH=duneWave*asym*exposed;
    float ridgeMask=smoothstep(-2.1,-.4,line)*smoothstep(ridgeH+.8,ridgeH-.9,line)*step(abs(p.x),box.z-1.2);
    float hNorm=clamp((line+1.9)/max(1.,ridgeH+1.9),0.,1.);
    float grain=dropSeed(floor(p.x*1.5)*21.3+floor(p.y*1.5)*47.7+float(i)*11.);
    float sparkle=step(.88,dropSeed(floor(p.x*1.7)*31.7+floor(p.y*1.7)*13.9));
    vec3 sandDark=vec3(.30,.22,.14);
    vec3 sandMid=vec3(.78,.61,.41);
    vec3 sandCrest=vec3(.93,.80,.60);
    vec3 ridgeCol=mix(sandDark,mix(sandMid,sandCrest,smoothstep(.2,.85,hNorm)),.35+.65*hNorm);
    ridgeCol+=(grain-.5)*.14+vec3(.12,.10,.06)*sparkle;
    color=mix(color,ridgeCol,clamp(ridgeMask*(.78+.18*hNorm)*sandAmt,0.,1.));

    // Subtle warm silt line caught along lower rim lip
    float siltRim=exp(-pow(abs(p.y+top-.7)/1.3,2.))*exposed*(.20+.16*grain)*sandAmt;
    color=mix(color,sandMid,siltRim);

    // High-speed diagonal blowing grit streaks & cascading dune spill
    float lanes=clamp(floor(box.z/15.+.5),5.,9.);
    for(int j=0;j<9;j++){
      if(float(j)>=lanes)break;
      float seed=37.*float(i)+float(j)+5.;
      float period=1.18+.62*dropSeed(seed);
      float u=clock/period+fract(.61803*float(j)+.31*float(i)+.23*dropSeed(seed));
      float k=seed*61.+floor(u);
      float dt=fract(u)*period-.19;
      float x=((float(j)+.08+.84*dropSeed(k+5.))/lanes*2.-1.)*(span+.74*box.w);
      float y=rimHeight(x,span,box.w);
      vec2 hit=p-vec2(x,y);
      if(abs(hit.x)>36.)continue;
      float gcolMix=dropSeed(k+9.);
      vec3 gCol=mix(sandMid,sandCrest,gcolMix);
      if(dt<0.){
        // Fast incoming windblown grit streak hitting top edge
        vec2 q=hit-vec2(-dt*165.,-dt*62.);
        float streak=exp(-.55*q.y*q.y)*exp(-abs(q.x+.35*q.y)/5.5);
        color=mix(color,gCol,sandAmt*min(.75,streak*.68));
        continue;
      }
      if(dt<.32){
        float t=dt/.32;
        float fade=(1.-smoothstep(.20,1.,t))*exposed;
        // Dry dust puff + scattering sand grains
        vec2 puff=vec2(hit.x+t*14.,line*1.6-t*4.);
        float dust=exp(-dot(puff,puff)/(8.+20.*t))*fade*.32;
        color=mix(color,sandCrest,sandAmt*dust);
        for(int n=0;n<3;n++){
          float fn=float(n),salt=dropSeed(k+4.1*fn);
          vec2 v=vec2(-55.-35.*salt,28.+26.*salt);
          vec2 loc=dt*(v-vec2(0.,160.*dt));
          float sp=exp(-dot(hit-loc,hit-loc)/(1.2+.7*salt))*fade*.78;
          color=mix(color,gCol,sandAmt*sp);
        }
      }
      // Fine sand trickle spilling across curved shoulder & blowing off bottom rim
      float age=dt/(period-.19);
      float release=.44+.16*dropSeed(k+4.);
      if(age>=release){
        float s=(age-release)/max(.05,1.-release);
        float spill=s*s;
        float sx=x-14.*s-22.*spill;
        float rim=rimHeight(sx,span,box.w);
        float sy=mix(rim,-rim,smoothstep(0.,.42,s))-42.*spill;
        vec2 q=p-vec2(sx,sy);
        float speck=exp(-dot(q,q)/1.45)*(1.-smoothstep(.76,1.,s));
        color=mix(color,gCol,sandAmt*speck*.82);
      }
    }
  }
}
