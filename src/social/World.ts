import * as T from 'three';
import {CharacterMesh} from '../game/CharacterMesh';
import type {BuiltTower} from '../game/TowerBuilder';
import type {PlayerController} from '../game/PlayerController';
import type {InputState} from '../types/game';
import type {Account,Avatar,Frame,Item,JoinErrorCode,JoinRequest,RoomState} from './protocol';
import {plaque,release,shop,toolModel,glassCourt} from './models';
import {arena,WS_CLOSE_CODES} from './protocol';

export type View={frame?:Frame;account?:Account;room?:RoomState;error?:JoinErrorCode;notice?:string;stamp?:number};
class Visual {
  private goal=new T.Vector3();
  private handPoint=new T.Vector3();
  rig:CharacterMesh; label?:T.Sprite; labelName=''; hand?:T.Group; carpet?:T.Group; rope?:T.Line; zapCyan?:T.Line; zapYellow?:T.Line;
  equipped:Item|null=null; swing=0;hit=0;animation=0;local:boolean;
  carpetPitch=0; carpetRoll=0; prevYaw=0;
  constructor(scene:T.Scene,a:Avatar,local?:CharacterMesh){
    this.local=!!local;this.rig=local??new CharacterMesh(scene,a.skin);
    if(!local){this.rig.root.position.fromArray(a.p);this.labelName=a.name;this.label=plaque(a.name);this.label.position.y=2.5;this.rig.root.add(this.label);}
  }
  clear(){if(this.hand)release(this.hand);if(this.carpet)release(this.carpet);
    if(this.rope){this.rope.geometry.dispose();(this.rope.material as T.Material).dispose();this.rope.removeFromParent();}
    if(this.zapCyan){this.zapCyan.geometry.dispose();(this.zapCyan.material as T.Material).dispose();this.zapCyan.removeFromParent();}
    if(this.zapYellow){this.zapYellow.geometry.dispose();(this.zapYellow.material as T.Material).dispose();this.zapYellow.removeFromParent();}
    this.hand=this.carpet=this.rope=this.zapCyan=this.zapYellow=undefined;
  }
  dispose(){this.clear();if(this.label)release(this.label);if(!this.local)this.rig.dispose();}
  draw(a:Avatar,dt:number,scene:T.Scene,t:number,age:number){
    if(!this.local){
      if(this.labelName!==a.name){
        if(this.label)release(this.label);
        this.labelName=a.name;this.label=plaque(a.name);this.label.position.y=2.5;this.rig.root.add(this.label);
      }
      const pos=this.rig.root.position,goal=this.goal.fromArray(a.p);
      goal.x+=a.v[0]*age;goal.y+=a.v[1]*age;goal.z+=a.v[2]*age;
      pos.lerp(goal,pos.distanceTo(goal)>4?1:1-Math.exp(-dt*22));
      const yaw=this.rig.root.rotation.y,delta=a.yaw-yaw;
      const facing=yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*24));
      const speed=Math.hypot(a.v[0],a.v[2]);
      this.rig.update(dt,pos,facing,speed,a.v[1],a.ground,a.ground?pos.y:null,a.climbing,a.v[1],speed>8,false,a.flying,a.shocked??0,a.ragdoll??0);
    }
    if(this.equipped!==a.equipped){this.clear();this.equipped=a.equipped;
      if(a.equipped==='carpet'){this.carpet=toolModel('carpet');this.rig.root.add(this.carpet);}
      else if(a.equipped==='taser'){this.hand=toolModel('taser');this.hand.scale.setScalar(.86);this.hand.position.set(0,-.26,.24);this.hand.rotation.set(0.08,0,0);this.rig.toolHand.add(this.hand);}
      else if(a.equipped){this.hand=toolModel(a.equipped);this.hand.scale.setScalar(.76);this.hand.position.set(0,-.32,.31);this.hand.rotation.x=1.45;this.rig.toolHand.add(this.hand);}
    }
    if(this.hand&&this.equipped==='taser'){
      const arcs=this.hand.getObjectByName('taserArcs');
      if(arcs){arcs.visible=this.animation>0||!!a.zapTarget||(Math.floor(t*12)%3===0);arcs.rotation.z=t*18;}
    }
    if(this.swing!==a.swing){this.swing=a.swing;this.animation=.44;}
    if(this.hit!==a.hit){this.hit=a.hit;this.rig.triggerHurtFlash();}
    if(this.animation>0){this.rig.swingTool(1 - this.animation / 0.44);this.animation=Math.max(0,this.animation-dt);}
    if(this.carpet){
      this.carpet.visible=a.flying;
      if(a.flying){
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
      } else {
        this.carpetPitch = 0;
        this.carpetRoll = 0;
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
  private readonly url:string;
  private readonly playerName:string;
  private readonly playerSkin:string;
  private readonly request?:JoinRequest;
  private readonly fx:(s:string)=>void;
  private socket!:WebSocket;private visuals=new Map<string,Visual>();private stall=shop();private scene:T.Scene;
  private tower:BuiltTower;private publish:(v:View)=>void;private next=0;private edge=false;private stopped=false;
  private clock=0;private updateAt=0;private timeout:number|null=null;private lastUI=0;
  view:View={};down=false;up=false;blocked=false;
  private readonly noopEvents = {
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
    request?:JoinRequest
  ){
    this.url=url;this.playerName=name;this.playerSkin=skin;this.request=request;this.fx=fx;
    this.scene=scene;this.tower=tower;this.publish=publish;scene.add(this.stall.g,this.court);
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
        this.flush();
        return;
      }
      if(m.type==='frame'){
        this.reconnectAttempts=0;
        this.visibleIds.clear();
        for(const avatar of m.players)this.visibleIds.add(avatar.id);
        for(const [id,v] of this.visuals)if(!this.visibleIds.has(id)){v.dispose();this.visuals.delete(id);}
        this.view.frame=m;
        if(m.room)this.view.room=m.room;
        this.clock=m.time;this.updateAt=performance.now();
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
        this.view.account=m;const picked=new Set(m.picked);
        for(const c of this.tower.colliders)if(c.kind==='collectible'&&c.mesh)c.mesh.visible=!picked.has(c.id);
      }
      if(m.type==='checkpoint'){this.tower.markCheckpointActivated(m.key,m.floor);this.fx('checkpoint');this.notice('checkpoint');}
      if(m.type==='coin')this.fx('coin');
      if(m.type==='note'){
        this.fx(m.message);
        if(!['jump','land','ladder','bounce'].includes(m.message))this.notice(m.message);
        if(m.message==='summit')this.tower.resetCheckpoints();
      }
      this.flush();
    };
  }
  private flush(){this.publish({...this.view});}
  private notice(s:string){this.view.notice=s;this.view.stamp=Date.now();}
  send(m:object){if(this.socket.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(m));}
  use(targetId?:string){
    const f=this.view.frame;
    const item=f?.players.find(a=>a.id===f.id)?.equipped;
    if(item)this.send(targetId?{type:'use',item,targetId}:{type:'use',item});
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
  draw(dt:number,rig:CharacterMesh){const f=this.view.frame;if(!f)return;
    for(const a of f.players){let visual=this.visuals.get(a.id);if(!visual){visual=new Visual(this.scene,a,a.id===f.id?rig:undefined);this.visuals.set(a.id,visual);}
      visual.draw(a,dt,this.scene,this.displayTime,this.sampleAge);}
  }
  tick(dt:number,p:PlayerController,input:InputState,yaw:number,camera:T.Camera,shiftLock=false){
    const now=performance.now();
    this.edge ||= input.jumpJustPressed;
    this.jumpPending ||= input.jumpJustPressed;
    if(input.respawnJustPressed)this.send({type:'respawn'});
    if(now>=this.next){
      this.next=now+33;
      this.send({type:'input',x:input.moveX,z:input.moveZ,jump:input.jumpPressed||this.up,edge:this.edge,down:this.down||input.flyDownPressed,run:input.sprint,lock:shiftLock,yaw,aim:camera.getWorldDirection(this.aim).toArray(),paused:this.blocked});
      this.edge=false;
    }
    const f=this.view.frame;if(!f)return;
    // Generous 18s timeout (ignored while tab is backgrounded) so normal latency jitter NEVER kills the socket!
    if(!document.hidden&&now-this.updateAt>18000&&this.socket.readyState===WebSocket.OPEN){
      this.socket.close();
      return;
    }
    const estimate=this.clock+Math.min(.09,(now-this.updateAt)/1000);
    const drift=estimate-(this.displayTime+dt);
    this.displayTime=Math.abs(drift)>.2?estimate:Math.min(this.clock+.09,this.displayTime+dt+Math.max(-dt*.2,Math.min(dt*.2,drift*.12)));
    const t=this.displayTime;
    this.sampleAge=Math.max(0,Math.min(.06,t-this.clock));
    this.tower.updateDynamic(dt,t);this.stall.g.visible=p.currentFloor<2;this.stall.tick(t);

    const a=f.players.find(pl=>pl.id===f.id);if(!a)return;
    const dest=this.dest.fromArray(a.p);
    dest.x+=a.v[0]*this.sampleAge;dest.y+=a.v[1]*this.sampleAge;dest.z+=a.v[2]*this.sampleAge;

    const inArena=arena(a.p);
    const teleported=inArena!==(p.position.x < -30) || p.position.distanceTo(dest)>5.5;
    const serverForced=(a.shocked??0)>0 || (a.ragdoll??0)>0 || !!a.anchor;

    if(teleported){
      p.position.copy(dest);
      p.velocity.fromArray(a.v);
      p.facingYaw=a.yaw;
      p.grounded=a.ground;
      p.isClimbing=a.climbing;
      this.stall.g.visible=!inArena;
    }else if(serverForced){
      // Server-authoritative slap ragdoll, electric shock freeze, or grappling hook pull
      p.position.lerp(dest,1-Math.exp(-dt*24));
      p.velocity.fromArray(a.v);
      p.facingYaw=a.yaw;
      p.grounded=a.ground;
      p.isClimbing=a.climbing;
    }else if(!this.blocked){
      // =========================================================================
      // TRUE 0ms CLIENT-SIDE PREDICTION + GENTLE SERVER RECONCILIATION!
      // Controls respond INSTANTLY (identical to local Solo play even at 200ms ping!)
      // =========================================================================
      const physStep=1/120;
      this.physicsAcc=Math.min(0.08,this.physicsAcc+dt);
      let steps=0;
      while(this.physicsAcc>=physStep&&steps<6){
        this.physicsAcc-=physStep;
        steps++;
        const stepInput:InputState={
          ...input,
          jumpJustPressed:this.jumpPending,
          jumpPressed:input.jumpPressed||this.up,
          flyDownPressed:input.flyDownPressed||this.down,
        };
        this.jumpPending=false;
        if(inArena){
          const mx=stepInput.moveZ*Math.sin(yaw)-stepInput.moveX*Math.cos(yaw);
          const mz=stepInput.moveZ*Math.cos(yaw)+stepInput.moveX*Math.sin(yaw);
          const spd=(stepInput.sprint?10.2:7.4)/Math.max(1,Math.hypot(mx,mz));
          const b=1-Math.exp(-(p.grounded?15:2.5)*physStep);
          p.velocity.x+=(mx*spd-p.velocity.x)*b;
          p.velocity.z+=(mz*spd-p.velocity.z)*b;
          if(shiftLock)p.facingYaw=yaw;
          else if(mx*mx+mz*mz>.01)p.facingYaw=Math.atan2(mx,mz);
          if(stepInput.jumpJustPressed&&p.grounded){p.velocity.y=13.6;p.grounded=false;}
          p.velocity.y-=32*physStep;
          p.position.addScaledVector(p.velocity,physStep);
          const edge=18-.55;
          p.position.x=-62+Math.max(-edge,Math.min(edge,p.position.x+62));
          p.position.z=Math.max(-edge,Math.min(edge,p.position.z));
          if(p.position.y<=0){p.position.y=0;p.velocity.y=0;p.grounded=true;}
        }else{
          if(a.flying){
            const targetVy=stepInput.jumpPressed?9.0:stepInput.flyDownPressed?-9.0:p.position.y<.65?2.2:0;
            p.velocity.y+=(targetVy-p.velocity.y)*.12+32*physStep;
            p.grounded=false;
          }
          p.step(physStep,stepInput,yaw,this.tower.colliders,'checkpoint',this.noopEvents);
          if(shiftLock&&!p.isClimbing)p.facingYaw=yaw;
          if(p.position.y>325){p.position.y=325;p.velocity.y=0;}
        }
      }
      // Smoothly reconcile small drift toward authoritative server without snapping or fighting player input!
      const err=p.position.distanceTo(dest);
      if(err>0.45){
        const pullRate=err>2.4?12:5.5;
        p.position.lerp(dest,1-Math.exp(-dt*pullRate));
      }
    }

    p.currentFloor=f.floor;p.checkpointFloor=f.cp;p.falls=f.falls;
    p.isSprinting=Math.hypot(p.velocity.x,p.velocity.z)>8;
    p.groundBelowY=p.grounded?p.position.y:p.groundBelowY;
  }
  dispose(){
    this.stopped=true;
    if(this.timeout!==null)clearTimeout(this.timeout);
    if(this.reconnectTimer!==null)clearTimeout(this.reconnectTimer);
    this.socket.close();
    this.visuals.forEach(v=>v.dispose());
    release(this.stall.g);
    release(this.court);
  }
}
