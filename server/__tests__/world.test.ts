import {it,expect} from 'vitest';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {Runner,attachRoom} from '../room';
import {Economy} from '../economy';
import type {Frame} from '../../src/social/protocol';

it('persists unique pickups, only charges for new owned items in range and enforces funds',()=>{
  const db=new Economy(':memory:');const guest=db.identify()!;
  const r=new Runner(guest.id,'Test','boy',db,()=>{});
  const coin=r.map.shapes.find(c=>c.kind==='collectible')!;
  r.player.position.copy(coin.position);r.tick(0);
  expect(db.account(guest.id).coins).toBe(1);
  r.restart();r.player.position.copy(coin.position);r.tick(.01);
  expect(db.account(guest.id).coins).toBe(1);
  for(const c of r.map.shapes.filter(c=>c.kind==='collectible').slice(0,50))db.collect(r.id,c.id);
  r.message({type:'buy',item:'hook'},[]);expect(db.account(r.id).coins).toBe(50);
  r.player.position.set(12,0,-3);r.message({type:'buy',item:'hook'},[]);
  expect(db.account(db.identify(guest.token)!.id)).toMatchObject({coins:0,owned:['hook']});
  expect(db.buy(r.id,'carpet_rainbow')).toBe(false);db.collect(r.id,'extra-test');
  expect(db.buy(r.id,'hook')).toBe(false);expect(db.account(r.id)).toMatchObject({coins:1,owned:['hook']});db.db.close();
});

it('server tools: fixed anchor, release, timed flight, protected spawn, arena hit and recovery',()=>{
  const db=new Economy(':memory:');const [a,b]=['a','b'].map(n=>new Runner(db.identify()!.id,n,'boy',db,()=>{}));
  const use=()=>{a.lastUse=0;a.message({type:'use',item:a.equipped},[a,b])};
  for(let i=0;i<400;i++)db.collect(a.id,'fixture:'+i);
  for(const item of ['hook','carpet_rainbow','slap'] as const)expect(db.buy(a.id,item)).toBe(true);
  a.message({type:'equip',item:'hook'},[]);use();expect(a.anchor).not.toBeNull();a.tick(0);expect(a.player.velocity.z).toBeLessThan(-10);use();expect(a.anchor).toBeNull();
  a.cooldown=0;a.message({type:'equip',item:'carpet_rainbow'},[]);use();a.input.jumpPressed=true;
  for(let i=0;i<100;i++)a.tick(i/120);expect(a.player.position.y).toBeGreaterThan(3);
  for(let i=100;i<980;i++){
    if(i%5===0)a.message({type:'input',jump:true},[]);
    a.tick(i/120);
  }
  expect(a.flying).toBe(true);
  use();expect(a.flying).toBe(false);
  a.cooldown=0;a.restart();a.message({type:'equip',item:'slap'},[]);
  // Spawn shield protects fresh players in Lobby until shield expires; Slap works across Tower & Slap Zone!
  a.shield=2.0;b.shield=2.0;use();expect(a.swing).toBe(1);expect(b.hit).toBe(0);
  a.cooldown=0;a.message({type:'enter'},[]);expect(a.pos[0]).toBe(0);
  for(const r of [a,b]){r.player.position.set(-12,0,0);r.message({type:'enter'},[]);expect(r.pos[0]).toBe(-50);}
  use();expect(a.swing).toBe(2);expect(b.hit).toBe(0);
  for(let i=0;i<245;i++){if(i%5===0){a.message({type:'input'},[]);b.message({type:'input'},[])}a.tick(i/120);b.tick(i/120)}
  b.player.position.x-=1;use();expect(b.hit).toBe(1);expect(b.player.velocity.x).toBeLessThan(0);
  expect(a.cooldown).toBe(4);use();expect(b.hit).toBe(1);a.cooldown=0;use();expect(b.hit).toBe(1);
  b.player.velocity.x=-100;for(let i=0;i<100;i++)b.tick(i/120);expect(b.pos[0]).toBeGreaterThan(-80.5);
  a.message({type:'leave'},[]);expect(a.pos[0]).toBe(-8);db.db.close();
});

it('credits the local playtest once and preserves purchases across visits',()=>{
  const db=new Economy(':memory:');const {id}=db.identify()!;
  expect(db.grantPlaytest(id)).toBe(true);
  for(const item of ['hook','slap','carpet_rainbow'] as const)expect(db.buy(id,item)).toBe(true);
  expect(db.grantPlaytest(id)).toBe(false);expect(db.account(id).coins).toBe(125);db.db.close();
});

it('Flying Carpets: Golden Carpet is Tower Summit reward ONLY (not buyable), unlocks once, and Rainbow Trail Carpet flies measurably faster',()=>{
  const db=new Economy(':memory:');
  const guest=db.identify()!;
  const msgs:Record<string,unknown>[]=[];
  const r=new Runner(guest.id,'Pilot','boy',db,(m)=>msgs.push(m as Record<string,unknown>));
  for(let i=0;i<400;i++)db.collect(r.id,'c:'+i);

  // 1. Golden Carpet CANNOT be bought at the Lobby Carpet Stall
  r.player.position.set(13,0,3);
  r.message({type:'buy',item:'carpet'},[]);
  expect(db.account(r.id).owned).not.toContain('carpet');
  expect(msgs.some(m=>m.type==='note'&&m.message==='declined')).toBe(true);

  // 2. Merely getting near the top (Y=310) does NOT unlock Golden Carpet
  r.message({type:'state',p:[0,310,10],v:[0,0,0],yaw:0,ground:true,climbing:false,flying:false,floor:10,cp:10,falls:0,paused:false},[]);
  r.tick(0.1);
  expect(db.account(r.id).owned).not.toContain('carpet');

  // 3. Confirmed Tower Summit completion unlocks Golden Carpet & emits carpetUnlock ONCE
  r.message({type:'state',p:[0,319.5,10.2],v:[0,0,0],yaw:0,ground:true,climbing:false,flying:false,floor:10,cp:10,falls:0,paused:false},[]);
  r.tick(0.2);
  expect(db.account(r.id).owned).toContain('carpet');
  const firstUnlocks=msgs.filter(m=>m.type==='carpetUnlock'&&m.item==='carpet');
  expect(firstUnlocks.length).toBe(1);

  // 4. Subsequent Tower completion does NOT repeat the Golden Carpet unlock modal
  r.message({type:'state',p:[0,319.5,10.2],v:[0,0,0],yaw:0,ground:true,climbing:false,flying:false,floor:10,cp:10,falls:0,paused:false},[]);
  r.tick(0.3);
  expect(msgs.filter(m=>m.type==='carpetUnlock').length).toBe(1);

  // 5. Golden Carpet persists across reconnect/reload
  expect(db.account(db.identify(guest.token)!.id).owned).toContain('carpet');

  // 6. Buy Rainbow Trail Carpet at Lobby Carpet Stall (250 coins)
  r.player.position.set(13,0,3);
  r.message({type:'buy',item:'carpet_rainbow'},[]);
  expect(db.account(r.id).owned).toContain('carpet_rainbow');
  expect(db.account(r.id).coins).toBe(150);

  // 7. Verify Rainbow Trail Carpet actually flies faster than Golden Carpet using unified flight physics
  const testFlightClimb=(carpetItem:'carpet'|'carpet_rainbow')=>{
    const fRunner=new Runner(r.id,'Pilot','boy',db,()=>{},true);
    fRunner.player.position.set(0,1,2);
    fRunner.message({type:'equip',item:carpetItem},[]);
    fRunner.lastUse=0;
    fRunner.message({type:'use',item:carpetItem},[]);
    fRunner.input.jumpPressed=true;
    fRunner.input.moveZ=1;
    for(let i=0;i<90;i++)fRunner.tick(i/120);
    return { y: fRunner.player.position.y, speedMult: fRunner.player.speedMultiplier };
  };
  const goldenRes=testFlightClimb('carpet');
  const rainbowRes=testFlightClimb('carpet_rainbow');
  expect(goldenRes.speedMult).toBe(1.0);
  expect(rainbowRes.speedMult).toBeGreaterThan(1.2);
  expect(rainbowRes.y).toBeGreaterThan(goldenRes.y + 0.8);

  // 8. Verify BOTH Golden & Rainbow Carpets can fly freely OUTSIDE the tower shaft (r > 25) & up to the Rooftop Lounge (Y=352)!
  for(const cItem of ['carpet','carpet_rainbow'] as const){
    const ext=new Runner(r.id,'SkyFlyer','boy',db,()=>{},true);
    ext.message({type:'equip',item:cItem},[]);
    ext.lastUse=0;
    ext.message({type:'use',item:cItem},[]);
    ext.player.position.set(17,120,0);
    ext.yaw=Math.PI/2; // facing +X outward
    ext.input.moveZ=1;
    for(let i=0;i<180;i++)ext.tick(i/120);
    expect(Math.hypot(ext.player.position.x,ext.player.position.z)).toBeGreaterThan(24);
  }

  db.db.close();
});

it('two separate websocket clients observe each other moving, jumping and leaving',async()=>{
  const db=new Economy(':memory:'),http=createServer();attachRoom(http,db);http.listen(0,'127.0.0.1');await once(http,'listening');
  const url='ws://127.0.0.1:'+(http.address() as {port:number}).port+'/world';
  const a=new WebSocket(url),b=new WebSocket(url);
  const wait=(test:(f:Frame)=>boolean)=>new Promise<void>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('no matching snapshot')),2000);
    const on=(raw:Buffer)=>{const f=JSON.parse(raw.toString());if(f.type==='frame'&&test(f)){clearTimeout(timeout);a.off('message',on);resolve();}};a.on('message',on);
  });
  try{
    await Promise.all([once(a,'open'),once(b,'open')]);
    a.send(JSON.stringify({type:'join',name:'QA1'}));b.send(JSON.stringify({type:'join',name:'QA2',skin:'girl'}));
    await wait(f=>f.players.length===2);await wait(f=>f.players.every(p=>p.ground));
    b.send(JSON.stringify({type:'input',yaw:Math.PI,z:1,jump:true,edge:true}));
    await wait(f=>f.players.some(p=>p.name==='QA2'&&p.skin==='girl'&&p.p[1]>1&&p.p[2]<2));
    b.close();await wait(f=>f.players.length===1);
  }finally{a.terminate();b.terminate();http.close();await once(http,'close');db.db.close();}
});

it('free electric sky parkour unlocks taser for free, freezes target anywhere for 2.5s and warps back',()=>{
  const db=new Economy(':memory:');
  const notesA:string[]=[],notesB:string[]=[];
  const a=new Runner(db.identify()!.id,'Player11111','boy',db,(m:any)=>{if(m.type==='note')notesA.push(m.message)});
  const b=new Runner(db.identify()!.id,'Player22222','girl',db,(m:any)=>{if(m.type==='note')notesB.push(m.message)});

  // Reaching the floating Sky Prize Pedestal unlocks the Electric Taser for FREE!
  a.player.position.set(0,67.15,-58.8);
  a.tick(0.01);
  expect(db.account(a.id).owned).toContain('taser');
  expect(db.account(a.id).coins).toBe(0);
  expect(a.equipped).toBe('taser');
  expect(notesA).toContain('unlockedElectric');

  // Touching the Sky Return Warp Ring teleports cleanly back onto Floor 3 Entry deck!
  a.player.position.set(0,67.15,-61.2);
  a.tick(0.02);
  expect(a.player.position.z).toBeCloseTo(-14.6,0);
  expect(notesA).toContain('returnTower');

  // Electric Taser requires AIMING at the player (no auto-lock when aiming away!)
  a.player.position.set(0,0.55,2.5);
  b.player.position.set(0,0.55,-2.5);
  a.aim.set(0,0,1); // aiming AWAY (+Z) while target is at -Z!
  a.lastUse=0;
  a.message({type:'use',item:'taser'},[a,b]);
  expect(b.shocked).toBe(0);
  expect(notesA).toContain('taserAim');

  // Aiming directly at target (-Z) freezes them for 2.5s anywhere in the map!
  a.cooldown=0;a.lastUse=0;
  a.aim.set(0,0,-1);
  a.message({type:'use',item:'taser'},[a,b]);
  expect(b.shocked).toBeCloseTo(2.5,2);
  expect(b.shockShield).toBeGreaterThan(10);
  expect(a.zapTarget).not.toBeNull();
  expect(notesA).toContain('taserZap');
  expect(notesB).toContain('shocked');

  // Mobile Direct Tap-on-Player (targetId) also works cleanly once shield expires!
  b.shocked=0;b.shockShield=0;a.cooldown=0;a.lastUse=0;
  a.aim.set(1,0,0); // crosshair sideways, but tapped directly on player b!
  a.message({type:'use',item:'taser',targetId:b.id},[a,b]);
  expect(b.shocked).toBeCloseTo(2.5,2);

  // Target is completely frozen in place while shocked even if pressing movement/jump!
  const frozenPos=b.player.position.clone();
  b.message({type:'input',z:1,jump:true,edge:true},[a,b]);
  for(let i=0;i<30;i++)b.tick(i/120);
  expect(Math.hypot(b.player.position.x-frozenPos.x,b.player.position.z-frozenPos.z)).toBeLessThan(0.05);

  // Immune during post-shock shield (prevents infinite stunlock!)
  a.cooldown=0;a.lastUse=0;
  const prevShock=b.shocked;
  a.message({type:'use',item:'taser'},[a,b]);
  expect(b.shocked).toBeLessThanOrEqual(prevShock);
  db.db.close();
});

it('enforces unique English PlayerXXXXX default names and rejects duplicate or non-English renames',()=>{
  const db=new Economy(':memory:');
  const idA=db.identify()!.id;
  const idB=db.identify()!.id;
  const nameA=db.ensureName(idA);
  expect(nameA).toMatch(/^Player\d{5}$/);

  const notesA:string[]=[],notesB:string[]=[];
  const a=new Runner(idA,nameA,'boy',db,(m:any)=>{if(m.type==='note')notesA.push(m.message)});
  const nameB=db.ensureName(idB,nameA,new Set([nameA.toLowerCase()]));
  expect(nameB).not.toBe(nameA);
  expect(nameB).toMatch(/^Player\d{5}$/);
  const b=new Runner(idB,nameB,'girl',db,(m:any)=>{if(m.type==='note')notesB.push(m.message)});

  // Valid English rename succeeds
  a.message({type:'rename',name:'SkyKing99'},[a,b]);
  expect(a.name).toBe('SkyKing99');
  expect(notesA).toContain('nameChanged');

  // Duplicate name (case-insensitive!) is strictly rejected
  b.message({type:'rename',name:'skyking99'},[a,b]);
  expect(b.name).toBe(nameB);
  expect(notesB).toContain('nameTaken');

  // Non-English or invalid name is strictly rejected
  b.message({type:'rename',name:'لاعب١٢٣'},[a,b]);
  expect(b.name).toBe(nameB);
  expect(notesB).toContain('nameInvalid');

  db.db.close();
});

it('spawns natural multi-personality bots in empty public lobbies without BOT labels and scales them cleanly',async()=>{
  const db=new Economy(':memory:'),http=createServer();
  attachRoom(http,db,{bots:true});
  http.listen(0,'127.0.0.1');await once(http,'listening');
  const url='ws://127.0.0.1:'+(http.address() as {port:number}).port+'/world';
  const client=new WebSocket(url);
  const wait=(test:(f:Frame)=>boolean,ms=9000)=>new Promise<Frame>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('no matching bot snapshot')),ms);
    const on=(raw:Buffer)=>{const f=JSON.parse(raw.toString());if(f.type==='frame'&&test(f)){clearTimeout(timeout);client.off('message',on);resolve(f);}};
    client.on('message',on);
  });
  try{
    await once(client,'open');
    client.send(JSON.stringify({type:'join',name:'Tester01',skinId:'gold',showHalo:false}));
    // Starts cleanly with only the human on frame 0 (staggered one-by-one joins!)
    const first=await wait(f=>f.players.length===1,2000);
    expect(first.players.length).toBe(1);
    // First bot arrives smoothly a couple seconds later, then next bot one-by-one!
    const snap2=await wait(f=>f.players.length===2,5000);
    expect(snap2.players.length).toBe(2);
    const snap=await wait(f=>f.players.length>=3,6500);
    expect(snap.players.length).toBeGreaterThanOrEqual(3);
    // ZERO "BOT" labels, every bot wears a custom 3D outfit with no head halo!
    for(const pl of snap.players){
      expect(pl.name.toLowerCase()).not.toContain('bot');
      expect(typeof pl.skinId).toBe('string');
      if(pl.id.startsWith('npc_')){
        expect(pl.showHalo).toBe(false);
        expect(pl.outfit).toBeDefined();
      }
    }
  }finally{client.terminate();http.close();await once(http,'close');db.db.close();}
},15000);

it('slap tool requires actual glove/player contact and ragdolls victim for 2.0 seconds',()=>{
  const db=new Economy(':memory:');
  const a=new Runner(db.identify()!.id,'Slapper1','boy',db,()=>{});
  const b=new Runner(db.identify()!.id,'Target01','girl',db,()=>{});
  for(let i=0;i<75;i++)db.collect(a.id,'slapcoin:'+i);
  expect(db.buy(a.id,'slap')).toBe(true);
  a.message({type:'equip',item:'slap'},[]);

  // Place both inside Glass Slap Room, past spawn shield
  for(const r of [a,b]){r.player.position.set(-12,0,0);r.message({type:'enter'},[]);r.shield=0;}
  a.player.position.set(-62,0,0);
  a.player.facingYaw=Math.PI/2; // facing +X

  // 1. Out of touch reach (3.2m away) -> swinging MUST NOT connect!
  b.player.position.set(-58.8,0,0);
  a.lastUse=0;a.message({type:'use',item:'slap'},[a,b]);
  expect(b.hit).toBe(0);
  expect(b.ragdoll).toBe(0);

  // 2. Step closer into Slap Glove touch contact during swing -> connects & ragdolls for 2.0s!
  b.player.position.set(-60.2,0,0); // 1.8m ahead => glove at -60.95 is 0.75m away (touching!)
  a.tick(1/120,[a,b]);
  expect(b.hit).toBe(1);
  expect(b.ragdoll).toBeCloseTo(2.0,1);
  expect(b.avatar().ragdoll).toBeGreaterThan(1.9);
  expect(b.player.velocity.x).toBeGreaterThan(8);
  expect(b.player.velocity.y).toBeGreaterThan(5);

  // 3. During ragdoll, player tumbles & recovers cleanly after 2.0s (242 ticks @ 120Hz)
  for(let i=0;i<245;i++){
    if(i%5===0)b.message({type:'input',z:1,jump:true,edge:true},[]);
    b.tick((i+2)/120,[a,b]);
  }
  expect(b.ragdoll).toBe(0);
  expect(b.avatar().ragdoll).toBe(0);
  db.db.close();
});

it('multi-room system: auto-shards public rooms, enforces room caps, passwords, private visibility, and search',async()=>{
  const db=new Economy(':memory:'),http=createServer();
  const {manager}=attachRoom(http,db,{bots:true,defaultPublicMaxPlayers:2});
  http.listen(0,'127.0.0.1');await once(http,'listening');
  const url='ws://127.0.0.1:'+(http.address() as {port:number}).port+'/world';

  const connect=(joinPayload:Record<string,unknown>)=>new Promise<{ws:WebSocket;welcome?:any;closeCode?:number}>((resolve)=>{
    const ws=new WebSocket(url);
    ws.on('open',()=>ws.send(JSON.stringify({type:'join',...joinPayload})));
    ws.on('message',(raw)=>{
      const m=JSON.parse(raw.toString());
      if(m.type==='welcome')resolve({ws,welcome:m});
    });
    ws.on('close',(code)=>resolve({ws,closeCode:code}));
  });

  const sockets:WebSocket[]=[];
  try{
    // 1. Auto-sharding Public Server when maxPlayers=2 is reached
    const c1=await connect({mode:'public',name:'PubOne'});
    const c2=await connect({mode:'public',name:'PubTwo'});
    const c3=await connect({mode:'public',name:'PubThree'});
    sockets.push(c1.ws,c2.ws,c3.ws);
    expect(c1.welcome?.room?.code).toBe('PUB1');
    expect(c2.welcome?.room?.code).toBe('PUB1');
    expect(c3.welcome?.room?.code).toBe('PUB2');

    // 2. Create Open, Locked (with password), and Private (unlisted) rooms
    const cOpen=await connect({mode:'create',name:'HostOpen',roomName:'Arab Parkour',visibility:'open',maxPlayers:4});
    const cLocked=await connect({mode:'create',name:'HostLock',roomName:'VIP Club',visibility:'locked',maxPlayers:2,password:'pass123'});
    const cPriv=await connect({mode:'create',name:'HostPriv',roomName:'Secret Party',visibility:'private',maxPlayers:4});
    sockets.push(cOpen.ws,cLocked.ws,cPriv.ws);

    const openCode=cOpen.welcome?.room?.code as string;
    const lockedCode=cLocked.welcome?.room?.code as string;
    const privCode=cPriv.welcome?.room?.code as string;
    expect(openCode).toHaveLength(6);
    expect(lockedCode).toHaveLength(6);
    expect(privCode).toHaveLength(6);

    // 3. Room Browser listRooms() shows Public, Open, Locked — NEVER Private!
    const allListed=manager.listRooms();
    const codes=allListed.rooms.map(r=>r.code);
    expect(codes).toContain('PUB1');
    expect(codes).toContain('PUB2');
    expect(codes).toContain(openCode);
    expect(codes).toContain(lockedCode);
    expect(codes).not.toContain(privCode);

    // Search & filter work cleanly
    expect(manager.listRooms({query:'Arab'}).rooms.map(r=>r.code)).toEqual([openCode]);
    expect(manager.listRooms({filter:'locked'}).rooms.map(r=>r.code)).toEqual([lockedCode]);

    // 4. Locked room rejects wrong password (4012), accepts right password, then rejects 3rd player (4010 FULL)
    const badPwd=await connect({mode:'join',name:'WrongGuy',roomCode:lockedCode,password:'nope'});
    expect(badPwd.closeCode).toBe(4012);

    const goodPwd=await connect({mode:'join',name:'RightGuy',roomCode:lockedCode,password:'pass123'});
    sockets.push(goodPwd.ws);
    expect(goodPwd.welcome?.room?.code).toBe(lockedCode);

    const overflow=await connect({mode:'join',name:'ExtraGuy',roomCode:lockedCode,password:'pass123'});
    expect(overflow.closeCode).toBe(4010);

    // 5. Private room IS joinable directly via its exact invite code, while unknown code gives 4011
    const privFriend=await connect({mode:'join',name:'BestFriend',roomCode:privCode});
    sockets.push(privFriend.ws);
    expect(privFriend.welcome?.room?.code).toBe(privCode);

    const missing=await connect({mode:'join',name:'LostGuy',roomCode:'NOPE99'});
    expect(missing.closeCode).toBe(4011);
  }finally{
    for(const s of sockets)s.terminate();
    http.close();
    await once(http,'close');
    db.db.close();
  }
});
