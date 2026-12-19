import * as T from 'three';
import {CharacterMesh} from '../game/CharacterMesh';
import {CHARACTER_SKINS} from '../game/constants';
import {outfitSignature, type CharacterOutfit} from '../game/outfit';
import type {BuiltTower} from '../game/TowerBuilder';
import type {PlayerController,PlayerEvents} from '../game/PlayerController';
import type {InputState} from '../types/game';
import type {Account,Avatar,Frame,Item,JoinErrorCode,JoinRequest,RoomState} from './protocol';
import type {AchievementId,ProgressionSnapshot} from './progression';
import {plaque,release,shop,toolModel,glassCourt,RainbowCarpetTrail} from './models';
import {buildFireSlapObbyVisuals,type FireSlapObbyHandle} from './FireSlapObbyBuilder';
import {CARPET_SPECS,FIRE_START_POS,inFireSlapZone,isCarpetItem,WS_CLOSE_CODES} from './protocol';

export type ProgressionEventMsg={xpGained:number;coinGained?:number;leveledUp:boolean;newLevel:number;unlockedAchievements:AchievementId[];source?:string;stamp:number};
export type CarpetUnlockMsg={item:'carpet';stamp:number};
export type View={frame?:Frame;account?:Account;room?:RoomState;error?:JoinErrorCode;notice?:string;stamp?:number;progression?:ProgressionSnapshot;progEvent?:ProgressionEventMsg;carpetUnlock?:CarpetUnlockMsg};
const _frustumSphere = new T.Sphere(new T.Vector3(), 1.85);
class Visual {
  private goal=new T.Vector3();
  private handPoint=new T.Vector3();
  private smoothSpeed=0;
  private smoothVy=0;
  private skinId='';
  private outfitSig='';
  private showHalo=true;
  private lodToggle=false;
  private wasGrounded=true;
  private prevVy=0;
  private lastSlapFxSeq=0;
  rig:CharacterMesh; label?:T.Sprite; labelName=''; hand?:T.Group; carpet?:T.Group; rainbowTrail?:RainbowCarpetTrail; rope?:T.Line; zapCyan?:T.Line; zapYellow?:T.Line;
  equipped:Item|null=null; swing=0;hit=0;animation=0;local:boolean;
  carpetPitch=0; carpetRoll=0; prevYaw=0;
  constructor(scene:T.Scene,a:Avatar,local?:CharacterMesh){
    this.local=!!local;
    if(local){
      this.rig=local;
    }else{
      const resolvedSkin=CHARACTER_SKINS.find(s=>s.id===a.skinId)??CHARACTER_SKINS[0];
      this.skinId=resolvedSkin.id;
      this.showHalo=a.showHalo!==false;
      this.wasGrounded=a.ground;
      this.rig=new CharacterMesh(scene,a.skin,resolvedSkin);
      this.rig.applySkin(resolvedSkin,this.showHalo);
      if(a.outfit){
        this.rig.applyOutfit(a.outfit);
        this.outfitSig=outfitSignature(a.outfit);
      }
      this.rig.root.position.fromArray(a.p);
      this.labelName=a.name;
      this.label=plaque(a.name,resolvedSkin.accent);
      this.label.position.y=2.42;
      this.rig.root.add(this.label);
    }
  }
  clear(){if(this.hand)release(this.hand);if(this.carpet)release(this.carpet);
    if(this.rainbowTrail){this.rainbowTrail.dispose();this.rainbowTrail=undefined;}
    if(this.rope){this.rope.geometry.dispose();(this.rope.material as T.Material).dispose();this.rope.removeFromParent();}
    if(this.zapCyan){this.zapCyan.geometry.dispose();(this.zapCyan.material as T.Material).dispose();this.zapCyan.removeFromParent();}
    if(this.zapYellow){this.zapYellow.geometry.dispose();(this.zapYellow.material as T.Material).dispose();this.zapYellow.removeFromParent();}
    this.hand=this.carpet=this.rope=this.zapCyan=this.zapYellow=undefined;
  }
  dispose(){this.clear();if(this.label)release(this.label);if(!this.local)this.rig.dispose();}
  draw(a:Avatar,dt:number,scene:T.Scene,t:number,age:number,viewerPos:T.Vector3,frustum?:T.Frustum,localFlyingOverride?:boolean,onSlapFx?:(item:string,pos:[number,number,number])=>void){
    const isFlying=this.local&&localFlyingOverride!==undefined?localFlyingOverride:a.flying;
    if(!this.local){
      const nextSkinId=a.skinId??'classic';
      const nextHalo=a.showHalo!==false;
      const skinChanged=this.skinId!==nextSkinId||this.showHalo!==nextHalo;
      const resolvedSkin=CHARACTER_SKINS.find(s=>s.id===nextSkinId)??CHARACTER_SKINS[0];
      if(skinChanged){
        this.skinId=resolvedSkin.id;
        this.showHalo=nextHalo;
        this.rig.applySkin(resolvedSkin,this.showHalo);
      }
      const nextOutfitSig=outfitSignature(a.outfit);
      if(nextOutfitSig&&nextOutfitSig!==this.outfitSig){
        this.outfitSig=nextOutfitSig;
        this.rig.setCharacter(a.skin);
        this.rig.applyOutfit(a.outfit);
      }
      if(this.labelName!==a.name||skinChanged){
        if(this.label)release(this.label);
        this.labelName=a.name;
        this.label=plaque(a.name,resolvedSkin.accent);
        this.label.position.y=2.42;
        this.rig.root.add(this.label);
      }
      // Expressive jump stretch & landing squash on remote players/bots (makes welcome double-hops pop!)
      if(this.wasGrounded&&!a.ground&&a.v[1]>4.5){
        this.rig.triggerJumpStretch();
      }else if(!this.wasGrounded&&a.ground&&this.prevVy<-4.5){
        this.rig.triggerLandingSquash(Math.abs(this.prevVy));
      }
      this.wasGrounded=a.ground;
      this.prevVy=a.v[1];
      const pos=this.rig.root.position,goal=this.goal.fromArray(a.p);
      const extrapAge=Math.min(age,0.045);
      goal.x+=a.v[0]*extrapAge;goal.y+=a.v[1]*extrapAge;goal.z+=a.v[2]*extrapAge;
      const distSq=pos.distanceToSquared(goal);
      pos.lerp(goal,distSq>25?1:1-Math.exp(-dt*13));

      // Distance + Camera Frustum Culling: hide >90m avatars & skip skeletal work when behind camera!
      const viewerDistSq=pos.distanceToSquared(viewerPos);
      if(viewerDistSq>90*90){
        this.rig.root.visible=false;
        this.rainbowTrail?.reset();
        return;
      }
      this.rig.root.visible=true;
      const yaw=this.rig.root.rotation.y,delta=a.yaw-yaw;
      const facing=yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*16));
      const inView=!frustum||viewerDistSq<16*16||frustum.intersectsSphere(_frustumSphere.set(_frustumSphere.center.set(pos.x,pos.y+1.1,pos.z),2.2));
      if(!inView){
        this.rig.root.rotation.y=facing;
        return;
      }
      const rawSpeed=Math.hypot(a.v[0],a.v[2]);
      const animBlend=1-Math.exp(-dt*12);
      this.smoothSpeed+=(rawSpeed-this.smoothSpeed)*animBlend;
      this.smoothVy+=(a.v[1]-this.smoothVy)*animBlend;
      this.lodToggle=!this.lodToggle;
      if(viewerDistSq<=42*42||this.lodToggle){
        this.rig.update(dt,pos,facing,this.smoothSpeed,this.smoothVy,a.ground,a.ground?pos.y:null,a.climbing,this.smoothVy,this.smoothSpeed>8,false,isFlying,a.shocked??0,a.ragdoll??0);
      }else{
        this.rig.root.rotation.y=facing;
      }
    }
    if(this.equipped!==a.equipped){this.clear();this.equipped=a.equipped;
      if(isCarpetItem(a.equipped)){
        this.carpet=toolModel(a.equipped);
        this.rig.root.add(this.carpet);
        if(a.equipped==='carpet_rainbow'){
          this.rainbowTrail=new RainbowCarpetTrail(scene);
        }
      }
      else if(a.equipped==='taser'){this.hand=toolModel('taser');this.hand.scale.setScalar(.86);this.hand.position.set(0,-.26,.24);this.hand.rotation.set(0.08,0,0);this.rig.toolHand.add(this.hand);}
      else if(a.equipped){this.hand=toolModel(a.equipped);this.hand.scale.setScalar(.76);this.hand.position.set(0,-.32,.31);this.hand.rotation.x=1.45;this.rig.toolHand.add(this.hand);}
    }
    if(this.hand&&this.equipped==='taser'){
      const arcs=this.hand.getObjectByName('taserArcs');
      if(arcs){arcs.visible=this.animation>0||!!a.zapTarget||(Math.floor(t*12)%3===0);arcs.rotation.z=t*18;}
    }
    if(this.hand&&(this.equipped==='slap_electric'||this.equipped==='slap_rainbow')){
      const arcs=this.hand.getObjectByName('slapArcs');
      if(arcs){
        // Calm organic floating shimmer instead of robotic rapid spinning
        arcs.rotation.y=Math.sin(t*1.15)*0.45;
        arcs.position.y=Math.sin(t*2.6)*0.045;
      }
    }
    if(a.slapFx&&a.slapFx.seq!==this.lastSlapFxSeq){
      this.lastSlapFxSeq=a.slapFx.seq;
      onSlapFx?.(a.slapFx.item,a.slapFx.pos);
    }
    if(this.swing!==a.swing){this.swing=a.swing;this.animation=.44;}
    if(this.hit!==a.hit){this.hit=a.hit;this.rig.triggerHurtFlash();}
    if(this.animation>0){this.rig.swingTool(1 - this.animation / 0.44);this.animation=Math.max(0,this.animation-dt);}
    if(this.carpet){
      this.carpet.visible=isFlying;
      if(isFlying){
        const horiz=Math.hypot(a.v[0],a.v[2]);
        const vy=a.v[1];
        // Dynamic pitch: nose UP when ascending (vy > 0), nose DOWN when descending (vy < 0), sleek forward cruise horizontally!
        let targetPitch = horiz > 0.6 ? Math.min(0.16, horiz * 0.018) : 0;
        if (vy > 0.45) {
          targetPitch = -Math.min(0.48, (vy / 8.5) * 0.48);
        } else if (vy < -0.45) {
          targetPitch = Math.min(0.48, (-vy / 8.5) * 0.48);
        }
        // Subtle turn banking roll + rhythmic horizontal hover wave
        let yawRate = a.yaw - this.prevYaw;
        while (yawRate > Math.PI) yawRate -= Math.PI * 2;
        while (yawRate < -Math.PI) yawRate += Math.PI * 2;
        this.prevYaw = a.yaw;
        const targetRoll = Math.max(-0.28, Math.min(0.28, -yawRate * 3.5)) + Math.sin(t * 4.2) * 0.06;
        const lerp = 1 - Math.exp(-12 * dt);
        this.carpetPitch += (targetPitch - this.carpetPitch) * lerp;
        this.carpetRoll += (targetRoll - this.carpetRoll) * lerp;
        const hoverY = -0.06 + Math.sin(t * 5.2) * 0.055;
        this.carpet.position.set(0, hoverY, 0);
        this.carpet.rotation.set(this.carpetPitch, 0, this.carpetRoll);
        if (this.rainbowTrail) {
          const rp = this.rig.root.position;
          this.rainbowTrail.update(dt, true, rp.x, rp.y + hoverY, rp.z, this.rig.root.rotation.y, t);
        }
      } else {
        this.carpetPitch = 0;
        this.carpetRoll = 0;
        this.rainbowTrail?.update(dt, false, 0, 0, 0, 0, t);
      }
    }
    if(a.anchor&&this.hand){
      if(!this.rope){this.rope=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineBasicMaterial({color:0xffcd4e}));this.rope.frustumCulled=false;scene.add(this.rope);}
      const p=this.hand.getWorldPosition(this.handPoint),attr=this.rope.geometry.getAttribute('position');
      attr.setXYZ(0,p.x,p.y,p.z);attr.setXYZ(1,...a.anchor);attr.needsUpdate=true;this.rope.visible=true;
    }else if(this.rope)this.rope.visible=false;

    // Crackling 3D Lightning Beam when firing the Electric Taser!
    if(a.zapTarget){
      const segs=8;
      if(!this.zapCyan){
        const pts=Array.from({length:segs+1},()=>new T.Vector3());
        this.zapCyan=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0x38bdf8}));
        this.zapCyan.frustumCulled=false;
        this.zapYellow=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xfef08a}));
        this.zapYellow.frustumCulled=false;
        scene.add(this.zapCyan,this.zapYellow);
      }
      const start=this.hand?this.hand.getWorldPosition(this.handPoint):this.handPoint.set(a.p[0],a.p[1]+1.2,a.p[2]);
      const [tx,ty,tz]=a.zapTarget;
      const cAttr=this.zapCyan.geometry.getAttribute('position');
      const yAttr=this.zapYellow!.geometry.getAttribute('position');
      for(let i=0;i<=segs;i++){
        const f=i/segs;
        const bx=start.x+(tx-start.x)*f;
        const by=start.y+(ty-start.y)*f;
        const bz=start.z+(tz-start.z)*f;
        const jitter=i===0||i===segs?0:0.28;
        const j1=Math.sin(t*55+i*2.7)*jitter;
        const j2=Math.cos(t*62+i*3.9)*jitter;
        cAttr.setXYZ(i,bx+j1,by+j2,bz-j1*0.6);
        yAttr.setXYZ(i,bx-j2*0.7,by+j1*0.7,bz+j2*0.5);
      }
      cAttr.needsUpdate=true;yAttr.needsUpdate=true;
      this.zapCyan.visible=true;this.zapYellow!.visible=true;
    }else{
      if(this.zapCyan)this.zapCyan.visible=false;
      if(this.zapYellow)this.zapYellow.visible=false;
    }
  }
}

export class World {
  private court=glassCourt();
  private readonly dest=new T.Vector3();
  private readonly aim=new T.Vector3();
  private readonly raycaster=new T.Raycaster();
  private readonly ndc=new T.Vector2();
  private readonly sphere=new T.Sphere(new T.Vector3(),0.98);
  private readonly visibleIds=new Set<string>();
  private sampleAge=0;
  private displayTime=0;
  private physicsAcc=0;
  private jumpPending=false;
  private lastRoomSyncKey='';
  private reconnectAttempts=0;
  private reconnectTimer:number|null=null;
  private pendingTeleport:{p:[number,number,number];yaw:number}|null=null;
  private pendingSummitReset=false;
  private pendingTakeoffBoost=false;
  public localFlying=false;
  private localFlyingGraceUntil=0;
  private lastLocalUse=0;
  private localAnchor:T.Vector3|null=null;
  private localAnchorPull=0;
  private readonly localPickedCoins=new Set<string>();
  private readonly soundedCoinIds=new Set<string>();
  private readonly _prevLocalPos=new T.Vector3();
  private readonly _anchorDelta=new T.Vector3();
  private readonly _frustum=new T.Frustum();
  private readonly _projScreenMatrix=new T.Matrix4();
  private readonly _stepInput:InputState={moveX:0,moveZ:0,jumpPressed:false,jumpJustPressed:false,sprint:false,camDeltaX:0,camDeltaY:0,camZoomDelta:0,resetCameraJustPressed:false,respawnJustPressed:false,flyDownPressed:false};
  private readonly _zeroInput:InputState={moveX:0,moveZ:0,jumpPressed:false,jumpJustPressed:false,sprint:false,camDeltaX:0,camDeltaY:0,camZoomDelta:0,resetCameraJustPressed:false,respawnJustPressed:false,flyDownPressed:false};
  private _boundEvents?:PlayerEvents;
  private _onlineEvents?:PlayerEvents;
  public readonly renderPosition=new T.Vector3(0,0.55,2.5);
  public localShocked=0;
  public localRagdoll=0;
  private pendingRagdollVel:T.Vector3|null=null;
  private readonly url:string;
  private readonly playerName:string;
  private readonly playerSkin:string;
  private readonly playerSkinId:string;
  private readonly playerShowHalo:boolean;
  private playerOutfit?:CharacterOutfit;
  private readonly request?:JoinRequest;
  private readonly fx:(s:string)=>void;
  private socket!:WebSocket;private visuals=new Map<string,Visual>();private stall=shop();private fireObby:FireSlapObbyHandle=buildFireSlapObbyVisuals();private scene:T.Scene;
  private tower:BuiltTower;private publish:(v:View)=>void;private next=0;private stopped=false;
  private updateAt=0;private timeout:number|null=null;private lastUI=0;
  view:View={};down=false;up=false;blocked=false;
  private readonly noopEvents:PlayerEvents = {
    onJump:()=>{},onLand:()=>{},onBounce:()=>{},onLadderStep:()=>{},
    onCollectCoin:()=>{},onWallBump:()=>{},onFallRespawn:()=>{},
    onCheckpoint:()=>{},onVictory:()=>{},
  };
  constructor(
    url:string,
    scene:T.Scene,
    tower:BuiltTower,
    name:string,
    skin:string,
    publish:(v:View)=>void,
    fx:(s:string)=>void,
    request?:JoinRequest,
    skinId='classic',
    showHalo=true,
    outfit?:CharacterOutfit
  ){
    this.url=url;this.playerName=name;this.playerSkin=skin;this.playerSkinId=skinId;this.playerShowHalo=showHalo;this.playerOutfit=outfit;this.request=request;this.fx=fx;
    this.scene=scene;this.tower=tower;this.publish=publish;
    this.court.visible=false;
    this.fireObby.arenaGroup.visible=false;
    scene.add(this.stall.g,this.court,this.fireObby.gateGroup,this.fireObby.arenaGroup);
    this.connect();
  }
  private connect(){
    if(this.stopped)return;
    if(this.timeout!==null){clearTimeout(this.timeout);this.timeout=null;}
    const socket=this.socket=new WebSocket(this.url);const key='ascent.guest:'+this.url;
    this.updateAt=performance.now();
    this.timeout=window.setTimeout(()=>{if(!this.view.frame&&socket.readyState===WebSocket.OPEN)socket.close();},14000);
    socket.onopen=()=>{
      try{
        // Reconnect into the exact active room if we already joined one!
        const activeCode=this.view.room?.code;
        const useReconnect=this.reconnectAttempts>0&&!!activeCode;
        this.send({
          type:'join',
          name:this.playerName,
          skin:this.playerSkin,
          skinId:this.playerSkinId,
          showHalo:this.playerShowHalo,
          outfit:this.playerOutfit,
          token:localStorage.getItem(key),
          mode:useReconnect?'join':(this.request?.mode??'public'),
          roomCode:useReconnect?activeCode:this.request?.roomCode,
          password:this.request?.password,
          roomName:this.request?.roomName,
          visibility:this.request?.visibility,
          maxPlayers:this.request?.maxPlayers,
        });
      }catch{socket.close();}
    };
    socket.onclose=e=>{
      if(this.stopped)return;
      // Intentional server rejection codes should NEVER auto-retry
      if(e.code===WS_CLOSE_CODES.DUPLICATE){this.view.error='duplicate';this.flush();return;}
      if(e.code===WS_CLOSE_CODES.ROOM_FULL){this.view.error='room_full';this.flush();return;}
      if(e.code===WS_CLOSE_CODES.ROOM_NOT_FOUND){this.view.error='room_not_found';this.flush();return;}
      if(e.code===WS_CLOSE_CODES.WRONG_PASSWORD){this.view.error='wrong_password';this.flush();return;}
      if(e.code===WS_CLOSE_CODES.SERVER_FULL){this.view.error='server_full';this.flush();return;}
      // Transient network hiccup: silently auto-reconnect up to 3 times before showing Connection Lost!
      if(this.view.frame&&this.reconnectAttempts<3){
        this.reconnectAttempts++;
        this.reconnectTimer=window.setTimeout(()=>this.connect(),900*this.reconnectAttempts);
        return;
      }
      this.view.error='offline';
      this.flush();
    };
    socket.onmessage=e=>{
      if(this.stopped)return;
      const m=JSON.parse(e.data);
      if(m.type==='welcome'){
        this.reconnectAttempts=0;
        this.view.error=undefined;
        if(m.room)this.view.room=m.room;
        try{localStorage.setItem(key,m.token)}catch{socket.close()}
        const qs=new URLSearchParams(window.location.search);
        if(qs.get('qa')==='fire'){
          this.send({type:'qa_fire'});
        }
        const devKey=qs.get('devcarpets');
        if(devKey){
          this.send({type:'dev_carpets',key:devKey});
          try{
            qs.delete('devcarpets');
            const cleanUrl=window.location.pathname+(qs.toString()?`?${qs.toString()}`:'')+window.location.hash;
            window.history.replaceState({},'',cleanUrl);
          }catch{/* ignore */}
        }
        this.flush();
        return;
      }
      if(m.type==='progression'&&m.data){
        this.view.progression=m.data as ProgressionSnapshot;
        if(m.event){
          this.view.progEvent={...(m.event as Omit<ProgressionEventMsg,'stamp'>),stamp:Date.now()};
        }
        this.flush();
        return;
      }
      if(m.type==='carpetUnlock'&&m.item==='carpet'){
        this.view.carpetUnlock={item:'carpet',stamp:Date.now()};
        this.fx('summit');
        this.flush();
        return;
      }
      if(m.type==='teleport'&&Array.isArray(m.p)){
        this.pendingTeleport={p:m.p,yaw:typeof m.yaw==='number'?m.yaw:Math.PI};
        this.localFlying=false;this.localAnchor=null;
        return;
      }
      if(m.type==='effect'){
        if(m.kind==='shock'){
          this.localShocked=Number(m.duration||2.5);
          this.localFlying=false;this.localAnchor=null;
        }else if(m.kind==='ragdoll'){
          this.localRagdoll=Number(m.duration||2.0);
          if(typeof m.shockDuration==='number'&&m.shockDuration>0){
            this.localShocked=Math.max(this.localShocked,m.shockDuration);
          }
          this.localFlying=false;this.localAnchor=null;
          if(Array.isArray(m.v)&&m.v.length===3){
            this.pendingRagdollVel=new T.Vector3(m.v[0],m.v[1],m.v[2]);
          }
        }
        return;
      }
      if(m.type==='frame'){
        this.reconnectAttempts=0;
        this.visibleIds.clear();
        for(const avatar of m.players)this.visibleIds.add(avatar.id);
        for(const [id,v] of this.visuals)if(!this.visibleIds.has(id)){v.dispose();this.visuals.delete(id);}
        this.view.frame=m;
        if(m.room)this.view.room=m.room;
        this.updateAt=performance.now();
        // Throttle React HUD re-renders to 4Hz (250ms) so WebGL stays buttery-smooth 60 FPS!
        const rKey=m.room?`${m.room.code}:${m.room.players}:${m.room.maxPlayers}`:'';
        if(rKey!==this.lastRoomSyncKey||this.updateAt-this.lastUI>250){
          this.lastRoomSyncKey=rKey;
          this.flush();
          this.lastUI=this.updateAt;
        }
        return;
      }
      if(m.type==='account'){
        this.view.account=m;
        this.localPickedCoins.clear();
        for(const cid of m.picked)this.localPickedCoins.add(cid);
        for(const c of this.tower.colliders){
          if(c.kind==='collectible'){
            const isPicked=this.localPickedCoins.has(c.id);
            c.collected=isPicked;
            c.active=!isPicked;
            if(c.mesh)c.mesh.visible=!isPicked;
          }
        }
      }
      if(m.type==='checkpoint'){this.tower.markCheckpointActivated(m.key,m.floor);this.fx('checkpoint');this.notice('checkpoint');}
      if(m.type==='coin'){
        if(!m.key||!this.soundedCoinIds.has(m.key)){
          if(m.key)this.soundedCoinIds.add(m.key);
          this.fx('coin');
        }
      }
      if(m.type==='note'){
        if(!['jump','land','ladder','bounce'].includes(m.message)){
          this.fx(m.message);
          this.notice(m.message);
        }
        if(m.message==='summit'){
          this.pendingSummitReset=true;
          this.tower.resetCheckpoints();
        }
      }
      this.flush();
    };
  }
  private flush(){this.publish({...this.view});}
  private notice(s:string){this.view.notice=s;this.view.stamp=Date.now();}
  send(m:object){if(this.socket.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(m));}
  use(targetId?:string){
    const now=performance.now();
    if(now-this.lastLocalUse<150)return;
    const f=this.view.frame;
    const item=f?.players.find(a=>a.id===f.id)?.equipped;
    if(!item)return;
    this.lastLocalUse=now;
    // Instant zero-latency local Flying Carpet takeoff/landing (supports BOTH Golden & Rainbow Carpets!)
    if(isCarpetItem(item)&&this.localShocked<=0&&this.localRagdoll<=0){
      const me=f?.players.find(a=>a.id===f.id);
      const inArena=me&&me.p[0]<-30;
      if(!inArena){
        this.localFlying=!this.localFlying;
        this.localFlyingGraceUntil=now+600;
        if(this.localFlying){
          this.pendingTakeoffBoost=true;
          this.fx('carpet');
        }
        this.flush();
      }
    }
    this.send(targetId?{type:'use',item,targetId}:{type:'use',item});
  }
  get localEquipped():Item|null{
    const f=this.view.frame;
    return f?.players.find(a=>a.id===f.id)?.equipped??null;
  }
  /**
   * Raycasts a screen tap/click (Mobile Touch or Desktop Click) against all remote players' 3D bodies
   * so tapping directly on a player with the Electric Taser equipped zaps them immediately!
   */
  pickRemotePlayer(clientX:number,clientY:number,camera:T.Camera,dom:HTMLElement):string|null{
    const f=this.view.frame;
    if(!f)return null;
    const me=f.players.find(a=>a.id===f.id);
    if(!me)return null;
    const rect=dom.getBoundingClientRect();
    if(rect.width<=0||rect.height<=0)return null;
    this.ndc.set(
      ((clientX-rect.left)/rect.width)*2-1,
      -((clientY-rect.top)/rect.height)*2+1
    );
    this.raycaster.setFromCamera(this.ndc,camera);
    let bestId:string|null=null;
    let bestDist=Infinity;
    for(const a of f.players){
      if(a.id===f.id)continue;
      const v=this.visuals.get(a.id);
      const p=v?v.rig.root.position:this.dest.fromArray(a.p);
      // Player distance limit (matches server 15.5m range)
      const dx=p.x-me.p[0],dy=p.y-me.p[1],dz=p.z-me.p[2];
      if(dx*dx+dy*dy+dz*dz>16*16)continue;
      // Generous finger-friendly sphere around character torso & head
      this.sphere.center.set(p.x,p.y+1.05,p.z);
      this.sphere.radius=1.05;
      const hitPt=this.raycaster.ray.intersectSphere(this.sphere,this.aim);
      if(hitPt){
        const camDist=hitPt.distanceTo(this.raycaster.ray.origin);
        if(camDist<bestDist){
          bestDist=camDist;
          bestId=a.id;
        }
      }
    }
    return bestId;
  }
  draw(dt:number,rig:CharacterMesh,camera?:T.Camera){const f=this.view.frame;if(!f)return;
    const viewerPos=this.renderPosition;
    let frustum:T.Frustum|undefined;
    if(camera){
      this._projScreenMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._projScreenMatrix);
      frustum=this._frustum;
    }
    // Stagger new remote avatar instantiation (max 1 per frame) so joining a busy Lobby NEVER drops FPS!
    let createdRemoteThisFrame=false;
    for(const a of f.players){
      const isMe=a.id===f.id;
      let visual=this.visuals.get(a.id);
      if(!visual){
        if(!isMe&&createdRemoteThisFrame)continue;
        visual=new Visual(this.scene,a,isMe?rig:undefined);
        this.visuals.set(a.id,visual);
        if(!isMe)createdRemoteThisFrame=true;
      }
      visual.draw(a,dt,this.scene,this.displayTime,this.sampleAge,viewerPos,frustum,isMe?this.localFlying:undefined,(item,pos)=>{
        this.fx(`slapFx:${item}:${pos[0].toFixed(1)},${pos[1].toFixed(1)},${pos[2].toFixed(1)}`);
      });
    }
  }
  tick(
    dt:number,
    p:PlayerController,
    input:InputState,
    yaw:number,
    camera:T.Camera,
    shiftLock=false,
    localEvents?:PlayerEvents
  ){
    const now=performance.now();
    this.jumpPending ||= input.jumpJustPressed;
    if(input.respawnJustPressed){
      p.respawnAtCheckpoint('checkpoint','manual',localEvents??this.noopEvents);
      this.localFlying=false;this.localAnchor=null;
      this.send({type:'respawn'});
    }

    if(this.pendingSummitReset){
      this.pendingSummitReset=false;
      p.resetRun();
      this._prevLocalPos.copy(p.position);
      this.renderPosition.copy(p.position);
      this.localFlying=false;this.localAnchor=null;
      this.localPickedCoins.clear();
      this.soundedCoinIds.clear();
      this.tower.resetCheckpoints();
      this.tower.resetCollectibles();
    }

    // Apply server-triggered teleports (Slap Portal / Return Warp / Summit Reset)
    if(this.pendingTeleport){
      p.position.fromArray(this.pendingTeleport.p);
      this._prevLocalPos.copy(p.position);
      this.renderPosition.copy(p.position);
      p.velocity.set(0,0,0);
      p.facingYaw=this.pendingTeleport.yaw;
      p.grounded=true;p.groundCollider=null;p.isClimbing=false;p.activeLadder=null;
      this.pendingTeleport=null;
      this.stall.g.visible=p.position.x > -30;
      this.court.visible=p.position.x < -25;
    }

    if(this.pendingTakeoffBoost){
      this.pendingTakeoffBoost=false;
      p.velocity.y=Math.max(p.velocity.y,4.2);
      p.grounded=false;
      p.groundCollider=null;
    }

    const f=this.view.frame;
    const meAvatar=f?.players.find(pl=>pl.id===f.id);

    // Sync tool toggle state (Carpet / Grappling Hook) smoothly from server tool activation
    if(meAvatar){
      if(!isCarpetItem(meAvatar.equipped))this.localFlying=false;
      else if(now>=this.localFlyingGraceUntil&&meAvatar.flying!==this.localFlying)this.localFlying=meAvatar.flying;
      if(meAvatar.anchor){
        if(!this.localAnchor){
          this.localAnchor=new T.Vector3().fromArray(meAvatar.anchor);
          this.localAnchorPull=2.2;
        }
      }else{
        this.localAnchor=null;
      }
      if((meAvatar.shocked??0)>this.localShocked)this.localShocked=meAvatar.shocked??0;
      if((meAvatar.ragdoll??0)>this.localRagdoll)this.localRagdoll=meAvatar.ragdoll??0;
    }

    // Apply Slap Ragdoll knockback impulse immediately on impact
    if(this.pendingRagdollVel){
      p.velocity.copy(this.pendingRagdollVel);
      p.grounded=false;
      p.groundCollider=null;
      this.pendingRagdollVel=null;
    }

    // =========================================================================
    // 100% LOCAL CLIENT-AUTHORITATIVE 120Hz MOVEMENT (ZERO LAG, ZERO RUBBER-BAND!)
    // Steps moving platforms INSIDE the 120Hz loop — 100% identical to Local Solo Play!
    // =========================================================================
    const physStep=1/120;
    this.physicsAcc=Math.min(0.08,this.physicsAcc+dt);
    const inArena=p.position.x < -30;
    const events=localEvents??this.noopEvents;
    if(this._boundEvents!==events||!this._onlineEvents){
      this._boundEvents=events;
      this._onlineEvents={
        onJump:(pos)=>events.onJump(pos),
        onLand:(pos,spd)=>events.onLand(pos,spd),
        onBounce:(pos)=>events.onBounce(pos),
        onLadderStep:(pos)=>events.onLadderStep(pos),
        onWallBump:()=>events.onWallBump(),
        onCollectCoin:(c)=>{
          // Instant zero-latency visual + audio feedback; server economy credits authoritative wallet!
          if(!this.localPickedCoins.has(c.id)){
            this.localPickedCoins.add(c.id);
          }
          if(!this.soundedCoinIds.has(c.id)){
            this.soundedCoinIds.add(c.id);
            this.fx('coin');
          }
        },
        onFallRespawn:(pos,reason)=>{
          this.localFlying=false;this.localAnchor=null;
          events.onFallRespawn(pos,reason);
        },
        onCheckpoint:(id,fl,pos)=>events.onCheckpoint(id,fl,pos),
        onVictory:()=>{},
        onZoneEffect:(zone,pos)=>events.onZoneEffect?.(zone,pos),
      };
    }
    const onlineEvents=this._onlineEvents;
    const equippedItem=meAvatar?.equipped??null;
    const activeCarpetSpec=this.localFlying&&isCarpetItem(equippedItem)?CARPET_SPECS[equippedItem]:null;

    let steps=0;
    while(this.physicsAcc>=physStep&&steps<8){
      this._prevLocalPos.copy(p.position);
      this.physicsAcc-=physStep;
      steps++;
      this.displayTime+=physStep;
      this.tower.stepObstacles(this.displayTime);
      this.localShocked=Math.max(0,this.localShocked-physStep);
      this.localRagdoll=Math.max(0,this.localRagdoll-physStep);

      let stepInput:InputState;
      if(this.blocked){
        stepInput=this._zeroInput;
      }else{
        const si=this._stepInput;
        si.moveX=input.moveX;
        si.moveZ=input.moveZ;
        si.sprint=input.sprint;
        si.camDeltaX=input.camDeltaX;
        si.camDeltaY=input.camDeltaY;
        si.camZoomDelta=input.camZoomDelta;
        si.resetCameraJustPressed=input.resetCameraJustPressed;
        si.respawnJustPressed=input.respawnJustPressed;
        si.jumpJustPressed=this.jumpPending;
        si.jumpPressed=input.jumpPressed||this.up;
        si.flyDownPressed=input.flyDownPressed||this.down;
        stepInput=si;
      }
      this.jumpPending=false;

      if(inArena){
        if(this.localShocked>0){
          p.velocity.x=0;p.velocity.z=0;if(p.velocity.y>0)p.velocity.y=0;
          p.velocity.y-=32*physStep;p.position.addScaledVector(p.velocity,physStep);
          if(p.position.y<=0){p.position.y=0;p.velocity.y=0;p.grounded=true;}else p.grounded=false;
        }else if(this.localRagdoll>0){
          const damp=Math.exp(-(p.grounded?3.4:0.4)*physStep);
          p.velocity.x*=damp;p.velocity.z*=damp;p.velocity.y-=32*physStep;
          p.position.addScaledVector(p.velocity,physStep);
          const edge=18-.55;
          if(p.position.x<-62-edge){p.position.x=-62-edge;p.velocity.x=Math.abs(p.velocity.x)*0.55;}
          else if(p.position.x>-62+edge){p.position.x=-62+edge;p.velocity.x=-Math.abs(p.velocity.x)*0.55;}
          if(p.position.z<-edge){p.position.z=-edge;p.velocity.z=Math.abs(p.velocity.z)*0.55;}
          else if(p.position.z>edge){p.position.z=edge;p.velocity.z=-Math.abs(p.velocity.z)*0.55;}
          if(p.position.y<=0){
            p.position.y=0;
            if(p.velocity.y<-3.2){p.velocity.y=-p.velocity.y*0.36;p.grounded=false;}
            else{p.velocity.y=0;p.grounded=true;}
          }else p.grounded=false;
        }else{
          const mx=stepInput.moveZ*Math.sin(yaw)-stepInput.moveX*Math.cos(yaw);
          const mz=stepInput.moveZ*Math.cos(yaw)+stepInput.moveX*Math.sin(yaw);
          const spd=(stepInput.sprint?10.2:7.4)/Math.max(1,Math.hypot(mx,mz));
          const b=1-Math.exp(-(p.grounded?15:2.5)*physStep);
          p.velocity.x+=(mx*spd-p.velocity.x)*b;
          p.velocity.z+=(mz*spd-p.velocity.z)*b;
          if(shiftLock)p.facingYaw=yaw;
          else if(mx*mx+mz*mz>.01)p.facingYaw=Math.atan2(mx,mz);
          if(stepInput.jumpJustPressed&&p.grounded){
            p.velocity.y=13.6;p.grounded=false;
            events.onJump(p.position.clone());
          }
          const wasGrounded=p.grounded;
          const prevVy=p.velocity.y;
          p.velocity.y-=32*physStep;
          p.position.addScaledVector(p.velocity,physStep);
          const edge=18-.55;
          p.position.x=-62+Math.max(-edge,Math.min(edge,p.position.x+62));
          p.position.z=Math.max(-edge,Math.min(edge,p.position.z));
          if(p.position.y<=0){
            p.position.y=0;p.velocity.y=0;p.grounded=true;
            if(!wasGrounded&&prevVy<-4)events.onLand(p.position.clone(),Math.abs(prevVy));
          }else p.grounded=false;
        }
        p.groundBelowY=0;
      }else{
        if(this.localRagdoll>0){
          // Tower-wide physical ragdoll knockback tumble!
          p.speedMultiplier=1.0;
          const damp=Math.exp(-(p.grounded?3.2:0.35)*physStep);
          p.velocity.x*=damp;p.velocity.z*=damp;
          p.step(physStep,this._zeroInput,yaw,this.tower.colliders,'checkpoint',onlineEvents);
        }else if(this.localShocked>0){
          p.speedMultiplier=1.0;
          p.velocity.x=0;p.velocity.z=0;if(p.velocity.y>0)p.velocity.y=0;
          p.step(physStep,this._zeroInput,yaw,this.tower.colliders,'checkpoint',onlineEvents);
        }else{
          if(this.localAnchor){
            this._anchorDelta.copy(this.localAnchor).sub(p.position);this._anchorDelta.y-=1;
            if((this.localAnchorPull-=physStep)<=0||this._anchorDelta.length()<1.15){
              this.localAnchor=null;
            }else{
              p.velocity.copy(this._anchorDelta.normalize().multiplyScalar(19));
              p.grounded=false;
            }
          }
          if(this.localFlying&&activeCarpetSpec){
            p.speedMultiplier=activeCarpetSpec.speedMultiplier;
            const vSpd=activeCarpetSpec.verticalSpeed;
            const targetVy=stepInput.jumpPressed?vSpd:stepInput.flyDownPressed?-vSpd:p.position.y<.65?2.2:0;
            p.velocity.y+=(targetVy-p.velocity.y)*.12+32*physStep;
            p.grounded=false;
          }else{
            p.speedMultiplier=1.0;
          }
          p.step(physStep,stepInput,yaw,this.tower.colliders,'checkpoint',onlineEvents);
          if(shiftLock&&!p.isClimbing)p.facingYaw=yaw;
          if(p.position.y>325){p.position.y=325;p.velocity.y=0;}
        }
      }
    }

    p.isSprinting=Math.hypot(p.velocity.x,p.velocity.z)>8;
    // Smooth sub-step visual interpolation prevents 120Hz/60Hz character & camera micro-judder!
    const alpha=Math.max(0,Math.min(1,this.physicsAcc/physStep));
    if(steps>0&&this._prevLocalPos.distanceToSquared(p.position)<9){
      this.renderPosition.lerpVectors(this._prevLocalPos,p.position,alpha);
    }else{
      this.renderPosition.copy(p.position);
    }
    // Update visual effects once per render frame (coins, sky realm, bounce rings, shop stall)
    this.tower.updateEffects(dt,this.displayTime);
    this.stall.g.visible=p.currentFloor<2 && p.position.x > -30 && p.position.x < 30;
    this.court.visible=p.position.x < -25;
    this.fireObby.gateGroup.visible=p.currentFloor<2 && p.position.x > -30 && p.position.x < 30;
    this.fireObby.arenaGroup.visible=p.position.x > 30;
    if(this.stall.g.visible)this.stall.tick(this.displayTime);
    if(this.fireObby.gateGroup.visible||this.fireObby.arenaGroup.visible)this.fireObby.update(this.displayTime);
    if(inFireSlapZone(p.position.x,p.position.y,p.position.z)&&p.position.y<-2.2){
      p.position.set(FIRE_START_POS[0],FIRE_START_POS[1],FIRE_START_POS[2]);
      p.velocity.set(0,0,0);p.grounded=true;p.groundCollider=null;p.facingYaw=Math.PI;
    }

    // Report clean local state to server at 20Hz (50ms) so other players see us smoothly!
    if(now>=this.next){
      this.next=now+50;
      this.send({
        type:'state',
        p:[Number(p.position.x.toFixed(3)),Number(p.position.y.toFixed(3)),Number(p.position.z.toFixed(3))],
        v:[Number(p.velocity.x.toFixed(2)),Number(p.velocity.y.toFixed(2)),Number(p.velocity.z.toFixed(2))],
        yaw:Number(p.facingYaw.toFixed(3)),
        ground:p.grounded,
        climbing:p.isClimbing,
        flying:this.localFlying,
        anchor:this.localAnchor?[Number(this.localAnchor.x.toFixed(2)),Number(this.localAnchor.y.toFixed(2)),Number(this.localAnchor.z.toFixed(2))]:null,
        floor:p.currentFloor,
        cp:p.checkpointFloor,
        falls:p.falls,
        aim:camera.getWorldDirection(this.aim).toArray().map(n=>Number(n.toFixed(3))),
        paused:this.blocked,
      });
    }

    if(f){
      this.sampleAge=Math.max(0,Math.min(.06,(now-this.updateAt)/1000));
      if(!document.hidden&&now-this.updateAt>20000&&this.socket.readyState===WebSocket.OPEN){
        this.socket.close();
      }
    }
  }
  dispose(){
    this.stopped=true;
    if(this.timeout!==null)clearTimeout(this.timeout);
    if(this.reconnectTimer!==null)clearTimeout(this.reconnectTimer);
    this.socket.close();
    this.visuals.forEach(v=>v.dispose());
    this.stall.g.visible=false;
    this.court.visible=false;
    this.fireObby.gateGroup.visible=false;
    this.fireObby.arenaGroup.visible=false;
    this.scene.remove(this.stall.g,this.court,this.fireObby.gateGroup,this.fireObby.arenaGroup);
    release(this.stall.g);
    release(this.court);
    this.fireObby.dispose();
  }
}
