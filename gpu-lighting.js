import { WebGPURenderer, RenderPipeline, RenderTarget, Vector2, Color, HalfFloatType, ACESFilmicToneMapping } from "three/webgpu";
import {
  Fn, Loop, float, vec2, vec3, vec4, ivec2, mix, max, dot, smoothstep,
  context, positionWorld, positionView, normalWorld,
  pass, mrt, output, normalView, velocity, roughness, uniform, luminance,
  attributeArray, storage, texture, textureLoad, textureSize, positionWorldDirection, mx_noise_float,
} from "three/tsl";
import { ssgi } from "three/addons/tsl/display/SSGINode.js";
import { ssr } from "three/addons/tsl/display/SSRNode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { traa } from "three/addons/tsl/display/TRAANode.js";

export async function createGPU() {
  const renderer = new WebGPURenderer({ antialias:false });
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) {
    renderer.dispose();
    throw Error("Native WebGPU adapter unavailable");
  }
  renderer.toneMapping = ACESFilmicToneMapping;
  return renderer;
}

// WebGPU ignores the GLSL callbacks used by the WebGL materials.
export function adaptMaterials(scene,sights) {
  scene.traverse(obj=>{
    const m=obj.material;
    if(!m?.userData?.cladding)return;
    const side=normalWorld.x.abs().greaterThan(.5);
    const uv=vec2(side.select(positionWorld.z,positionWorld.x),positionWorld.y).div(m.userData.meters);
    m.contextNode=context({getUV:()=>uv});
  });
  sights.rifle.traverse(obj=>{
    if(obj.isMesh)obj.material.maskNode=positionView.xy.length().greaterThanEqual(positionView.z.negate().mul(.064));
  });
}

// Evaluate the sky in linear HDR, before bloom, metering and the display transform.
export function sky(scene,sun) {
  const seconds=uniform(0), light=uniform(sun.position.clone().normalize());
  const d=positionWorldDirection.normalize(), h=d.y.max(0), a=dot(d,light).max(0);
  const p=d.xz.mul(2.8).div(h.add(.045)).add(vec2(.016,.004).mul(seconds));
  const noise=mx_noise_float(p).mul(.65).add(mx_noise_float(p.mul(2.1)).mul(.28))
    .add(mx_noise_float(p.mul(4.3)).mul(.13));
  const clouds=smoothstep(.03,.42,noise).mul(smoothstep(.015,.2,h));
  const base=mix(vec3(.72,.83,1),vec3(.025,.15,.5),h.pow(.4));
  const glow=vec3(1,.83,.59).mul(a.pow(18).mul(.32).add(a.pow(500).mul(2)).add(a.pow(4500).mul(14)));
  scene.backgroundNode=mix(base.add(glow),vec3(1.32,1.38,1.42),clouds.mul(.82));
  return dt=>{seconds.value+=dt};
}

function meter(color) {
  // One work item meters a small grid of the HDR scene. Use its result on
  // the next frame without a CPU readback or a second scene render.
  const buffer=attributeArray(new Float32Array([1]),"float");
  const exposure=storage(buffer.value,"float",1).toReadOnly().element(0);
  const dt=uniform(.016);
  const compute=Fn(()=>{
    const sum=float(0).toVar();
    const size=vec2(textureSize(texture(color)));
    Loop(64,({i})=>{
      const uv=vec2(i.mod(8),i.div(8)).add(.5).div(8);
      const rgb=textureLoad(color,ivec2(size.mul(uv))).rgb;
      sum.addAssign(luminance(rgb).clamp(.015,3).log2());
    });
    const target=float(.32).div(sum.div(64).exp2()).clamp(.72,2.2);
    const old=buffer.element(0);
    const speed=target.lessThan(old).select(3.8,1.45);
    old.assign(mix(old,target,dt.mul(speed).negate().exp().oneMinus()));
  })().compute(1,[1]);
  return {exposure,compute,dt};
}

export function pipeline(renderer,scene,camera) {
  const beauty=pass(scene,camera);
  beauty.setMRT(mrt({output,normal:vec4(normalView,roughness),velocity}));
  const color=beauty.getTextureNode("output"), depth=beauty.getTextureNode("depth");
  const normal=beauty.getTextureNode("normal"), motion=beauty.getTextureNode("velocity");
  const indirect=ssgi(color,depth,normal,camera);
  indirect.resolutionScale=.5;
  indirect.stepCount.value=8;
  indirect.radius.value=4;
  indirect.giIntensity.value=3;
  const reflection=ssr(color,depth,normal,{
    camera,roughnessNode:normal.a,metalnessNode:float(0),reflectNonMetals:true
  });
  reflection.resolutionScale=.5;
  reflection.maxDistance.value=32;
  reflection.thickness.value=.25;
  reflection.quality.value=.28;
  const ambient=indirect.getAONode().r;
  const bounced=indirect.getGINode().rgb;
  const lit=color.rgb.mul(mix(1,ambient,.68)).add(bounced.mul(color.rgb.min(1)));
  const shiny=smoothstep(.16,.85,normal.a).oneMinus().mul(.32);
  const hdr=vec4(lit.add(reflection.rgb.mul(shiny)),1);
  const stable=traa(hdr,depth,motion,camera);
  const glow=bloom(stable,.14,.36,1.12);
  const {exposure,compute,dt}=meter(beauty.getTexture("output"));
  const exposed=stable.rgb.add(glow.rgb).mul(exposure);
  const grade=mix(vec3(luminance(exposed)),exposed,1.06)
    .mul(mix(vec3(.94,.99,1.06),vec3(1.04,1.01,.96),smoothstep(.06,.65,luminance(exposed))));
  // Draw the foreground into its own linear target. Compositing after TRAA
  // keeps the overlay sharp and avoids a second output transform clearing the city.
  const overlay=new RenderTarget(1,1,{type:HalfFloatType});
  const foreground=texture(overlay.texture), visible=uniform(0);
  const combined=grade.mul(foreground.a.mul(visible).oneMinus()).add(foreground.rgb.mul(visible));
  const pipeline=new RenderPipeline(renderer,vec4(max(combined,vec3(0)),1));
  const size=new Vector2(), clear=new Color();
  return (delta,aimed,drawSights)=>{
    visible.value=aimed?1:0;
    if(aimed){
      renderer.getDrawingBufferSize(size);
      overlay.setSize(size.x,size.y);
      const alpha=renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.setRenderTarget(overlay);
      renderer.setClearColor(0,0);
      renderer.clear();
      renderer.setClearColor(clear,alpha);
    }
    drawSights();
    if(aimed)renderer.setRenderTarget(null);
    dt.value=delta;
    pipeline.render();
    renderer.compute(compute);
  };
}
