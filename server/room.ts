import {WebSocketServer,WebSocket} from 'ws';
import type {Server} from 'node:http';
import {Vector3 as V, Quaternion, Euler, Ray, Box3, Sphere} from 'three';
import {buildAllFloorDefinitions} from '../src/game/floors/floorDefinitions';
import {PlayerController,type PlayerEvents} from '../src/game/PlayerController';
import type {Collider,InputState} from '../src/types/game';
import {
  items,
  shopItems,
  nearStall,
  arena,
  atGate,
  inElectricSkyZone,
  atElectricPrize,
  atElectricReturn,
  ELECTRIC_DOOR_Y,
  courtX,
  courtHalf,
  type Item,
  type ShopItem,
  type Avatar,
  type Frame,
  type XYZ,
} from '../src/social/protocol';
import {Economy} from './economy';

const specs=buildAllFloorDefinitions().flatMap(f=>f.obstacles.map(o=>({...o,floorIndex:f.floorIndex})));
const step=1/120;
function world(){
  const shapes:Collider[]=specs.map(s=>{
    const position=new V(...s.position),quaternion=new Quaternion().setFromEuler(new Euler(...(s.rotation??[0,0,0] as const),'YXZ'));
    return {...s,kind:s.kind??'solid',position,quaternion,prevPosition:position.clone(),prevQuaternion:quaternion.clone(),
      spawnPoint:s.spawnPoint?new V(...s.spawnPoint):undefined,active:true,isMoving:!!s.motion&&s.motion.type!=='blink',
      halfHeight:s.height?s.height/2:undefined,halfExtents:s.size?new V(...s.size).multiplyScalar(.5):undefined,
      ladderTopY:s.kind==='ladder'?position.y+s.size![1]/2:undefined};
  });
  const moving=shapes.flatMap((c,i)=>specs[i].motion?[{c,m:specs[i].motion!,pos:c.position.clone(),q:c.quaternion.clone()}]:[]);
  function advance(t:number){
    for(const {c,m,pos,q} of moving){
      c.prevPosition.copy(c.position);c.prevQuaternion.copy(c.quaternion);
      if(m.type==='linear') c.position.fromArray(m.axis).multiplyScalar(Math.sin(t*m.speed+(m.phase??0))*m.amplitude).add(pos);
      else if(m.type==='rotate'){
        const axis=new V();axis[m.axis]=1;const pivot=new V(...m.pivot);
        c.quaternion.setFromAxisAngle(axis,t*m.speed+(m.initialAngle??0));
        c.position.copy(pos).sub(pivot).applyQuaternion(c.quaternion).add(pivot);c.quaternion.multiply(q);
      }else c.active=(t+(m.phase??0))%(m.onDuration+m.warnDuration+m.offDuration)<m.onDuration+m.warnDuration;
    }
  }
  return {shapes,advance};
}
/**
 * Allows grappling onto ANY solid/bounce surface (boxes, spheres, cylinders, pillars, moving platforms)
 * OR the interior 12-sided Tower Shaft Wall anywhere within 36 meters!
 */
function hookTarget(origin:V,aim:V,shapes:Collider[]){
  let best=36,anchor:V|null=null;
  for(const c of shapes){
    if(!c.active||!['solid','bounce'].includes(c.kind)||Math.abs(c.position.y-origin.y)>40)continue;
    const inv=c.quaternion.clone().invert();
    const ray=new Ray(origin.clone().sub(c.position).applyQuaternion(inv),aim.clone().applyQuaternion(inv));
    const half=c.halfExtents??new V(c.radius??1,c.halfHeight??1,c.radius??1);
    const point=c.shape==='sphere'
      ? ray.intersectSphere(new Sphere(new V(),c.radius??1),new V())
      : ray.intersectBox(new Box3(half.clone().negate(),half),new V());
    if(!point)continue;
    const distance=point.distanceTo(ray.origin);
    if(distance<=1.0||distance>=best)continue;
    const worldPt=point.applyQuaternion(c.quaternion).add(c.position);
    if(Math.hypot(worldPt.x,worldPt.z)<19.6||inElectricSkyZone(worldPt.x,worldPt.y,worldPt.z)){
      best=distance;
      anchor=worldPt;
    }
  }
  // Also allow hooking directly onto the interior Tower Shaft Wall (R = 19.55, y = 0..345)!
  const ax=aim.x,az=aim.z,a2=ax*ax+az*az;
  if(a2>1e-5){
    const R=19.55;
    const ox=origin.x,oz=origin.z;
    const b=2*(ox*ax+oz*az);
    const cVal=ox*ox+oz*oz-R*R;
    const disc=b*b-4*a2*cVal;
    if(disc>=0){
      const t=(-b+Math.sqrt(disc))/(2*a2);
      if(t>1.2&&t<best){
        const wy=origin.y+aim.y*t;
        if(wy>=0.2&&wy<=345){
          best=t;
          anchor=new V(ox+ax*t,wy,oz+az*t);
        }
      }
    }
  }
  return anchor;
}
const empty=():InputState=>({moveX:0,moveZ:0,jumpPressed:false,jumpJustPressed:false,sprint:false,camDeltaX:0,camDeltaY:0,camZoomDelta:0,resetCameraJustPressed:false,respawnJustPressed:false});
const clamp=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0;
export class Runner {
  player=new PlayerController(); map=world(); input=empty(); yaw=Math.PI; aim=new V(0,0,-1);
  equipped:Item|null=null; anchor:V|null=null; flying=false; energy=8; cooldown=0; shield=0; swing=0; hit=0; pull=0;
  shocked=0; shockShield=0; zapTimer=0; zapTarget:XYZ|null=null; hasTaser=false; isBot=false;
  ragdoll=0; slapActive=0;
  portalCooldown=0; shiftLock=false;
  last=performance.now(); paused=false; lastUse=0; events:PlayerEvents;
  constructor(public id:string,public name:string,public skin:'boy'|'girl',public economy:Economy,public send:(msg:unknown)=>void,skipSync=false){
    this.player.setInitialSpawn(new V(0,.55,2.5),Math.PI);
    if(!skipSync)this.sync();
    this.events={onJump:()=>this.note('jump'),onLand:(_,speed)=>{if(speed>4)this.note('land')},onBounce:()=>this.note('bounce'),onWallBump:()=>{},onLadderStep:()=>this.note('ladder'),
      onCheckpoint:(key,floor)=>send({type:'checkpoint',key,floor}),onFallRespawn:(_,reason)=>{this.stop();this.note(reason)},
      onCollectCoin:c=>{if(economy.collect(id,c.id)){this.sync();send({type:'coin',key:c.id})}},
      onVictory:()=>{economy.finish(id);this.restart();this.note('summit')}};
  }
  note(message:string){this.send({type:'note',message});}
  sync(){const data=this.economy.account(this.id);const taken=new Set(data.picked);
    this.hasTaser=data.owned.includes('taser');
    for(const c of this.map.shapes)if(c.kind==='collectible'){c.collected=taken.has(c.id);c.active=!c.collected;}
    this.send({type:'account',...data});}
  stop(){this.flying=false;this.anchor=null;}
  restart(){this.stop();this.player.resetRun();this.sync();}
  get pos(){return this.player.position.toArray() as [number,number,number]}
  get safe(){return this.paused||this.shield>0||!arena(this.pos)}
  private travel(enter:boolean){
    this.stop();this.input=empty();this.shield=enter?2:0;this.portalCooldown=1.8;
    const p=this.player;
    p.velocity.set(0,0,0);p.grounded=true;p.groundCollider=null;p.isClimbing=false;p.activeLadder=null;
    p.position.set(enter?courtX+12:-8,0,0);p.facingYaw=enter?-Math.PI/2:Math.PI/2;
    p.currentFloor=0;p.groundBelowY=0;
    this.note(enter?'enterArena':'leaveArena');
  }
  message(m:Record<string,unknown>,others:Runner[]){
    if(m.type==='input'){
      this.last=performance.now();this.paused=m.paused===true;
      if(this.paused){this.input=empty();this.stop();return;}
      this.input.moveX=clamp(m.x);this.input.moveZ=clamp(m.z);this.input.jumpPressed=m.jump===true;
      this.input.jumpJustPressed ||= m.edge===true;this.input.sprint=m.run===true;this.input.flyDownPressed=m.down===true;
      this.shiftLock=m.lock===true;
      if(typeof m.yaw==='number'&&Number.isFinite(m.yaw))this.yaw=m.yaw%(2*Math.PI);
      if(Array.isArray(m.aim))this.aim.set(clamp(m.aim[0]),clamp(m.aim[1]),clamp(m.aim[2])).normalize();
      return;
    }
    if(m.type==='restart'){this.restart();return;}
    if(m.type==='rename'){
      const activeNames=new Set(others.filter(o=>o!==this).map(o=>o.name.toLowerCase()));
      const res=this.economy.rename(this.id,String(m.name??''),activeNames);
      if(res.ok){
        this.name=res.name;
        this.sync();
        this.note('nameChanged');
      }else{
        this.note(res.reason==='taken'?'nameTaken':'nameInvalid');
      }
      return;
    }
    if(this.paused)return;
    if(this.shocked>0||this.ragdoll>0)return;
    if(m.type==='enter'&&atGate(this.pos)){this.travel(true);return;}
    if(m.type==='leave'&&arena(this.pos)){this.travel(false);return;}
    if(m.type==='devCoins'&&process.env.NODE_ENV!=='production'){
      if(this.economy.grantDevCoins(this.id,500)){this.sync();this.note('coin');}
      return;
    }
    if(m.type==='respawn'){this.player.respawnAtCheckpoint('checkpoint','manual',this.events);return;}
    const item=m.item as Item;
    if(!items.includes(item))return;
    if(m.type==='buy'){
      if(!shopItems.includes(item as ShopItem))return this.note('declined');
      if(nearStall(this.pos)!==item)return this.note('closer');
      if(!this.economy.buy(this.id,item as ShopItem))return this.note('declined');
      this.sync();this.note('bought');this.stop();this.equipped=item;return;
    }
    if(m.type==='equip'&&this.economy.account(this.id).owned.includes(item)){
      this.stop();this.equipped=this.equipped===item?null:item;return;
    }
    if(m.type!=='use'||item!==this.equipped||performance.now()-this.lastUse<130)return;
    // Electric Taser works EVERYWHERE in the entire map (Lobby, Tower, Sky Parkour, AND Glass Slap Room)!
    if(arena(this.pos)&&item!=='slap'&&item!=='taser')return this.note('slapOnly');
    this.lastUse=performance.now();
    if(this.flying||this.anchor){this.stop();return;}
    if(this.cooldown>0)return this.note('wait');
    if(item==='hook'){
      this.anchor=hookTarget(this.player.position.clone().add(new V(0,1.4,0)),this.aim,this.map.shapes);
      if(!this.anchor)return this.note('miss');
      this.pull=2.2;this.cooldown=1.2;this.note('hook');
    }else if(item==='carpet'){
      // Unlimited flight time — toggle ON/OFF freely anytime!
      this.flying=true;this.player.velocity.y=4;this.note('carpet');
    }else if(item==='taser'){
      // Map-wide Aimed Electric Taser: MUST aim at target player OR tap them directly (mobile/desktop)!
      this.swing++;
      const eye=this.player.position.clone().add(new V(0,1.35,0));
      const aimDir=this.aim.lengthSq()>0.01?this.aim.clone().normalize():new V(Math.sin(this.yaw),0,Math.cos(this.yaw));
      const requestedId=typeof m.targetId==='string'?m.targetId:null;
      let target:Runner|undefined;

      if(requestedId){
        // Direct tap/click on a specific player's 3D body (ideal for Mobile Touch & Desktop click!)
        const tapped=others.find(o=>o.id===requestedId&&o!==this&&!o.paused);
        if(tapped){
          const dist=tapped.player.position.distanceTo(this.player.position);
          if(dist>15.5){
            this.cooldown=0.45;
            this.note('taserFar');
            return;
          }
          if(tapped.shockShield>0){
            this.cooldown=0.45;
            this.note('wait');
            return;
          }
          target=tapped;
          const dx=tapped.player.position.x-this.player.position.x;
          const dz=tapped.player.position.z-this.player.position.z;
          if(dx*dx+dz*dz>0.01)this.player.facingYaw=Math.atan2(dx,dz);
        }
      }else{
        // Strict crosshair aim ray check — NO auto-lock on nearest player behind or beside you!
        let bestProj=15.5;
        for(const o of others){
          if(o===this||o.paused||o.shockShield>0)continue;
          const chest=o.player.position.clone().add(new V(0,1.05,0));
          const toTarget=chest.sub(eye);
          const dist=toTarget.length();
          if(dist<0.4||dist>15.5)continue;
          const proj=toTarget.dot(aimDir);
          if(proj<=0.3||proj>=bestProj)continue;
          const perpSq=toTarget.lengthSq()-proj*proj;
          if(perpSq<=1.25*1.25){
            bestProj=proj;
            target=o;
          }
        }
      }

      if(target){
        target.shocked=2.5;
        target.shockShield=target.isBot?3.0:10.5; // 2.5s freeze (+ 8s immunity for humans, quick reset for test bots!)
        target.stop();
        target.player.velocity.x=0;
        target.player.velocity.z=0;
        if(target.player.velocity.y>0)target.player.velocity.y=0;
        this.zapTarget=[target.player.position.x,target.player.position.y+1.15,target.player.position.z];
        this.zapTimer=0.52;
        this.cooldown=5.0;
        this.note('taserZap');
        target.note('shocked');
      }else{
        const tip=eye.clone().addScaledVector(aimDir,5.2);
        this.zapTarget=[tip.x,tip.y,tip.z];
        this.zapTimer=0.3;
        this.cooldown=0.85;
        this.note('taserAim');
      }
    }else{
      // Full-body Slap Glove Swing with live 0.42s physical touch/contact hitbox!
      this.swing++;
      this.cooldown=0.65;
      this.note('slapSwing');
      if(!arena(this.pos)||this.safe)return;
      this.slapActive=0.42;
      this.checkSlapContact(others);
    }
  }
  /**
   * True Slap-Glove Contact Detection:
   * Player must physically reach & touch the other player with the Slap Tool during the swing arc!
   * On contact, launches the victim and triggers a 2.0-second physical Ragdoll tumble.
   */
  private checkSlapContact(others:Runner[]){
    if(this.slapActive<=0||this.safe||!arena(this.pos))return;
    const p=this.player.position;
    const fwdX=Math.sin(this.player.facingYaw);
    const fwdZ=Math.cos(this.player.facingYaw);
    // World position of the extended Slap Glove in front of the player
    const gloveX=p.x+fwdX*1.05;
    const gloveZ=p.z+fwdZ*1.05;

    let best:Runner|undefined;
    let bestDist=Infinity;
    for(const o of others){
      if(o===this||o.safe||o.ragdoll>0)continue;
      const op=o.player.position;
      if(Math.abs(op.y-p.y)>1.85)continue;
      const dxBody=op.x-p.x;
      const dzBody=op.z-p.z;
      const bodyDist=Math.hypot(dxBody,dzBody);
      const gloveDist=Math.hypot(op.x-gloveX,op.z-gloveZ);
      // Must actually touch with the extended slap glove (<= 1.28m) OR close body contact (<= 1.38m)
      const inFront=bodyDist<0.01?1:(dxBody*fwdX+dzBody*fwdZ)/bodyDist;
      const touched=(gloveDist<=1.28&&inFront>=-0.05)||bodyDist<=1.38;
      if(touched&&gloveDist<bestDist){
        bestDist=gloveDist;
        best=o;
      }
    }
    if(!best)return;

    this.slapActive=0;
    this.cooldown=4;
    best.ragdoll=2.0; // 2.0-second physical ragdoll!
    best.shield=best.isBot?2.5:7;
    best.hit++;
    best.stop();
    const push=best.player.position.clone().sub(p);
    push.y=0;
    if(push.lengthSq()<0.01)push.set(fwdX,0,fwdZ);
    best.player.velocity.copy(push.normalize().multiplyScalar(13.5));
    best.player.velocity.y=7.6;
    best.player.grounded=false;
    this.note('slap');
    best.note('hit');
  }
  tick(t:number,others:Runner[]=[]){
    this.map.advance(t);const p=this.player;
    this.cooldown=Math.max(0,this.cooldown-step);this.shield=Math.max(0,this.shield-step);
    this.shocked=Math.max(0,this.shocked-step);this.shockShield=Math.max(0,this.shockShield-step);
    this.ragdoll=Math.max(0,this.ragdoll-step);
    if(this.slapActive>0){
      this.slapActive=Math.max(0,this.slapActive-step);
      if(this.slapActive>0&&this.equipped==='slap')this.checkSlapContact(others);
    }
    if(this.zapTimer>0){this.zapTimer=Math.max(0,this.zapTimer-step);if(this.zapTimer===0)this.zapTarget=null;}
    this.portalCooldown=Math.max(0,this.portalCooldown-step);
    if(performance.now()-this.last>600&&!this.paused){this.input=empty();this.paused=true;this.stop();}
    if(arena(this.pos)){
      if(this.shocked>0){
        p.velocity.x=0;p.velocity.z=0;if(p.velocity.y>0)p.velocity.y=0;
        p.velocity.y-=32*step;p.position.addScaledVector(p.velocity,step);
        p.grounded=p.position.y<=0;if(p.grounded){p.position.y=0;p.velocity.y=0;}
        this.input.jumpJustPressed=false;
        return;
      }
      if(this.ragdoll>0){
        // Real 2.0-second Ragdoll tumble, bounce & slide physics inside the Glass Slap Room!
        const damp=Math.exp(-(p.grounded?3.4:0.4)*step);
        p.velocity.x*=damp;p.velocity.z*=damp;
        p.velocity.y-=32*step;
        p.position.addScaledVector(p.velocity,step);
        const edge=courtHalf-.55;
        if(p.position.x<courtX-edge){p.position.x=courtX-edge;p.velocity.x=Math.abs(p.velocity.x)*0.55;}
        else if(p.position.x>courtX+edge){p.position.x=courtX+edge;p.velocity.x=-Math.abs(p.velocity.x)*0.55;}
        if(p.position.z<-edge){p.position.z=-edge;p.velocity.z=Math.abs(p.velocity.z)*0.55;}
        else if(p.position.z>edge){p.position.z=edge;p.velocity.z=-Math.abs(p.velocity.z)*0.55;}
        if(p.position.y<=0){
          p.position.y=0;
          if(p.velocity.y<-3.2){
            p.velocity.y=-p.velocity.y*0.36;
            p.grounded=false;
          }else{
            p.velocity.y=0;
            p.grounded=true;
          }
        }else{
          p.grounded=false;
        }
        this.input.jumpJustPressed=false;
        return;
      }
      const i=this.input,x=i.moveZ*Math.sin(this.yaw)-i.moveX*Math.cos(this.yaw),z=i.moveZ*Math.cos(this.yaw)+i.moveX*Math.sin(this.yaw);
      const speed=(i.sprint?10.2:7.4)/Math.max(1,Math.hypot(x,z));
      const blend=1-Math.exp(-(p.grounded?15:2.5)*step);
      p.velocity.x+=(x*speed-p.velocity.x)*blend;p.velocity.z+=(z*speed-p.velocity.z)*blend;
      if(this.shiftLock)p.facingYaw=this.yaw;
      else if(x*x+z*z>.01)p.facingYaw=Math.atan2(x,z);
      if(i.jumpJustPressed&&p.grounded){p.velocity.y=13.6;this.note('jump');}
      i.jumpJustPressed=false;p.velocity.y-=32*step;p.position.addScaledVector(p.velocity,step);
      const edge=courtHalf-.55;
      p.position.x=courtX+Math.max(-edge,Math.min(edge,p.position.x-courtX));p.position.z=Math.max(-edge,Math.min(edge,p.position.z));
      p.grounded=p.position.y<=0;if(p.grounded){p.position.y=0;p.velocity.y=0;}
      // Walk smoothly through the glowing East Exit Portal Arch to return to Lobby (humans only)
      if(!this.isBot&&this.portalCooldown<=0&&p.position.x>courtX+courtHalf-2.2&&Math.abs(p.position.z)<1.6&&p.position.y<2.5){
        this.travel(false);
      }
      return;
    }
    if(this.shocked>0||this.ragdoll>0){
      // Electrocuted freeze or Ragdoll tumble: disable walk input cleanly!
      this.stop();
      if(this.shocked>0){p.velocity.x=0;p.velocity.z=0;if(p.velocity.y>0)p.velocity.y=0;}
      p.step(step,empty(),this.yaw,this.map.shapes,'checkpoint',this.events);
      this.input.jumpJustPressed=false;
      return;
    }
    if(this.anchor){
      const delta=this.anchor.clone().sub(p.position);delta.y-=1;
      if((this.pull-=step)<=0||delta.length()<1.1)this.stop();
      else {p.velocity.copy(delta.normalize().multiplyScalar(19));p.grounded=false;}
    }
    if(this.flying){
      // Unlimited Flying Carpet: smooth responsive up/down/horizontal hover with zero time limit!
      this.energy=999;
      const target=this.input.jumpPressed?9.0:this.input.flyDownPressed?-9.0:p.position.y<.65?2.2:0;
      p.velocity.y+=(target-p.velocity.y)*.12+32*step;p.grounded=false;
    }else this.energy=999;
    p.step(step,this.input,this.yaw,this.map.shapes,'checkpoint',this.events);
    if(this.shiftLock&&!p.isClimbing)p.facingYaw=this.yaw;
    if(p.position.y>325){p.position.y=325;p.velocity.y=0;}
    // Free Electric Sky Parkour Prize Pedestal: unlocks the Electric Taser for FREE!
    if(!this.hasTaser&&atElectricPrize(this.pos)){
      if(this.economy.unlockFree(this.id,'taser')){
        this.hasTaser=true;this.sync();this.stop();this.equipped='taser';this.note('unlockedElectric');
      }else{
        this.hasTaser=true;
      }
    }
    // Sky Parkour Return Warp Ring -> teleports cleanly back onto Floor 3 Entry deck!
    if(this.portalCooldown<=0&&atElectricReturn(this.pos)){
      this.stop();this.portalCooldown=2.0;
      p.velocity.set(0,0,0);p.grounded=true;p.groundCollider=null;p.isClimbing=false;p.activeLadder=null;
      p.position.set(0,ELECTRIC_DOOR_Y+0.65,-14.6);p.facingYaw=0;
      this.note('returnTower');
    }
    // Walk straight into the glowing SLAP ZONE portal doorway in Lobby to teleport automatically into the Glass Room (humans only)
    if(!this.isBot&&this.portalCooldown<=0&&p.position.y<2.2&&Math.hypot(p.position.x+12,p.position.z)<1.35){
      this.travel(true);
    }
    this.input.jumpJustPressed=false;
  }
  avatar():Avatar{const p=this.player;return {id:this.id,name:this.name,skin:this.skin,p:this.pos,v:p.velocity.toArray(),yaw:p.facingYaw,ground:p.grounded,climbing:p.isClimbing,
    equipped:this.equipped,anchor:this.anchor?.toArray()??null,flying:this.flying,swing:this.swing,hit:this.hit,safe:this.safe,
    shocked:this.shocked>0?Number(this.shocked.toFixed(2)):0,
    ragdoll:this.ragdoll>0?Number(this.ragdoll.toFixed(2)):0,
    zapTarget:this.zapTarget};}
}

export class BotRunner extends Runner {
  home:V;
  patrolRadius:number;
  phase:number;
  hopTimer:number;
  mode:'lobby'|'arena';
  constructor(
    id:string,
    name:string,
    skin:'boy'|'girl',
    economy:Economy,
    home:V,
    patrolRadius:number,
    mode:'lobby'|'arena',
    phase=0
  ){
    super(id,name,skin,economy,()=>{},true);
    this.isBot=true;
    this.home=home.clone();
    this.patrolRadius=patrolRadius;
    this.mode=mode;
    this.phase=phase;
    this.hopTimer=2.0+phase;
    this.player.position.copy(home);
    this.player.velocity.set(0,0,0);
    this.player.grounded=true;
    this.player.facingYaw=mode==='arena'?Math.PI/2:0;
  }
  summonNear(caller:Runner){
    const fwdX=Math.sin(caller.yaw);
    const fwdZ=Math.cos(caller.yaw);
    const inGlass=arena(caller.pos);
    let tx=caller.player.position.x+fwdX*3.2;
    let ty=caller.player.position.y;
    let tz=caller.player.position.z+fwdZ*3.2;
    if(inGlass){
      const edge=courtHalf-2.2;
      tx=courtX+Math.max(-edge,Math.min(edge,tx-courtX));
      tz=Math.max(-edge,Math.min(edge,tz));
      ty=0;
      this.mode='arena';
      this.patrolRadius=2.6;
    }else{
      if(ty<2.5){
        const r=Math.hypot(tx,tz);
        if(r>10){tx=(tx/r)*10;tz=(tz/r)*10;}
        ty=0.55;
        this.patrolRadius=2.4;
      }else{
        // On elevated parkour platforms, stand right next to the caller without walking off the edge!
        tx=caller.player.position.x+fwdX*1.6;
        tz=caller.player.position.z+fwdZ*1.6;
        this.patrolRadius=0;
      }
      this.mode='lobby';
    }
    this.stop();
    this.shocked=0;
    this.shockShield=0;
    this.ragdoll=0;
    this.shield=0;
    this.home.set(tx,ty,tz);
    this.player.position.set(tx,ty,tz);
    this.player.velocity.set(0,0,0);
    this.player.grounded=true;
    this.player.groundCollider=null;
    this.player.isClimbing=false;
    this.player.activeLadder=null;
    this.player.facingYaw=Math.atan2(caller.player.position.x-tx,caller.player.position.z-tz);
  }
  stepAI(t:number,others:Runner[]=[]){
    this.last=performance.now();
    this.paused=false;
    if(this.shocked>0||this.ragdoll>0){
      this.input=empty();
      this.tick(t,others);
      return;
    }
    this.input=empty();
    if(this.patrolRadius>0.2){
      const angle=t*0.58+this.phase;
      const gx=this.home.x+Math.cos(angle)*this.patrolRadius;
      const gz=this.home.z+Math.sin(angle)*this.patrolRadius;
      const dx=gx-this.player.position.x;
      const dz=gz-this.player.position.z;
      if(dx*dx+dz*dz>0.18){
        this.yaw=Math.atan2(dx,dz);
        this.input.moveZ=0.68;
      }
    }
    this.hopTimer-=step;
    if(this.hopTimer<=0){
      this.hopTimer=3.2+((Math.sin(t*3+this.phase)+1)*0.9);
      this.input.jumpJustPressed=true;
      this.input.jumpPressed=true;
    }
    this.tick(t);
    // Recover gracefully if bot falls far below home anchor
    if(!arena(this.pos)&&this.player.position.y<this.home.y-7){
      this.player.position.copy(this.home);
      this.player.velocity.set(0,0,0);
      this.player.grounded=true;
    }
  }
}

export function attachRoom(server:Server,economy:Economy,options?:{bots?:boolean}){
  const room=new WebSocketServer({server,path:'/world',maxPayload:1536,perMessageDeflate:false});
  const clients=new Map<WebSocket,Runner>();
  const bots:BotRunner[]=options?.bots
    ? [
        new BotRunner('bot-maya','Bot_Maya','girl',economy,new V(2.4,0.55,-2.5),2.6,'lobby',0),
        new BotRunner('bot-leo','Bot_Leo','boy',economy,new V(courtX+3.5,0,0),5.2,'arena',1.7),
      ]
    : [];
  const allRunners=()=>[...clients.values(),...bots];
  room.on('connection',(ws,req)=>{
    const rawOrigin=process.env.CORS_ORIGIN?.trim();
    if(rawOrigin&&rawOrigin!=='*'){
      const allowed=rawOrigin.split(',').map(s=>s.trim()).filter(Boolean);
      const incoming=req.headers.origin??'';
      if(!allowed.includes(incoming)){ws.close(1008);return;}
    }
    if(room.clients.size>24){ws.close(1008);return;}
    const send=(m:unknown)=>{if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<128000)ws.send(JSON.stringify(m));};
    let count=0,windowStart=performance.now();
    const timeout=setTimeout(()=>ws.close(),8000);
    ws.on('error',()=>ws.terminate());ws.on('close',()=>{clearTimeout(timeout);clients.delete(ws)});
    ws.on('message',buf=>{
      try{
        if(performance.now()-windowStart>1000){windowStart=performance.now();count=0;}
        if(++count>100)return ws.close(1008);
        const m=JSON.parse(buf.toString());const runner=clients.get(ws);
        if(runner){
          if(m.type==='callBot'&&bots.length>0){
            bots[0].summonNear(runner);
            runner.note('botCalled');
            return;
          }
          return runner.message(m,allRunners());
        }
        if(m.type!=='join')return ws.close(1008);
        const identity=economy.identify(typeof m.token==='string'?m.token:undefined);
        if(!identity)return ws.close(4003);
        if([...clients.values()].some(r=>r.id===identity.id))return ws.close(4009);
        const remoteAddr=req.socket.remoteAddress??'';
        const isLocalLan=['::1','127.0.0.1','::ffff:127.0.0.1'].includes(remoteAddr)||
          remoteAddr.startsWith('192.168.')||remoteAddr.startsWith('::ffff:192.168.')||
          remoteAddr.startsWith('10.')||remoteAddr.startsWith('::ffff:10.');
        if(process.env.TOWER_LOCAL_PLAYTEST!=='0'&&process.env.NODE_ENV!=='production'&&isLocalLan)economy.grantPlaytest(identity.id);
        clearTimeout(timeout);send({type:'welcome',token:identity.token});
        const activeNames=new Set(allRunners().map(r=>r.name.toLowerCase()));
        const name=economy.ensureName(identity.id,typeof m.name==='string'?m.name:undefined,activeNames);
        clients.set(ws,new Runner(identity.id,name,m.skin==='girl'?'girl':'boy',economy,send));
      }catch{ws.close(1007)}
    });
  });
  let time=0,last=performance.now(),acc=0,ticks=0;
  const timer=setInterval(()=>{
    const now=performance.now();acc+=Math.min(.1,(now-last)/1000);last=now;
    while(acc>=step){acc-=step;time+=step;ticks++;
      const runners=allRunners();
      for(const [ws,r] of clients){try{if(now-r.last>30000)ws.terminate();else r.tick(time,runners)}catch(e){console.error(e);ws.terminate();clients.delete(ws)}}
      if(clients.size){
        for(const b of bots){try{b.stepAI(time,runners)}catch(e){console.error(e)}}
      }
      if(ticks%5||!clients.size)continue;
      const players=allRunners().map(r=>r.avatar());
      for(const r of clients.values())r.send({type:'frame',time,players,id:r.id,falls:r.player.falls,floor:r.player.currentFloor,cp:r.player.checkpointFloor,
        near:nearStall(r.pos),cooldown:r.cooldown,energy:r.energy,ready:!r.paused} satisfies Frame);
    }
  },8);
  // Keep WebSocket connections alive through cloud reverse proxies (ClawCloud / Traefik / Cloudflare)
  const heartbeat=setInterval(()=>{
    for(const ws of room.clients){
      if(ws.readyState===WebSocket.OPEN){try{ws.ping();}catch{}}
    }
  },25000);
  server.on('close',()=>{clearInterval(timer);clearInterval(heartbeat);});return room;
}
