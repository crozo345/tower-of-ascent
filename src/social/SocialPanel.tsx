import React,{useEffect,useState} from 'react';
import {Backpack,Users,Coins,Hand,Anchor,Wind,Zap,Flame,Shield,Sparkles,Pencil,X,Share2,Check,DoorOpen,Lock,Globe,PlayCircle} from 'lucide-react';
import {items,slapItems,prices,arena,atGate, type BuyableItem, type Item, type JoinErrorCode, type ShopItem} from './protocol';
import type {World,View} from './World';
import './social.css';

const ENGLISH_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{2,15}$/;

const messages:Record<string,string[]>={
  bought:['Equipped!','تم التجهيز!'],
  declined:['Not enough coins','الرصيد غير كافٍ'],
  closer:['Move closer','اقترب أكثر'],
  wait:['Recharging','جارٍ الشحن'],
  miss:['Aim closer (36m)','صوّب أقرب (٣٦م)'],
  arena:['Slap Zone only','بساحة الكف فقط'],
  enterArena:['Slap Zone','ساحة الكف'],
  enterFireSlap:['Fire Slap Volcano!','بركان كف النار!'],
  unlockedFireSlap:['Fire Slap Unlocked!','تم فتح كف النار مجاناً!'],
  leaveArena:['Lobby','اللوبي'],
  returnTower:['Floor 3','الطابق ٣'],
  nobody:['No player nearby','لا يوجد لاعب قريب'],
  hit:['Protected 7s','حماية ٧ث'],
  taserZap:['ZAP!','صعق ناجح!'],
  taserAim:['Aim or tap player','صوّب أو المس اللاعب'],
  taserFar:['Too far (15m max)','بعيد (١٥م)'],
  shocked:['SHOCKED 2.5s!','مكهرب ٢.٥ث!'],
  unlockedElectric:['Electric Taser Unlocked!','تم فتح الصاعق!'],
  nameChanged:['Name saved!','تم حفظ الاسم!'],
  nameTaken:['Name taken','الاسم مستخدم'],
  nameInvalid:['3–16 English chars (A–Z, 0–9)','٣–١٦ حرفًا إنجليزيًا أو رقمًا'],
  adRewarded:['+50 Coins!','+٥٠ عملة!'],
  checkpoint:['Checkpoint saved','تم الحفظ'],
  summit:['Summit! Coins reset','القمة! تجددت العملات'],
  fall:['Try again','حاول مجددًا'],
  hazard:['Watch out!','انتبه!'],
};
const icons:Record<Item,typeof Anchor>={
  hook:Anchor,
  slap:Hand,
  slap_electric:Zap,
  slap_fire:Flame,
  slap_heavy:Shield,
  slap_rainbow:Sparkles,
  carpet:Wind,
  taser:Zap,
};
export const SocialPanel = React.memo(function SocialPanel({
  world,
  state,
  leave,
  ar,
  onShopState,
  onEquipCue,
  onNameChange,
  onCopyInvite,
  onOpenRooms,
  canWatchAd,
  onWatchRewardedAd,
}:{
  world:World;
  state:View;
  leave:()=>void;
  ar:boolean;
  onShopState?:(open:boolean)=>void;
  onEquipCue?:()=>void;
  onNameChange?:(nextName:string)=>void;
  onCopyInvite?:(roomCode:string)=>void;
  onOpenRooms?:()=>void;
  canWatchAd?:boolean;
  onWatchRewardedAd?:()=>Promise<boolean>;
}){
  const {frame:f,account,error}=state;
  const room=f?.room??state.room;
  const [panel,setPanel]=useState<'bag'|'players'|'rename'|ShopItem>();
  const [confirm,setConfirm]=useState(false);
  const [nameInput,setNameInput]=useState('');
  const [nameHint,setNameHint]=useState<string|null>(null);
  const [inviteCopied,setInviteCopied]=useState(false);
  const [adBusy,setAdBusy]=useState(false);
  const [adCooldownUntil,setAdCooldownUntil]=useState(0);
  const me=f?.players.find(p=>p.id===f.id), active=me?.equipped;
  const currentName=me?.name??account?.name??'';
  const name:Record<Item,string>=ar
    ? {
        hook:'الخطاف',
        slap:'كف قياسي',
        slap_electric:'كف كهربائي',
        slap_fire:'كف ناري',
        slap_heavy:'كف عملاق ثقيل',
        slap_rainbow:'كف قوس قزح',
        carpet:'السجادة الطائرة',
        taser:'الصاعق الكهربائي',
      }
    : {
        hook:'Grappling Hook',
        slap:'Standard Slap',
        slap_electric:'Electric Slap',
        slap_fire:'Fire Slap',
        slap_heavy:'Heavy Slap',
        slap_rainbow:'Rainbow Slap',
        carpet:'Flying Carpet',
        taser:'Electric Taser',
      };
  const desc:Record<Item,string>=ar
    ? {
        hook:'صوّب واضغط E للسحب (٣٦م).',
        slap:'اضغط E لصفع اللاعبين في كل أنحاء البرج وساحة الكف.',
        slap_electric:'صفعة كهربائية تصعق وتجمّد الخصم (١.٥ث) مع دفع.',
        slap_fire:'صفعة نارية تقذف الخصم عاليًا بشرارات اللهب.',
        slap_heavy:'قفاز عملاق بدفع هائل وتجميد راجدول ٢.٦ث.',
        slap_rainbow:'صفعة قوس قزح تقذف الخصم لأعلى مع انفجار ألوان.',
        carpet:'Space ↑ · C ↓ · E هبوط.',
        taser:'صوّب + E أو المس اللاعب للتجميد (٢.٥ث).',
      }
    : {
        hook:'Aim & press E to grapple (36m).',
        slap:'Press E to slap players anywhere in the Tower or Slap Zone.',
        slap_electric:'Voltage slap: knocks back + 1.5s electric shock stun.',
        slap_fire:'Blazing uppercut slap with fiery high launch & embers.',
        slap_heavy:'Titan gauntlet: massive knockback & 2.6s heavy ragdoll.',
        slap_rainbow:'Prismatic super-bounce slap with rainbow burst.',
        carpet:'Space ↑ · C ↓ · E land.',
        taser:'Aim + E or tap player to freeze (2.5s).',
      };

  // Sync server-authoritative unique English name to App/localStorage whenever updated
  useEffect(()=>{
    if(currentName)onNameChange?.(currentName);
  },[currentName,onNameChange]);

  useEffect(()=>{
    if(state.notice==='nameChanged'&&panel==='rename'){
      setNameHint(null);
      setPanel(undefined);
    }else if(state.notice==='nameTaken'&&panel==='rename'){
      setNameHint(messages.nameTaken[ar?1:0]);
    }else if(state.notice==='nameInvalid'&&panel==='rename'){
      setNameHint(messages.nameInvalid[ar?1:0]);
    }
  },[state.notice,state.stamp,panel,ar]);

  useEffect(()=>{setConfirm(false);setPanel(f?.near);},[f?.near]);
  useEffect(()=>{
    // Only treat the actual Item Shop stall view (not Bag/Players/Rename) as Shop state; guard cleanly!
    const isShopShelf = panel==='hook'||panel==='slap'||panel==='carpet';
    onShopState?.(isShopShelf);
    world.blocked=!!panel;
    if(panel)document.exitPointerLock?.();
    const key=(e:KeyboardEvent)=>{if(e.repeat)return;
      if(panel==='rename'){
        if(e.code==='Escape'){e.stopImmediatePropagation();setPanel(undefined);}
        return;
      }
      if(e.code==='KeyE'&&!panel)world.use();
      if(e.code==='KeyB')setPanel(panel?undefined:'bag');
      if(e.code==='Escape'&&panel){e.stopImmediatePropagation();setPanel(undefined);}
    };
    window.addEventListener('keydown',key,true);
    return()=>{world.blocked=world.up=world.down=false;window.removeEventListener('keydown',key,true)};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[panel,world]);

  const close=()=>setPanel(undefined);
  const openRename=()=>{
    setNameInput(currentName);
    setNameHint(null);
    setPanel('rename');
  };
  const submitRename=(e:React.FormEvent)=>{
    e.preventDefault();
    const trimmed=nameInput.trim();
    if(!ENGLISH_NAME_RE.test(trimmed)){
      setNameHint(messages.nameInvalid[ar?1:0]);
      return;
    }
    setNameHint(null);
    world.send({type:'rename',name:trimmed});
  };

  const inside=me&&arena(me.p);
  const rawNotice=state.notice??'';
  const baseNotice=rawNotice.startsWith('hit:')?'hit':rawNotice.startsWith('slap:')?'':rawNotice;
  const notice=baseNotice==='slapOnly'?(ar?'أدوات الكف أو الصاعق فقط داخل الساحة':'Slap tools or Electric Taser only here'):baseNotice==='arena'?(ar?'ادخل بوابة ساحة الكف يسار البداية':'Enter the Slap Zone left of spawn'):messages[baseNotice]?.[ar?1:0];
  const isFlying=world.localFlying||Boolean(me?.flying);
  const inUse=isFlying||Boolean(me?.anchor);
  const shelf=panel==='hook'||panel==='slap'||panel==='carpet'?panel:null;
  const Icon=shelf?icons[shelf]:Backpack;

  const errorText=(code:JoinErrorCode):string=>{
    if(code==='duplicate')return ar?'حسابك متصل بالفعل في تبويب آخر':'Already connected in another tab';
    if(code==='room_full')return ar?'هذه الغرفة ممتلئة بالكامل':'This room is full';
    if(code==='room_not_found')return ar?'الغرفة غير موجودة أو انتهت':'Room not found or closed';
    if(code==='wrong_password')return ar?'كلمة سر الغرفة غير صحيحة':'Incorrect room password';
    if(code==='server_full')return ar?'السيرفر مزدحم حاليًا — حاول بعد قليل':'Server is busy — please try again shortly';
    return ar?'انقطع الاتصال بالسيرفر':'Connection lost';
  };

  const handleInviteClick=()=>{
    if(!room)return;
    onCopyInvite?.(room.code);
    setInviteCopied(true);
    window.setTimeout(()=>setInviteCopied(false),2000);
  };

  return <div className="social">
    {(!f||error)&&<div className="modal-backdrop"><div className="modal-card" style={{display:'grid',gap:'12px',textAlign:'center',maxWidth:'380px'}}>
      <h2>{error?errorText(error):(ar?'جارٍ الدخول للغرفة...':'Joining room…')}</h2>
      <div style={{display:'flex',gap:'8px',justifyContent:'center',flexWrap:'wrap'}}>
        {error&&onOpenRooms&&<button className="btn-primary" onClick={onOpenRooms}>{ar?'تصفح الغرف':'Browse Rooms'}</button>}
        <button className="btn-secondary" onClick={leave}>{ar?'رجوع للقائمة':'Back'}</button>
      </div>
    </div></div>}
    {f&&!error&&<>
      <div className="social-nav">
        <button onClick={openRename} title={ar?'تغيير اسمك الإنجليزي':'Change unique English name'}>
          <Pencil size={15}/> {currentName||'Player'}
        </button>
        {room&&<button onClick={()=>setPanel('players')} title={ar?`الغرفة: ${room.name} (${room.code})`:`Room: ${room.name} (${room.code})`}>
          {room.hasPassword?<Lock size={14}/>:<Globe size={14}/>} {room.code} · {f.players.length}/{room.maxPlayers}
        </button>}
        {!room&&<button onClick={()=>setPanel('players')}><Users size={18}/>{f.players.length}</button>}
        {room&&onCopyInvite&&<button className="social-invite-btn" onClick={handleInviteClick} title={ar?'نسخ رابط وكود الدعوة للأصدقاء':'Copy invite link for friends'}>
          {inviteCopied?<Check size={15}/>:<Share2 size={15}/>} {inviteCopied?(ar?'تم النسخ!':'Copied!'):(ar?'دعوة':'Invite')}
        </button>}
        {onOpenRooms&&<button onClick={onOpenRooms} title={ar?'تغيير الغرفة أو إنشاء غرفة':'Switch or create room'}>
          <DoorOpen size={16}/> {ar?'الغرف':'Rooms'}
        </button>}
        <button onClick={()=>setPanel('bag')}><Backpack size={18}/>{ar?'حقيبة':'Bag'}</button>
        {import.meta.env.DEV&&<button onClick={()=>world.send({type:'devCoins'})} title={ar?'إضافة 500 عملة للتجربة':'Add 500 test coins'}><Coins size={16}/>+500</button>}
        {me&&(inside||atGate(me.p))&&<button onClick={()=>world.send({type:inside?'leave':'enter'})}>{inside?(ar?'عودة للوبي':'Exit arena'):(ar?'ادخل ساحة الكف':'Enter Slap Zone')}</button>}
        {f.near&&<button onClick={()=>{setConfirm(false);setPanel(f.near)}}>{ar?'متجر':'Shop'}</button>}
      </div>
      {(active==='hook'||active==='taser')&&!panel&&<div className="fp-crosshair"/>}
      {active==='taser'&&!panel&&<div style={{position:'fixed',left:'50%',top:'calc(50% + 22px)',transform:'translateX(-50%)',pointerEvents:'none',fontSize:'0.72rem',fontWeight:700,color:'#7dd3fc',textShadow:'0 1px 4px rgba(0,0,0,0.85)',whiteSpace:'nowrap'}}>{ar?'صوّب + E أو المس':'Aim + E or Tap'}</div>}
      {active&&<div className="tool-use">
        {isFlying&&(['up','down'] as const).map(k=><button key={k} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);world[k]=true}} onLostPointerCapture={()=>world[k]=false}>{k==='up'?'↑':'↓'}</button>)}
        <button onClick={()=>world.use()} disabled={!inUse&&f.cooldown>0}>{inUse?(ar?'إيقاف':'Release'):name[active]} · {!inUse&&f.cooldown>0?f.cooldown.toFixed(1)+'s':'E'}{active==='carpet'&&' · ∞'}</button>
      </div>}
      {panel&&<div className="modal-backdrop" onClick={close}><div role="dialog" aria-modal="true" className="modal-card trade" onClick={e=>e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            {panel==='rename'
              ? (ar?'تغيير الاسم الإنجليزي':'Change Player Name')
              : panel==='players'
                ? (ar?'اللاعبون':'Players')
                : panel==='bag'
                  ? (ar?'حقيبتي':'Inventory')
                  : (ar?'متجر الأدوات':'Item Shop')}
          </h2>
          <button aria-label={ar?'إغلاق':'Close'} className="icon-close-btn" onClick={close}><X/></button>
        </div>
        {panel==='rename'?(
          <form onSubmit={submitRename} style={{display:'grid',gap:'10px'}}>
            <input
              type="text"
              value={nameInput}
              maxLength={16}
              autoFocus
              placeholder="Player123"
              onChange={e=>{setNameInput(e.target.value.replace(/[^A-Za-z0-9_-]/g,''));setNameHint(null);}}
              style={{
                padding:'10px 12px',
                borderRadius:'10px',
                border:'1px solid rgba(56,189,248,0.45)',
                background:'rgba(15,23,42,0.85)',
                color:'#f8fafc',
                fontSize:'1rem',
                fontWeight:600,
              }}
            />
            {nameHint&&<p style={{margin:0,color:'#f87171',fontSize:'0.84rem',fontWeight:600}}>{nameHint}</p>}
            <button type="submit" className="btn-primary">
              {ar?'حفظ':'Save'}
            </button>
          </form>
        ):panel==='players'?f.players.map(p=><div className="record-row" key={p.id}>{p.name} {p.id===f.id?'★':''} · {(p.shocked??0)>0?'⚡ SHOCKED':p.safe?(ar?'آمن':'Safe'):(ar?'داخل الدائرة':'In arena')}</div>):<>
          <strong className="accent-amber"><Coins size={17}/> {account?.coins} · {ar?'رصيد اللعب الحر':'Online coins'}</strong>
          {canWatchAd&&onWatchRewardedAd&&<button
            type="button"
            className="btn-primary"
            disabled={adBusy||Date.now()<adCooldownUntil}
            onClick={async()=>{
              if(adBusy||Date.now()<adCooldownUntil)return;
              setAdBusy(true);
              try{
                const ok=await onWatchRewardedAd();
                if(ok)setAdCooldownUntil(Date.now()+60000);
              }finally{
                setAdBusy(false);
              }
            }}
            style={{background:'linear-gradient(135deg,#f59e0b,#d97706)',color:'#0f172a',fontWeight:900}}
          >
            <PlayCircle size={18}/> {adBusy?(ar?'جارٍ عرض الإعلان...':'Loading Ad...'):Date.now()<adCooldownUntil?(ar?'جاهز بعد دقيقة':'Ready in 1 min'):(ar?'شاهد إعلان · +50 عملة مجانًا':'Watch Ad · +50 Free Coins')}
          </button>}
          {shelf==='slap'?(
            <>
              <Icon size={40}/><h2>{ar?'مجموعة قفازات الكف':'Slap Glove Arsenal'}</h2>
              <p>{ar?'تعمل في كل أنحاء البرج وساحة الكف!':'Works everywhere across the Tower & Slap Zone!'}</p>
              <div style={{display:'grid',gap:'7px',width:'100%'}}>
                {slapItems.map((slapKey)=>{
                  const Pic=icons[slapKey];
                  const owned=account?.owned.includes(slapKey);
                  return (
                    <div key={slapKey} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'8px',background:'rgba(15,23,42,0.55)',padding:'7px 10px',borderRadius:'10px',border:'1px solid rgba(148,163,184,0.2)'}}>
                      <div style={{textAlign:ar?'right':'left',flex:1}}>
                        <div style={{display:'flex',alignItems:'center',gap:'6px',fontWeight:800,fontSize:'0.88rem'}}><Pic size={15}/> {name[slapKey]}</div>
                        <div style={{fontSize:'0.74rem',opacity:0.78}}>{desc[slapKey]}</div>
                      </div>
                      {owned?(
                        <button className={active===slapKey?'btn-primary':'btn-secondary'} style={{padding:'6px 10px',fontSize:'0.78rem'}} onClick={()=>{onEquipCue?.();world.blocked=false;world.send({type:'input',paused:false});world.send({type:'equip',item:slapKey});close()}}>
                          {active===slapKey?(ar?'إلغاء':'Unequip'):(ar?'تجهيز':'Equip')}
                        </button>
                      ):(
                        <button className="btn-primary" style={{padding:'6px 10px',fontSize:'0.78rem'}} disabled={(account?.coins??0)<prices[slapKey]} onClick={()=>{world.blocked=false;world.send({type:'input',paused:false});world.send({type:'buy',item:slapKey});close()}}>
                          {ar?'شراء':'Buy'} · {prices[slapKey]}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ):shelf?<><Icon size={48}/><h2>{name[shelf]}</h2><p>{desc[shelf]}</p>
            {account?.owned.includes(shelf)?<button className="btn-secondary" onClick={()=>{onEquipCue?.();world.blocked=false;world.send({type:'input',paused:false});world.send({type:'equip',item:shelf});close()}}>{active===shelf?(ar?'إلغاء التجهيز':'Unequip'):(ar?'تجهيز':'Equip')}</button>:
            <button className="btn-primary" disabled={(account?.coins??0)<prices[shelf]} onClick={()=>{if(!confirm)return setConfirm(true);world.blocked=false;world.send({type:'input',paused:false});world.send({type:'buy',item:shelf});close()}}>{confirm?(ar?'تأكيد':'Confirm'):(ar?'شراء':'Buy')} · {prices[shelf]}</button>}
          </>:<>{items.map(item=>{
            const Pic=icons[item];
            const owned=account?.owned.includes(item);
            const label=owned
              ? (active===item?(ar?'مجهز':'Equipped'):(ar?'تجهيز':'Equip'))
              : item==='taser'
                ? (ar?'مجاني · الطابق ٢–٣':'FREE · Floor 2–3')
                : String(prices[item as BuyableItem]);
            return <button key={item} className={active===item?'btn-primary':'btn-secondary'} disabled={!owned} onClick={()=>{onEquipCue?.();world.blocked=false;world.send({type:'input',paused:false});world.send({type:'equip',item});close()}}><Pic size={18}/>{name[item]} · {label}</button>;
          })}</>}
        </>}
      </div></div>}
      {notice&&state.stamp&&Date.now()-state.stamp<2350&&<div role="status" key={state.stamp} className="hud-toast toast-info">{notice}</div>}
    </>}
  </div>;
});
