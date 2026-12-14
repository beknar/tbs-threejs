import * as T from "three";
import spells from "./spells.json";
import { abilitySound } from "./audio.js";
import { opponent } from "./kit.js";

// Source classes.md: name, family, mana, cooldown, damage, duration, radius.
const magic=[...spells,["Mana Swarm","Swarm",20,15,8.5],
  ["Mana Recharge Shield","Recharge",0,15,0,5],["Ablation Shield","Reflect",0,15,0,5],
  ["Misty Step","Teleport",0,15]];
const medical=[
  ["First Aid","Heal",24,5,42],
  ["Regeneration","Regen",35,12,8,8],
  ["Sedative","Sedate",18,4,0,6],
];
const strikes=[
  ["Straight Punch",7,23,1.2],["Side Kick",17,45,1.2],["Smashing Strike",27,63,1.6],
  ["Roundhouse Kick",37,80,1.6],["Chain Punch",47,96,2],["Rear Kick",57,111,2],
  ["Piercing Palm",67,125,2.5],["Axe Kick",68,127,2.5],["Meteor Fist",78,140,3],
  ["Spinning Kick",88,154,3],["Crashing Wave",47,192,2,4],["Thunder Step",68,279,2.5,7],
  ["Dragon Palm",67,313,2.5,6],["Comet Fist",78,364,3,8],["Heaven's Gale",88,447,3,9],
];
const martial=strikes.map(([name,cost,power,r,base],i)=>[name,"Chi",cost,0.7,power,0,r,
  "Chi_"+strikes[base??i][0].replaceAll(" ","")]);
martial.push(["Fists and Feet","Chi",0,0.44,44,0,0,"Box_01"],
  ["Wall Run","Leap",0,8],["Flash Steps","Flash",0,8],
  ["Parry","Parry",0,15,0,5],["Iron Skin","Skin",0,20,0,8],
  ["Dash","Dash",0,0.8,44],["Dodge","Roll",0,0.9],["Water Walk","Water",0,10,0,8]);

const sphere=new T.IcosahedronGeometry(1,2),ring=new T.TorusGeometry(1,0.022,6,64);
const up=new T.Vector3(0,1,0);
const center=e=>e.position.clone().addScaledVector(up,e.type==="drone"?0:1);
export function powers(scene,world,player,camera,enemies,battle,damage,heal){
  const p=player.position, tasks=[], cooldown=new Map(), buffs=new Map();
  let list=[],chosen=0,mana=0,max=0,clock=0,lock=0,clip,clipEnd=0,notice="",until=0;
  const ready=kind=>(buffs.get(kind)?.end??0)>clock;
  const text=document.getElementById("powers");
  function add(seconds,update,dispose=()=>{}){
    tasks.push({age:0,seconds,update,dispose});
  }
  function visual(geo,color,duration,draw,alpha=0.85){
    const material=new T.MeshBasicMaterial({color,transparent:true,opacity:alpha,
      blending:T.AdditiveBlending,depthWrite:false});
    const mesh=new T.Mesh(geo,material);
    scene.add(mesh);
    draw(mesh,0);
    add(duration,t=>{material.opacity=alpha*(1-t*t);draw(mesh,t)},()=>{
      scene.remove(mesh);material.dispose();
    });
  }
  function burst(pos,color,r=1){
    visual(ring,color,0.48,(m,t)=>{
      m.position.copy(pos);m.rotation.x=Math.PI/2;m.scale.setScalar(r*(0.08+t));
    });
    for(let i=0;i<12;i++){
      const dir=new T.Vector3(Math.cos(i*2.4),Math.random()*1.6-0.4,Math.sin(i*2.4));
      visual(sphere,color,0.42,(m,t)=>{
        m.position.copy(pos).addScaledVector(dir,t*Math.min(2,r));
        m.position.y-=t*t*0.55;m.scale.setScalar(0.072*(1-t));
      });
    }
  }
  function bolt(from,to,color,impact){
    const end=to(),duration=Math.max(0.08,from.distanceTo(end)/30);
    visual(sphere,color,duration,(m,t)=>{
      end.copy(to());m.position.lerpVectors(from,end,t);
      m.scale.setScalar(0.17);
    });
    for(let j=1;j<=5;j++)visual(sphere,color,duration,(m,t)=>{
      m.position.lerpVectors(from,end,Math.max(0,t-j*0.016/duration));
      m.scale.setScalar(0.15-j*0.022);
    },0.55);
    add(duration,t=>{if(t===1)impact(end.clone())});
  }
  function clearLine(from,to){return !world.clip(from,to.clone())}
  function hit(e,amount){
    if(!e || !enemies.includes(e))return;
    damage(e,center(e),amount*(e.frail>clock?1.35:1)/12);
  }
  function area(origin,r,power,color,extra){
    burst(origin,color,r);
    for(const e of [...enemies])if(center(e).distanceTo(origin)<=r && clearLine(origin,center(e))){
      extra?.(e);
      if(power)hit(e,power);
    }
  }
  function repeat(count,interval,fn){
    let next=0;
    add(count*interval,(_,age)=>{
      while(next<count && age>=next*interval)fn(next++);
    });
  }
  function summon(point,duration,color,kind){
    const minion=opponent(kind);
    minion.position.copy(point);
    scene.add(minion);
    let next=clock;
    add(duration,(_,age,dt)=>{
      const e=enemies.reduce((best,e)=>!best || e.position.distanceTo(minion.position)<best.position.distanceTo(minion.position)?e:best,null);
      const dest=e?.position??p,dist=dest.distanceTo(minion.position);
      minion.rotation.y=Math.atan2(dest.x-minion.position.x,dest.z-minion.position.z);
      minion.animate(dist>2?"run":"idle",dt);
      if(dist>2){
        const step=minion.position.clone().lerp(dest,Math.min(1,dt*5/dist));
        step.y=world.sites.floor(step);
        if(!world.blocked(step))minion.position.copy(step);
      }
      if(e && dist<6 && clock>=next && clearLine(center(minion),center(e))){
        next=clock+1.1;
        bolt(center(minion),()=>center(e),color,()=>hit(e,22));
      }
    },()=>scene.remove(minion));
  }
  function moveActor(pos,dir,distance){
    for(let left=distance;left>0;left-=0.18){
      const next=pos.clone().addScaledVector(dir,Math.min(0.18,left));
      if(world.blocked(next))break;
      const height=world.sites.floor(next);
      if(Math.abs(height-pos.y)>0.4)break;
      next.y=height;
      pos.copy(next);
    }
  }
  function cast(shortcut){
    if(!list.length || lock>clock || world.sites.riding)return;
    const [name,kind,cost,cd,power=0,seconds=0,radius=0,anim]=shortcut?list.find(a=>a[1]===shortcut)??list[chosen]:list[chosen];
    if(mana<cost || cooldown.get(name)>clock){
      notice=mana<cost?"Recovering mana":"Cooling down";until=clock+0.8;return;
    }
    const mage=list===magic,eye=center(player),forward=camera.getWorldDirection(new T.Vector3());
    const boosted=mage && chosen<2;
    const flat=forward.clone().setY(0).normalize();
    const range=kind==="Chi"?(cost?4:1.6):kind==="Swarm"?20:kind==="Dash"?9:25;
    const candidates=enemies.filter(e=>center(e).distanceTo(eye)<=range && clearLine(eye,center(e)));
    const direction=e=>center(e).sub(eye).normalize().dot(forward);
    const target=candidates.filter(e=>kind==="Chi" || direction(e)>0.5)
      .sort((a,b)=>kind==="Chi"?a.position.distanceTo(p)-b.position.distanceTo(p):direction(b)-direction(a))[0];
    const point=target?center(target):eye.clone().addScaledVector(forward,Math.min(range,14));
    world.clip(eye,point);
    const corpses=battle.bodies.filter(b=>b.e.visible && b.e.position.distanceTo(p)<22);
    if(["Corpse","Raise"].includes(kind)&&!corpses.length){notice="No nearby corpses";until=clock+1;return}
    if(kind==="Sedate" && (!target || ["drone","construct"].includes(target.type))){
      notice=target?"Mechanical target immune":"Aim at a biological target";until=clock+1.5;return;
    }
    const color=list===medical?(kind==="Sedate"?0xbc85ff:0x54ffbd):/Fire|Meteor|Smash/.test(name)?(name==="Dark Fire"?0x9f39ff:0xff6533):
      /Frost|Blizzard|Lightning|Kick/.test(name)?0x63dfff:
      /Blood|Drain/.test(name)?0xff2255:/Plague|Curse/.test(name)?0xa1ff53:mage?0xad88ff:0xffd473;
    mana-=cost;cooldown.set(name,clock+cd);
    lock=clock+(mage?0.42:0.55);
    clip=anim??({Roll:"RollF",Dash:"Dash",Flash:"Dash",Leap:"Dash"})[kind];
    clipEnd=lock;
    abilitySound(mage||list===medical);if(list!==medical)world.crowd.alarm(p);
    const hand=eye.clone().addScaledVector(flat,0.54);
    burst(hand,color,0.34);
    if(list===medical){
      const pulse=actor=>{
        visual(ring,color,.65,(m,t)=>{
          m.position.copy(actor.position);m.position.y+=.18+1.6*t;
          m.rotation.x=Math.PI/2;m.scale.setScalar(.42+.17*Math.sin(t*Math.PI));
        });
      };
      if(kind==="Heal"){heal(power);pulse(player)}
      if(kind==="Regen"){
        buffs.set(kind,{end:clock+seconds});
        add(seconds,(_t,_age,step)=>heal(power*step));
        repeat(seconds,1,()=>pulse(player));
      }
      if(kind==="Sedate"){
        bolt(hand,()=>center(target),color,()=>{
          if(!enemies.includes(target))return;
          target.sedated=clock+seconds;
          target.charge=0;
          repeat(seconds,1,()=>{if(enemies.includes(target))pulse(target)});
        });
      }
      return;
    }
    if(kind==="Water")world.sites.waterWalk=seconds;
    if(kind==="Chi"||mage){
      for(const side of [-1,1])visual(ring,color,0.42,(mesh,t)=>{
        mesh.position.copy(center(player)).addScaledVector(flat,0.58+t*0.45);
        mesh.quaternion.copy(camera.quaternion);
        mesh.rotateY(side*t*1.5);
        mesh.scale.setScalar(0.14+0.34*t);
      });
    }
    if(kind==="Chi"){
      add(0.2,t=>{
        if(t!==1)return;
        const at=target?center(target):point;
        hit(target,power);
        area(at,Math.max(0.4,radius),0,color,e=>{if(e!==target)hit(e,power/2)});
      });
    } else if(["Dash","Roll","Flash","Leap","Teleport"].includes(kind)){
      const dir=flat.clone();
      if(kind==="Teleport"){
        let best=-1;
        for(let i=0;i<16;i++){
          const v=flat.clone().applyAxisAngle(up,i*Math.PI/8),q=p.clone();
          moveActor(q,v,10);
          const score=Math.min(35,...enemies.map(e=>e.position.distanceTo(q)))+q.distanceTo(p)*0.2;
          if(score>best){best=score;dir.copy(v)}
        }
      }
      if(kind==="Dash"&&target)dir.copy(target.position).sub(p).setY(0).normalize();
      const meters=kind==="Roll"?4.2:kind==="Dash"?Math.min(5,target?Math.max(0,target.position.distanceTo(p)-1):5):10;
      const duration=kind==="Teleport"?0.05:0.38;
      if(kind==="Roll")buffs.set("Dodge",{end:clock+0.45});
      add(duration,(t,age,dt)=>{
        moveActor(p,dir,meters*dt/duration);
        if(t===1){burst(center(player),color);if(kind==="Dash")area(center(player),2,44,color)}
      });
    } else if(kind==="Bolt" || kind==="Swarm"){
      const count=kind==="Swarm"?1+Math.floor(mana/20):1;
      if(kind==="Swarm")mana%=20;
      repeat(count,0.07,()=>bolt(hand,()=>target?center(target):point,color,at=>{
        if(!clearLine(eye,at))return;
        burst(at,color);
        hit(target,power*(boosted?1.2:1));
        if(name==="Dark Fire" && target)repeat(4,1,()=>{
          if(enemies.includes(target)){hit(target,power*0.15);heal(power*0.045);burst(center(target),color,0.4)}
        });
        if(name==="Frost Shard" && target)target.slow=clock+2;
        if(name==="Chain Lightning"){
          let prev=at;
          for(const e of candidates.filter(e=>e!==target).slice(0,4)){
            if(prev.distanceTo(center(e))>7 || !clearLine(prev,center(e)))continue;
            bolt(prev,()=>center(e),color,()=>hit(e,power));prev=center(e);
          }
        } else if(name==="Bone Spear"){
          const line=new T.Line3(eye,point);
          for(const e of candidates)if(e!==target && line.closestPointToPoint(center(e),true,new T.Vector3()).distanceTo(center(e))<0.9)hit(e,power);
        } else if(radius || name==="Fire Bolt") area(at,radius||1.7,0,color,e=>{if(e!==target)hit(e,power/2)});
      }));
    } else if(kind==="Apocalypse"){
      for(const e of candidates)if(direction(e)>0.65){burst(center(e),color,3);hit(e,power)}
    } else if(kind==="Drain"){
      repeat(6,0.5,()=>{if(target && enemies.includes(target) && clearLine(center(player),center(target)))
        bolt(center(target),()=>center(player),color,()=>{hit(target,power/2);heal(power*0.3)})});
    } else if(kind==="Lash"||kind==="Nova"||kind==="Curse"){
      if(kind==="Nova")heal(-18);
      area(kind==="Nova"?eye:point,radius,power,color,e=>{
        if(kind==="Curse")e.frail=clock+seconds;
        if(kind==="Lash")moveActor(e.position,flat,1.8);
      });
    } else if(kind==="Raise"||kind==="Corpse"||kind==="Knight"){
      if(kind==="Knight")summon(p,Infinity,color,"construct");
      else for(const body of corpses.slice(0,kind==="Raise"?3:4)){
        body.e.visible=false;
        if(kind==="Raise")summon(body.e.position,seconds,color,"thug");
        else area(center(body.e),radius,power,color);
      }
    } else if(["Rift","Cloud","Meteors","Pillar"].includes(kind)){
      const n=kind==="Meteors"?12:seconds*2;
      repeat(n,seconds/n,i=>{
        if(kind==="Meteors"){
          const dest=point.clone().add(new T.Vector3(Math.cos(i*2.4)*i/3,0,Math.sin(i*2.4)*i/3));
          bolt(dest.clone().addScaledVector(up,12),()=>dest,color,at=>area(at,3,power,color));
        }else{
          if(kind==="Pillar")visual(sphere,color,0.65,(m,t)=>{m.position.copy(point);m.scale.set(1-t,5,1-t)});
          area(point,radius,kind==="Pillar"&&i?power/20:power/2,color,e=>{
            if(kind==="Rift")moveActor(e.position,point.clone().sub(center(e)).setY(0).normalize(),0.8);
            if(name==="Blizzard")e.slow=clock+1;
          });
        }
      });
    } else {
      const zone=kind==="Rune"||kind==="Sanctum";
      buffs.set(kind,{end:clock+seconds,origin:p.clone(),layers:name==="Bone Armor"?5:name==="Spectral Bulwark"?Infinity:3});
      const here=p.clone();
      visual(zone?ring:sphere,color,seconds,m=>{
        m.position.copy(zone?here:center(player));m.rotation.x=Math.PI/2;
        m.scale.setScalar(zone?radius:1.18);
      },zone?0.8:0.12);
    }
  }
  return {
    reset(id){
      tasks.forEach(t=>t.dispose());tasks.length=0;cooldown.clear();buffs.clear();
      list=[[],magic,martial,medical][id];clock=chosen=lock=until=clipEnd=0;
      mana=max=id===1?300:100;
    },
    cycle(d){if(list.length)chosen=(chosen+d+list.length)%list.length},
    cast,
    get clip(){return clock<clipEnd?clip:null},
    get active(){return clock<clipEnd},
    speed(e){return e.sedated>clock ? .18 : e.slow>clock ? .55 : 1},
    incoming(amount,e,hp){
      if(e?.frail>clock)amount*=0.65;
      if(ready("Dodge")||ready("Dispel")||ready("Veil")&&Math.random()<0.75)return 0;
      if(ready("Parry")&&e&&center(e).sub(center(player)).dot(camera.getWorldDirection(new T.Vector3()))>0){e.stun=1.5;return 0}
      if(ready("Recharge")){mana=Math.min(max,mana+amount);return 0}
      if(ready("Reflect")||ready("Mirror")){buffs.delete("Reflect");add(0.02,t=>{if(t===1)hit(e,amount)});return 0}
      if(ready("Ward") && buffs.get("Ward").layers-->0)return 0;
      if(ready("Sanctum")&&buffs.get("Sanctum").origin.distanceTo(p)<4)return 0;
      if(ready("Rune")&&buffs.get("Rune").origin.distanceTo(p)<4)amount*=0.5;
      if(ready("Skin"))amount*=list===magic?0.6:0.9;
      if(ready("Pact") && amount>=hp){buffs.delete("Pact");return hp-48}
      return amount;
    },
    update(dt){
      clock+=dt;mana=Math.min(max,mana+dt*max*(list===magic?0.025:0.02));
      for(let i=tasks.length-1;i>=0;i--){
        const task=tasks[i],step=Math.min(dt,task.seconds-task.age);
        task.age+=step;
        task.update(task.age/task.seconds,task.age,step);
        if(task.age>=task.seconds){task.dispose();tasks.splice(i,1)}
      }
      text.hidden=!list.length;
      if(!list.length)return;
      const [name,,cost]=list[chosen],wait=(cooldown.get(name)??0)-clock;
      text.textContent=(until>clock?notice:name+" · "+cost+" MP")+
        (wait>0?" · "+wait.toFixed(1)+"s":"")+"　"+Math.floor(mana)+"/"+max+
        " MP　·　Z/X or ◀ ▶　·　G / ↓ use"+
        (ready("Regen")?" · REGEN "+Math.ceil(buffs.get("Regen").end-clock)+"s":"");
    }
  };
}
