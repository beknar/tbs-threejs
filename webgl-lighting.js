import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Plain HTTP LAN clients cannot request WebGPU. Use depth reprojection and
// a lower sample count here to avoid a second full geometry pass.
export function pipeline(renderer,scene,camera) {
  if(!renderer.extensions.has("EXT_color_buffer_float")) {
    return (dt,aimed,drawSights)=>{renderer.render(scene,camera);drawSights()};
  }
  const target=opts=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,...opts});
  const beauty=target({depthBuffer:true,depthTexture:new T.DepthTexture(1,1),
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  let history=target(), next=target(), exposure=target(), meter=target();
  const size=new T.Vector2(), vp=new T.Matrix4(), previous=new T.Matrix4();
  const uniform=value=>({value});
  const u={
    color:uniform(beauty.texture),depth:uniform(beauty.depthTexture),
    previous:uniform(previous),inv:uniform(camera.projectionMatrixInverse),
    projection:uniform(camera.projectionMatrix),world:uniform(camera.matrixWorld),
    old:uniform(null),ev:uniform(null),dt:uniform(0),valid:uniform(false),
    lit:uniform(null),pixel:uniform(new T.Vector2())
  };
  const quad=body=>new FullScreenQuad(new T.ShaderMaterial({
    uniforms:u,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;
    void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;
    uniform sampler2D color,depth,old,ev,lit;
    uniform mat4 previous,inv,projection,world;
    uniform vec2 pixel;
    uniform float dt;
    uniform bool valid;
    float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    `+body
  }));
  const adapt=quad(`
    void main(){
      float sum=0.;
      for(int y=0;y<4;y++)for(int x=0;x<4;x++){
        vec3 c=textureLod(color,(vec2(x,y)+.5)/4.,5.).rgb;
        sum+=log2(clamp(luma(c),.015,3.));
      }
      float goal=clamp(.32/exp2(sum/16.),.72,2.2);
      float last=valid?texture2D(ev,v).r:1.;
      gl_FragColor=vec4(mix(last,goal,1.-exp(-dt*(goal<last?3.8:1.45))));
    }`);
  const resolve=quad(`
    vec3 point(vec2 q){
      vec4 p=inv*vec4(q*2.-1.,texture2D(depth,q).r*2.-1.,1.);
      return p.xyz/p.w;
    }
    void main(){
      vec3 p=point(v);
      vec3 n=normalize(cross(dFdx(p),dFdy(p)));
      vec3 rgb=texture2D(color,v).rgb;
      vec3 lo=rgb,hi=rgb,bounce=vec3(0.);
      float ao=0.;
      vec2 dir=vec2(.71,.71);
      if(p.z> -150.){
        for(int i=0;i<8;i++){
          dir=mat2(.7071,.7071,-.7071,.7071)*dir;
          vec3 c=texture2D(color,v+dir*pixel).rgb;
          lo=min(lo,c);hi=max(hi,c);
          vec2 q=v+dir*pixel*clamp((.12+float(i)*.07)/(-p.z*pixel.y),2.,36.);
          vec3 d=point(q)-p;
          float w=max(0.,dot(n,d)/max(length(d),.01)-.07)*(1.-smoothstep(.35,2.,length(d)));
          ao+=w;
          bounce+=w*min(textureLod(color,q,2.).rgb,vec3(2.));
        }
        rgb*=1.-ao*.092+bounce*.052;
        // Restrict reflections to grazing pavement and cool glass.
        vec3 ray=reflect(normalize(p),n);
        float gloss=smoothstep(.03,.19,rgb.b-rgb.r)+.26*abs((mat3(world)*n).y);
        if(gloss>.09 && ray.z<-.05){
          for(int i=1;i<=12;i++){
            vec3 at=p+ray*(.08*float(i*i)+.15);
            vec4 clip=projection*vec4(at,1.);
            vec2 q=clip.xy/clip.w*.5+.5;
            float edge=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
            if(edge<0.)break;
            float hit=point(q).z-at.z;
            if(hit>0. && hit<.17+.07*float(i)){
              rgb+=textureLod(color,q,1.).rgb*.18*gloss*smoothstep(0.,.08,edge);
              break;
            }
          }
        }
        vec4 prev=previous*world*vec4(p,1.);
        vec2 q=prev.xy/max(prev.w,.001)*.5+.5;
        vec4 past=texture2D(old,q);
        if(valid && all(lessThan(abs(q-.5),vec2(.5))) && abs(past.a-prev.w)<.02*prev.w+.02){
          rgb=mix(rgb,clamp(past.rgb,min(lo,rgb)-.01,max(hi,rgb)+.01),.78);
        }
      }
      gl_FragColor=vec4(rgb,-p.z);
    }`);
  const finish=quad(`
    void main(){
      vec3 rgb=texture2D(lit,v).rgb;
      vec3 glow=textureLod(color,v,3.).rgb+textureLod(color,v,5.).rgb;
      rgb=(rgb+.07*max(glow-2.2,0.))*texture2D(ev,vec2(.5)).r;
      rgb=mix(vec3(luma(rgb)),rgb,1.06);
      rgb*=mix(vec3(.94,.99,1.06),vec3(1.04,1.01,.96),smoothstep(.06,.65,luma(rgb)));
      gl_FragColor=vec4(max(rgb,0.),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
  let frame=0;
  const jitter=[[-.375,-.125],[.125,-.375],[.375,.125],[-.125,.375]];
  return (dt,aimed,drawSights)=>{
    renderer.getDrawingBufferSize(size);
    if(beauty.width!==size.x || beauty.height!==size.y){
      for(const t of [beauty,history,next])t.setSize(size.x,size.y);
      u.pixel.value.set(1/size.x,1/size.y);
      u.valid.value=false;
    }
    const [x,y]=jitter[frame++%4];
    camera.setViewOffset(size.x,size.y,x,y,size.x,size.y);
    renderer.setRenderTarget(beauty);
    renderer.render(scene,camera);
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    u.dt.value=dt;u.ev.value=exposure.texture;u.old.value=history.texture;
    renderer.setRenderTarget(meter);adapt.render(renderer);
    renderer.setRenderTarget(next);resolve.render(renderer);
    camera.clearViewOffset();
    previous.copy(vp);u.valid.value=true;
    u.lit.value=next.texture;u.ev.value=meter.texture;
    renderer.setRenderTarget(null);finish.render(renderer);
    [history,next]=[next,history];[exposure,meter]=[meter,exposure];
    drawSights();
  };
}
