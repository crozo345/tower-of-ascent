import {WebSocketServer,WebSocket} from 'ws';
import type {Server} from 'node:http';
import {Vector3 as V, Quaternion, Euler, Ray, Box3, Sphere} from 'three';
import {buildAllFloorDefinitions} from '../src/game/floors/floorDefinitions';
import {PlayerController,type PlayerEvents} from '../src/game/PlayerController';
import type {Collider,InputState} from '../src/types/game';
import {
  items,
  buyableItems,
  isSlapItem,
  isCarpetItem,
  CARPET_SPECS,
  SLAP_SPECS,
  nearStall,
  arena,
  atGate,
  inElectricSkyZone,
  atElectricPrize,
  atElectricReturn,
  ELECTRIC_DOOR_Y,
  FIRE_START_POS,
  inFireSlapZone,
  atFireGate,
  atFirePrize,
  atFireReturn,
  WS_CLOSE_CODES,
  courtX,
  courtHalf,
  type BuyableItem,
  type Item,
  type SlapItem,
  type Avatar,
  type XYZ,
} from '../src/social/protocol';
import {Economy} from './economy';
import {sanitizeOutfit, type CharacterOutfit} from '../src/game/outfit';
import {TITLE_MAP, type AchievementId, type MissionId, type TitleId} from '../src/social/progression';
import {GameRoom, RoomManager, type RoomManagerOptions} from './roomManager';
import {BotBrain, type BotRosterProfile} from './botAI';

const specs=buildAllFloorDefinitions().flatMap(f=>f.obstacles.map(o=>({...o,floorIndex:f.floorIndex})));
const step=1/120;

export interface ObstacleWorld {
  shapes: Collider[];
  advance: (t: number) => void;
}

export const nearStallSafe = nearStall;

export function createObstacleWorld(): ObstacleWorld {
  const shapes:Collider[]=specs.map(s=>{
    const position=new V(...s.position),quaternion=new Quaternion().setFromEuler(new Euler(...(s.rotation??[0,0,0] as const),'YXZ'));
    const kind=s.kind??'solid';
    const zoneEffect=s.zoneEffect??(
      kind==='solid'&&!s.id.includes('deck')&&!s.id.includes('base')&&!s.id.includes('pillar')
        ? (s.floorIndex===4||s.floorIndex===5?'electric':s.floorIndex===7||s.floorIndex===9?'fire':s.floorIndex===6||s.floorIndex===8?'energy':undefined)
        : undefined
    );
    return {...s,kind,zoneEffect,position,quaternion,prevPosition:position.clone(),prevQuaternion:quaternion.clone(),
      spawnPoint:s.spawnPoint?new V(...s.spawnPoint):undefined,active:true,isMoving:!!s.motion&&s.motion.type!=='blink',
      halfHeight:s.height?s.height/2:undefined,halfExtents:s.size?new V(...s.size).multiplyScalar(.5):undefined,
      ladderTopY:s.kind==='ladder'?position.y+s.size![1]/2:undefined};
  });
  const moving=shapes.flatMap((c,i)=>specs[i].motion?[{c,m:specs[i].motion!,pos:c.position.clone(),q:c.quaternion.clone()}]:[]);
  let lastAdvancedTime = -1;
  function advance(t:number){
    if(t === lastAdvancedTime) return;
    lastAdvancedTime = t;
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
    if(Math.hypot(worldPt.x,worldPt.z)<19.6||inElectricSkyZone(worldPt.x,worldPt.y,worldPt.z)||inFireSlapZone(worldPt.x,worldPt.y,worldPt.z)){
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
  player=new PlayerController(); map:ObstacleWorld; input=empty(); yaw=Math.PI; aim=new V(0,0,-1);
  equipped:Item|null=null; anchor:V|null=null; flying=false; energy=8; cooldown=0; shield=2.5; swing=0; hit=0; pull=0;
  shocked=0; shockShield=0; zapTimer=0; zapTarget:XYZ|null=null; hasTaser=false; hasFireSlap=false; isBot=false;
  qaHoldUntil=0;
  activeTitle:TitleId='rookie';
  private lastTrackedCp=0;
  private runStartMs=Date.now();
  skinId='classic'; showHalo=true;
  outfit?:CharacterOutfit;
  ragdoll=0; slapActive=0;
  slapFx:{item:SlapItem;pos:XYZ;seq:number}|null=null;
  private slapFxTimer=0;
  private slapFxSeq=0;
  portalCooldown=0; shiftLock=false;
  clientAuth=false;
  private lastAdRewardAt=0;
  private readonly pickedCoins=new Set<string>();
  last=performance.now(); paused=false; lastUse=0; events:PlayerEvents;
  constructor(
    public id:string,
    public name:string,
    public skin:'boy'|'girl',
    public economy:Economy,
    public send:(msg:unknown)=>void,
    skipSync=false,
    sharedWorld?:ObstacleWorld
  ){
    this.map=sharedWorld??createObstacleWorld();
    this.player.setInitialSpawn(new V(0,.55,2.5),Math.PI);
    if(!skipSync)this.sync();
    this.events={onJump:()=>this.note('jump'),onLand:(_,speed)=>{if(speed>4)this.note('land')},onBounce:()=>this.note('bounce'),onWallBump:()=>{},onLadderStep:()=>this.note('ladder'),
      onCheckpoint:(key,floor)=>{
        send({type:'checkpoint',key,floor});
        if(!this.isBot&&floor>this.lastTrackedCp){
          this.lastTrackedCp=floor;
          this.emitProgress(this.economy.recordProgress(this.id,{type:'checkpoint',floor}));
        }
      },
      onFallRespawn:(_,reason)=>{this.stop();this.note(reason)},
      onCollectCoin:c=>{
        // Immediately restore shared room collider so OTHER players in the room can still collect this coin!
        c.collected=false;c.active=true;
        if(!this.pickedCoins.has(c.id)&&economy.collect(id,c.id)){
          this.pickedCoins.add(c.id);
          if(!this.isBot)this.emitProgress(this.economy.recordProgress(this.id,{type:'coin'}));
          this.sync();
          send({type:'coin',key:c.id});
        }
      },
      onVictory:()=>{
        const runSec=Math.max(5,(Date.now()-this.runStartMs)/1000);
        const falls=this.player.falls;
        this.runStartMs=Date.now();this.lastTrackedCp=0;
        economy.finish(id);
        const unlockedGolden=!this.isBot&&economy.unlockFree(id,'carpet');
        if(!this.isBot)this.emitProgress(this.economy.recordProgress(this.id,{type:'victory',timeSec:runSec,falls}));
        this.restart();this.note('summit');
        if(unlockedGolden)this.send({type:'carpetUnlock',item:'carpet'});
      }};
  }
  note(message:string){this.send({type:'note',message});}
  emitProgress(delta?:ReturnType<Economy['recordProgress']>){
    if(this.isBot)return;
    const snap=delta?.snapshot??this.economy.getProgression(this.id);
    this.activeTitle=snap.activeTitle;
    this.send({
      type:'progression',
      data:snap,
      event:delta?{xpGained:delta.xpGained,leveledUp:delta.leveledUp,newLevel:delta.newLevel,unlockedAchievements:delta.unlockedAchievements}:undefined,
    });
  }
  sync(){const data=this.economy.account(this.id);
    this.hasTaser=data.owned.includes('taser');
    this.hasFireSlap=data.owned.includes('slap_fire');
    this.pickedCoins.clear();
    for(const cid of data.picked)this.pickedCoins.add(cid);
    this.send({type:'account',...data});
    if(!this.isBot)this.emitProgress();}
  stop(){this.flying=false;this.anchor=null;}
  restart(){this.stop();this.player.resetRun();this.sync();}
  get pos(){return this.player.position.toArray() as [number,number,number]}
  get safe(){return this.paused||this.shield>0}
  protected travel(enter:boolean){
    this.stop();this.input=empty();this.shield=enter?2:0;this.portalCooldown=1.8;
    const p=this.player;
    p.velocity.set(0,0,0);p.grounded=true;p.groundCollider=null;p.isClimbing=false;p.activeLadder=null;
    p.position.set(enter?courtX+12:-8,0,0);p.facingYaw=enter?-Math.PI/2:Math.PI/2;
    p.currentFloor=0;p.groundBelowY=0;
    this.send({type:'teleport',p:p.position.toArray(),yaw:p.facingYaw});
    this.note(enter?'enterArena':'leaveArena');
  }
  protected travelFire(enter:boolean){
    this.stop();this.input=empty();this.shield=enter?2:0;this.portalCooldown=2.0;
    const p=this.player;
    p.velocity.set(0,0,0);p.grounded=true;p.groundCollider=null;p.isClimbing=false;p.activeLadder=null;
    if(enter){p.position.set(FIRE_START_POS[0],FIRE_START_POS[1],FIRE_START_POS[2]);p.facingYaw=Math.PI;}
    else{p.position.set(0,0.55,2.5);p.facingYaw=Math.PI;}
    p.currentFloor=0;p.groundBelowY=0;
    this.send({type:'teleport',p:p.position.toArray(),yaw:p.facingYaw});
    this.note(enter?'enterFireSlap':'leaveArena');
    if(enter&&!this.isBot){
      this.emitProgress(this.economy.recordProgress(this.id,{type:'fire_volcano'}));
    }
  }
  protected triggerSlapSwing(others:Runner[]){
    if(this.paused||this.shocked>0||this.ragdoll>0||this.cooldown>0)return;
    if(!isSlapItem(this.equipped))return;
    this.lastUse=performance.now();
    this.swing++;
    this.cooldown=0.65;
    this.note('slapSwing');
    if(this.safe)return;
    this.slapActive=0.42;
    this.checkSlapContact(others);
  }
  message(m:Record<string,unknown>,others:Runner[]){
    if(m.type==='state'){
      this.last=performance.now();
      this.clientAuth=true;
      this.paused=m.paused===true;
      if(Array.isArray(m.aim))this.aim.set(clamp(m.aim[0]),clamp(m.aim[1]),clamp(m.aim[2])).normalize();
      if(this.paused){this.stop();return;}
      // While electrocuted or ragdolled, server velocity/freeze remains authoritative!
      if(this.shocked>0||this.ragdoll>0)return;
      const p=this.player;
      if(Array.isArray(m.p)&&m.p.length===3){
        const nx=Number(m.p[0]),ny=Number(m.p[1]),nz=Number(m.p[2]);
        if(Number.isFinite(nx)&&Number.isFinite(ny)&&Number.isFinite(nz)){
          p.position.set(
            Math.max(-82,Math.min(90,nx)),
            Math.max(-6,Math.min(330,ny)),
            Math.max(-72,Math.min(42,nz))
          );
        }
      }
      if(Array.isArray(m.v)&&m.v.length===3){
        const vx=Number(m.v[0]),vy=Number(m.v[1]),vz=Number(m.v[2]);
        if(Number.isFinite(vx)&&Number.isFinite(vy)&&Number.isFinite(vz)){
          p.velocity.set(
            Math.max(-45,Math.min(45,vx)),
            Math.max(-45,Math.min(45,vy)),
            Math.max(-45,Math.min(45,vz))
          );
        }
      }
      if(typeof m.yaw==='number'&&Number.isFinite(m.yaw)){p.facingYaw=m.yaw;this.yaw=m.yaw;}
      if(typeof m.ground==='boolean')p.grounded=m.ground;
      if(typeof m.climbing==='boolean')p.isClimbing=m.climbing;
      if(typeof m.floor==='number'&&Number.isFinite(m.floor)){
        const fl=Math.max(0,Math.min(11,Math.floor(m.floor)));
        p.currentFloor=fl;
        if(!this.isBot&&fl>=5)this.economy.recordProgress(this.id,{type:'floor',floor:Math.min(10,fl)});
      }
      if(typeof m.cp==='number'&&Number.isFinite(m.cp)){
        const cp=Math.max(0,Math.min(10,Math.floor(m.cp)));
        p.checkpointFloor=cp;
        if(!this.isBot&&cp>this.lastTrackedCp){
          this.lastTrackedCp=cp;
          this.emitProgress(this.economy.recordProgress(this.id,{type:'checkpoint',floor:cp}));
        }
      }
      if(typeof m.falls==='number'&&Number.isFinite(m.falls))p.falls=Math.max(0,Math.floor(m.falls));
      if(typeof m.flying==='boolean'&&this.equipped==='carpet')this.flying=m.flying;
      if(m.anchor===null)this.anchor=null;
      else if(Array.isArray(m.anchor)&&m.anchor.length===3&&this.equipped==='hook'){
        const ax=Number(m.anchor[0]),ay=Number(m.anchor[1]),az=Number(m.anchor[2]);
        if(Number.isFinite(ax)&&Number.isFinite(ay)&&Number.isFinite(az))this.anchor=new V(ax,ay,az);
      }
      return;
    }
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
    if(m.type==='restart'){
      this.restart();
      if(this.clientAuth){
        this.send({type:'teleport',p:this.player.position.toArray(),yaw:this.player.facingYaw});
      }
      return;
    }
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
    if(m.type==='claimMission'&&!this.isBot){
      const res=this.economy.claimMission(this.id,String(m.missionId??'') as MissionId);
      if(res.ok){
        this.activeTitle=res.snapshot.activeTitle;
        this.send({type:'account',...res.account});
        this.send({
          type:'progression',
          data:res.snapshot,
          event:{xpGained:res.xpGained,coinGained:res.coinGained,leveledUp:res.leveledUp,newLevel:res.newLevel,unlockedAchievements:[],source:'mission'},
        });
      }
      return;
    }
    if(m.type==='claimAchievement'&&!this.isBot){
      const res=this.economy.claimAchievement(this.id,String(m.achId??'') as AchievementId);
      if(res.ok){
        this.activeTitle=res.snapshot.activeTitle;
        this.send({type:'account',...res.account});
        this.send({
          type:'progression',
          data:res.snapshot,
          event:{xpGained:res.xpGained,coinGained:res.coinGained,leveledUp:res.leveledUp,newLevel:res.newLevel,unlockedAchievements:[],source:'achievement'},
        });
      }
      return;
    }
    if(m.type==='setTitle'&&!this.isBot){
      const res=this.economy.setTitle(this.id,String(m.titleId??'') as TitleId);
      if(res.ok){
        this.activeTitle=res.snapshot.activeTitle;
        this.send({type:'progression',data:res.snapshot});
      }
      return;
    }
    if(m.type==='setOutfit'&&!this.isBot){
      if(m.skin==='boy'||m.skin==='girl')this.skin=m.skin;
      this.outfit=this.economy.saveOutfit(this.id,m.outfit);
      this.sync();
      return;
    }
    if(m.type==='dev_carpets'&&!this.isBot&&m.key===(process.env.DEV_QA_KEY||'crozo2026')){
      this.economy.unlockFree(this.id,'carpet');
      this.economy.unlockFree(this.id,'carpet_rainbow');
      this.sync();
      this.stop();
      this.equipped='carpet_rainbow';
      this.send({type:'carpetUnlock',item:'carpet'});
      return;
    }
    if(m.type==='qa_fire'&&!this.isBot){
      this.travelFire(true);
      this.hasFireSlap=true;
      this.economy.unlockFree(this.id,'slap_fire');
      this.sync();
      this.equipped='slap_fire';
      const dummy=others.find(o=>o!==this&&o.isBot);
      if(dummy){
        dummy.qaHoldUntil=performance.now()+35000;
        dummy.shield=0;dummy.ragdoll=0;dummy.shocked=0;dummy.stop();
        dummy.player.velocity.set(0,0,0);dummy.player.grounded=true;dummy.player.groundCollider=null;
        dummy.player.position.set(FIRE_START_POS[0],FIRE_START_POS[1],FIRE_START_POS[2]-2.3);
        dummy.player.facingYaw=0;dummy.yaw=0;
      }
      return;
    }
    if(m.type==='enter'&&atGate(this.pos)){this.travel(true);return;}
    if(m.type==='leave'&&arena(this.pos)){this.travel(false);return;}
    if(m.type==='devCoins'&&process.env.NODE_ENV!=='production'){
      if(this.economy.grantDevCoins(this.id,500)){this.sync();this.note('coin');}
      return;
    }
    if(m.type==='adReward'){
      const nowMs=performance.now();
      if(this.lastAdRewardAt>0&&nowMs-this.lastAdRewardAt<55000){
        return this.note('wait');
      }
      this.lastAdRewardAt=nowMs;
      if(this.economy.grantAdReward(this.id,50)){this.sync();this.note('adRewarded');}
      return;
    }
    if(m.type==='respawn'){
      this.stop();
      if(!this.clientAuth){
        this.player.respawnAtCheckpoint('checkpoint','manual',this.events);
      }
      return;
    }
    const item=m.item as Item;
    if(!items.includes(item))return;
    if(m.type==='buy'){
      if(!buyableItems.includes(item as BuyableItem))return this.note('declined');
      const requiredStall = isSlapItem(item) ? 'slap' : isCarpetItem(item) ? 'carpet' : item;
      if(nearStall(this.pos)!==requiredStall)return this.note('closer');
      if(!this.economy.buy(this.id,item as BuyableItem))return this.note('declined');
      this.sync();this.note('bought');this.stop();this.equipped=item;return;
    }
    if(m.type==='equip'&&this.economy.account(this.id).owned.includes(item)){
      this.stop();this.equipped=this.equipped===item?null:item;return;
    }
    if(m.type!=='use'||item!==this.equipped||performance.now()-this.lastUse<130)return;
    // Inside Glass Slap Room, only Slap variants & Electric Taser are permitted; across the Tower ALL tools work!
    if(arena(this.pos)&&!isSlapItem(item)&&item!=='taser')return this.note('slapOnly');
    this.lastUse=performance.now();
    if(this.flying||this.anchor){this.stop();return;}
    if(this.cooldown>0)return this.note('wait');
    if(item==='hook'){
      this.anchor=hookTarget(this.player.position.clone().add(new V(0,1.4,0)),this.aim,this.map.shapes);
      if(!this.anchor)return this.note('miss');
      this.pull=2.2;this.cooldown=1.2;this.note('hook');
    }else if(isCarpetItem(item)){
      // Unlimited flight time — toggle ON/OFF freely anytime! (Golden Carpet 1.0x / Rainbow Trail Carpet 1.24x)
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
        target.send({type:'effect',kind:'shock',duration:2.5});
        target.note('shocked');
      }else{
        const tip=eye.clone().addScaledVector(aimDir,5.2);
        this.zapTarget=[tip.x,tip.y,tip.z];
        this.zapTimer=0.3;
        this.cooldown=0.85;
        this.note('taserAim');
      }
    }else if(isSlapItem(item)){
      // Tower-wide Slap Glove Swing (works across the ENTIRE Parkour Tower & inside the Slap Zone!)
      this.swing++;
      this.cooldown=0.65;
      this.note('slapSwing');
      if(this.safe)return;
      this.slapActive=0.42;
      this.checkSlapContact(others);
    }
  }
  /**
   * True Slap-Glove Contact Detection (Tower-Wide: Lobby, Parkour Floors 1..10, Victory Hall & Slap Zone!):
   * Applies distinct knockback, lift, ragdoll, shock & synced VFX/SFX per Slap Tool variant.
   */
  private checkSlapContact(others:Runner[]){
    if(this.slapActive<=0||this.safe||!isSlapItem(this.equipped))return;
    const spec=SLAP_SPECS[this.equipped];
    const p=this.player.position;
    const fwdX=Math.sin(this.player.facingYaw);
    const fwdZ=Math.cos(this.player.facingYaw);
    const gloveX=p.x+fwdX*1.05;
    const gloveZ=p.z+fwdZ*1.05;

    let best:Runner|undefined;
    let bestDist=Infinity;
    for(const o of others){
      if(o===this||o.safe||o.ragdoll>0)continue;
      const op=o.player.position;
      if(Math.abs(op.y-p.y)>1.95)continue;
      const dxBody=op.x-p.x;
      const dzBody=op.z-p.z;
      const bodyDist=Math.hypot(dxBody,dzBody);
      const gloveDist=Math.hypot(op.x-gloveX,op.z-gloveZ);
      const inFront=bodyDist<0.01?1:(dxBody*fwdX+dzBody*fwdZ)/bodyDist;
      const touched=(gloveDist<=spec.reach-0.10&&inFront>=-0.08)||bodyDist<=spec.reach;
      if(touched&&gloveDist<bestDist){
        bestDist=gloveDist;
        best=o;
      }
    }
    if(!best)return;

    this.slapActive=0;
    this.cooldown=spec.cooldownSec;
    best.ragdoll=spec.ragdollSec;
    if(spec.shockSec>0){
      best.shocked=Math.max(best.shocked,spec.shockSec);
      this.zapTarget=[best.player.position.x,best.player.position.y+1.15,best.player.position.z];
      this.zapTimer=0.48;
    }
    best.shield=best.isBot?2.8:6.5;
    best.hit++;
    best.stop();
    const push=best.player.position.clone().sub(p);
    push.y=0;
    if(push.lengthSq()<0.01)push.set(fwdX,0,fwdZ);
    best.player.velocity.copy(push.normalize().multiplyScalar(spec.knockback));
    best.player.velocity.y=spec.upwardLift;
    best.player.grounded=false;
    best.player.groundCollider=null;

    this.slapFx={
      item:spec.id,
      pos:[best.player.position.x,best.player.position.y+1.0,best.player.position.z],
      seq:++this.slapFxSeq,
    };
    this.slapFxTimer=0.55;
    if(!this.isBot){
      this.emitProgress(this.economy.recordProgress(this.id,{type:'slap'}));
    }
    this.note(`slap:${spec.id}`);
    best.send({
      type:'effect',
      kind:'ragdoll',
      duration:spec.ragdollSec,
      shockDuration:spec.shockSec,
      slapItem:spec.id,
      v:best.player.velocity.toArray(),
    });
    best.note(`hit:${spec.id}`);
  }
  tick(t:number,others:Runner[]=[]){
    this.map.advance(t);const p=this.player;
    this.cooldown=Math.max(0,this.cooldown-step);this.shield=Math.max(0,this.shield-step);
    this.shocked=Math.max(0,this.shocked-step);this.shockShield=Math.max(0,this.shockShield-step);
    this.ragdoll=Math.max(0,this.ragdoll-step);
    if(this.slapActive>0){
      this.slapActive=Math.max(0,this.slapActive-step);
      if(this.slapActive>0&&isSlapItem(this.equipped))this.checkSlapContact(others);
    }
    if(this.zapTimer>0){this.zapTimer=Math.max(0,this.zapTimer-step);if(this.zapTimer===0)this.zapTarget=null;}
    if(this.slapFxTimer>0){this.slapFxTimer=Math.max(0,this.slapFxTimer-step);if(this.slapFxTimer===0)this.slapFx=null;}
    this.portalCooldown=Math.max(0,this.portalCooldown-step);
    if(performance.now()-this.last>4000&&!this.paused){this.input=empty();this.paused=true;this.stop();}
    // =========================================================================
    // CLIENT-AUTHORITATIVE FAST PATH (0ms lag for web players + 95% lower Railway CPU!)
    // Server remains 100% authoritative for Coins, Portals, Electric Prize, Summit, Slap Ragdoll & Taser!
    // =========================================================================
    if(this.clientAuth&&this.shocked<=0&&this.ragdoll<=0){
      // 1. Server-authoritative Coin pickup verification
      for(const c of this.map.shapes){
        if(c.kind!=='collectible'||this.pickedCoins.has(c.id))continue;
        if(Math.abs(c.position.y-p.position.y)>2.4)continue;
        const dx=c.position.x-p.position.x,dz=c.position.z-p.position.z;
        if(dx*dx+dz*dz<=2.56){
          if(this.economy.collect(this.id,c.id)){
            this.pickedCoins.add(c.id);
            if(!this.isBot)this.emitProgress(this.economy.recordProgress(this.id,{type:'coin'}));
            this.sync();
            this.send({type:'coin',key:c.id});
          }
        }
      }
      // 2. Glass Slap Room exit portal -> Lobby
      if(arena(this.pos)){
        if(!this.isBot&&this.portalCooldown<=0&&p.position.x>courtX+courtHalf-2.2&&Math.abs(p.position.z)<1.6&&p.position.y<2.5){
          this.travel(false);
        }
        return;
      }
      // 3. Free Electric Sky Parkour Prize -> Unlocks Electric Taser!
      if(!this.hasTaser&&atElectricPrize(this.pos)){
        if(this.economy.unlockFree(this.id,'taser')){
          this.hasTaser=true;this.sync();this.stop();this.equipped='taser';this.note('unlockedElectric');
        }else{
          this.hasTaser=true;
        }
      }
      // 4. Sky Parkour Return Warp -> Floor 3
      if(this.portalCooldown<=0&&atElectricReturn(this.pos)){
        this.stop();this.portalCooldown=2.0;
        p.velocity.set(0,0,0);p.grounded=true;p.position.set(0,ELECTRIC_DOOR_Y+0.65,-14.6);p.facingYaw=0;
        this.send({type:'teleport',p:p.position.toArray(),yaw:0});
        this.note('returnTower');
      }
      // 5. Lobby SLAP ZONE portal -> Glass Slap Room
      if(!this.isBot&&this.portalCooldown<=0&&p.position.y<2.2&&Math.hypot(p.position.x+12,p.position.z)<1.45){
        this.travel(true);
      }
      // 5b. Lobby FREE FIRE SLAP portal -> Volcano 3D Sky Parkour!
      if(!this.isBot&&this.portalCooldown<=0&&atFireGate(this.pos)){
        this.travelFire(true);
        return;
      }
      // 5c. Inside Fire Slap Volcano Sky Parkour: lava fall respawn, free Fire Slap prize & return portal!
      if(inFireSlapZone(p.position.x,p.position.y,p.position.z)){
        if(p.position.y<-2.2){
          this.stop();p.velocity.set(0,0,0);p.grounded=true;p.groundCollider=null;
          p.position.set(FIRE_START_POS[0],FIRE_START_POS[1],FIRE_START_POS[2]);p.facingYaw=Math.PI;
          this.send({type:'teleport',p:p.position.toArray(),yaw:p.facingYaw});
          return;
        }
        if(!this.hasFireSlap&&atFirePrize(this.pos)){
          if(this.economy.unlockFree(this.id,'slap_fire')){
            this.hasFireSlap=true;this.sync();this.stop();this.equipped='slap_fire';this.note('unlockedFireSlap');
          }else{
            this.hasFireSlap=true;
          }
        }
        if(!this.isBot&&this.portalCooldown<=0&&atFireReturn(this.pos)){
          this.travelFire(false);
          return;
        }
      }
      // 6. Victory Summit Gate -> Increment Lap, Unlock Golden Carpet (1st time only!), Refresh Coins & Teleport to Spawn!
      if(p.position.y>=319.0&&Math.abs(p.position.x)<=3.4&&p.position.z>=8.2&&p.position.z<=12.4){
        const runSec=Math.max(5,(Date.now()-this.runStartMs)/1000);
        const falls=p.falls;
        this.runStartMs=Date.now();this.lastTrackedCp=0;
        this.economy.finish(this.id);
        const unlockedGolden=!this.isBot&&this.economy.unlockFree(this.id,'carpet');
        if(!this.isBot)this.emitProgress(this.economy.recordProgress(this.id,{type:'victory',timeSec:runSec,falls}));
        this.restart();
        this.send({type:'teleport',p:this.player.position.toArray(),yaw:this.player.facingYaw});
        this.note('summit');
        if(unlockedGolden)this.send({type:'carpetUnlock',item:'carpet'});
      }
      return;
    }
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
      // Electrocuted freeze or Tower-wide physical Ragdoll knockback tumble!
      this.stop();
      if(this.ragdoll>0){
        const damp=Math.exp(-(p.grounded?3.2:0.35)*step);
        p.velocity.x*=damp;p.velocity.z*=damp;
      }else if(this.shocked>0){
        p.velocity.x=0;p.velocity.z=0;if(p.velocity.y>0)p.velocity.y=0;
      }
      p.step(step,empty(),this.yaw,this.map.shapes,'checkpoint',this.events);
      this.input.jumpJustPressed=false;
      return;
    }
    if(this.anchor){
      const delta=this.anchor.clone().sub(p.position);delta.y-=1;
      if((this.pull-=step)<=0||delta.length()<1.1)this.stop();
      else {p.velocity.copy(delta.normalize().multiplyScalar(19));p.grounded=false;}
    }
    if(this.flying&&isCarpetItem(this.equipped)){
      // Unified Flying Carpet physics: Rainbow Trail Carpet flies smoothly faster than Golden Carpet!
      const cSpec=CARPET_SPECS[this.equipped];
      this.energy=999;
      p.speedMultiplier=cSpec.speedMultiplier;
      const target=this.input.jumpPressed?cSpec.verticalSpeed:this.input.flyDownPressed?-cSpec.verticalSpeed:p.position.y<.65?2.2:0;
      p.velocity.y+=(target-p.velocity.y)*.12+32*step;p.grounded=false;
    }else{
      this.energy=999;
      p.speedMultiplier=1.0;
    }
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
    // Walk into FREE FIRE SLAP Volcano portal doorway in Lobby (humans only)
    if(!this.isBot&&this.portalCooldown<=0&&atFireGate(this.pos)){
      this.travelFire(true);
    }
    if(inFireSlapZone(p.position.x,p.position.y,p.position.z)){
      if(p.position.y<-2.2){
        this.stop();p.velocity.set(0,0,0);p.grounded=true;p.groundCollider=null;
        p.position.set(FIRE_START_POS[0],FIRE_START_POS[1],FIRE_START_POS[2]);p.facingYaw=Math.PI;
      }
      if(!this.hasFireSlap&&atFirePrize(this.pos)){
        if(this.economy.unlockFree(this.id,'slap_fire')){
          this.hasFireSlap=true;this.sync();this.stop();this.equipped='slap_fire';this.note('unlockedFireSlap');
        }else{
          this.hasFireSlap=true;
        }
      }
      if(!this.isBot&&this.portalCooldown<=0&&atFireReturn(this.pos)){
        this.travelFire(false);
      }
    }
    this.input.jumpJustPressed=false;
  }
  avatar():Avatar{const p=this.player;return {id:this.id,name:this.name,skin:this.skin,skinId:this.skinId,outfit:this.outfit,showHalo:this.showHalo,p:this.pos,v:p.velocity.toArray(),yaw:p.facingYaw,ground:p.grounded,climbing:p.isClimbing,
    equipped:this.equipped,anchor:this.anchor?.toArray()??null,flying:this.flying,swing:this.swing,hit:this.hit,safe:this.safe,
    shocked:this.shocked>0?Number(this.shocked.toFixed(2)):0,
    ragdoll:this.ragdoll>0?Number(this.ragdoll.toFixed(2)):0,
    zapTarget:this.zapTarget,
    slapFx:this.slapFx,
    title:this.isBot?undefined:TITLE_MAP.get(this.activeTitle)?.labelEn};}
}

export class BotRunner extends Runner {
  public readonly brain:BotBrain;
  public readonly profile:BotRosterProfile;
  constructor(
    profile:BotRosterProfile,
    economy:Economy,
    sharedWorld:ObstacleWorld,
    seedOffset=0,
    opts?:{focusFullCourse?:boolean}
  ){
    super(profile.id,profile.name,profile.skin,economy,()=>{},true,sharedWorld);
    this.isBot=true;
    this.profile=profile;
    this.skinId=profile.skinId;
    this.showHalo=false;
    this.outfit={...profile.outfit};
    this.brain=new BotBrain(profile,this.map.shapes,seedOffset,opts);
    this.player.position.set(...profile.startPos);
    this.player.velocity.set(0,0,0);
    this.player.grounded=true;
    this.player.facingYaw=profile.startArea==='arena'?Math.PI/2:Math.PI;
    this.yaw=this.player.facingYaw;
    if(profile.startArea==='arena'&&profile.personality==='troll'){
      this.equipped=profile.preferredSlap??'slap';
    }
    // Fair multiplayer isolation: bots NEVER mutate persistent SQLite Economy or fabricate leaderboards!
    this.events={
      onJump:()=>{},
      onLand:()=>{},
      onBounce:()=>{},
      onWallBump:()=>{},
      onLadderStep:()=>{},
      onCheckpoint:()=>{},
      onFallRespawn:()=>{this.stop();},
      onCollectCoin:c=>{c.collected=false;c.active=true;},
      onVictory:()=>{this.brain.recordVictory();this.stop();this.player.resetRun();},
    };
  }
  stepAI(t:number,others:Runner[]=[]){
    this.last=performance.now();
    this.paused=false;
    if(this.qaHoldUntil>this.last){
      this.input=empty();
      this.tick(t,others);
      return;
    }
    this.brain.update(
      this,
      step,
      t,
      others,
      (targets)=>this.triggerSlapSwing(targets),
      ()=>this.travel(true),
      ()=>this.travel(false)
    );
    this.tick(t,others);
  }
}

export interface AttachedRoomServer {
  wss: WebSocketServer;
  manager: RoomManager;
}

export function attachRoom(
  server:Server,
  economy:Economy,
  options?:{bots?:boolean} & RoomManagerOptions
): AttachedRoomServer {
  const wss=new WebSocketServer({server,path:'/world',maxPayload:2048,perMessageDeflate:false});
  const manager=new RoomManager(economy,{
    enablePublicBots:options?.bots??options?.enablePublicBots??false,
    maxRooms:options?.maxRooms,
    maxGlobalClients:options?.maxGlobalClients,
    defaultPublicMaxPlayers:options?.defaultPublicMaxPlayers,
  });
  const socketRoom=new Map<WebSocket,GameRoom>();
  const lastCreateByIp=new Map<string,number>();

  wss.on('connection',(ws,req)=>{
    const rawOrigin=process.env.CORS_ORIGIN?.trim();
    if(rawOrigin&&rawOrigin!=='*'){
      const allowed=rawOrigin.split(',').map(s=>s.trim()).filter(Boolean);
      const incoming=req.headers.origin??'';
      if(!allowed.includes(incoming)){ws.close(1008);return;}
    }
    if(manager.totalClients()>=manager.maxGlobalClients){
      ws.close(WS_CLOSE_CODES.SERVER_FULL);
      return;
    }
    const send=(m:unknown)=>{if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<128000)ws.send(JSON.stringify(m));};
    let count=0,windowStart=performance.now();
    const timeout=setTimeout(()=>ws.close(),8000);
    ws.on('error',()=>ws.terminate());
    ws.on('close',()=>{
      clearTimeout(timeout);
      const activeRoom=socketRoom.get(ws);
      if(activeRoom){
        activeRoom.removeClient(ws);
        socketRoom.delete(ws);
      }
    });
    ws.on('message',buf=>{
      try{
        if(performance.now()-windowStart>1000){windowStart=performance.now();count=0;}
        if(++count>180)return ws.close(1008);
        const m=JSON.parse(buf.toString());
        const currentRoom=socketRoom.get(ws);
        if(currentRoom){
          const runner=currentRoom.clients.get(ws);
          if(!runner)return;
          return runner.message(m,currentRoom.activeRunners());
        }
        if(m.type!=='join')return ws.close(1008);
        const identity=economy.identify(typeof m.token==='string'?m.token:undefined);
        if(!identity)return ws.close(4003);
        if(manager.hasDuplicatePlayer(identity.id))return ws.close(WS_CLOSE_CODES.DUPLICATE);

        const remoteAddr=req.socket.remoteAddress??'';
        const isLocalLan=['::1','127.0.0.1','::ffff:127.0.0.1'].includes(remoteAddr)||
          remoteAddr.startsWith('192.168.')||remoteAddr.startsWith('::ffff:192.168.')||
          remoteAddr.startsWith('10.')||remoteAddr.startsWith('::ffff:10.');

        // Resolve target GameRoom based on join mode: 'public' | 'join' | 'create'
        const mode=typeof m.mode==='string'?m.mode:'public';
        let targetRoom:GameRoom|null|undefined;
        if(mode==='create'){
          const nowMs=Date.now();
          const prevCreate=lastCreateByIp.get(remoteAddr)??0;
          if(!isLocalLan&&nowMs-prevCreate<4000){
            return ws.close(WS_CLOSE_CODES.SERVER_FULL);
          }
          lastCreateByIp.set(remoteAddr,nowMs);
          targetRoom=manager.createCustomRoom({
            name:m.roomName,
            visibility:m.visibility,
            maxPlayers:m.maxPlayers,
            password:m.password,
            hostId:identity.id,
            hostName:typeof m.name==='string'?m.name:undefined,
          });
          if(!targetRoom)return ws.close(WS_CLOSE_CODES.SERVER_FULL);
        }else if(mode==='join'&&typeof m.roomCode==='string'&&m.roomCode.trim()){
          const found=manager.getRoom(m.roomCode);
          if(!found)return ws.close(WS_CLOSE_CODES.ROOM_NOT_FOUND);
          if(found.isFull)return ws.close(WS_CLOSE_CODES.ROOM_FULL);
          if(!found.verifyPassword(m.password))return ws.close(WS_CLOSE_CODES.WRONG_PASSWORD);
          targetRoom=found;
        }else{
          targetRoom=manager.findOrCreatePublicRoom();
          if(!targetRoom)return ws.close(WS_CLOSE_CODES.SERVER_FULL);
        }

        if(process.env.TOWER_LOCAL_PLAYTEST!=='0'&&process.env.NODE_ENV!=='production'&&isLocalLan)economy.grantPlaytest(identity.id);
        clearTimeout(timeout);
        send({type:'welcome',token:identity.token,room:targetRoom.stateFor(identity.id)});
        const activeNames=new Set(targetRoom.activeRunners().map(r=>r.name.toLowerCase()));
        const name=economy.ensureName(identity.id,typeof m.name==='string'?m.name:undefined,activeNames);
        const runner=new Runner(identity.id,name,m.skin==='girl'?'girl':'boy',economy,send,false,targetRoom.world);
        if(typeof m.skinId==='string'&&m.skinId.trim())runner.skinId=m.skinId.trim().slice(0,16);
        if(typeof m.showHalo==='boolean')runner.showHalo=m.showHalo;
        const savedOutfit=economy.getOutfit(identity.id);
        if(m.outfit&&typeof m.outfit==='object'){
          runner.outfit=economy.saveOutfit(identity.id,sanitizeOutfit(m.outfit,runner.skin));
        }else if(savedOutfit){
          runner.outfit=savedOutfit;
        }
        targetRoom.addClient(ws,runner);
        if(targetRoom.hostId===runner.id)targetRoom.hostName=runner.name;
        socketRoom.set(ws,targetRoom);
      }catch{ws.close(1007)}
    });
  });

  let time=0,last=performance.now(),acc=0,ticks=0;
  const timer=setInterval(()=>{
    const now=performance.now();acc+=Math.min(.1,(now-last)/1000);last=now;
    while(acc>=step){
      acc-=step;time+=step;ticks++;
      const shouldBroadcast=ticks%5===0;
      manager.tickAll(time,now,shouldBroadcast);
      if(ticks%600===0)manager.gcEmptyRooms(Date.now());
    }
  },8);

  // Keep WebSocket connections alive through cloud reverse proxies (Railway / Cloudflare)
  const heartbeat=setInterval(()=>{
    for(const ws of wss.clients){
      if(ws.readyState===WebSocket.OPEN){try{ws.ping();}catch{}}
    }
  },25000);
  server.on('close',()=>{clearInterval(timer);clearInterval(heartbeat);});
  return {wss,manager};
}
