import { clamp } from "three/src/math/MathUtils.js";

const key = [
  ["▥","Offices","#8dcaff"],["H","Hotel","#ffca80"],["♨","Restaurant","#ff947c"],
  ["★","Police","#8eafff"],["$","Bank","#76e6bb"],["◆","Department store","#e3a6ff"],
  ["✦","Shopping center","#ff9fc9"],["▤","Retail","#ffc75e"],["⌂","Apartments","#b4dbc4"],
  ["◈","Condominiums","#a6e2ef"],
  ["▧","Warehouse","#ffb882"],
];
export function atlas(sites, player, plan) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText="position:fixed;inset:0;width:100%;height:100%;z-index:10";
  canvas.hidden=true;
  canvas.style.display="none";
  document.body.append(canvas);
  const c=canvas.getContext("2d");
  let x=0,z=0,zoom=2.5;
  window.addEventListener("wheel",e=>{
    if(canvas.hidden) return;
    e.preventDefault();
    zoom=clamp(zoom*Math.exp(-Math.sign(e.deltaY)*0.18),1,plan.extent===2000?96:24);
  },{passive:false});
  return {
    get open(){return !canvas.hidden},
    toggle(){
      canvas.hidden=!canvas.hidden;
      canvas.style.display=canvas.hidden?"none":"block";
      x=player.x; z=player.z;
    },
    draw(dt,keys,button,axis,yaw){
      const w=innerWidth,h=innerHeight,r=Math.min(devicePixelRatio,2);
      if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){
        canvas.width=Math.round(w*r); canvas.height=Math.round(h*r);
      }
      c.setTransform(r,0,0,r,0,0);
      const sidebar=Math.min(235,w*0.31), width=w-sidebar;
      zoom=clamp(zoom*Math.exp(-axis(3)*dt*2),1,plan.extent===2000?96:24);
      const half=(plan.extent??500)*1.03;
      const scale=Math.min(width,h)*zoom/(2*half);
      const scroll=(v,input,dim)=>{
        const limit=Math.max(0,half-dim/(2*scale));
        return clamp(v+input*dt*430/scale,-limit,limit);
      };
      x=scroll(x,(keys.has("KeyD")||!!button(15))-(keys.has("KeyA")||!!button(14)),width);
      z=scroll(z,(keys.has("KeyS")||!!button(13))-(keys.has("KeyW")||!!button(12)),h);
      const X=v=>width/2+(v-x)*scale,Z=v=>h/2+(v-z)*scale;
      c.fillStyle="#08111b";c.fillRect(0,0,w,h);
      if(plan.draw) {
        c.save(); c.translate(X(0),Z(0)); c.scale(scale,scale);
        plan.draw(c,scale,true);
        c.restore();
      } else {
      c.fillStyle="#1c3040";c.fillRect(X(-500),Z(-500),1000*scale,1000*scale);
      c.fillStyle="#0e1c28";
      for(const b of plan.blocks)
        c.fillRect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w*scale,b.d*scale);
      c.textAlign="center"; c.textBaseline="middle";
      for(const tile of plan.tiles) if(tile.land){
        const park=tile.land==="park";
        c.fillStyle=park?"#285949":"#1d566d";
        c.fillRect(X(tile.x-31),Z(tile.z-31),62*scale,62*scale);
        c.fillStyle="#d8faef";c.font="bold 12px Arial";
        c.fillText(park?"PARK":"HARBOR",X(tile.x),Z(tile.z),58*scale);
      }
      }
      for(const s of sites){
        const cx=X(s.x),cy=Z(s.z);
        if(cx<-s.w*scale||cy<-s.d*scale||cx>width+s.w*scale||cy>h+s.d*scale)continue;
        const [symbol,,color]=key[s.type];
        c.fillStyle=color+"45";
        if(s.rings){
          c.beginPath();
          for(const ring of s.rings){
            ring.forEach(([x,z],i)=>i?c.lineTo(X(x),Z(z)):c.moveTo(X(x),Z(z)));
            c.closePath();
          }
          c.fill("evenodd");
          if(s.radius*scale<5) continue;
        }else for(const [l,t,u,b] of s.rects)c.fillRect(cx+l*scale,cy+t*scale,(u-l)*scale,(b-t)*scale);
        c.fillStyle=color;
        c.font="bold "+clamp(scale*18,6,26)+"px Arial";
        c.fillText(symbol,cx,cy);
        if(scale>2.5){
          c.font="bold 11px Arial";
          c.fillText(s.levels.length+" FL",cx,cy+19);
          c.fillText(s.name,cx,cy-22,(2*s.w-2)*scale);
        }
        c.fillStyle="#64ffce";
        for(const door of s.doors)c.fillRect(X(door.px)-2*scale,Z(door.pz)-1,4*scale,3);
      }
      if(plan.drawIndoor){
        c.save();c.translate(X(0),Z(0));c.scale(scale,scale);
        plan.drawIndoor(c,scale);c.restore();
      }
      c.save();c.translate(X(player.x),Z(player.z));c.rotate(-yaw);
      c.fillStyle="#fff";c.strokeStyle="#0389b7";c.lineWidth=3;
      c.beginPath();c.moveTo(0,-12);c.lineTo(9,9);c.lineTo(0,5);c.lineTo(-9,9);c.closePath();c.fill();c.stroke();c.restore();
      c.fillStyle="#101d2b";c.fillRect(width,0,sidebar,h);
      c.textAlign="left";
      const step=Math.min(38,h/20),size=Math.min(14,sidebar/14,step*0.48);
      function line(str,row,left=14,color="#dceaf6",font=size){
        c.fillStyle=color;c.font="bold "+font+"px Arial";c.fillText(str,width+left,row*step,sidebar-left-6);
      }
      line(plan.tileAt(player).label+"  /  N ↑",1,14,"#80dcff",size*1.15);
      [...key,["▲","You","#fff"],["━","Entrance","#64ffce"]].forEach(([sym,label,color],i)=>{
        line(sym,i+2.4,12,color,size*1.35);line(label,i+2.4,37);
      });
      line(plan.draw?plan.label+" · "+plan.extent/500+" km square":"Seed · "+plan.seed,15.8,14,"#89e8da");
      line("WASD / D-pad   Pan",17);
      line("Wheel / R stick   Zoom",18);
      line("Tab / Back   Close",19,14,"#80dcff");
    }
  };
}
