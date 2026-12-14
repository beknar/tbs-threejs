import * as T from "three";

export function skybox(scene,sun){
  const uniforms={seconds:{value:0},lightDir:{value:sun.position.clone().normalize()}};
  const material=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform float seconds;
      uniform vec3 lightDir;
      float hash2(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise2d(vec2 p){
        vec2 a=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash2(a),hash2(a+vec2(1,0)),f.x),
          mix(hash2(a+vec2(0,1)),hash2(a+1.),f.x),f.y);
      }
      float clouds(vec2 p){
        float n=0.,w=.55;
        for(int i=0;i<5;i++){
          n+=w*noise2d(p);
          p=mat2(1.65,1.28,-1.28,1.65)*p+3.21;
          w*=.49;
        }
        return n;
      }
      void main(){
        vec3 d=normalize(direction);
        float h=max(d.y,0.),a=max(dot(d,lightDir),0.);
        vec3 color=mix(vec3(.68,.79,.94),vec3(.043,.21,.54),pow(h,.54));
        color+=vec3(1.,.79,.48)*(.32*pow(a,16.)+1.7*pow(a,470.)+5.*smoothstep(.99987,.99996,a));
        vec2 p=2.8*d.xz/(h+.045)+seconds*vec2(.016,.004);
        float n=clouds(p);
        float cover=smoothstep(.49,.72,n)*smoothstep(.012,.21,h);
        vec3 vapor=mix(vec3(.51,.61,.76),vec3(1.15,1.1,1.),smoothstep(-.1,.12,n-clouds(p+lightDir.xz*.23)));
        color=mix(color,vapor+pow(a,18.)*.4,cover);
        float ridge=.006+.027*noise2d(d.xz*18.)+.009*noise2d(d.xz*85.);
        color=mix(vec3(.42,.53,.67),color,smoothstep(ridge-.002,ridge+.002,d.y));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),material);
  sky.frustumCulled=false;sky.renderOrder=999;
  scene.add(sky);
  return dt=>{uniforms.seconds.value+=dt};
}
